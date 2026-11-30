import { EventEmitter } from 'node:events';
import { admin } from '@/lib/secrets';
import { getUsers } from '@/lib/users';
import type { ChatMemberPresence, ChatMessage, ChatReactions } from '@/lib/types';

import {
  ALLOWED_CHAT_REACTIONS,
  normalizeChatChannel,
  normalizeMemberStatus,
  type ChatChannelId,
  type MemberAvailabilityStatus,
} from '@/lib/chat-constants';
export { ALLOWED_CHAT_REACTIONS };

const ONLINE_WINDOW_MS = 90_000;
const TYPING_WINDOW_MS = 6_000;

const CHAT_FALLBACK_PREFIX = 'team_chat_msg:';
const READ_FALLBACK_PREFIX = 'team_chat_read:';
const PINNED_SETTING_KEY = 'team_chat_pinned_ids';
const CHAT_MSG_META_KEY = 'team_chat_msg_meta_v1';
const CHAT_STATUS_META_KEY = 'team_chat_status_meta_v1';

type ChatEventPayload = {
  type: 'message' | 'reaction' | 'edit' | 'delete' | 'presence' | 'read' | 'pin';
  ts: string;
};

type MsgMetaRecord = Record<string, { channel?: ChatChannelId; bot_name?: string | null }>;
type StatusMetaRecord = Record<string, { status?: MemberAvailabilityStatus; status_text?: string }>;

const bus = globalThis as typeof globalThis & { __llChatBus?: EventEmitter };
function chatBus(): EventEmitter {
  if (!bus.__llChatBus) {
    const ee = new EventEmitter();
    ee.setMaxListeners(100);
    bus.__llChatBus = ee;
  }
  return bus.__llChatBus;
}

export function emitChatEvent(ev: ChatEventPayload) {
  chatBus().emit('chat', ev);
}

export function subscribeChatEvents(fn: (ev: ChatEventPayload) => void): () => void {
  const ee = chatBus();
  ee.on('chat', fn);
  return () => ee.off('chat', fn);
}

function isMissingTable(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return code === '42P01' || code === 'PGRST205' || /relation .*team_chat_.* does not exist|could not find the table/i.test(msg);
}

function isMissingColumn(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return code === 'PGRST204' || code === '42703' || /column .* does not exist|could not find the .* column/i.test(msg);
}

function parseJsonObject<T extends Record<string, any>>(raw: unknown, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as T;
  } catch {}
  return fallback;
}

async function saveMessageMeta(sb: ReturnType<typeof admin>, id: number, channel: ChatChannelId, botName?: string | null) {
  if (channel === 'allmant' && !botName) return;
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', CHAT_MSG_META_KEY).maybeSingle();
    const map = parseJsonObject<MsgMetaRecord>(data?.value, {});
    map[String(id)] = {
      channel,
      ...(botName ? { bot_name: botName } : {}),
    };
    const keys = Object.keys(map).sort((a, b) => Number(a) - Number(b));
    if (keys.length > 350) {
      for (const old of keys.slice(0, keys.length - 350)) delete map[old];
    }
    await sb.from('app_settings').upsert(
      { key: CHAT_MSG_META_KEY, value: JSON.stringify(map), updated_at: new Date().toISOString() },
      { onConflict: 'key' },
    );
  } catch {}
}

async function saveStatusMeta(
  sb: ReturnType<typeof admin>,
  username: string,
  status: MemberAvailabilityStatus,
  statusText: string,
) {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', CHAT_STATUS_META_KEY).maybeSingle();
    const map = parseJsonObject<StatusMetaRecord>(data?.value, {});
    map[username] = { status, status_text: statusText };
    await sb.from('app_settings').upsert(
      { key: CHAT_STATUS_META_KEY, value: JSON.stringify(map), updated_at: new Date().toISOString() },
      { onConflict: 'key' },
    );
  } catch {}
}

export function computeUnreadCount(
  messages: Pick<ChatMessage, 'id' | 'sender_username' | 'deleted_at' | 'bot_name'>[],
  username: string,
  lastReadId: number,
): number {
  let count = 0;
  for (const m of messages) {
    if (!m.deleted_at && m.id > lastReadId && (m.sender_username !== username || Boolean(m.bot_name))) {
      count++;
    }
  }
  return count;
}

