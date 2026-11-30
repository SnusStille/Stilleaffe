'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useApp } from '@/components/app-provider';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon } from '@/components/icons';
import { AiCoachPrism } from '@/components/platinum-backdrop';
import { Badge, Skeleton } from '@/components/ui';
import type { AiCoachStatus } from '@/lib/types';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  model?: string;
  createdAt: string;
};

type ChatThread = {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  messages: ChatMessage[];
};

type StarterQuestion = {
  id: string;
  tag: string;
  title: string;
  prompt: string;
};

const SELLER_STARTERS: StarterQuestion[] = [
  {
    id: 'month-pace',
    tag: 'TAKT & MÅL',
    title: 'Hur ligger jag till mot månadsmålet?',
    prompt: 'Analysera hur jag ligger till mot mitt månadsmål i sälj och TB, och vad som krävs per kvarvarande arbetsdag.',
  },
  {
    id: 'today-focus',
    tag: 'DAGENS FOKUS',
    title: 'Vad bör jag fokusera på idag?',
    prompt: 'Vad bör jag prioritera idag utifrån mina senaste registreringar, mitt dagsmål och min takt?',
  },
  {
    id: 'tb-quality',
    tag: 'TB-ANALYS',
    title: 'Var kan jag höja mitt TB?',
    prompt: 'Gå igenom mitt snitt-TB, mina bästa dagar och var jag har störst potential att förbättra resultatet.',
  },
  {
    id: 'week-plan',
    tag: 'VECKOPLAN',
    title: 'Gör en enkel plan för veckan',
    prompt: 'Skapa en konkret och realistisk handlingsplan för resten av arbetsveckan baserad enbart på mina faktiska siffror.',
  },
];

const MANAGER_STARTERS: StarterQuestion[] = [
  {
    id: 'team-pace',
    tag: 'TEAMTAKT',
    title: 'Hur ligger teamet till mot månadsmålet?',
    prompt: 'Analysera teamets nuvarande takt mot månadens mål för både antal sälj och TB.',
  },
  {
    id: 'team-tb',
    tag: 'TB & KVALITET',
    title: 'Vad visar teamets snitt-TB och takt?',
    prompt: 'Gå igenom teamets snitt-TB per affär, arbetade timmar och senaste registrerade dagar utifrån verifierad data.',
  },
  {
    id: 'coach-questions',
    tag: 'COACHNING',
    title: '3 coachfrågor till nästa avstämning',
    prompt: 'Ge mig 3 konkreta och konstruktiva coachfrågor att ta upp med säljarna baserat på våra verkliga nyckeltal.',
  },
  {
    id: 'team-gaps',
    tag: 'FÖRDJUPNING',
    title: 'Var tappar vi fart just nu?',
    prompt: 'Var finns de tydligaste möjligheterna att höja veckans takt utifrån teamets aktuella siffror?',
  },
];

const STORAGE_PREFIX = 'll_ai_coach_threads_v2';

function makeId(prefix = 't') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeThread(subject: string): ChatThread {
  return {
    id: makeId('chat'),
    title: 'Ny konversation',
    subject,
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

function loadLocalThreads(username: string): ChatThread[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${username}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages)).slice(0, 15);
  } catch {
    return [];
  }
}

