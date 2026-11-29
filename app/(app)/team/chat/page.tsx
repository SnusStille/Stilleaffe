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

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatDayHeading(iso: string): string {
  try {
    const d = new Date(iso);
    const today = new Date().toISOString().slice(0, 10);
    const yest = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
    const key = d.toISOString().slice(0, 10);
    if (key === today) return 'Idag';
    if (key === yest) return 'Igår';
    return d.toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export default function TeamChatPage() {
  const { me, setUnreadChatCount, toast } = useApp();
  const [snap, setSnap] = useState<ChatSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [initialUnreadBoundary, setInitialUnreadBoundary] = useState<number>(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingCooldownRef = useRef<number>(0);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/chat', { credentials: 'same-origin', cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Kunde inte hämta chatt');
      setSnap(json);
      setInitialUnreadBoundary((prev) => (prev === 0 ? Number(json.lastReadId || 0) : prev));
    } catch (e: any) {
      toast(e?.message || 'Kunde inte hämta chatten', 'err');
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
    es.addEventListener('snapshot', (ev) => {
      try {
        const next: ChatSnapshot = JSON.parse((ev as MessageEvent).data);
        setSnap(next);
        const latestId = next.messages[next.messages.length - 1]?.id || 0;
        if (latestId > 0) void markRead(latestId);
      } catch {}
    });
    return () => es.close();
  }, [markRead]);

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [snap?.messages.length]);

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

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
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

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={440} />
      </div>
    );
  }

  const messages = snap?.messages || [];

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker mint">TEAM · REALTIDSCHATT</span>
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
                <div key={p.username} className={`chat-member-chip ${isOnline ? 'online' : ''}`} title={isOnline ? `${p.display_name} är aktiv` : `${p.display_name} är offline`}>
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
            <Icon name="lock" size={14} style={{ color: 'var(--mint)' }} />
            <span style={{ fontSize: 13, fontWeight: 650 }}>Endast teamet · {onlineMembers.length} aktiva</span>
          </div>
          <Badge tone="mint">Realtid aktiv</Badge>
        </div>

        <div className="chat-feed">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <Icon name="comments" size={26} style={{ color: 'var(--mint)' }} />
              <h3>Starta samtalet</h3>
              <p className="muted" style={{ fontSize: 13 }}>
                Skriv dagens pepp, fråga om ett upplägg eller fira en stark affär med hela laget.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const mine = msg.sender_username === me.username;
              const prev = idx > 0 ? messages[idx - 1] : null;
              const showDayBreak = !prev || prev.created_at.slice(0, 10) !== msg.created_at.slice(0, 10);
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

              const reactionEntries = Object.entries(msg.reactions || {}).filter(([, list]) => Array.isArray(list) && list.length > 0);

              return (
                <div key={msg.id}>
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

                  <article className={`chat-row ${mine ? 'mine' : ''} ${compact ? 'compact' : ''}`}>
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
                          <div className="chat-quote">
                            <span className="chat-quote-author">{msg.reply_preview.sender_name}</span>
                            <span className="chat-quote-body">{msg.reply_preview.body}</span>
                          </div>
                        )}
                        <div className="chat-body-text">{msg.body}</div>

                        {!msg.deleted_at && (
                          <div className="chat-hover-actions">
                            <button
                              type="button"
                              className="chat-action-btn"
                              title="Reagera"
                              onClick={() => setPickerFor(pickerFor === msg.id ? null : msg.id)}
                            >
                              <Icon name="smile" size={13} />
                            </button>
                            <button
                              type="button"
                              className="chat-action-btn"
                              title="Svara"
                              onClick={() => setReplyTo(msg)}
                            >
                              <Icon name="reply" size={13} />
                            </button>
                            {mine && (
                              <button
                                type="button"
                                className="chat-action-btn danger"
                                title="Ta bort meddelande"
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
                    </div>
                  </article>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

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
            <input
              type="text"
              className="input"
              placeholder="Skriv ett meddelande till teamet…"
              value={draft}
              maxLength={2000}
              onChange={(e) => {
                setDraft(e.target.value);
                notifyTyping();
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
              <Icon name="send" size={15} /> Skicka
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
