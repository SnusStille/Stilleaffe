'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useApp, type ChatSnapshot } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import {
  ALLOWED_CHAT_REACTIONS,
  CHAT_CHANNELS,
  getMemberStatusDef,
  MEMBER_STATUSES,
  normalizeChatChannel,
  normalizeMemberStatus,
  type ChatChannelId,
  type MemberAvailabilityStatus,
} from '@/lib/chat-constants';
import { f1, fmt, fmtMoney, monthBounds, monthOf, pct, todayISO, workdaysInMonth } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { ChatMessage, Entry, Goals } from '@/lib/types';

type ChatFilter = 'all' | 'pinned' | 'mentions' | 'highlights';

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Stockholm',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function dayIsoFromCreated(iso: string): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Europe/Stockholm',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function swedishDayTitle(dayIso: string, todayIso: string): string {
  if (dayIso === todayIso) return 'Idag';
  const [y, m, d] = todayIso.split('-').map(Number);
  const yestDate = new Date(Date.UTC(y, m - 1, d - 1));
  const yestIso = yestDate.toISOString().slice(0, 10);
  if (dayIso === yestIso) return 'Igår';
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'Europe/Stockholm',
    }).format(new Date(`${dayIso}T12:00:00Z`));
  } catch {
    return dayIso;
  }
}

function roleLabel(role: 'seller' | 'manager'): string {
  return role === 'manager' ? 'Chef' : 'Säljare';
}