function saveLocalThreads(username: string, threads: ChatThread[]) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}:${username}`, JSON.stringify(threads.slice(0, 15)));
  } catch {}
}

export default function AiCoachPage() {
  const { me, data, loading, motionMode, reducedMotion, toast } = useApp();
  const isManager = me.role === 'manager';
  const prefersQuiet = reducedMotion || motionMode === 'quiet';

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data?.team]);
  const [subject, setSubject] = useState<string>(isManager ? 'team' : me.username);

  useEffect(() => {
    if (!isManager) setSubject(me.username);
  }, [isManager, me.username]);

  const [status, setStatus] = useState<AiCoachStatus | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [historyOpen, setHistoryOpen] = useState(false);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamStartTs, setStreamStartTs] = useState<number>(0);

  const abortRef = useRef<AbortController | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const historyMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai-coach', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j && typeof j.connected === 'boolean') setStatus(j);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const local = loadLocalThreads(me.username);
    if (local.length > 0) {
      setThreads(local);
      setActiveId(local[0].id);
    } else {
      const fresh = makeThread(isManager ? 'team' : me.username);
      setThreads([fresh]);
      setActiveId(fresh.id);
    }

    let cancelled = false;
    fetch('/api/ai-coach/threads', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.ok || !Array.isArray(j.threads) || j.threads.length === 0) return;
        const remote = j.threads as ChatThread[];
        setThreads(remote);
        setActiveId(remote[0].id);
        saveLocalThreads(me.username, remote);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [me.username, isManager]);

  useEffect(() => {
    if (!historyOpen) return;
    const onDown = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [historyOpen]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) || threads[0] || makeThread(subject),
    [threads, activeId, subject],
  );

  const persistRemoteThread = useCallback((thread: ChatThread) => {
    if (!thread.messages.length) return;
    fetch('/api/ai-coach/threads', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(thread),
    }).catch(() => {});
  }, []);

  const updateActiveThread = useCallback(
    (updater: (prev: ChatThread) => ChatThread, syncRemote = false) => {
      let updatedSnapshot: ChatThread | null = null;
      setThreads((prevList) => {
        const nextList = prevList.map((t) => {
          if (t.id !== activeThread.id) return t;
          const next = updater(t);
          updatedSnapshot = next;
          return next;
        });
        saveLocalThreads(me.username, nextList);
        return nextList;
      });
      if (syncRemote && updatedSnapshot) persistRemoteThread(updatedSnapshot);
    },
    [activeThread.id, me.username, persistRemoteThread],
  );

  useEffect(() => {
    const el = chatBottomRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: prefersQuiet ? 'auto' : 'smooth', block: 'end' });
    }
  }, [activeThread.messages.length, streaming, prefersQuiet]);

  const starters = isManager ? MANAGER_STARTERS : SELLER_STARTERS;
  const savedNonEmptyThreads = useMemo(() => threads.filter((t) => t.messages.length > 0), [threads]);

  function startNewThread() {
    if (streaming) abortRef.current?.abort();
    const fresh = makeThread(subject);
    setThreads((prev) => {
      const cleaned = prev.filter((t) => t.messages.length > 0);
      const next = [fresh, ...cleaned].slice(0, 15);
      saveLocalThreads(me.username, next);
      return next;
    });
    setActiveId(fresh.id);
    setHistoryOpen(false);
    setInput('');
    textareaRef.current?.focus();
  }

  async function sendQuestion(rawText: string, replaceFromIndex?: number) {
    const clean = rawText.trim();
    if (!clean || streaming) return;

    const baseMessages =
      typeof replaceFromIndex === 'number'
        ? activeThread.messages.slice(0, replaceFromIndex)
        : activeThread.messages;

    const userMsg: ChatMessage = {
      id: makeId('u'),
      role: 'user',
      content: clean,
      createdAt: new Date().toISOString(),
    };
    const assistantMsgId = makeId('a');
    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      model: status?.model || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextTitle =
      baseMessages.length === 0 ? clean.slice(0, 48) + (clean.length > 48 ? '…' : '') : activeThread.title;

    updateActiveThread((t) => ({
      ...t,
      title: nextTitle,
      subject,
      updatedAt: new Date().toISOString(),
      messages: [...baseMessages, userMsg, placeholderAssistant],
    }));

    setInput('');
    setStreaming(true);
    setStreamStartTs(Date.now());

    const controller = new AbortController();
    abortRef.current = controller;

    const apiHistory = [...baseMessages, userMsg]
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/ai-coach', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          subject,
          stream: true,
          messages: apiHistory,
        }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const j = await res.json().catch(() => ({}));
        const errText = j?.error || `Kunde inte få svar från AI Coach (${res.status}).`;
        updateActiveThread(
          (t) => ({
            ...t,
            updatedAt: new Date().toISOString(),
            messages: t.messages.map((m) =>
              m.id === assistantMsgId ? { ...m, role: 'error', content: errText } : m,
            ),
          }),
          true,
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let activeModel = status?.model || undefined;

      const handleEventLine = (frame: string) => {
        const dataLines = frame
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).replace(/^ /, ''));
        if (!dataLines.length) return;
        const payloadStr = dataLines.join('\n').trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        try {
          const evt = JSON.parse(payloadStr);
          if (evt?.type === 'start' && evt?.model) {
            activeModel = String(evt.model);
          } else if (evt?.type === 'delta' && typeof evt?.text === 'string') {
            fullText += evt.text;
            updateActiveThread((t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, content: fullText, model: activeModel } : m,
              ),
            }));
          } else if (evt?.type === 'done' && evt?.model) {
            activeModel = String(evt.model);
          } else if (evt?.type === 'error') {
            throw new Error(evt.error || 'Strömningsfel från AI-tjänsten.');
          }
        } catch (err: any) {
          if (err?.message && !/JSON/i.test(err.message)) {
            throw err;
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
        buffer = buffer.replace(/\r\n/g, '\n');

        let sep: number;
        while ((sep = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          handleEventLine(frame);
        }
        if (done) {
          if (buffer.trim()) handleEventLine(buffer);
          break;
        }
      }

      updateActiveThread(
        (t) => ({
          ...t,
          updatedAt: new Date().toISOString(),
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: fullText.trim() || 'Inget svar mottogs från AI Coach. Försök igen.',
                  model: activeModel,
                }
              : m,
          ),
        }),
        true,
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        updateActiveThread(
          (t) => ({
            ...t,
            updatedAt: new Date().toISOString(),
            messages: t.messages.map((m) =>
              m.id === assistantMsgId && !m.content.trim()
                ? { ...m, role: 'error', content: 'Svaret stoppades.' }
                : m,
            ),
          }),
          true,
        );
      } else {
        updateActiveThread(
          (t) => ({
            ...t,
            updatedAt: new Date().toISOString(),
            messages: t.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, role: 'error', content: err?.message || 'Anslutningen bröts. Försök igen.' }
                : m,
            ),
          }),
          true,
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function regenerateAt(assistantIndex: number) {
    for (let i = assistantIndex - 1; i >= 0; i--) {
      if (activeThread.messages[i].role === 'user') {
        void sendQuestion(activeThread.messages[i].content, i);
        return;
      }
    }
  }

  async function copyReply(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Svaret kopierades.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  if (loading) {
    return (
      <div className="ll-page ai-clean-page">
        <Skeleton height={48} />
        <Skeleton height={380} />
      </div>
    );
  }

  const isConnected = status ? status.connected : true;
  const hasMessages = activeThread.messages.length > 0;
  const subjectLabel =
    subject === 'team'
      ? 'Hela teamet'
      : sellers.find((s) => s.username === subject)?.display_name || me.display_name;

  return (
    <div className="ll-page ai-clean-page">
      {/* Studio Command Header i samma rena stil som Verktyg */}
      <SpotlightSurface className="card ai-studio-header" ariaLabel="AI Coach Studio" beam>
        <div className="row-between" style={{ gap: 14, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 14, alignItems: 'center' }}>
            <div className="ai-header-prism-slot" aria-hidden="true">
              <AiCoachPrism quiet={prefersQuiet} thinking={streaming} size={hasMessages ? 54 : 68} />
            </div>
            <div>
              <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="ll-kicker aqua">
                  <Icon name="sparkles" size={12} /> VERKTYG · AI SÄLJCOACH
                </span>
                <Badge tone={isConnected ? 'mint' : 'gold'}>
                  {status ? (isConnected ? `Ansluten · ${status.model}` : 'Saknar AI-nyckel') : 'Ansluter…'}
                </Badge>
              </div>
              <h1 className="ai-studio-title">Din personliga säljcoach</h1>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                Livecoach som alltid utgår från verifierade sälj, TB och mål för{' '}
                <strong style={{ color: 'var(--ice)' }}>{subjectLabel}</strong>.
              </p>
            </div>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {isManager && (
              <select
                className="select"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                aria-label="Välj coachingperspektiv"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
              >
                <option value="team">Hela teamet</option>
                {sellers.map((s) => (
                  <option key={s.username} value={s.username}>
                    {s.display_name}
                  </option>
                ))}
              </select>
            )}

            {savedNonEmptyThreads.length > 0 && (
              <div ref={historyMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => setHistoryOpen((v) => !v)}
                >
                  <Icon name="history" size={13} /> Tidigare ({savedNonEmptyThreads.length})
                </button>
                {historyOpen && (
                  <div className="ai-history-popover" role="menu" aria-label="Tidigare chattar">
                    {savedNonEmptyThreads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`ai-history-item ${t.id === activeThread.id ? 'on' : ''}`}
                        onClick={() => {
                          setActiveId(t.id);
                          setHistoryOpen(false);
                        }}
                      >
                        <span>{t.title}</span>
                        <small>{t.messages.filter((m) => m.role === 'user').length} frågor</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {hasMessages && (
              <button type="button" className="btn btn-xs btn-ghost" onClick={startNewThread}>
                <Icon name="plus" size={13} /> Ny chatt
              </button>
            )}

            <Link href="/tools" className="btn btn-xs btn-ghost">
              <Icon name="wrench" size={13} /> Verktyg
            </Link>
          </div>
        </div>
      </SpotlightSurface>

      {status && !status.connected && (
        <div className="auth-alert" role="status">
          <Icon name="alert-circle" size={15} />
          <span>{status.reason}</span>
        </div>
      )}

      {/* Holografisk coaching-studio */}
      <section className={`ai-focus-shell${streaming ? ' is-streaming' : ''}`} aria-label="AI Säljcoach Studio">
        {!hasMessages ? (
          <div className="ai-welcome-stage">
            <div className="ai-reactor-stage" aria-hidden="true">
              <div className="ai-reactor-ring" />
              <div className="ai-reactor-ring is-outer" />
              <AiCoachPrism quiet={prefersQuiet} thinking={streaming} size={144} />
            </div>

            <div className="ai-welcome-chips">
              <span className="ai-telemetry-chip">
                <span className="live-dot aqua" /> Verklig sälj- &amp; TB-data
              </span>
              <span className="ai-telemetry-chip">Direktsvar · SSE</span>
              <span className="ai-telemetry-chip">Perspektiv: {subjectLabel}</span>
            </div>

            <h2 className="ai-welcome-title">Redo för skarp säljcoaching</h2>
            <p className="ai-welcome-desc">
              Ställ en egen fråga nedan eller starta med en snabb analys direkt från dina siffror.
            </p>

            <div className="ai-starter-grid" role="group" aria-label="Startfrågor">
              {starters.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="ai-starter-btn"
                  disabled={!isConnected || streaming}
                  onClick={() => void sendQuestion(s.prompt)}
                >
                  <div className="ai-starter-copy">
                    <span className="ai-starter-tag">{s.tag}</span>
                    <span className="ai-starter-label">{s.title}</span>
                  </div>
                  <span className="ai-starter-arrow">
                    <Icon name="arrow-right" size={14} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="ai-messages-scroll">
            {activeThread.messages.map((m, idx) => {
              if (m.role === 'user') {
                return (
                  <div key={m.id} className="ai-msg-row is-user">
                    <div className="ai-user-bubble">{m.content}</div>
                  </div>
                );
              }
              if (m.role === 'error') {
                return (
                  <div key={m.id} className="ai-msg-row is-assistant">
                    <div className="auth-alert" role="alert" style={{ width: '100%' }}>
                      <Icon name="alert-circle" size={15} />
                      <span>{m.content}</span>
                    </div>
                  </div>
                );
              }
              const isLastStreaming = streaming && idx === activeThread.messages.length - 1;
              return (
                <div key={m.id} className="ai-msg-row is-assistant">
                  <div className={`ai-assistant-card${isLastStreaming ? ' is-live' : ''}`}>
                    <div className="ai-assistant-head">
                      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                        <span className="ai-coach-badge-dot" aria-hidden="true" />
                        <span className="ll-kicker aqua">Säljcoach</span>
                      </div>
                      {m.model && <span className="ai-model-tag">{m.model}</span>}
                    </div>
                    <div className="ai-md">
                      {m.content ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      ) : isLastStreaming ? (
                        <div className="ai-typing-line">
                          <span className="ai-wave-bars" aria-hidden="true">
                            <i /><i /><i /><i />
                          </span>
                          <span>Läser dina siffror och bygger strategi…</span>
                        </div>
                      ) : null}
                    </div>
                    {!isLastStreaming && m.content && (
                      <div className="ai-msg-actions">
                        <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copyReply(m.content)}>
                          <Icon name="copy" size={12} /> Kopiera
                        </button>
                        <button type="button" className="btn btn-xs btn-ghost" onClick={() => regenerateAt(idx)}>
                          <Icon name="refresh" size={12} /> Regenerera
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={chatBottomRef} />
          </div>
        )}

        <form
          className="ai-clean-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
        >
          <textarea
            ref={textareaRef}
            className="ai-textarea"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(input);
              }
            }}
            placeholder={isConnected ? 'Ställ en fråga till din säljcoach…' : 'ANTHROPIC_API_KEY saknas…'}
            disabled={!isConnected || streaming}
            aria-label="Fråga till din personliga säljcoach"
          />
          <div className="ai-composer-foot">
            <span className="muted" style={{ fontSize: 11.5 }}>
              {streaming
                ? `Svarar… (${Math.max(1, Math.round((Date.now() - streamStartTs) / 1000))}s)`
                : ''}
            </span>
            <div className="row" style={{ gap: 8 }}>
              {streaming ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => abortRef.current?.abort()}
                >
                  Stoppa
                </button>
              ) : (
                <button
                  type="submit"
                  className="btn btn-sm btn-primary"
                  disabled={!isConnected || !input.trim()}
                >
                  Skicka <Icon name="arrow-right" size={14} />
                </button>
              )}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