export function toggleReactionMap(
  current: ChatReactions | null | undefined,
  emoji: string,
  username: string,
): ChatReactions {
  const next: ChatReactions = {};
  for (const [k, list] of Object.entries(current || {})) {
    if (Array.isArray(list) && list.length > 0) next[k] = [...list];
  }
  const existing = next[emoji] || [];
  if (existing.includes(username)) {
    const filtered = existing.filter((u) => u !== username);
    if (filtered.length > 0) next[emoji] = filtered;
    else delete next[emoji];
  } else {
    next[emoji] = [...existing, username];
  }
  return next;
}

export async function listTeamChatSnapshot(
  viewerUsername: string,
  limit = 100,
  beforeId?: number | null,
): Promise<{
  messages: ChatMessage[];
  presence: ChatMemberPresence[];
  unreadCount: number;
  lastReadId: number;
  muted: boolean;
  hasMore: boolean;
  pinnedIds: number[];
}> {
  const sb = admin();
  const users = await getUsers();
  const userMap = new Map(users.map((u) => [u.username, u]));

  const safeLimit = Math.min(160, Math.max(10, Math.round(limit)));
  let msgQuery = sb
    .from('team_chat_messages')
    .select('*')
    .order('id', { ascending: false })
    .limit(safeLimit + 1);

  if (beforeId && Number.isSafeInteger(beforeId) && beforeId > 0) {
    msgQuery = msgQuery.lt('id', beforeId);
  }

  let rawMsgs: any[] = [];
  let rawReads: any[] = [];
  let hasMore = false;
  let useFallback = false;
  let pinnedIds: number[] = [];
  let msgMeta: MsgMetaRecord = {};
  let statusMeta: StatusMetaRecord = {};

  const [msgRes, readRes, metaRes] = await Promise.all([
    msgQuery,
    sb.from('team_chat_reads').select('*'),
    sb
      .from('app_settings')
      .select('key,value')
      .in('key', [PINNED_SETTING_KEY, CHAT_MSG_META_KEY, CHAT_STATUS_META_KEY]),
  ]);

  if (!metaRes?.error && Array.isArray(metaRes?.data)) {
    for (const row of metaRes.data) {
      if (row.key === PINNED_SETTING_KEY && row.value) {
        try {
          const parsed = JSON.parse(String(row.value));
          if (Array.isArray(parsed)) {
            pinnedIds = parsed.map((n) => Number(n)).filter((n) => Number.isSafeInteger(n) && n > 0);
          }
        } catch {}
      } else if (row.key === CHAT_MSG_META_KEY) {
        msgMeta = parseJsonObject<MsgMetaRecord>(row.value, {});
      } else if (row.key === CHAT_STATUS_META_KEY) {
        statusMeta = parseJsonObject<StatusMetaRecord>(row.value, {});
      }
    }
  }

  if (msgRes.error && isMissingTable(msgRes.error)) {
    useFallback = true;
  } else if (msgRes.error) {
    throw new Error(msgRes.error.message);
  } else {
    const fetched = msgRes.data || [];
    hasMore = fetched.length > safeLimit;
    rawMsgs = fetched.slice(0, safeLimit).reverse();
  }

  const allFallbackById = new Map<number, any>();

  if (!useFallback) {
    if (readRes.error && !isMissingTable(readRes.error)) throw new Error(readRes.error.message);
    rawReads = readRes.data || [];
  } else {
    const { data: settings } = await sb.from('app_settings').select('key,value');
    const msgs: any[] = [];
    const reads: any[] = [];
    for (const row of settings || []) {
      const k = String(row.key || '');
      if (k === PINNED_SETTING_KEY && row.value) {
        try {
          const parsed = JSON.parse(String(row.value));
          if (Array.isArray(parsed)) {
            pinnedIds = parsed.map((n) => Number(n)).filter((n) => Number.isSafeInteger(n) && n > 0);
          }
        } catch {}
      } else if (k === CHAT_MSG_META_KEY) {
        msgMeta = parseJsonObject<MsgMetaRecord>(row.value, msgMeta);
      } else if (k === CHAT_STATUS_META_KEY) {
        statusMeta = parseJsonObject<StatusMetaRecord>(row.value, statusMeta);
      } else if (k.startsWith(CHAT_FALLBACK_PREFIX)) {
        try {
          const parsed = JSON.parse(String(row.value));
          msgs.push(parsed);
          allFallbackById.set(Number(parsed.id), parsed);
        } catch {}
      } else if (k.startsWith(READ_FALLBACK_PREFIX)) {
        try {
          reads.push(JSON.parse(String(row.value)));
        } catch {}
      }
    }
    const sorted = msgs.sort((a, b) => Number(a.id) - Number(b.id));
    const filtered = beforeId ? sorted.filter((m) => Number(m.id) < beforeId) : sorted;
    hasMore = filtered.length > safeLimit;
    rawMsgs = filtered.slice(-safeLimit);
    rawReads = reads;
  }

  const byId = new Map<number, any>(rawMsgs.map((m) => [Number(m.id), m]));
  if (!useFallback) {
    const missingParents = [
      ...new Set(
        rawMsgs
          .map((m) => (m.reply_to_id ? Number(m.reply_to_id) : 0))
          .filter((pid) => pid > 0 && !byId.has(pid)),
      ),
    ];
    if (missingParents.length > 0) {
      const { data: parents } = await sb.from('team_chat_messages').select('*').in('id', missingParents);
      for (const p of parents || []) byId.set(Number(p.id), p);
    }
  } else {
    for (const [id, p] of allFallbackById.entries()) {
      if (!byId.has(id)) byId.set(id, p);
    }
  }

  const pinnedSet = new Set(pinnedIds);

  const messages: ChatMessage[] = rawMsgs.map((m) => {
    const msgId = Number(m.id);
    const meta = msgMeta[String(msgId)];
    const sender = userMap.get(m.sender_username);
    const botName = (m.bot_name || meta?.bot_name || null) as string | null;
    const channel = normalizeChatChannel(m.channel || meta?.channel);
    const parent = m.reply_to_id ? byId.get(Number(m.reply_to_id)) : null;
    const parentMeta = parent ? msgMeta[String(Number(parent.id))] : undefined;
    const parentSender = parent ? userMap.get(parent.sender_username) : null;
    const parentBotName = parent ? (parent.bot_name || parentMeta?.bot_name || null) : null;
    return {
      id: msgId,
      channel,
      bot_name: botName,
      sender_username: String(m.sender_username),
      sender_name: botName || sender?.display_name || String(m.sender_username),
      sender_role: sender?.role || 'seller',
      body: m.deleted_at ? 'Meddelandet har tagits bort' : String(m.body || ''),
      reply_to_id: m.reply_to_id ? Number(m.reply_to_id) : null,
      reply_preview: parent
        ? {
            id: Number(parent.id),
            sender_name: parentBotName || parentSender?.display_name || String(parent.sender_username),
            body: parent.deleted_at ? 'Borttaget meddelande' : String(parent.body || '').slice(0, 120),
          }
        : null,
      reactions: (m.reactions && typeof m.reactions === 'object' ? m.reactions : {}) as ChatReactions,
      pinned: !m.deleted_at && pinnedSet.has(msgId),
      edited_at: m.edited_at || null,
      deleted_at: m.deleted_at || null,
      created_at: String(m.created_at || new Date().toISOString()),
    };
  });

  const nowMs = Date.now();
  const readMap = new Map<string, any>(rawReads.map((r) => [String(r.username), r]));
  const presence: ChatMemberPresence[] = users.map((u) => {
    const r = readMap.get(u.username);
    const sMeta = statusMeta[u.username];
    const seenMs = r?.last_seen_at ? Date.parse(String(r.last_seen_at)) : 0;
    const typingMs = r?.typing_at ? Date.parse(String(r.typing_at)) : 0;
    const status = normalizeMemberStatus(r?.status || sMeta?.status);
    const statusText = String(r?.status_text ?? sMeta?.status_text ?? '').slice(0, 60);
    return {
      username: u.username,
      display_name: u.display_name,
      role: u.role,
      online: Boolean(seenMs && nowMs - seenMs < ONLINE_WINDOW_MS),
      typing: Boolean(typingMs && nowMs - typingMs < TYPING_WINDOW_MS),
      status,
      status_text: statusText,
      last_seen_at: r?.last_seen_at || null,
      last_read_id: Number(r?.last_read_id || 0),
    };
  });

  const myRead = readMap.get(viewerUsername);
  const lastReadId = Number(myRead?.last_read_id || 0);
  const unreadCount = computeUnreadCount(messages, viewerUsername, lastReadId);

  return {
    messages,
    presence,
    unreadCount,
    lastReadId,
    muted: Boolean(myRead?.muted),
    hasMore,
    pinnedIds,
  };
}

