'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, type ChatSnapshot } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Skeleton } from '@/components/ui';
import { ALLOWED_CHAT_REACTIONS } from '@/lib/chat-constants';
import { dateLabel } from '@/lib/calc';
import type { ChatMessage } from '@/lib/types';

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

function roleLabel(role: 'seller' | 'manager'): string {
  return role === 'manager' ? 'Chef' : 'Säljare';
}

export default function TeamChatPage() {
  const {
    me,
    toast,
    setUnreadChatCount,
    chatSnapshot,
    setChatSnapshot,
    chatStreamState,
  } = useApp();

  const [snap, setSnap] = useState<ChatSnapshot | null>(chatSnapshot);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean>(false);
  const [loadingOlder, setLoadingOlder] = useState<boolean>(false);
  const [loading, setLoading] = useState(!chatSnapshot);
  const [loadError, setLoadError] = useState('');

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingBody, setEditingBody] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const [reactOpenFor, setReactOpenFor] = useState<number | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [notifPerm, setNotifPerm] = useState<'unsupported' | NotificationPermission>('unsupported');

  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const lastReadSentRef = useRef<number>(0);
  const typingTimerRef = useRef<number>(0);
  const isAtBottomRef = useRef<boolean>(true);
  const initialUnreadBoundaryRef = useRef<number | null>(null);
  const lastDesktopNotifiedRef = useRef<number>(0);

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

    // Optional browser notification when tab is hidden & unmuted
    const newest = chatSnapshot.messages[chatSnapshot.messages.length - 1];
    if (
      newest &&
      !newest.deleted_at &&
      newest.sender_username !== me.username &&
      newest.id > lastDesktopNotifiedRef.current
    ) {
      const firstRun = lastDesktopNotifiedRef.current === 0;
      lastDesktopNotifiedRef.current = newest.id;
      if (
        !firstRun &&
        !chatSnapshot.muted &&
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
      const res = await fetch('/api/chat?limit=60', { credentials: 'same-origin', cache: 'no-store' });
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

  // Combine older paginated messages + live snapshot cleanly without duplicates
  const allMessages = useMemo(() => {
    const map = new Map<number, ChatMessage>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of snap?.messages || []) map.set(m.id, m);
    return [...map.values()].sort((a, b) => a.id - b.id);
  }, [olderMessages, snap?.messages]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMessages;
    return allMessages.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        m.sender_name.toLowerCase().includes(q),
    );
  }, [allMessages, searchQuery]);

  async function loadOlderMessages() {
    if (loadingOlder || !allMessages.length) return;
    const oldestId = allMessages[0].id;
    const prevScrollHeight = listRef.current?.scrollHeight || 0;
    const prevScrollTop = listRef.current?.scrollTop || 0;
    setLoadingOlder(true);
    try {
      const res = await fetch(`/api/chat?limit=60&before_id=${oldestId}`, {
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

  // Auto-scroll only when near bottom
  const lastMsgId = allMessages[allMessages.length - 1]?.id || 0;
  useEffect(() => {
    if (isAtBottomRef.current && !searchQuery.trim()) {
      const el = bottomRef.current;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    }
  }, [lastMsgId, searchQuery]);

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
    isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function scrollToMessage(id: number) {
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
    window.clearTimeout(typingTimerRef.current);
    if (val.trim()) {
      emitTyping(true);
      typingTimerRef.current = window.setTimeout(() => emitTyping(false), 4500);
    } else {
      emitTyping(false);
    }
  }

  async function sendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    window.clearTimeout(typingTimerRef.current);
    isAtBottomRef.current = true;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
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

  const othersTyping = (snap?.presence || []).filter((p) => p.typing && p.username !== me.username);
  const unreadBoundary = initialUnreadBoundaryRef.current ?? snap?.lastReadId ?? 0;

  const latestReaders = useMemo(() => {
    if (!snap || !allMessages.length) return [];
    const lastId = allMessages[allMessages.length - 1].id;
    return snap.presence.filter((p) => p.username !== me.username && p.last_read_id >= lastId);
  }, [snap, allMessages, me.username]);

  const onlineCount = (snap?.presence || []).filter((p) => p.online).length;

  return (
    <div className="ll-page chat-slack-page">
      <section className="chat-slack-shell" aria-label="Gruppchatt">
        {/* Channel header */}
        <header className="chat-slack-header">
          <div className="chat-slack-title-wrap">
            <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="chat-channel-hash" aria-hidden="true">#</span>
              <h1 style={{ fontSize: 16.5, fontWeight: 700, margin: 0, letterSpacing: '-0.02em' }}>
                team-allmänt
              </h1>
              <Badge tone={chatStreamState === 'live' ? 'mint' : 'gold'}>
                {chatStreamState === 'live' ? 'Live' : 'Återansluter'}
              </Badge>
            </div>
            <div className="chat-presence-inline">
              <span className="muted" style={{ fontSize: 12 }}>
                {onlineCount} online ·
              </span>
              {(snap?.presence || []).map((p) => (
                <span key={p.username} className="chat-presence-chip" title={`${p.display_name} (${roleLabel(p.role)})`}>
                  <span className={`chat-dot ${p.online ? 'on' : ''}`} aria-hidden="true" />
                  <span>{p.display_name}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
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
              <span>{snap?.muted ? 'Tystad' : 'Ljud på'}</span>
            </button>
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
              placeholder="Sök meddelanden eller avsändare…"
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

        {/* Message stream */}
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
              {hasMoreOlder && !searchQuery.trim() && (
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
                  <Icon name="comments" size={26} />
                  <strong>
                    {searchQuery ? 'Inga meddelanden matchade sökningen' : 'Inga meddelanden i #team-allmänt ännu'}
                  </strong>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {searchQuery ? 'Prova ett annat sökord.' : 'Säg hej till teamet eller dela en snabb status.'}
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
                    unreadBoundary > 0 &&
                    m.id > unreadBoundary &&
                    m.sender_username !== me.username &&
                    (!prev || prev.id <= unreadBoundary);

                  const isMine = m.sender_username === me.username;
                  const isEditingThis = editingId === m.id;
                  const canGroup =
                    !showDayDivider &&
                    !showUnreadDivider &&
                    !m.reply_preview &&
                    prev !== null &&
                    prev.sender_username === m.sender_username &&
                    Math.abs(Date.parse(m.created_at) - Date.parse(prev.created_at)) < 5 * 60_000;

                  const reactionEntries = Object.entries(m.reactions || {}).filter(
                    ([, users]) => Array.isArray(users) && users.length > 0,
                  );

                  return (
                    <div key={m.id}>
                      {showDayDivider && (
                        <div className="chat-day-divider">
                          <span>{dateLabel(curDay)}</span>
                        </div>
                      )}

                      {showUnreadDivider && (
                        <div className="chat-unread-divider">
                          <span>Nya meddelanden</span>
                        </div>
                      )}

                      <article
                        id={`chat-msg-${m.id}`}
                        className={`chat-slack-row ${canGroup ? 'is-grouped' : ''} ${highlightId === m.id ? 'is-highlighted' : ''}`}
                      >
                        <div className="chat-slack-gutter">
                          {canGroup ? (
                            <span className="chat-gutter-time">{formatTime(m.created_at)}</span>
                          ) : (
                            <Avatar name={m.sender_name} role={m.sender_role} size="sm" />
                          )}
                        </div>

                        <div className="chat-slack-content">
                          {!canGroup && (
                            <div className="chat-slack-meta">
                              <strong className="chat-slack-author">{m.sender_name}</strong>
                              <span className="chat-slack-role">{roleLabel(m.sender_role)}</span>
                              <time className="chat-slack-time" dateTime={m.created_at}>
                                {formatTime(m.created_at)}
                              </time>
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
                          ) : (
                            <div className={`chat-slack-body ${m.deleted_at ? 'is-deleted' : ''}`}>
                              {m.body}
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
                            <button
                              type="button"
                              className="chat-hover-btn"
                              title="Reagera"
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

        {/* Typing + Reply + Composer */}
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
            <textarea
              ref={composerRef}
              className="chat-textarea"
              rows={2}
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Skriv ett meddelande till #team-allmänt…"
              maxLength={2000}
              aria-label="Skriv meddelande i gruppchatten"
            />
            <div className="chat-composer-bar">
              <div className="row" style={{ gap: 6, position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => setComposerEmojiOpen((v) => !v)}
                  title="Infoga reaktion/emoji"
                >
                  😊 Emoji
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
                <span className="muted" style={{ fontSize: 11.5 }}>
                  Enter skickar · Shift+Enter ny rad
                </span>
              </div>

              <button type="submit" className="btn btn-sm btn-primary" disabled={sending || !text.trim()}>
                {sending ? 'Skickar…' : 'Skicka'} <Icon name="arrow-right" size={13} />
              </button>
            </div>
          </form>
        </footer>
      </section>
    </div>
  );
}
