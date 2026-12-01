'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useApp, type ChatSnapshot } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import {
  CHAT_CHANNELS,
  getMemberStatusDef,
  MEMBER_STATUSES,
  normalizeChatChannel,
  normalizeMemberStatus,
  type ChatChannelId,
  type MemberAvailabilityStatus,
} from '@/lib/chat-constants';
import {
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthOf,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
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
  if (trimmed.startsWith('STATUS ·') || trimmed.startsWith('TEAMTAKT ·') || trimmed.startsWith('📊')) {
    return 'status';
  }
  if (
    trimmed.startsWith('DAGSMÅL NÅTT:') ||
    trimmed.startsWith('NYTT SÄLJ:') ||
    trimmed.startsWith('REKORD ·') ||
    trimmed.startsWith('🎉') ||
    trimmed.startsWith('🏆')
  ) {
    return 'celebrate';
  }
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
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingBody, setEditingBody] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [statusNoteInput, setStatusNoteInput] = useState<string>('');
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);

  const [statusMenuOpen, setStatusMenuOpen] = useState<boolean>(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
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
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!statusMenuOpen && !moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (statusMenuOpen && statusMenuRef.current && !statusMenuRef.current.contains(target)) {
        setStatusMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [statusMenuOpen, moreMenuOpen]);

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
      if (!m.deleted_at) counts[normalizeChatChannel(m.channel)]++;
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
    base.push({ handle: 'AI', username: 'ai', role: 'Taktikstöd', online: true });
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
      out[s.username] = {
        todaySales,
        dailyTarget,
        badge: `${fmt(todaySales)}/${fmt(dailyTarget)}`,
      };
    }

    // Teamets gemensamma dagsmål härleds från det separata 100-avtalsmålet —
    // aldrig summan av personliga dagmål (de hålls strikt isär).
    const fallbackTeamTarget = Math.max(1, Math.round((resolved.team.sales_target || 140) / workdays));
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
    const teamMonthTb = monthRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const workdays = Math.max(1, workdaysInMonth(monthKey));
    const elapsed = Math.max(1, workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today));
    const expectedPacePct = pct(elapsed, workdays);
    const projectedMonthSales = elapsed > 0 ? Math.round((teamMonthSales / elapsed) * workdays) : teamMonthSales;
    const teamDailyTarget = Math.max(1, Math.round(resolved.team.sales_target / workdays));
    // Säljtakt: skillnad mot idealtakt just nu (före / i takt / öka tempot)
    const paceDiffPct = pct(teamMonthSales, resolved.team.sales_target) - expectedPacePct;
    const paceLabel =
      paceDiffPct >= 2 ? 'Före plan' : paceDiffPct <= -2 ? 'Öka tempot' : 'I takt';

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
      teamMonthTb,
      teamMonthTarget: resolved.team.sales_target,
      teamMonthPct: pct(teamMonthSales, resolved.team.sales_target),
      expectedPacePct,
      projectedMonthSales,
      paceLabel,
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
      setStatusMenuOpen(false);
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
      if (perm === 'granted') toast('Skrivbordsnotiser aktiverade för Chatt.');
    } catch {}
  }

  function shareMyStatus() {
    if (!teamPulseSummary) return;
    const p = teamPulseSummary;
    const isTeamView = me.role === 'manager';
    const label = isTeamView ? `${me.display_name} (Chef · team)` : me.display_name;
    const sales = isTeamView ? p.teamTodaySales : p.myTodaySales;
    const tb = isTeamView ? p.teamTodayTb : p.myTodayTb;
    const target = isTeamView ? p.teamDailyTarget : p.myDailyTarget;
    const paceTag = isTeamView ? ` · Takt: ${p.paceLabel}` : '';
    const rateLine =
      !isTeamView && p.myTodayHours > 0
        ? ` · ${f1(p.myTodaySales / p.myTodayHours)} sälj/h`
        : !isTeamView && p.myTodayCalls > 0
          ? ` · ${fmt(p.myTodayCalls)} samtal`
          : '';
    const msg = `STATUS · ${label}: ${fmt(sales)}/${fmt(target)} sälj (${pct(sales, target)}%) · ${fmtMoney(tb)} TB idag${rateLine}${paceTag}`;
    void postQuickMessage(msg, activeChannel);
  }

  function shareTeamPace() {
    if (!teamPulseSummary) return;
    const p = teamPulseSummary;
    const todayPct = pct(p.teamTodaySales, p.teamDailyTarget);
    const msg = `TEAMTAKT · Idag: ${fmt(p.teamTodaySales)}/${fmt(p.teamDailyTarget)} sälj (${todayPct}%) · Månad: ${fmt(p.teamMonthSales)}/${fmt(p.teamMonthTarget)} sälj (${p.teamMonthPct}%, idealtakt ${p.expectedPacePct}%) · ${fmtMoney(p.teamMonthTb)} TB · Prognos ~${fmt(p.projectedMonthSales)} sälj · Takt: ${p.paceLabel}`;
    void postQuickMessage(msg, activeChannel);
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
      {/* Kanalväljare högst upp */}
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
        <section className="chat-slack-shell" aria-label="Chatt">
          {/* Header — ren utan knapprader, med EN Status-popover och EN Alternativ-popover */}
          <header className="chat-slack-header">
            <div className="chat-slack-title-wrap">
              <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="chat-channel-hash" aria-hidden="true">#</span>
                <h1 style={{ fontSize: 16.5, fontWeight: 720, margin: 0, letterSpacing: '-0.02em' }}>
                  {activeChannelDef.label}
                </h1>
                <Badge tone={chatStreamState === 'live' ? 'mint' : 'gold'}>
                  {chatStreamState === 'live' ? 'Live' : 'Återansluter'}
                </Badge>
                <span className="muted num" style={{ fontSize: 11.5 }}>
                  {onlineCount}/{(snap?.presence || []).length || 3} online
                </span>
                {filterMode !== 'all' && (
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => setFilterMode('all')}
                    title="Rensa filter"
                  >
                    Filter: {filterMode === 'pinned' ? 'Fästa' : filterMode === 'mentions' ? '@Omnämnd' : 'Status & Takt'} · Rensa
                  </button>
                )}
              </div>
              <p className="muted" style={{ margin: '2px 0 0', fontSize: 11.5 }}>
                {activeChannelDef.description}
              </p>

              {/* Kompakt närvarolistning */}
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

            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              {/* EN knapp: Status -> fäller ut alla statusalternativ */}
              <div ref={statusMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost chat-status-trigger"
                  onClick={() => {
                    setStatusMenuOpen((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                  aria-expanded={statusMenuOpen}
                  aria-label="Ändra min status"
                >
                  <span className={`chat-dot tone-${myStatusDef.tone} on`} aria-hidden="true" />
                  <span>Status: {myStatusDef.label}</span>
                  <Icon name="chevron-down" size={12} />
                </button>

                {statusMenuOpen && (
                  <div className="ll-popover-menu chat-status-popover" role="dialog" aria-label="Välj status">
                    <span className="ll-popover-head">Min status</span>
                    <div className="chat-status-popover-list">
                      {MEMBER_STATUSES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`ll-popover-item ${myStatus === s.id ? 'on' : ''}`}
                          onClick={() => void updateMyStatus(s.id)}
                          disabled={updatingStatus}
                        >
                          <span className={`chat-dot tone-${s.tone} on`} aria-hidden="true" />
                          <span>{s.label}</span>
                          {myStatus === s.id && <Icon name="check" size={13} />}
                        </button>
                      ))}
                    </div>
                    <form
                      className="chat-status-note-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void updateMyStatus(myStatus, statusNoteInput.trim());
                      }}
                    >
                      <input
                        type="text"
                        className="input"
                        maxLength={80}
                        value={statusNoteInput}
                        onChange={(e) => setStatusNoteInput(e.target.value)}
                        placeholder="Valfri statustext (max 80 tkn)…"
                        aria-label="Egen statustext"
                      />
                      <button type="submit" className="btn btn-xs btn-primary" disabled={updatingStatus}>
                        Spara
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* EN knapp: Alternativ / Filter / Sök */}
              <div ref={moreMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`btn btn-xs ${moreMenuOpen || searchOpen || filterMode !== 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    setMoreMenuOpen((v) => !v);
                    setStatusMenuOpen(false);
                  }}
                  aria-expanded={moreMenuOpen}
                  aria-label="Visa filter och alternativ"
                >
                  <Icon name="sliders" size={13} /> Alternativ
                </button>

                {moreMenuOpen && (
                  <div className="ll-popover-menu" role="menu">
                    <span className="ll-popover-head">Filtrera flöde</span>
                    <button
                      type="button"
                      className={`ll-popover-item ${filterMode === 'all' ? 'on' : ''}`}
                      onClick={() => { setFilterMode('all'); setMoreMenuOpen(false); }}
                    >
                      <span>Alla ({channelMessages.length})</span>
                    </button>
                    <button
                      type="button"
                      className={`ll-popover-item ${filterMode === 'pinned' ? 'on' : ''}`}
                      onClick={() => { setFilterMode('pinned'); setMoreMenuOpen(false); }}
                    >
                      <Icon name="pin" size={13} /> <span>Fästa ({pinnedMessages.length})</span>
                    </button>
                    <button
                      type="button"
                      className={`ll-popover-item ${filterMode === 'mentions' ? 'on' : ''}`}
                      onClick={() => { setFilterMode('mentions'); setMoreMenuOpen(false); }}
                    >
                      <span>@Omnämnd ({mentionsCount})</span>
                    </button>
                    <button
                      type="button"
                      className={`ll-popover-item ${filterMode === 'highlights' ? 'on' : ''}`}
                      onClick={() => { setFilterMode('highlights'); setMoreMenuOpen(false); }}
                    >
                      <span>Status &amp; Takt ({highlightsCount})</span>
                    </button>

                    <div className="ll-popover-sep" />
                    <button
                      type="button"
                      className="ll-popover-item"
                      onClick={() => {
                        setSearchOpen((v) => !v);
                        if (searchOpen) setSearchQuery('');
                        setMoreMenuOpen(false);
                      }}
                    >
                      <Icon name="search" size={13} /> <span>{searchOpen ? 'Dölj sökfält' : 'Sök i kanalen'}</span>
                    </button>
                    <button
                      type="button"
                      className="ll-popover-item"
                      onClick={() => {
                        void toggleMute();
                        setMoreMenuOpen(false);
                      }}
                    >
                      <Icon name={snap?.muted ? 'bell' : 'bell-off'} size={13} />
                      <span>{snap?.muted ? 'Aktivera notiser' : 'Tysta notiser'}</span>
                    </button>
                    {notifPerm === 'default' && (
                      <button
                        type="button"
                        className="ll-popover-item"
                        onClick={() => {
                          void enableDesktopNotifications();
                          setMoreMenuOpen(false);
                        }}
                      >
                        <Icon name="bell" size={13} /> <span>Aktivera skrivbordsnotis</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="ll-popover-item hide-mobile"
                      onClick={() => {
                        setSidebarOpen((v) => !v);
                        setMoreMenuOpen(false);
                      }}
                    >
                      <Icon name="panel-left" size={13} />
                      <span>{sidebarOpen ? 'Dölj högerpanel' : 'Visa högerpanel'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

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
                                ? 'Inga status- eller taktinlägg här än'
                                : `Inga meddelanden i ${activeChannelDef.hash} ännu`}
                      </strong>
                      <span className="muted" style={{ fontSize: 13, maxWidth: 360 }}>
                        {filterMode !== 'all'
                          ? 'Växla tillbaka till Alla för att se hela konversationen.'
                          : 'Skriv ett meddelande eller tryck på "Dela status" / "Takt" nedan.'}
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
                            <div className="chat-day-divider" role="separator">
                              <span>{swedishDayTitle(curDay, today)}</span>
                            </div>
                          )}

                          {showUnreadDivider && (
                            <div className="chat-unread-divider" role="separator">
                              <span>Nya meddelanden</span>
                            </div>
                          )}

                          <article
                            id={`chat-msg-${m.id}`}
                            className={`chat-slack-row ${canGroup ? 'grouped' : ''} ${isMine ? 'is-mine' : ''} ${isBot ? 'is-bot' : ''} ${m.pinned ? 'is-pinned' : ''} ${mentionedMe ? 'is-mentioned' : ''} ${highlightId === m.id ? 'is-highlighted' : ''} ${cardKind ? `is-card-${cardKind}` : ''}`}
                          >
                            {!canGroup ? (
                              <div className="chat-slack-avatar">
                                <Avatar
                                  name={isBot ? m.bot_name || 'AI' : m.sender_name}
                                  role={isBot ? 'manager' : m.sender_role}
                                  size="sm"
                                />
                              </div>
                            ) : (
                              <span className="chat-slack-hover-time num">{formatTime(m.created_at)}</span>
                            )}

                            <div className="chat-slack-content">
                              {!canGroup && (
                                <div className="chat-slack-author">
                                  <strong>{isBot ? m.bot_name : m.sender_name}</strong>
                                  <span className={`chat-role-tag ${isBot ? 'bot' : m.sender_role}`}>
                                    {isBot ? 'SYSTEM' : roleLabel(m.sender_role)}
                                  </span>
                                  {authorGoal && (
                                    <span className="chat-author-goal-pill num" title="Dagens sälj / dagsmål">
                                      {authorGoal.badge}
                                    </span>
                                  )}
                                  {m.pinned && (
                                    <span className="chat-pin-tag">
                                      <Icon name="pin" size={11} /> Fäst
                                    </span>
                                  )}
                                  <time className="chat-slack-time num">{formatTime(m.created_at)}</time>
                                  {m.edited_at && !m.deleted_at && (
                                    <span className="chat-edited-tag">(redigerat)</span>
                                  )}
                                </div>
                              )}

                              {m.reply_preview && !m.deleted_at && (
                                <button
                                  type="button"
                                  className="chat-slack-reply"
                                  onClick={() => m.reply_to_id && scrollToMessage(m.reply_to_id)}
                                >
                                  <Icon name="reply" size={12} />
                                  <b>{m.reply_preview.sender_name}:</b>
                                  <span>{m.reply_preview.body}</span>
                                </button>
                              )}

                              {m.deleted_at ? (
                                <p className="chat-slack-deleted">Meddelandet togs bort.</p>
                              ) : isEditingThis ? (
                                <form
                                  className="chat-edit-form"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void saveEdit(m.id);
                                  }}
                                >
                                  <textarea
                                    className="textarea chat-edit-input"
                                    rows={2}
                                    value={editingBody}
                                    onChange={(e) => setEditingBody(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape') {
                                        setEditingId(null);
                                        setEditingBody('');
                                      }
                                    }}
                                    autoFocus
                                  />
                                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                                    <button type="submit" className="btn btn-xs btn-primary" disabled={savingEdit || !editingBody.trim()}>
                                      {savingEdit ? 'Sparar…' : 'Spara ändring'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-xs btn-ghost"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditingBody('');
                                      }}
                                    >
                                      Avbryt
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <p className="chat-slack-body">
                                  {renderRichMessageBody(m.body, allMentionTokens, myMentionNames)}
                                </p>
                              )}

                              {reactionEntries.length > 0 && !m.deleted_at && (
                                <div className="chat-reaction-bar">
                                  {reactionEntries.map(([emoji, users]) => (
                                    <span key={emoji} className="chat-reaction-pill">
                                      <span>{emoji}</span>
                                      <span className="num">{users.length}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Ren hover action bar utan emojis */}
                            {!m.deleted_at && !isEditingThis && (
                              <div className="chat-hover-bar">
                                <button
                                  type="button"
                                  className="chat-hover-btn"
                                  onClick={() => {
                                    setReplyTo(m);
                                    composerRef.current?.focus();
                                  }}
                                  title="Svara på meddelandet"
                                >
                                  <Icon name="reply" size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={`chat-hover-btn ${m.pinned ? 'on' : ''}`}
                                  onClick={() => void togglePin(m.id, Boolean(m.pinned))}
                                  title={m.pinned ? 'Avfäst meddelande' : 'Fäst meddelande'}
                                >
                                  <Icon name="pin" size={14} />
                                </button>
                                {isMine && (
                                  <button
                                    type="button"
                                    className="chat-hover-btn"
                                    onClick={() => {
                                      setEditingId(m.id);
                                      setEditingBody(m.body);
                                    }}
                                    title="Redigera meddelande"
                                  >
                                    <Icon name="edit" size={14} />
                                  </button>
                                )}
                                {isMine && (
                                  <button
                                    type="button"
                                    className="chat-hover-btn danger"
                                    onClick={() => void removeMessage(m.id)}
                                    title="Ta bort meddelande"
                                  >
                                    <Icon name="trash" size={14} />
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        </div>
                      );
                    })
                  )}
                </>
              )}
              <div ref={bottomRef} />
            </div>

            {showJumpToBottom && (
              <button
                type="button"
                className="chat-jump-bottom"
                onClick={jumpToBottom}
              >
                <Icon name="arrow-down" size={14} /> Gå till senaste
              </button>
            )}
          </div>

          {/* Typing + Read status */}
          {(othersTyping.length > 0 || latestReaders.length > 0) && (
            <div className="chat-meta-bar">
              <span className="chat-typing">
                {othersTyping.length > 0 && (
                  <>
                    <span className="chat-typing-dots" aria-hidden="true">
                      <i /><i /><i />
                    </span>
                    {othersTyping.map((p) => p.display_name).join(', ')} skriver…
                  </>
                )}
              </span>
              {latestReaders.length > 0 && (
                <span className="muted" style={{ fontSize: 11 }}>
                  Sett av {latestReaders.map((r) => r.display_name).join(', ')}
                </span>
              )}
            </div>
          )}

          {/* Reply Bar */}
          {replyTo && (
            <div className="chat-reply-banner">
              <div className="row" style={{ gap: 8, minWidth: 0 }}>
                <Icon name="reply" size={13} />
                <span style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Svarar till <b>{replyTo.sender_name}</b>: {replyTo.body}
                </span>
              </div>
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => setReplyTo(null)}>
                Avbryt
              </button>
            </div>
          )}

          {/* Composer — ENBART "Dela status" och "Takt" under inmatningen, zero emoji-knappar */}
          <form className="chat-slack-composer" onSubmit={sendMessage}>
            {mentionCandidates.length > 0 && (
              <div className="chat-mention-menu" role="listbox" aria-label="Omnämn medlem">
                {mentionCandidates.map((m, i) => (
                  <button
                    key={m.username}
                    type="button"
                    className={`chat-mention-item ${i === mentionIdx ? 'on' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertMention(m.handle);
                    }}
                  >
                    <span className={`chat-dot ${m.online ? 'on' : ''}`} aria-hidden="true" />
                    <strong>@{m.handle}</strong>
                    <span className="muted" style={{ fontSize: 11 }}>{m.role}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="chat-composer-input-wrap">
              <Icon name="comments" size={15} className="chat-composer-lead-icon" aria-hidden="true" />
              <textarea
                ref={composerRef}
                className="chat-slack-textarea"
                rows={1}
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (mentionCandidates.length > 0) {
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
                      insertMention(mentionCandidates[mentionIdx].handle);
                      return;
                    }
                    if (e.key === 'Escape') {
                      setMentionQuery(null);
                      return;
                    }
                  }
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={`Skriv i ${activeChannelDef.hash}… (Enter skickar · @ för att omnämna)`}
                aria-label={`Meddelande till ${activeChannelDef.label}`}
                disabled={sending}
              />
            </div>

            <div className="chat-composer-bar">
              <div className="chat-composer-tools" role="group" aria-label="Dela snabbstatus">
                <button
                  type="button"
                  className="chat-tool-btn"
                  onClick={shareMyStatus}
                  disabled={!teamPulseSummary || sending}
                  title="Dela din aktuella dagsstatus direkt i chatten"
                >
                  <Icon name="user" size={13} aria-hidden="true" /> Dela status
                </button>
                <button
                  type="button"
                  className="chat-tool-btn"
                  onClick={shareTeamPace}
                  disabled={!teamPulseSummary || sending}
                  title="Dela teamets aktuella månadstakt och prognos i chatten"
                >
                  <Icon name="trend" size={13} aria-hidden="true" /> Takt
                </button>
              </div>

              <button
                type="submit"
                className="btn btn-sm btn-primary chat-send-btn"
                disabled={sending || !text.trim()}
              >
                <Icon name="send" size={13} aria-hidden="true" /> {sending ? 'Skickar…' : 'Skicka'}
              </button>
            </div>
          </form>
        </section>

        {/* Högerpanel — ren utan statusknapp-grid & utan emoji-checkins */}
        {sidebarOpen && (
          <aside className="chat-studio-rail" aria-label="Teamets läge och fästa meddelanden">
            {teamPulseSummary && (
              <div className="card chat-rail-card">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <span className="ll-kicker aqua">LAGETS DAGSPULS</span>
                  <Link href="/team" className="muted" style={{ fontSize: 11.5 }}>
                    Öppna Team →
                  </Link>
                </div>
                <div className="row-between" style={{ alignItems: 'baseline', marginBottom: 4 }}>
                  <strong className="num" style={{ fontSize: 18 }}>
                    {fmt(teamPulseSummary.teamTodaySales)} / {fmt(teamPulseSummary.teamDailyTarget)} sälj
                  </strong>
                  <span className="num muted" style={{ fontSize: 12 }}>
                    {fmtMoney(teamPulseSummary.teamTodayTb)} TB idag
                  </span>
                </div>
                <Progress value={pct(teamPulseSummary.teamTodaySales, teamPulseSummary.teamDailyTarget)} tone="aqua" />
                <div className="row-between num" style={{ marginTop: 8, fontSize: 11.5, color: 'var(--mu)' }}>
                  <span>Månad: {fmt(teamPulseSummary.teamMonthSales)}/{fmt(teamPulseSummary.teamMonthTarget)}</span>
                  <span>{teamPulseSummary.teamMonthPct}% (takt {teamPulseSummary.expectedPacePct}%)</span>
                </div>
              </div>
            )}

            <div className="card chat-rail-card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="ll-kicker">MEDLEMMAR</span>
                <span className="muted num" style={{ fontSize: 11 }}>{onlineCount} online</span>
              </div>
              <div className="chat-rail-members">
                {(snap?.presence || []).map((p) => {
                  const st = getMemberStatusDef(p.status);
                  const goalStat = dailyGoalsByUser[p.username];
                  return (
                    <div key={p.username} className="chat-rail-member">
                      <Avatar name={p.display_name} role={p.role} size="xs" />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                          <span className="chat-rail-name">{p.display_name}</span>
                          <span className={`chat-dot tone-${st.tone} ${p.online ? 'on' : ''}`} aria-hidden="true" />
                        </div>
                        <span className="muted" style={{ fontSize: 11, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {st.label}{p.status_text ? ` · ${p.status_text}` : ''}
                        </span>
                      </div>
                      {goalStat && (
                        <span className="chat-profile-goal num">{goalStat.badge}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card chat-rail-card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="ll-kicker">FÄSTA I KANALEN</span>
                <span className="muted num" style={{ fontSize: 11 }}>{pinnedMessages.length}</span>
              </div>
              {pinnedMessages.length === 0 ? (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  Hovra över ett viktigt meddelande och klicka på nålen för att fästa det här.
                </p>
              ) : (
                <div className="chat-rail-pins">
                  {pinnedMessages.slice(-4).reverse().map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      className="chat-rail-pin-item"
                      onClick={() => scrollToMessage(pm.id)}
                    >
                      <div className="row-between" style={{ fontSize: 11 }}>
                        <b>{pm.sender_name}</b>
                        <span className="muted num">{formatTime(pm.created_at)}</span>
                      </div>
                      <span className="chat-rail-pin-body">{pm.body}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
