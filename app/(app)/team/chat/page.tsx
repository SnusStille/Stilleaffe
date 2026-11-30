'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Skeleton } from '@/components/ui';
import { ALLOWED_CHAT_REACTIONS } from '@/lib/chat-constants';
import type { ChatMemberPresence, ChatMessage } from '@/lib/types';

type ChatSnapshot = {
  messages: ChatMessage[];
  presence: ChatMemberPresence[];
  unreadCount: number;
  lastReadId: number;
  muted: boolean;
};

const STOCKHOLM = 'Europe/Stockholm';

const STARTER_MESSAGES = [
  'God morgon laget! Hur ser planen ut för dagens pass?',
  'Bra kämpat idag — kör vi en sista push sista timmen?',
  'Någon som vill bolla en öppning eller invändning?',
];

function stockholmDateKey(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: STOCKHOLM,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('sv-SE', {
      timeZone: STOCKHOLM,
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDayHeading(iso: string): string {
  try {
    const key = stockholmDateKey(iso);
    const today = stockholmDateKey(new Date().toISOString());
    const yest = stockholmDateKey(new Date(Date.now() - 86_400_000).toISOString());
    if (key === today) return 'Idag';
    if (key === yest) return 'Igår';
    return new Date(iso).toLocaleDateString('sv-SE', {
      timeZone: STOCKHOLM,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export default function TeamChatPage() {
  const { me, setUnreadChatCount, toast } = useApp();
  const [snap, setSnap] = useState<ChatSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [streamState, setStreamState] = useState<'live' | 'reconnecting'>('live');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [initialUnreadBoundary, setInitialUnreadBoundary] = useState<number>(0);
  const [nearBottom, setNearBottom] = useState(true);
  const [unseenIncoming, setUnseenIncoming] = useState(0);

  const feedRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const typingCooldownRef = useRef<number>(0);
  const prevMsgCountRef = useRef<number>(0);
  const nearBottomRef = useRef<boolean>(true);
  const forceScrollRef = useRef<boolean>(true);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    setNearBottom(true);
    nearBottomRef.current = true;
    setUnseenIncoming(0);
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/chat', { credentials: 'same-origin', cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Kunde inte hämta chatt');
      setLoadError(null);
      setSnap(json);
      setInitialUnreadBoundary((prev) => (prev === 0 ? Number(json.lastReadId || 0) : prev));
    } catch (e: any) {
      const msg = e?.message || 'Kunde inte hämta chatten';
      setLoadError(msg);
      toast(msg, 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const markRead = useCallback(
    async (latestId: number) => {
      if (!latestId) return;
      setUnreadChatCount(0);
      try {
        await fetch('/api/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'read', last_read_id: latestId }),
        });
      } catch {}
    },
    [setUnreadChatCount],
  );

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  // Real-time SSE stream for instant messages, reactions & online/typing presence
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/chat/stream');
    es.onopen = () => setStreamState('live');
    es.onerror = () => setStreamState('reconnecting');
    es.addEventListener('snapshot', (ev) => {
      try {
        setStreamState('live');
        setLoadError(null);
        const next: ChatSnapshot = JSON.parse((ev as MessageEvent).data);
        setSnap(next);
        const latestId = next.messages[next.messages.length - 1]?.id || 0;
        if (latestId > 0) void markRead(latestId);
      } catch {}
    });
    return () => es.close();
  }, [markRead]);

  // Fallback poll only while SSE is reconnecting
  useEffect(() => {
    if (streamState !== 'reconnecting') return;
    const t = window.setInterval(() => {
      void loadSnapshot();
    }, 10_000);
    return () => window.clearInterval(t);
  }, [streamState, loadSnapshot]);

  // Heartbeat presence while user keeps chat open
  useEffect(() => {
    const ping = () => {
      const latestId = snap?.messages[snap.messages.length - 1]?.id || 0;
      void fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'read', last_read_id: latestId }),
      });
    };
    const timer = window.setInterval(ping, 30_000);
    return () => window.clearInterval(timer);
  }, [snap?.messages]);

  useEffect(() => {
    const latestId = snap?.messages[snap.messages.length - 1]?.id || 0;
    if (latestId > 0) void markRead(latestId);
  }, [snap?.messages, markRead]);

  // Smart scroll: auto-scroll on initial load, when user sends, or when already near bottom
  useEffect(() => {
    const count = snap?.messages.length || 0;
    const added = count - prevMsgCountRef.current;
    prevMsgCountRef.current = count;
    if (count === 0) return;

    if (forceScrollRef.current || nearBottomRef.current) {
      const behavior: ScrollBehavior = forceScrollRef.current ? 'auto' : 'smooth';
      forceScrollRef.current = false;
      window.requestAnimationFrame(() => scrollToBottom(behavior));
    } else if (added > 0) {
      setUnseenIncoming((u) => u + added);
    }
  }, [snap?.messages.length, scrollToBottom]);

  // Auto-size textarea smoothly
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(116, Math.max(40, el.scrollHeight))}px`;
  }, [draft]);

  function handleFeedScroll() {
    const el = feedRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distance < 84;
    nearBottomRef.current = isNear;
    setNearBottom(isNear);
    if (isNear) setUnseenIncoming(0);
  }

  function jumpToMessage(targetId: number) {
    const node = document.getElementById(`chat-msg-${targetId}`);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(targetId);
    window.setTimeout(() => setHighlightId((cur) => (cur === targetId ? null : cur)), 1600);
  }

  function notifyTyping() {
    const now = Date.now();
    if (now - typingCooldownRef.current < 2400) return;
    typingCooldownRef.current = now;
    void fetch('/api/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'typing', typing: true }),
    });
  }

  async function submitDraft() {
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    forceScrollRef.current = true;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          body: clean,
          reply_to_id: replyTo?.id ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Kunde inte skicka meddelande');
      setDraft('');
      setReplyTo(null);
      await loadSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte skicka meddelande', 'err');
    } finally {
      setSending(false);
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    await submitDraft();
  }

  async function toggleReaction(messageId: number, emoji: string) {
    setPickerFor(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'react', message_id: messageId, emoji }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Kunde inte spara reaktion');
      }
      await loadSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte reagera', 'err');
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
        throw new Error(j.error || 'Kunde inte ta bort meddelande');
      }
      await loadSnapshot();
    } catch (err: any) {
      toast(err?.message || 'Fel vid borttagning', 'err');
    }
  }

  async function toggleMute() {
    if (!snap) return;
    const nextMuted = !snap.muted;
    setSnap({ ...snap, muted: nextMuted });
    try {
      await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'mute', muted: nextMuted }),
      });
      toast(nextMuted ? 'Chattnotiser pausade.' : 'Chattnotiser aktiverade.', 'info');
    } catch {}
  }

  const typingOthers = useMemo(
    () => (snap?.presence || []).filter((p) => p.typing && p.username !== me.username),
    [snap?.presence, me.username],
  );

  const onlineMembers = useMemo(
    () => (snap?.presence || []).filter((p) => p.online || p.username === me.username),
    [snap?.presence, me.username],
  );

  const messages = useMemo(() => snap?.messages || [], [snap?.messages]);

  const latestMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender_username === me.username && !messages[i].deleted_at) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages, me.username]);

  const readReceiptsForLatestMine = useMemo(() => {
    if (!latestMineId || !snap?.presence) return [];
    return snap.presence.filter((p) => p.username !== me.username && p.last_read_id >= latestMineId);
  }, [latestMineId, snap?.presence, me.username]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={440} />
      </div>
    );
  }

  if (loadError && !snap) {
    return (
      <div className="ll-page">
        <div className="card stack" style={{ gap: 12, maxWidth: 520 }}>
          <span className="ll-kicker aqua">TEAM · REALTIDSCHATT</span>
          <h3>Kunde inte ladda chatten</h3>
          <p className="muted" style={{ fontSize: 13 }}>{loadError}</p>
          <div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setLoading(true);
                void loadSnapshot();
              }}
            >
              <Icon name="refresh" size={14} /> Försök igen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">TEAM · REALTIDSCHATT</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>#team-label-lab</h1>
          <p className="ll-subtitle">
            Privat gruppchatt i realtid enbart för teamets inloggade medlemmar.
          </p>
        </div>

        <div className="ll-actions">
          <div className="chat-presence-strip" aria-label="Teammedlemmar online">
            {(snap?.presence || []).map((p) => {
              const isOnline = p.online || p.username === me.username;
              return (
                <div
                  key={p.username}
                  className={`chat-member-chip ${isOnline ? 'online' : ''}`}
                  title={isOnline ? `${p.display_name} är aktiv` : `${p.display_name} är offline`}
                >
                  <span className={`presence-dot ${isOnline ? 'on' : ''}`} />
                  <span>{p.display_name}</span>
                </div>
              );
            })}
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={toggleMute}>
            <Icon name={snap?.muted ? 'bell-off' : 'bell'} size={14} />
            {snap?.muted ? 'Notiser av' : 'Notiser på'}
          </button>
        </div>
      </header>

      <section className="card chat-shell" aria-label="Teamchatt">
        <div className="chat-channel-bar">
          <div className="row" style={{ gap: 8 }}>
            <Icon name="lock" size={14} style={{ color: 'var(--aqua)' }} />
            <span style={{ fontSize: 13, fontWeight: 650 }}>Endast teamet · {onlineMembers.length} aktiva</span>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Badge tone={streamState === 'live' ? 'mint' : 'gold'}>
              {streamState === 'live' ? 'Realtid aktiv' : 'Återansluter…'}
            </Badge>
          </div>
        </div>

        <div className="chat-feed" ref={feedRef} onScroll={handleFeedScroll}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              <Icon name="comments" size={26} style={{ color: 'var(--aqua)' }} />
              <h3>Starta samtalet</h3>
              <p className="muted" style={{ fontSize: 13 }}>
                Skriv dagens pepp, fråga om ett upplägg eller fira en stark affär med hela laget.
              </p>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                {STARTER_MESSAGES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="chip-btn"
                    onClick={() => {
                      setDraft(preset);
                      composerRef.current?.focus();
                    }}
                  >
                    + &ldquo;{preset.slice(0, 28)}…&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const mine = msg.sender_username === me.username;
              const prev = idx > 0 ? messages[idx - 1] : null;
              const msgDay = stockholmDateKey(msg.created_at);
              const prevDay = prev ? stockholmDateKey(prev.created_at) : null;
              const showDayBreak = !prev || prevDay !== msgDay;
              const showUnreadLine =
                initialUnreadBoundary > 0 &&
                msg.id > initialUnreadBoundary &&
                (!prev || prev.id <= initialUnreadBoundary) &&
                !mine;
              const compact =
                !showDayBreak &&
                !showUnreadLine &&
                prev?.sender_username === msg.sender_username &&
                Date.parse(msg.created_at) - Date.parse(prev.created_at) < 4 * 60_000;

              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, list]) => Array.isArray(list) && list.length > 0,
              );
              const showReadReceipts = mine && msg.id === latestMineId && readReceiptsForLatestMine.length > 0;

              return (
                <div key={msg.id} id={`chat-msg-${msg.id}`}>
                  {showDayBreak && (
                    <div className="chat-day-divider">
                      <span>{formatDayHeading(msg.created_at)}</span>
                    </div>
                  )}
                  {showUnreadLine && (
                    <div className="chat-unread-divider">
                      <span>Nya meddelanden</span>
                    </div>
                  )}

                  <article className={`chat-row ${mine ? 'mine' : ''} ${compact ? 'compact' : ''} ${highlightId === msg.id ? 'chat-highlight' : ''}`}>
                    {!mine && (
                      <div className="chat-row-avatar">
                        {!compact ? <Avatar name={msg.sender_name} role={msg.sender_role} size="sm" /> : <span style={{ width: 28 }} />}
                      </div>
                    )}

                    <div className="chat-bubble-col">
                      {!compact && (
                        <div className={`chat-meta ${mine ? 'mine' : ''}`}>
                          <span className="chat-author">{msg.sender_name}</span>
                          <span className="chat-role">{msg.sender_role === 'manager' ? 'Chef' : 'Säljare'}</span>
                          <span className="chat-time">{formatTime(msg.created_at)}</span>
                        </div>
                      )}

                      <div className={`chat-bubble ${mine ? 'mine' : ''} ${msg.deleted_at ? 'deleted' : ''}`}>
                        {msg.reply_preview && !msg.deleted_at && (
                          <button
                            type="button"
                            className="chat-quote chat-quote-btn"
                            onClick={() => jumpToMessage(msg.reply_preview!.id)}
                            title="Hoppa till besvarat meddelande"
                          >
                            <span className="chat-quote-author">{msg.reply_preview.sender_name}</span>
                            <span className="chat-quote-body">{msg.reply_preview.body}</span>
                          </button>
                        )}
                        <div className="chat-body-text" style={{ whiteSpace: 'pre-wrap' }}>{msg.body}</div>

                        {!msg.deleted_at && (
                          <div className="chat-hover-actions">
                            <button
                              type="button"
                              className="chat-action-btn"
                              title="Reagera"
                              aria-label="Reagera på meddelande"
                              onClick={() => setPickerFor(pickerFor === msg.id ? null : msg.id)}
                            >
                              <Icon name="smile" size={13} />
                            </button>
                            <button
                              type="button"
                              className="chat-action-btn"
                              title="Svara"
                              aria-label="Svara på meddelande"
                              onClick={() => {
                                setReplyTo(msg);
                                composerRef.current?.focus();
                              }}
                            >
                              <Icon name="reply" size={13} />
                            </button>
                            {mine && (
                              <button
                                type="button"
                                className="chat-action-btn danger"
                                title="Ta bort meddelande"
                                aria-label="Ta bort meddelande"
                                onClick={() => void removeMessage(msg.id)}
                              >
                                <Icon name="trash" size={13} />
                              </button>
                            )}
                          </div>
                        )}

                        {pickerFor === msg.id && (
                          <div className="chat-emoji-popover" role="menu">
                            {ALLOWED_CHAT_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                className="chat-emoji-opt"
                                onClick={() => void toggleReaction(msg.id, emoji)}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {reactionEntries.length > 0 && !msg.deleted_at && (
                        <div className={`chat-reactions ${mine ? 'mine' : ''}`}>
                          {reactionEntries.map(([emoji, users]) => {
                            const reacted = users.includes(me.username);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                className={`chat-reaction-pill ${reacted ? 'on' : ''}`}
                                onClick={() => void toggleReaction(msg.id, emoji)}
                                title={users.join(', ')}
                              >
                                <span>{emoji}</span>
                                <span className="num">{users.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {showReadReceipts && (
                        <div className="chat-read-receipt">
                          Läst av {readReceiptsForLatestMine.map((p) => p.display_name).join(', ')}
                        </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {!nearBottom && messages.length > 0 && (
          <div className="chat-jump-wrap">
            <button type="button" className="chat-jump-btn" onClick={() => scrollToBottom('smooth')}>
              <Icon name="arrow-down" size={13} />
              {unseenIncoming > 0 ? `${unseenIncoming} nya meddelanden` : 'Senaste meddelanden'}
            </button>
          </div>
        )}

        <div className="chat-footer">
          {typingOthers.length > 0 && (
            <div className="chat-typing-line">
              {typingOthers.map((t) => t.display_name).join(', ')} skriver just nu…
            </div>
          )}

          {replyTo && (
            <div className="chat-reply-bar">
              <div>
                <span className="kicker">Svarar till {replyTo.sender_name}</span>
                <div className="chat-reply-preview">{replyTo.body}</div>
              </div>
              <button type="button" className="modal-x" onClick={() => setReplyTo(null)} aria-label="Avbryt svar">
                <Icon name="x" size={14} />
              </button>
            </div>
          )}

          <form className="chat-composer" onSubmit={sendMessage}>
            <textarea
              ref={composerRef}
              rows={1}
              className="input chat-textarea"
              placeholder="Skriv ett meddelande till teamet… (Enter skickar, Shift+Enter ny rad)"
              value={draft}
              maxLength={2000}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (pickerFor != null) setPickerFor(null);
                  else if (replyTo) setReplyTo(null);
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitDraft();
                }
              }}
              onChange={(e) => {
                setDraft(e.target.value);
                notifyTyping();
              }}
            />
            {draft.length > 1600 && (
              <span className="hint num" style={{ alignSelf: 'center', fontSize: 11 }}>{draft.length}/2000</span>
            )}
            <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
              <Icon name="send" size={15} /> Skicka
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