function isStatusCardBody(body: string): 'status' | 'celebrate' | null {
  const trimmed = body.trim();
  if (trimmed.startsWith('📊')) return 'status';
  if (trimmed.startsWith('🎉') || trimmed.startsWith('🏆')) return 'celebrate';
  return null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderRichMessageBody(
  body: string,
  mentionNames: string[],
  myNames: string[],
) {
  const names = [...new Set([...mentionNames, 'team', 'alla', 'ai'].filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (!names.length) return body;
  const regex = new RegExp(`(@(?:${names.map(escapeRegExp).join('|')}))\\b`, 'gi');
  const parts = body.split(regex);
  return parts.map((part, idx) => {
    if (!part.startsWith('@')) return <span key={idx}>{part}</span>;
    const lower = part.slice(1).toLowerCase();
    const isMe = myNames.some((n) => n.toLowerCase() === lower) || lower === 'team' || lower === 'alla';
    return (
      <span key={idx} className={`chat-mention-pill ${isMe ? 'is-me' : ''}`}>
        {part}
      </span>
    );
  });
}

export default function TeamChatPage() {
  const {
    me,
    data,
    toast,
    setUnreadChatCount,
    chatSnapshot,
    setChatSnapshot,
    chatStreamState,
    motionMode,
    reducedMotion,
  } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;

  const [snap, setSnap] = useState<ChatSnapshot | null>(chatSnapshot);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean>(false);
  const [loadingOlder, setLoadingOlder] = useState<boolean>(false);
  const [loading, setLoading] = useState(!chatSnapshot);
  const [loadError, setLoadError] = useState('');

  const [activeChannel, setActiveChannel] = useState<ChatChannelId>('allmant');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [askingBot, setAskingBot] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingBody, setEditingBody] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [statusNoteInput, setStatusNoteInput] = useState<string>('');
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);

  const [reactOpenFor, setReactOpenFor] = useState<number | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<ChatFilter>('all');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState<boolean>(false);
  const [notifPerm, setNotifPerm] = useState<'unsupported' | NotificationPermission>('unsupported');

  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIdx, setMentionIdx] = useState<number>(0);

  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const lastReadSentRef = useRef<number>(0);
  const typingTimerRef = useRef<number>(0);
  const isAtBottomRef = useRef<boolean>(true);
  const initialUnreadBoundaryRef = useRef<number | null>(null);
  const lastDesktopNotifiedRef = useRef<number>(0);

  const today = data?.now?.slice(0, 10) || todayISO();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(window.Notification.permission);
    }
  }, []);

  const syncReadCursor = useCallback(
    async (maxId: number) => {
      if (!maxId || maxId <= lastReadSentRef.current) return;
      lastReadSentRef.current = maxId;
      try {
        await fetch('/api/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'read', last_read_id: maxId }),
        });
        setUnreadChatCount(0);
      } catch {}
    },
    [setUnreadChatCount],
  );

  // Sync live SSE snapshots pushed via AppProvider
  useEffect(() => {
    if (!chatSnapshot || !Array.isArray(chatSnapshot.messages)) return;
    setSnap(chatSnapshot);
    setHasMoreOlder((prev) => prev || Boolean(chatSnapshot.hasMore));
    setLoading(false);
    setLoadError('');
    if (initialUnreadBoundaryRef.current === null) {
      initialUnreadBoundaryRef.current = Number(chatSnapshot.lastReadId || 0);
    }
    const lastId = chatSnapshot.messages[chatSnapshot.messages.length - 1]?.id || 0;
    if (lastId > 0) void syncReadCursor(lastId);

    const myPresence = chatSnapshot.presence?.find((p) => p.username === me.username);
    const isDnd = normalizeMemberStatus(myPresence?.status) === 'dnd';

    const newest = chatSnapshot.messages[chatSnapshot.messages.length - 1];
    if (
      newest &&
      !newest.deleted_at &&
      (newest.sender_username !== me.username || Boolean(newest.bot_name)) &&
      newest.id > lastDesktopNotifiedRef.current
    ) {
      const firstRun = lastDesktopNotifiedRef.current === 0;
      lastDesktopNotifiedRef.current = newest.id;
      if (
        !firstRun &&
        !chatSnapshot.muted &&
        !isDnd &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden' &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(`${newest.sender_name} i Teamchatt`, {
            body: newest.body.slice(0, 120),
            tag: 'll-team-chat',
          });
        } catch {}
      }
    }
  }, [chatSnapshot, syncReadCursor, me.username]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/chat?limit=100', { credentials: 'same-origin', cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) {
        setLoadError(j?.error || 'Kunde inte hämta Teamchatt.');
        return;
      }
      setSnap(j);
      setChatSnapshot(j);
      setHasMoreOlder(Boolean(j?.hasMore));
      if (typeof j?.unreadCount === 'number') setUnreadChatCount(j.unreadCount);
      if (initialUnreadBoundaryRef.current === null) {
        initialUnreadBoundaryRef.current = Number(j?.lastReadId || 0);
      }
      setLoadError('');
      const lastId = j?.messages?.[j.messages.length - 1]?.id || 0;
      if (lastId > 0) void syncReadCursor(lastId);
    } catch {
      setLoadError('Kunde inte nå Teamchatt just nu.');
    } finally {
      setLoading(false);
    }
  }, [setChatSnapshot, setUnreadChatCount, syncReadCursor]);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  const pinnedSet = useMemo(() => new Set<number>(snap?.pinnedIds || []), [snap?.pinnedIds]);

  const allMessages = useMemo(() => {
    const map = new Map<number, ChatMessage>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of snap?.messages || []) map.set(m.id, m);
    return [...map.values()]
      .sort((a, b) => a.id - b.id)
      .map((m) => ({
        ...m,
        channel: normalizeChatChannel(m.channel),
        pinned: !m.deleted_at && (Boolean(m.pinned) || pinnedSet.has(m.id)),
      }));
  }, [olderMessages, snap?.messages, pinnedSet]);

  const channelCounts = useMemo(() => {
    const counts: Record<ChatChannelId, number> = {
      allmant: 0,
      salj: 0,
      mal: 0,
      taktik: 0,
      pepp: 0,
    };
    for (const m of allMessages) {
      if (!m.deleted_at) {
        counts[normalizeChatChannel(m.channel)]++;
      }
    }
    return counts;
  }, [allMessages]);

  const channelMessages = useMemo(
    () => allMessages.filter((m) => normalizeChatChannel(m.channel) === activeChannel),
    [allMessages, activeChannel],
  );

  const mentionableMembers = useMemo(() => {
    const base = (snap?.presence || []).map((p) => ({
      handle: p.display_name,
      username: p.username,
      role: roleLabel(p.role),
      online: p.online,
    }));
    base.push({ handle: 'team', username: 'team', role: 'Hela laget', online: true });
    base.push({ handle: 'AI', username: 'ai', role: 'Label Lab AI', online: true });
    return base;
  }, [snap?.presence]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionableMembers.filter(
      (m) => m.handle.toLowerCase().includes(q) || m.username.toLowerCase().includes(q),
    );
  }, [mentionQuery, mentionableMembers]);

  const myMentionNames = useMemo(
    () => [me.display_name, me.username].filter(Boolean),
    [me.display_name, me.username],
  );

  const allMentionTokens = useMemo(
    () => mentionableMembers.flatMap((m) => [m.handle, m.username]),
    [mentionableMembers],
  );

  const isMentionedIn = useCallback(
    (body: string) => {
      const lower = body.toLowerCase();
      return (
        lower.includes('@team') ||
        lower.includes('@alla') ||
        myMentionNames.some((n) => lower.includes(`@${n.toLowerCase()}`))
      );
    },
    [myMentionNames],
  );

  const pinnedMessages = useMemo(
    () => channelMessages.filter((m) => m.pinned && !m.deleted_at),
    [channelMessages],
  );

  const visibleMessages = useMemo(() => {
    let list = channelMessages;
    if (filterMode === 'pinned') {
      list = list.filter((m) => m.pinned && !m.deleted_at);
    } else if (filterMode === 'mentions') {
      list = list.filter((m) => !m.deleted_at && isMentionedIn(m.body));
    } else if (filterMode === 'highlights') {
      list = list.filter((m) => !m.deleted_at && (isStatusCardBody(m.body) !== null || Boolean(m.bot_name)));
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        m.sender_name.toLowerCase().includes(q),
    );
  }, [channelMessages, filterMode, searchQuery, isMentionedIn]);

  // Real daily goal stats per user for profile badges (e.g. "5/7") + team scoreboard
  const dailyGoalsByUser = useMemo(() => {
    const out: Record<string, { todaySales: number; dailyTarget: number; badge: string }> = {};
    if (!data) return out;
    const monthKey = monthOf(today);
    const workdays = Math.max(1, workdaysInMonth(monthKey));
    const baselineByUser: Record<string, Goals> = {};
    for (const m of data.team || []) baselineByUser[m.username] = m.goals;
    const resolved = resolveMonthGoals(data.monthlyGoals || [], monthKey, data.team || [], baselineByUser);

    const sellers = (data.team || []).filter((m) => m.role === 'seller');
    let teamTodayTotal = 0;
    let teamDailyTargetSum = 0;

    for (const s of sellers) {
      const sourceEntries =
        me.role === 'seller' && s.username === me.username && Array.isArray(data.myEntries)
          ? (data.myEntries as Entry[])
          : (s.entries as Entry[]);
      const todaySales = sourceEntries
        .filter((e) => e.entry_date === today)
        .reduce((sum, e) => sum + Number(e.sales || 0), 0);
      const personalMonth = resolved.personal[s.username]?.sales_target ?? s.goals?.monthly_sales ?? 140;
      const dailyTarget =
        s.username === me.username && data.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
          ? data.dailyFocusToday.sales_target
          : s.goals?.daily_sales && s.goals.daily_sales > 0
            ? s.goals.daily_sales
            : Math.max(1, Math.round(personalMonth / workdays));

      teamTodayTotal += todaySales;
      teamDailyTargetSum += dailyTarget;
      out[s.username] = {
        todaySales,
        dailyTarget,
        badge: `${fmt(todaySales)}/${fmt(dailyTarget)}`,
      };
    }

    const fallbackTeamTarget = teamDailyTargetSum > 0
      ? teamDailyTargetSum
      : Math.max(1, Math.round((resolved.team.sales_target || 140) / workdays));
    for (const m of data.team || []) {
      if (m.role === 'manager') {
        out[m.username] = {
          todaySales: teamTodayTotal,
          dailyTarget: fallbackTeamTarget,
          badge: `${fmt(teamTodayTotal)}/${fmt(fallbackTeamTarget)}`,
        };
      }
    }
    return out;
  }, [data, today, me.role, me.username]);

  const teamPulseSummary = useMemo(() => {
    if (!data) return null;
    const monthKey = monthOf(today);
    const bounds = monthBounds(monthKey);
    const sellers = (data.team || []).filter((m) => m.role === 'seller');
    const baselineByUser: Record<string, Goals> = {};
    for (const m of data.team || []) baselineByUser[m.username] = m.goals;
    const resolved = resolveMonthGoals(data.monthlyGoals || [], monthKey, data.team || [], baselineByUser);

    const allSellerEntries = sellers.flatMap((s) => s.entries || []) as Entry[];
    const todayRows = allSellerEntries.filter((e) => e.entry_date === today);
    const monthRows = allSellerEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);

    const teamTodaySales = todayRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    const teamTodayTb = todayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const teamMonthSales = monthRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    const workdays = Math.max(1, workdaysInMonth(monthKey));
    const sellerDailySum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_sales || 0), 0);
    const teamDailyTarget = sellerDailySum > 0 ? sellerDailySum : Math.max(1, Math.round(resolved.team.sales_target / workdays));

    const myEntries = (me.role === 'seller' ? data.myEntries || [] : allSellerEntries) as Entry[];
    const myToday = myEntries.filter((e) => e.entry_date === today);
    const myTodaySales = myToday.reduce((s, e) => s + Number(e.sales || 0), 0);
    const myTodayTb = myToday.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const myTodayCalls = myToday.reduce((s, e) => s + Number(e.calls || 0), 0);
    const myTodayHours = myToday.reduce((s, e) => s + Number(e.hours || 0), 0);
    const myTarget = dailyGoalsByUser[me.username]?.dailyTarget ?? teamDailyTarget;

    return {
      teamTodaySales,
      teamTodayTb,
      teamDailyTarget,
      teamMonthSales,
      teamMonthTarget: resolved.team.sales_target,
      teamMonthPct: pct(teamMonthSales, resolved.team.sales_target),
      myTodaySales,
      myTodayTb,
      myTodayCalls,
      myTodayHours,
      myDailyTarget: myTarget,
      myTodayPct: pct(myTodaySales, myTarget),
    };
  }, [data, today, me.role, me.username, dailyGoalsByUser]);

  const myPresence = useMemo(
    () => (snap?.presence || []).find((p) => p.username === me.username) || null,
    [snap?.presence, me.username],
  );
  const myStatus = normalizeMemberStatus(myPresence?.status);
  const myStatusDef = getMemberStatusDef(myStatus);

  useEffect(() => {
    if (myPresence?.status_text !== undefined) {
      setStatusNoteInput(myPresence.status_text || '');
    }
  }, [myPresence?.status_text]);

  async function updateMyStatus(nextStatus: MemberAvailabilityStatus, nextText?: string) {
    if (updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'status',
          status: nextStatus,
          ...(nextText !== undefined ? { status_text: nextText } : {}),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Kunde inte ändra status.');
      }
      await fetchSnapshot();
      toast(`Status uppdaterad: ${getMemberStatusDef(nextStatus).label}`);
    } catch (e: any) {
      toast(e?.message || 'Kunde inte uppdatera status.', 'err');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function loadOlderMessages() {
    if (loadingOlder || !allMessages.length) return;
    const oldestId = allMessages[0].id;
    const prevScrollHeight = listRef.current?.scrollHeight || 0;
    const prevScrollTop = listRef.current?.scrollTop || 0;
    setLoadingOlder(true);
    try {
      const res = await fetch(`/api/chat?limit=100&before_id=${oldestId}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Kunde inte hämta äldre meddelanden.');
      const incoming = Array.isArray(j?.messages) ? (j.messages as ChatMessage[]) : [];
      setHasMoreOlder(Boolean(j?.hasMore));
      if (incoming.length > 0) {
        setOlderMessages((prev) => {
          const map = new Map<number, ChatMessage>();
          for (const m of incoming) map.set(m.id, m);
          for (const m of prev) map.set(m.id, m);
          return [...map.values()].sort((a, b) => a.id - b.id);
        });
        window.requestAnimationFrame(() => {
          if (!listRef.current) return;
          const diff = listRef.current.scrollHeight - prevScrollHeight;
          listRef.current.scrollTop = prevScrollTop + diff;
        });
      }
    } catch (e: any) {
      toast(e?.message || 'Kunde inte ladda äldre meddelanden.', 'err');
    } finally {
      setLoadingOlder(false);
    }
  }

  const lastMsgId = channelMessages[channelMessages.length - 1]?.id || 0;
  useEffect(() => {
    if (isAtBottomRef.current && !searchQuery.trim() && filterMode === 'all') {
      const el = bottomRef.current;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    }
  }, [lastMsgId, activeChannel, searchQuery, filterMode]);

  useEffect(() => {
    if (reactOpenFor === null && !composerEmojiOpen) return;
    const onDocClick = () => {
      setReactOpenFor(null);
      setComposerEmojiOpen(false);
    };
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [reactOpenFor, composerEmojiOpen]);

  function onScrollFeed() {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    isAtBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom);
  }

  function jumpToBottom() {
    isAtBottomRef.current = true;
    setShowJumpToBottom(false);
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }

  function scrollToMessage(id: number) {
    if (filterMode !== 'all') setFilterMode('all');
    window.requestAnimationFrame(() => {
      const node = document.getElementById(`chat-msg-${id}`);
      if (!node) {
        toast('Meddelandet ligger längre bak — klicka "Visa äldre meddelanden".', 'info');
        return;
      }
      if (typeof node.scrollIntoView === 'function') {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightId(id);
      window.setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 1800);
    });
  }

  function emitTyping(active: boolean) {
    fetch('/api/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'typing', typing: active }),
    }).catch(() => {});
  }

  function handleTextChange(val: string) {
    setText(val);
    const cursorPos = composerRef.current?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-ZåäöÅÄÖ0-9_-]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIdx(0);
    } else {
      setMentionQuery(null);
    }

    window.clearTimeout(typingTimerRef.current);
    if (val.trim()) {
      emitTyping(true);
      typingTimerRef.current = window.setTimeout(() => emitTyping(false), 4500);
    } else {
      emitTyping(false);
    }
  }

  function insertMention(handle: string) {
    const el = composerRef.current;
    const cursorPos = el?.selectionStart ?? text.length;
    const beforeCursor = text.slice(0, cursorPos);
    const afterCursor = text.slice(cursorPos);
    const replaced = beforeCursor.replace(/(?:^|\s)@([a-zA-ZåäöÅÄÖ0-9_-]*)$/, (full) => {
      const leadingSpace = full.startsWith(' ') || full.startsWith('\n') ? full[0] : '';
      return `${leadingSpace}@${handle} `;
    });
    setText(replaced + afterCursor);
    setMentionQuery(null);
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const nextPos = replaced.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  }

  async function postQuickMessage(body: string, targetChannel?: ChatChannelId) {
    if (sending) return;
    setSending(true);
    isAtBottomRef.current = true;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          channel: targetChannel || activeChannel,
          body,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Kunde inte skicka.');
      await fetchSnapshot();
      toast('Delat till teamchatten.');
    } catch (err: any) {
      toast(err?.message || 'Kunde inte dela.', 'err');
    } finally {
      setSending(false);
    }
  }

  async function askBotInChannel(customPrompt?: string) {
    if (askingBot) return;
    setAskingBot(true);
    isAtBottomRef.current = true;
    try {
      const prompt = (customPrompt || text).trim();
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'ask_bot',
          channel: activeChannel,
          prompt,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Kunde inte hämta AI-svar.');
      if (customPrompt === undefined && text.trim()) setText('');
      await fetchSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte kontakta Label Lab AI.', 'err');
    } finally {
      setAskingBot(false);
    }
  }

  async function sendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    setMentionQuery(null);
    window.clearTimeout(typingTimerRef.current);
    isAtBottomRef.current = true;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          channel: activeChannel,
          body: clean,
          reply_to_id: replyTo?.id || null,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Kunde inte skicka.');
      setText('');
      setReplyTo(null);
      await fetchSnapshot();
      composerRef.current?.focus();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte skicka meddelandet.', 'err');
    } finally {
      setSending(false);
    }
  }

  async function saveEdit(messageId: number) {
    const clean = editingBody.trim();
    if (!clean || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'edit', message_id: messageId, body: clean }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Kunde inte spara ändringen.');
      setEditingId(null);
      setEditingBody('');
      await fetchSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte redigera meddelandet.', 'err');
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleReaction(messageId: number, emoji: string) {
    setReactOpenFor(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'react', message_id: messageId, emoji }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Reaktion misslyckades');
      }
      await fetchSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara reaktion.', 'err');
    }
  }

  async function togglePin(messageId: number, currentlyPinned: boolean) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'pin', message_id: messageId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Kunde inte fästa meddelandet.');
      }
      await fetchSnapshot();
      toast(currentlyPinned ? 'Meddelandet avfästes.' : 'Meddelandet fästes högst upp i kanalen.');
    } catch (err: any) {
      toast(err?.message || 'Kunde inte uppdatera fäst meddelande.', 'err');
    }
  }

  async function removeMessage(messageId: number) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'delete', message_id: messageId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Kunde inte ta bort');
      }
      await fetchSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte ta bort meddelandet.', 'err');
    }
  }

  async function toggleMute() {
    const nextMuted = !snap?.muted;
    try {
      await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'mute', muted: nextMuted }),
      });
      await fetchSnapshot();
      toast(nextMuted ? 'Chattnotiser är tystade.' : 'Chattnotiser är aktiverade.');
    } catch {}
  }

  async function enableDesktopNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') toast('Skrivbordsnotiser aktiverade för Teamchatt.');
    } catch {}
  }

  function shareMyStatus() {
    if (!teamPulseSummary) return;
    const p = teamPulseSummary;
    const isTeamView = me.role === 'manager';
    const label = isTeamView ? 'Teamstatus idag' : `${me.display_name} · Dagsstatus`;
    const sales = isTeamView ? p.teamTodaySales : p.myTodaySales;
    const tb = isTeamView ? p.teamTodayTb : p.myTodayTb;
    const target = isTeamView ? p.teamDailyTarget : p.myDailyTarget;
    const rateLine =
      !isTeamView && p.myTodayHours > 0
        ? ` · ${f1(p.myTodaySales / p.myTodayHours)} sälj/h`
        : !isTeamView && p.myTodayCalls > 0
          ? ` · ${fmt(p.myTodayCalls)} samtal`
          : '';
    const msg = `📊 ${label}: ${fmt(sales)}/${fmt(target)} sälj (${pct(sales, target)}%) · ${fmtMoney(tb)} TB${rateLine}`;
    void postQuickMessage(msg, activeChannel);
  }

  function shareCelebration() {
    if (!teamPulseSummary) return;
    const p = teamPulseSummary;
    const sales = me.role === 'manager' ? p.teamTodaySales : p.myTodaySales;
    const tb = me.role === 'manager' ? p.teamTodayTb : p.myTodayTb;
    const msg =
      sales > 0
        ? `🎉 Milstolpe! ${me.display_name} firar dagens resultat: ${fmt(sales)} sälj och ${fmtMoney(tb)} TB — nu kör vi vidare @team!`
        : `🎉 @team nu höjer vi tempot tillsammans — heja oss idag!`;
    void postQuickMessage(msg, activeChannel === 'allmant' ? 'allmant' : 'pepp');
  }

  const activeChannelDef = CHAT_CHANNELS.find((c) => c.id === activeChannel) || CHAT_CHANNELS[0];
  const othersTyping = (snap?.presence || []).filter((p) => p.typing && p.username !== me.username);
  const unreadBoundary = initialUnreadBoundaryRef.current ?? snap?.lastReadId ?? 0;

  const latestReaders = useMemo(() => {
    if (!snap || !channelMessages.length) return [];
    const lastId = channelMessages[channelMessages.length - 1].id;
    return snap.presence.filter((p) => p.username !== me.username && p.last_read_id >= lastId);
  }, [snap, channelMessages, me.username]);

  const onlineCount = (snap?.presence || []).filter((p) => p.online).length;
  const mentionsCount = useMemo(
    () => channelMessages.filter((m) => !m.deleted_at && isMentionedIn(m.body)).length,
    [channelMessages, isMentionedIn],
  );
  const highlightsCount = useMemo(
    () => channelMessages.filter((m) => !m.deleted_at && (isStatusCardBody(m.body) !== null || Boolean(m.bot_name))).length,
    [channelMessages],
  );
  const latestPinned = pinnedMessages[pinnedMessages.length - 1] || null;

  return (
    <div className="ll-page chat-slack-page">
      {/* Verktyg-liknande kanalväljare högst upp */}
      <nav className="ll-radar-tabs chat-channel-tabs" role="tablist" aria-label="Välj chattkanal">
        {CHAT_CHANNELS.map((ch) => {
          const isOn = activeChannel === ch.id;
          const cnt = channelCounts[ch.id] || 0;
          return (
            <button
              key={ch.id}
              type="button"
              role="tab"
              aria-selected={isOn}
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => {
                setActiveChannel(ch.id);
                setReplyTo(null);
              }}
              title={ch.description}
            >
              {isOn && !quiet && (
                <motion.span
                  layoutId="chat-channel-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <span className="chat-tab-hash" aria-hidden="true">#</span>
                <span>{ch.label}</span>
                {cnt > 0 && <span className="ll-radar-tab-badge">{cnt}</span>}
              </span>
            </button>
          );
        })}
      </nav>

      <div className={`chat-studio-grid ${sidebarOpen ? 'with-rail' : 'no-rail'}`}>
        <section className="chat-slack-shell" aria-label="Gruppchatt">
          {/* Channel Header */}
          <header className="chat-slack-header">
            <div className="chat-slack-title-wrap">
              <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="chat-channel-hash" aria-hidden="true">#</span>
                <h1 style={{ fontSize: 16.5, fontWeight: 720, margin: 0, letterSpacing: '-0.02em' }}>
                  {activeChannelDef.label}
                </h1>
                <Badge tone="aqua">{activeChannelDef.aiFeature}</Badge>
                <Badge tone={chatStreamState === 'live' ? 'mint' : 'gold'}>
                  {chatStreamState === 'live' ? 'Live' : 'Återansluter'}
                </Badge>
                <span className="muted num" style={{ fontSize: 11.5 }}>
                  {onlineCount}/{(snap?.presence || []).length || 3} online
                </span>
              </div>
              <p className="muted" style={{ margin: '2px 0 0', fontSize: 11.5 }}>
                {activeChannelDef.description}
              </p>

              {/* Presence + Status + Dagsmål-siffra bredvid varje profil */}
              <div className="chat-presence-inline">
                {(snap?.presence || []).map((p) => {
                  const st = getMemberStatusDef(p.status);
                  const goalStat = dailyGoalsByUser[p.username];
                  return (
                    <button
                      key={p.username}
                      type="button"
                      className={`chat-presence-chip ${st.id === 'dnd' ? 'is-dnd' : ''}`}
                      title={`Omnämn @${p.display_name} (${st.label}${p.status_text ? ` · ${p.status_text}` : ''})`}
                      onClick={() => {
                        setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${p.display_name} `);
                        composerRef.current?.focus();
                      }}
                    >
                      <span className={`chat-dot tone-${st.tone} ${p.online ? 'on' : ''}`} aria-hidden="true" />
                      <span>{p.display_name}</span>
                      {goalStat && (
                        <span className="chat-profile-goal num" title="Dagens sälj / dagsmål">
                          {goalStat.badge}
                        </span>
                      )}
                      {st.id !== 'available' && (
                        <span className={`chat-presence-status-tag tone-${st.tone}`}>{st.shortLabel}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className={`select chat-status-select tone-${myStatusDef.tone}`}
                value={myStatus}
                onChange={(e) => void updateMyStatus(normalizeMemberStatus(e.target.value))}
                aria-label="Min chattstatus"
                disabled={updatingStatus}
                title="Sätt din status i chatten (t.ex. Stör ej om du är upptagen)"
              >
                {MEMBER_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    Status: {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`btn btn-xs ${searchOpen ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setSearchQuery('');
                }}
                aria-label="Sök i chatten"
              >
                <Icon name="search" size={13} /> Sök
              </button>

              {notifPerm === 'default' && (
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => void enableDesktopNotifications()}
                >
                  <Icon name="bell" size={13} /> Notiser
                </button>
              )}

              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => void toggleMute()}
                title={snap?.muted ? 'Aktivera notiser' : 'Tysta notiser'}
              >
                <Icon name={snap?.muted ? 'bell-off' : 'bell'} size={13} />
                <span className="hide-mobile">{snap?.muted ? 'Tystad' : 'Ljud på'}</span>
              </button>

              <button
                type="button"
                className={`btn btn-xs ${sidebarOpen ? 'btn-primary' : 'btn-ghost'} hide-mobile`}
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label="Visa eller dölj chattpanel"
              >
                <Icon name="panel-left" size={13} /> Studio-panel
              </button>
            </div>
          </header>

          {/* Filter Pills + Search */}
          <div className="chat-filter-bar" role="tablist" aria-label="Filtrera chattflöde">
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'all'}
              className={`chat-filter-pill ${filterMode === 'all' ? 'on' : ''}`}
              onClick={() => setFilterMode('all')}
            >
              Alla ({channelMessages.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'pinned'}
              className={`chat-filter-pill ${filterMode === 'pinned' ? 'on' : ''}`}
              onClick={() => setFilterMode('pinned')}
            >
              <Icon name="pin" size={11} /> Fästa ({pinnedMessages.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'mentions'}
              className={`chat-filter-pill ${filterMode === 'mentions' ? 'on' : ''}`}
              onClick={() => setFilterMode('mentions')}
            >
              @Omnämnd ({mentionsCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'highlights'}
              className={`chat-filter-pill ${filterMode === 'highlights' ? 'on' : ''}`}
              onClick={() => setFilterMode('highlights')}
            >
              Status &amp; Fira ({highlightsCount})
            </button>
          </div>

          {searchOpen && (
            <div className="chat-slack-searchbar">
              <Icon name="search" size={14} />
              <input
                type="search"
                className="input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sök meddelanden, @omnämnanden eller avsändare…"
                aria-label="Filtrera meddelanden i chatten"
                autoFocus
              />
              {searchQuery && (
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setSearchQuery('')}>
                  Rensa
                </button>
              )}
            </div>
          )}

          {/* Latest Pinned Banner */}
          {latestPinned && filterMode === 'all' && !searchQuery && (
            <div className="chat-pinned-banner">
              <button
                type="button"
                className="chat-pinned-banner-btn"
                onClick={() => scrollToMessage(latestPinned.id)}
              >
                <Icon name="pin" size={13} />
                <span className="chat-pinned-label">Fäst</span>
                <strong>{latestPinned.sender_name}:</strong>
                <span className="chat-pinned-excerpt">{latestPinned.body}</span>
              </button>
              {pinnedMessages.length > 1 && (
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => setFilterMode('pinned')}
                >
                  +{pinnedMessages.length - 1} till
                </button>
              )}
            </div>
          )}

          {/* Message Stream */}
          <div className="chat-feed-wrap">
            <div ref={listRef} className="chat-slack-feed" onScroll={onScrollFeed}>
              {loading ? (
                <div className="stack" style={{ gap: 12, padding: 16 }}>
                  <Skeleton height={54} />
                  <Skeleton height={54} />
                  <Skeleton height={54} />
                </div>
              ) : loadError ? (
                <div className="chat-slack-empty">
                  <p className="muted" style={{ margin: 0 }}>{loadError}</p>
                </div>
              ) : (
                <>
                  {hasMoreOlder && !searchQuery.trim() && filterMode === 'all' && (
                    <div className="chat-load-older-wrap">
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={() => void loadOlderMessages()}
                        disabled={loadingOlder}
                      >
                        {loadingOlder ? 'Hämtar äldre meddelanden…' : 'Visa äldre meddelanden'}
                      </button>
                    </div>
                  )}

                  {visibleMessages.length === 0 ? (
                    <div className="chat-slack-empty">
                      <Icon name="comments" size={28} />
                      <strong>
                        {searchQuery
                          ? 'Inga meddelanden matchade sökningen'
                          : filterMode === 'pinned'
                            ? 'Inga fästa meddelanden i kanalen'
                            : filterMode === 'mentions'
                              ? 'Inga omnämnanden i kanalen'
                              : filterMode === 'highlights'
                                ? 'Inga AI-inlägg, statuskort eller firanden här än'
                                : activeChannel === 'salj'
                                  ? 'Redo för live sälj-feed i #sälj!'
                                  : `Inga meddelanden i ${activeChannelDef.hash} ännu`}
                      </strong>
                      <span className="muted" style={{ fontSize: 13, maxWidth: 360 }}>
                        {activeChannel === 'salj'
                          ? 'Varje gång ett nytt sälj registreras postar Sälj-AI en automatisk live-uppdatering här!'
                          : activeChannel === 'taktik'
                            ? 'Diskutera invändningar och pitch — eller klicka "Fråga Label Lab AI" nedan.'
                            : activeChannel === 'mal'
                              ? 'Mål-AI firar här när dagsmål nås. Du kan också dela status eller skriva mål.'
                              : filterMode !== 'all'
                                ? 'Växla tillbaka till Alla för att se hela konversationen.'
                                : 'Säg hej till teamet eller klicka på "Dela status" nedan.'}
                      </span>
                    </div>
                  ) : (
                    visibleMessages.map((m, idx) => {
                      const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                      const curDay = dayIsoFromCreated(m.created_at);
                      const prevDay = prev ? dayIsoFromCreated(prev.created_at) : null;
                      const showDayDivider = curDay !== prevDay;
                      const showUnreadDivider =
                        !searchQuery &&
                        filterMode === 'all' &&
                        unreadBoundary > 0 &&
                        m.id > unreadBoundary &&
                        m.sender_username !== me.username &&
                        (!prev || prev.id <= unreadBoundary);

                      const isBot = Boolean(m.bot_name);
                      const isMine = !isBot && m.sender_username === me.username;
                      const isEditingThis = editingId === m.id;
                      const cardKind = !m.deleted_at ? isStatusCardBody(m.body) : null;
                      const mentionedMe = !m.deleted_at && isMentionedIn(m.body);
                      const authorGoal = !isBot ? dailyGoalsByUser[m.sender_username] : undefined;
                      const canGroup =
                        !showDayDivider &&
                        !showUnreadDivider &&
                        !m.reply_preview &&
                        !m.pinned &&
                        cardKind === null &&
                        prev !== null &&
                        prev.sender_username === m.sender_username &&
                        Boolean(prev.bot_name) === isBot &&
                        Math.abs(Date.parse(m.created_at) - Date.parse(prev.created_at)) < 5 * 60_000;

                      const reactionEntries = Object.entries(m.reactions || {}).filter(
                        ([, users]) => Array.isArray(users) && users.length > 0,
                      );

                      return (
                        <div key={m.id}>
                          {showDayDivider && (
                            <div className="chat-day-divider">
                              <span>{swedishDayTitle(curDay, today)}</span>
                            </div>
                          )}

                          {showUnreadDivider && (
                            <div className="chat-unread-divider">
                              <span>Nya meddelanden</span>
                            </div>
                          )}

                          <article
                            id={`chat-msg-${m.id}`}
                            className={`chat-slack-row ${isBot ? 'is-bot' : ''} ${canGroup ? 'is-grouped' : ''} ${highlightId === m.id ? 'is-highlighted' : ''} ${mentionedMe ? 'is-mentioned' : ''} ${m.pinned ? 'is-pinned' : ''}`}
                          >
                            <div className="chat-slack-gutter">
                              {canGroup ? (
                                <span className="chat-gutter-time">{formatTime(m.created_at)}</span>
                              ) : isBot ? (
                                <div className="chat-bot-avatar" aria-hidden="true">
                                  <Icon name="sparkles" size={14} />
                                </div>
                              ) : (
                                <Avatar name={m.sender_name} role={m.sender_role} size="sm" />
                              )}
                            </div>

                            <div className="chat-slack-content">
                              {!canGroup && (
                                <div className="chat-slack-meta">
                                  <strong className="chat-slack-author">{m.sender_name}</strong>
                                  {isBot ? (
                                    <span className="chat-slack-role is-bot">AI</span>
                                  ) : (
                                    <>
                                      <span className={`chat-slack-role ${m.sender_role === 'manager' ? 'is-manager' : ''}`}>
                                        {roleLabel(m.sender_role)}
                                      </span>
                                      {authorGoal && (
                                        <span className="chat-profile-goal num" title="Dagens sälj / dagsmål">
                                          {authorGoal.badge}
                                        </span>
                                      )}
                                    </>
                                  )}
                                  <time className="chat-slack-time" dateTime={m.created_at}>
                                    {formatTime(m.created_at)}
                                  </time>
                                  {m.pinned && (
                                    <span className="chat-pin-badge">
                                      <Icon name="pin" size={10} /> Fäst
                                    </span>
                                  )}
                                </div>
                              )}

                              {m.reply_preview && (
                                <button
                                  type="button"
                                  className="chat-slack-reply-quote"
                                  onClick={() => scrollToMessage(m.reply_preview!.id)}
                                >
                                  <strong>{m.reply_preview.sender_name}</strong>
                                  <span>{m.reply_preview.body}</span>
                                </button>
                              )}

                              {isEditingThis ? (
                                <div className="chat-edit-box">
                                  <textarea
                                    className="input chat-edit-input"
                                    rows={2}
                                    value={editingBody}
                                    onChange={(e) => setEditingBody(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        void saveEdit(m.id);
                                      } else if (e.key === 'Escape') {
                                        setEditingId(null);
                                      }
                                    }}
                                    autoFocus
                                  />
                                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-primary"
                                      disabled={savingEdit || !editingBody.trim()}
                                      onClick={() => void saveEdit(m.id)}
                                    >
                                      {savingEdit ? 'Sparar…' : 'Spara'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost"
                                      onClick={() => setEditingId(null)}
                                    >
                                      Avbryt
                                    </button>
                                  </div>
                                </div>
                              ) : cardKind ? (
                                <div className={`chat-kpi-card is-${cardKind} ${isBot ? 'is-bot-card' : ''}`}>
                                  <div className="chat-kpi-card-body">
                                    {renderRichMessageBody(m.body, allMentionTokens, myMentionNames)}
                                  </div>
                                  {m.edited_at && <span className="chat-edited-tag"> (redigerad)</span>}
                                </div>
                              ) : (
                                <div className={`chat-slack-body ${m.deleted_at ? 'is-deleted' : ''} ${isBot ? 'is-bot-body' : ''}`}>
                                  {m.deleted_at
                                    ? m.body
                                    : renderRichMessageBody(m.body, allMentionTokens, myMentionNames)}
                                  {m.edited_at && !m.deleted_at && (
                                    <span className="chat-edited-tag"> (redigerad)</span>
                                  )}
                                </div>
                              )}

                              {reactionEntries.length > 0 && !m.deleted_at && (
                                <div className="chat-slack-reactions">
                                  {reactionEntries.map(([emoji, users]) => {
                                    const reactedByMe = users.includes(me.username);
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        className={`chat-react-chip ${reactedByMe ? 'on' : ''}`}
                                        onClick={() => void toggleReaction(m.id, emoji)}
                                        title={users.join(', ')}
                                      >
                                        <span>{emoji}</span>
                                        <b>{users.length}</b>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {!m.deleted_at && !isEditingThis && (
                              <div className="chat-hover-bar" onClick={(e) => e.stopPropagation()}>
                                {['🔥', '🎯', '👍'].map((quick) => (
                                  <button
                                    key={quick}
                                    type="button"
                                    className="chat-hover-btn"
                                    title={`Reagera ${quick}`}
                                    onClick={() => void toggleReaction(m.id, quick)}
                                  >
                                    {quick}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  className="chat-hover-btn"
                                  title="Fler emojis"
                                  onClick={() => setReactOpenFor(reactOpenFor === m.id ? null : m.id)}
                                >
                                  😊
                                </button>
                                <button
                                  type="button"
                                  className="chat-hover-btn"
                                  title="Svara"
                                  onClick={() => {
                                    setReplyTo(m);
                                    composerRef.current?.focus();
                                  }}
                                >
                                  <Icon name="reply" size={13} />
                                </button>
                                <button
                                  type="button"
                                  className={`chat-hover-btn ${m.pinned ? 'is-active' : ''}`}
                                  title={m.pinned ? 'Avfäst meddelande' : 'Fäst i kanalen'}
                                  onClick={() => void togglePin(m.id, Boolean(m.pinned))}
                                >
                                  <Icon name="pin" size={13} />
                                </button>
                                {isMine && (
                                  <>
                                    <button
                                      type="button"
                                      className="chat-hover-btn"
                                      title="Redigera"
                                      onClick={() => {
                                        setEditingId(m.id);
                                        setEditingBody(m.body);
                                      }}
                                    >
                                      <Icon name="edit" size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="chat-hover-btn danger"
                                      title="Ta bort"
                                      onClick={() => void removeMessage(m.id)}
                                    >
                                      <Icon name="trash" size={13} />
                                    </button>
                                  </>
                                )}

                                {reactOpenFor === m.id && (
                                  <div className="chat-react-popover">
                                    {ALLOWED_CHAT_REACTIONS.map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        className="chat-react-pick"
                                        onClick={() => void toggleReaction(m.id, emoji)}
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </article>
                        </div>
                      );
                    })
                  )}

                  {latestReaders.length > 0 && (
                    <div className="chat-read-receipts">
                      Läst av {latestReaders.map((r) => r.display_name).join(', ')}
                    </div>
                  )}
                  <div ref={bottomRef} />
                </>
              )}
            </div>

            {showJumpToBottom && (
              <button
                type="button"
                className="chat-jump-latest-btn"
                onClick={jumpToBottom}
              >
                <Icon name="chevron-down" size={13} /> Hoppa till senaste
              </button>
            )}
          </div>

          {/* Typing + Reply + Smart Studio Composer */}
          <footer className="chat-slack-footer">
            {othersTyping.length > 0 && (
              <div className="chat-typing-bar">
                <span className="chat-typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>{othersTyping.map((p) => p.display_name).join(', ')} skriver…</span>
              </div>
            )}

            {replyTo && (
              <div className="chat-reply-banner">
                <div>
                  <span className="muted">Svarar till </span>
                  <strong>{replyTo.sender_name}:</strong>{' '}
                  <span className="muted">{replyTo.body.slice(0, 72)}</span>
                </div>
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setReplyTo(null)}>
                  ✕
                </button>
              </div>
            )}

            <form className="chat-slack-composer" onSubmit={sendMessage}>
              {mentionQuery !== null && mentionCandidates.length > 0 && (
                <div className="chat-mention-menu" role="listbox" aria-label="Omnämn medlem">
                  {mentionCandidates.map((cand, idx) => (
                    <button
                      key={cand.username}
                      type="button"
                      className={`chat-mention-opt ${idx === mentionIdx ? 'on' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertMention(cand.handle);
                      }}
                    >
                      <span className={`chat-dot ${cand.online ? 'on' : ''}`} aria-hidden="true" />
                      <strong>@{cand.handle}</strong>
                      <span className="muted" style={{ fontSize: 11.5 }}>{cand.role}</span>
                    </button>
                  ))}
                </div>
              )}

              <textarea
                ref={composerRef}
                className="chat-textarea"
                rows={2}
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (mentionQuery !== null && mentionCandidates.length > 0) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setMentionIdx((i) => (i + 1) % mentionCandidates.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setMentionIdx((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
                      return;
                    }
                    if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault();
                      insertMention(mentionCandidates[mentionIdx]?.handle || mentionCandidates[0].handle);
                      return;
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setMentionQuery(null);
                      return;
                    }
                  }
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={`Skriv till ${activeChannelDef.hash}… Tips: skriv @AI för direkt AI-svar eller @ för att omnämna`}
                maxLength={2000}
                aria-label="Skriv meddelande i gruppchatten"
              />
              <div className="chat-composer-bar">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => setComposerEmojiOpen((v) => !v)}
                    title="Infoga reaktion/emoji"
                  >
                    😊 Emoji
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => handleTextChange(`${text}${text && !text.endsWith(' ') ? ' ' : ''}@`)}
                    title="Omnämn kollega"
                  >
                    @ Omnämn
                  </button>
                  {teamPulseSummary && (
                    <>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={shareMyStatus}
                        disabled={sending}
                        title="Dela dagens siffror direkt i chatten"
                      >
                        📊 Dela status
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={shareCelebration}
                        disabled={sending}
                        title="Fira en milstolpe med teamet"
                      >
                        🎉 Fira
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost chat-ai-trigger-btn"
                    onClick={() => void askBotInChannel()}
                    disabled={askingBot}
                    title="Få snabb datadriven analys eller taktikråd från Label Lab AI i kanalen"
                  >
                    <Icon name="sparkles" size={12} /> {askingBot ? 'AI tänker…' : 'Fråga AI'}
                  </button>

                  {composerEmojiOpen && (
                    <div className="chat-react-popover is-composer">
                      {ALLOWED_CHAT_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="chat-react-pick"
                          onClick={() => {
                            setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${emoji} `);
                            setComposerEmojiOpen(false);
                            composerRef.current?.focus();
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button type="submit" className="btn btn-sm btn-primary" disabled={sending || !text.trim()}>
                  {sending ? 'Skickar…' : 'Skicka'} <Icon name="arrow-right" size={13} />
                </button>
              </div>
            </form>
          </footer>
        </section>

        {/* Right Studio Collaboration Rail */}
        {sidebarOpen && (
          <aside className="chat-studio-rail" aria-label="Teamchatt Studio-panel">
            {/* Min Status & Stör ej */}
            <div className="chat-rail-card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="ll-kicker aqua" style={{ margin: 0 }}>MIN STATUS</span>
                <span className={`chat-status-pill tone-${myStatusDef.tone}`}>
                  <span className={`chat-dot tone-${myStatusDef.tone} on`} aria-hidden="true" />
                  {myStatusDef.label}
                </span>
              </div>
              <div className="chat-status-grid" role="group" aria-label="Välj chattstatus">
                {MEMBER_STATUSES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`chat-status-chip ${myStatus === st.id ? 'on' : ''} tone-${st.tone}`}
                    onClick={() => void updateMyStatus(st.id)}
                    disabled={updatingStatus}
                  >
                    <span className={`chat-dot tone-${st.tone} on`} aria-hidden="true" />
                    {st.shortLabel}
                  </button>
                ))}
              </div>
              <form
                className="row"
                style={{ gap: 6, marginTop: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void updateMyStatus(myStatus, statusNoteInput);
                }}
              >
                <input
                  type="text"
                  className="input"
                  style={{ height: 30, fontSize: 12 }}
                  value={statusNoteInput}
                  onChange={(e) => setStatusNoteInput(e.target.value)}
                  maxLength={60}
                  placeholder="Kort statustext (t.ex. I samtal till 15:00)"
                  aria-label="Kort statustext"
                />
                <button type="submit" className="btn btn-xs btn-ghost" disabled={updatingStatus} aria-label="Uppdatera statustext">
                  Uppdatera
                </button>
              </form>
            </div>

            {/* Team Live Scoreboard */}
            {teamPulseSummary && (
              <div className="chat-rail-card">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <span className="ll-kicker aqua" style={{ margin: 0 }}>LAGETS DAGSPULS</span>
                  <Badge tone="aqua">{teamPulseSummary.teamMonthPct}% mån</Badge>
                </div>
                <div className="row-between num" style={{ fontSize: 13, marginBottom: 6 }}>
                  <span>
                    Idag: <b>{fmt(teamPulseSummary.teamTodaySales)}</b> / {fmt(teamPulseSummary.teamDailyTarget)} sälj
                  </span>
                  <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>
                    {fmtMoney(teamPulseSummary.teamTodayTb)}
                  </span>
                </div>
                <Progress value={pct(teamPulseSummary.teamTodaySales, teamPulseSummary.teamDailyTarget)} tone="aqua" />
                <div className="row-between" style={{ marginTop: 10 }}>
                  <Link href="/team" className="btn btn-xs btn-ghost">
                    Teamöversikt <Icon name="arrow-right" size={11} />
                  </Link>
                  <Link href="/tools?tool=ops" className="btn btn-xs btn-ghost">
                    Standup-verktyg
                  </Link>
                </div>
              </div>
            )}

            {/* Members & Presence + Dagsmål bredvid varje profil */}
            <div className="chat-rail-card">
              <div className="row-between" style={{ marginBottom: 10 }}>
                <span className="ll-kicker ice" style={{ margin: 0 }}>MEDLEMMAR ({(snap?.presence || []).length})</span>
                <span className="muted num" style={{ fontSize: 11 }}>{onlineCount} online</span>
              </div>
              <div className="stack" style={{ gap: 7 }}>
                {(snap?.presence || []).map((p) => {
                  const st = getMemberStatusDef(p.status);
                  const goalStat = dailyGoalsByUser[p.username];
                  return (
                    <button
                      key={p.username}
                      type="button"
                      className="chat-rail-member"
                      onClick={() => {
                        setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${p.display_name} `);
                        composerRef.current?.focus();
                      }}
                      title={`Skicka till @${p.display_name} (${st.label})`}
                    >
                      <div className="row" style={{ gap: 8, minWidth: 0, flex: 1 }}>
                        <Avatar name={p.display_name} role={p.role} size="sm" />
                        <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                            <strong style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {p.display_name}
                            </strong>
                            {goalStat && (
                              <span className="chat-profile-goal num" title="Dagens sälj / dagsmål">
                                {goalStat.badge}
                              </span>
                            )}
                          </div>
                          <span className="muted" style={{ fontSize: 11, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {p.typing
                              ? 'Skriver…'
                              : p.status_text
                                ? `${st.shortLabel} · ${p.status_text}`
                                : st.id !== 'available'
                                  ? st.label
                                  : p.online
                                    ? 'Aktiv nu'
                                    : roleLabel(p.role)}
                          </span>
                        </div>
                      </div>
                      <span className={`chat-dot tone-${st.tone} ${p.online ? 'on' : ''}`} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pinned Messages */}
            <div className="chat-rail-card" style={{ flex: 1, minHeight: 120 }}>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="ll-kicker gold" style={{ margin: 0 }}>FÄSTA ({pinnedMessages.length})</span>
                {pinnedMessages.length > 0 && (
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => setFilterMode('pinned')}>
                    Visa alla
                  </button>
                )}
              </div>
              {pinnedMessages.length === 0 ? (
                <p className="muted" style={{ fontSize: 12, lineHeight: 1.45, margin: 0 }}>
                  Hovra över ett viktigt meddelande och klicka på nålen för att fästa mål, beslut eller tips här.
                </p>
              ) : (
                <div className="stack" style={{ gap: 8 }}>
                  {pinnedMessages.slice(-4).reverse().map((pm) => (
                    <div key={pm.id} className="chat-rail-pin">
                      <button
                        type="button"
                        className="chat-rail-pin-btn"
                        onClick={() => scrollToMessage(pm.id)}
                      >
                        <div className="row-between" style={{ marginBottom: 2 }}>
                          <strong style={{ fontSize: 11.5 }}>{pm.sender_name}</strong>
                          <span className="muted num" style={{ fontSize: 10.5 }}>{formatTime(pm.created_at)}</span>
                        </div>
                        <p className="chat-rail-pin-body">{pm.body}</p>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Check-in Snippets */}
            <div className="chat-rail-card">
              <span className="ll-kicker" style={{ marginBottom: 8, display: 'block' }}>SNABBA CHECK-INS</span>
              <div className="stack" style={{ gap: 6 }}>
                {[
                  '☀️ God morgon @team — nu kör vi!',
                  '🔥 Bra flyt i luren just nu, ös på!',
                  '💡 @AI ge oss ett skarpt tips för nästa pass!',
                ].map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    className="chat-quick-snippet"
                    onClick={() => {
                      setText(snippet);
                      composerRef.current?.focus();
                    }}
                  >
                    {snippet}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