export async function sendChatMessage(params: {
  sender_username: string;
  body: string;
  reply_to_id?: number | null;
  channel?: ChatChannelId;
  bot_name?: string | null;
}): Promise<ChatMessage> {
  const clean = params.body.trim().slice(0, 2000);
  if (!clean) throw new Error('Meddelandet kan inte vara tomt.');

  const channel = normalizeChatChannel(params.channel);
  const botName = params.bot_name ? String(params.bot_name).trim().slice(0, 40) : null;

  const sb = admin();
  const users = await getUsers();
  const sender = users.find((u) => u.username === params.sender_username);
  if (!sender) throw new Error('Behörig användare saknas.');

  const nowIso = new Date().toISOString();
  const basePayload: Record<string, unknown> = {
    sender_username: params.sender_username,
    body: clean,
    reply_to_id: params.reply_to_id || null,
    reactions: {},
    created_at: nowIso,
  };
  const fullPayload: Record<string, unknown> = {
    ...basePayload,
    channel,
    ...(botName ? { bot_name: botName } : {}),
  };

  let { data, error } = await sb.from('team_chat_messages').insert(fullPayload).select('*').maybeSingle();
  let usedLegacyColumns = false;
  if (error && isMissingColumn(error)) {
    usedLegacyColumns = true;
    ({ data, error } = await sb.from('team_chat_messages').insert(basePayload).select('*').maybeSingle());
  }

  let created: any;

  if (!error && data) {
    created = data;
    if (usedLegacyColumns || channel !== 'allmant' || botName) {
      await saveMessageMeta(sb, Number(created.id), channel, botName);
    }
  } else if (error && !isMissingTable(error)) {
    throw new Error(error.message);
  } else {
    const id = Date.now() + Math.floor(Math.random() * 100);
    created = { ...fullPayload, id, edited_at: null, deleted_at: null, created_at: nowIso };
    await sb.from('app_settings').upsert(
      {
        key: `${CHAT_FALLBACK_PREFIX}${String(id).padStart(16, '0')}`,
        value: JSON.stringify(created),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );
    await saveMessageMeta(sb, id, channel, botName);
  }

  if (!botName) {
    await updateChatReadCursor({ username: params.sender_username, last_read_id: Number(created.id), typing: false });
  }
  emitChatEvent({ type: 'message', ts: new Date().toISOString() });

  return {
    id: Number(created.id),
    channel,
    bot_name: botName,
    sender_username: sender.username,
    sender_name: botName || sender.display_name,
    sender_role: sender.role,
    body: String(created.body),
    reply_to_id: created.reply_to_id ? Number(created.reply_to_id) : null,
    reactions: created.reactions || {},
    created_at: String(created.created_at || nowIso),
  };
}

export async function editChatMessage(params: {
  message_id: number;
  body: string;
  username: string;
}): Promise<{ id: number; body: string; edited_at: string }> {
  const clean = params.body.trim().slice(0, 2000);
  if (!clean) throw new Error('Meddelandet kan inte vara tomt.');

  const sb = admin();
  const { data: row, error } = await sb
    .from('team_chat_messages')
    .select('id,sender_username,deleted_at')
    .eq('id', params.message_id)
    .maybeSingle();

  const editedAt = new Date().toISOString();

  if (!error) {
    if (!row) throw new Error('Meddelandet hittades inte.');
    if (row.sender_username !== params.username) throw new Error('Du kan bara redigera dina egna meddelanden.');
    if (row.deleted_at) throw new Error('Borttaget meddelande kan inte redigeras.');
    const { error: upErr } = await sb
      .from('team_chat_messages')
      .update({ body: clean, edited_at: editedAt })
      .eq('id', params.message_id);
    if (upErr) throw new Error(upErr.message);
    emitChatEvent({ type: 'edit', ts: editedAt });
    return { id: params.message_id, body: clean, edited_at: editedAt };
  }

  if (!isMissingTable(error)) throw new Error(error.message);

  const key = `${CHAT_FALLBACK_PREFIX}${String(params.message_id).padStart(16, '0')}`;
  const { data: s } = await sb.from('app_settings').select('value').eq('key', key).maybeSingle();
  if (!s?.value) throw new Error('Meddelandet hittades inte.');
  const msg = JSON.parse(String(s.value));
  if (msg.sender_username !== params.username) throw new Error('Du kan bara redigera dina egna meddelanden.');
  if (msg.deleted_at) throw new Error('Borttaget meddelande kan inte redigeras.');
  msg.body = clean;
  msg.edited_at = editedAt;
  await sb.from('app_settings').upsert({ key, value: JSON.stringify(msg), updated_at: editedAt }, { onConflict: 'key' });
  emitChatEvent({ type: 'edit', ts: editedAt });
  return { id: params.message_id, body: clean, edited_at: editedAt };
}

export async function toggleChatReaction(params: {
  message_id: number;
  emoji: string;
  username: string;
}): Promise<ChatReactions> {
  if (!ALLOWED_CHAT_REACTIONS.includes(params.emoji as any)) {
    throw new Error('Ogiltig reaktion.');
  }
  const sb = admin();
  const { data: row, error } = await sb
    .from('team_chat_messages')
    .select('id,reactions')
    .eq('id', params.message_id)
    .maybeSingle();

  if (!error) {
    if (!row) throw new Error('Meddelandet hittades inte.');
    const next = toggleReactionMap(row.reactions, params.emoji, params.username);
    const { error: upErr } = await sb
      .from('team_chat_messages')
      .update({ reactions: next })
      .eq('id', params.message_id);
    if (upErr) throw new Error(upErr.message);
    emitChatEvent({ type: 'reaction', ts: new Date().toISOString() });
    return next;
  }

  if (!isMissingTable(error)) throw new Error(error.message);

  const key = `${CHAT_FALLBACK_PREFIX}${String(params.message_id).padStart(16, '0')}`;
  const { data: s } = await sb.from('app_settings').select('value').eq('key', key).maybeSingle();
  if (!s?.value) throw new Error('Meddelandet hittades inte.');
  const msg = JSON.parse(String(s.value));
  const next = toggleReactionMap(msg.reactions, params.emoji, params.username);
  msg.reactions = next;
  await sb.from('app_settings').upsert({ key, value: JSON.stringify(msg), updated_at: new Date().toISOString() }, { onConflict: 'key' });
  emitChatEvent({ type: 'reaction', ts: new Date().toISOString() });
  return next;
}

export async function deleteChatMessage(params: { message_id: number; username: string }): Promise<void> {
  const sb = admin();
  const { data: row, error } = await sb
    .from('team_chat_messages')
    .select('id,sender_username')
    .eq('id', params.message_id)
    .maybeSingle();

  if (!error) {
    if (!row) throw new Error('Meddelandet hittades inte.');
    if (row.sender_username !== params.username) throw new Error('Du kan bara ta bort dina egna meddelanden.');
    const { error: delErr } = await sb
      .from('team_chat_messages')
      .update({ deleted_at: new Date().toISOString(), body: 'Meddelandet har tagits bort' })
      .eq('id', params.message_id);
    if (delErr) throw new Error(delErr.message);
    emitChatEvent({ type: 'delete', ts: new Date().toISOString() });
    return;
  }

  if (!isMissingTable(error)) throw new Error(error.message);
  const key = `${CHAT_FALLBACK_PREFIX}${String(params.message_id).padStart(16, '0')}`;
  const { data: s } = await sb.from('app_settings').select('value').eq('key', key).maybeSingle();
  if (!s?.value) throw new Error('Meddelandet hittades inte.');
  const msg = JSON.parse(String(s.value));
  if (msg.sender_username !== params.username) throw new Error('Du kan bara ta bort dina egna meddelanden.');
  msg.deleted_at = new Date().toISOString();
  msg.body = 'Meddelandet har tagits bort';
  await sb.from('app_settings').upsert({ key, value: JSON.stringify(msg), updated_at: new Date().toISOString() }, { onConflict: 'key' });
  emitChatEvent({ type: 'delete', ts: new Date().toISOString() });
}

export async function updateChatReadCursor(params: {
  username: string;
  last_read_id?: number;
  typing?: boolean;
  muted?: boolean;
  status?: MemberAvailabilityStatus;
  status_text?: string;
}): Promise<void> {
  const sb = admin();
  const nowIso = new Date().toISOString();
  const { data: cur, error: readErr } = await sb
    .from('team_chat_reads')
    .select('*')
    .eq('username', params.username)
    .maybeSingle();

  const nextStatus = params.status !== undefined ? normalizeMemberStatus(params.status) : normalizeMemberStatus(cur?.status);
  const nextStatusText = params.status_text !== undefined ? String(params.status_text).trim().slice(0, 60) : String(cur?.status_text || '');

  const baseMerged = {
    username: params.username,
    last_read_id: Math.max(Number(cur?.last_read_id || 0), Number(params.last_read_id || 0)),
    last_seen_at: nowIso,
    typing_at: params.typing === true ? nowIso : params.typing === false ? null : cur?.typing_at ?? null,
    muted: params.muted === undefined ? Boolean(cur?.muted) : params.muted,
    updated_at: nowIso,
  };
  const fullMerged = {
    ...baseMerged,
    status: nextStatus,
    status_text: nextStatusText,
  };

  if (!readErr || readErr.code === 'PGRST116') {
    let { error } = await sb.from('team_chat_reads').upsert(fullMerged, { onConflict: 'username' });
    if (error && isMissingColumn(error)) {
      ({ error } = await sb.from('team_chat_reads').upsert(baseMerged, { onConflict: 'username' }));
      if (!error && (params.status !== undefined || params.status_text !== undefined)) {
        await saveStatusMeta(sb, params.username, nextStatus, nextStatusText);
      }
    } else if (!error && (params.status !== undefined || params.status_text !== undefined)) {
      await saveStatusMeta(sb, params.username, nextStatus, nextStatusText);
    }
    if (!error) {
      if (params.typing !== undefined || params.status !== undefined || params.status_text !== undefined) {
        emitChatEvent({ type: 'presence', ts: nowIso });
      }
      return;
    }
    if (!isMissingTable(error)) throw new Error(error.message);
  } else if (!isMissingTable(readErr)) {
    throw new Error(readErr.message);
  }

  const key = `${READ_FALLBACK_PREFIX}${params.username}`;
  const { data: existingSetting } = await sb.from('app_settings').select('value').eq('key', key).maybeSingle();
  const prev = existingSetting?.value ? JSON.parse(String(existingSetting.value)) : {};
  const fallbackVal = {
    username: params.username,
    last_read_id: Math.max(Number(prev.last_read_id || 0), Number(params.last_read_id || 0)),
    last_seen_at: nowIso,
    typing_at: params.typing === true ? nowIso : params.typing === false ? null : prev.typing_at ?? null,
    muted: params.muted === undefined ? Boolean(prev.muted) : params.muted,
    status: params.status !== undefined ? nextStatus : normalizeMemberStatus(prev.status),
    status_text: params.status_text !== undefined ? nextStatusText : String(prev.status_text || ''),
    updated_at: nowIso,
  };
  await sb.from('app_settings').upsert({ key, value: JSON.stringify(fallbackVal), updated_at: nowIso }, { onConflict: 'key' });
  if (params.status !== undefined || params.status_text !== undefined) {
    await saveStatusMeta(sb, params.username, fallbackVal.status, fallbackVal.status_text);
  }
  if (params.typing !== undefined || params.status !== undefined || params.status_text !== undefined) {
    emitChatEvent({ type: 'presence', ts: nowIso });
  }
}

export async function togglePinChatMessage(params: { message_id: number }): Promise<number[]> {
  const sb = admin();
  const { data: existing } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', PINNED_SETTING_KEY)
    .maybeSingle();

  let current: number[] = [];
  if (existing?.value) {
    try {
      const parsed = JSON.parse(String(existing.value));
      if (Array.isArray(parsed)) {
        current = parsed.map((n) => Number(n)).filter((n) => Number.isSafeInteger(n) && n > 0);
      }
    } catch {}
  }

  const next = current.includes(params.message_id)
    ? current.filter((id) => id !== params.message_id)
    : [...current.slice(-19), params.message_id];

  const nowIso = new Date().toISOString();
  const { error } = await sb
    .from('app_settings')
    .upsert({ key: PINNED_SETTING_KEY, value: JSON.stringify(next), updated_at: nowIso }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
  emitChatEvent({ type: 'pin', ts: nowIso });
  return next;
}
