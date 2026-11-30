'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AiCoachPrism } from '@/components/platinum-backdrop';
import { AiMarkdown } from '@/components/ai-markdown';
import { Badge } from '@/components/ui';
import {
  buildAiCoachContext,
  getAiCoachStatus,
  getSuggestionsForRole,
} from '@/lib/ai-coach';
import { f1, fmt, fmtMoney, todayISO } from '@/lib/calc';
import type { AiCoachStatus, Entry, Goals } from '@/lib/types';

type CoachMessage = {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  ts?: string;
  createdAt?: string;
  model?: string | null;
};

function formatMsgTime(m: CoachMessage): string {
  if (m.ts) return m.ts;
  if (m.createdAt) {
    try {
      return new Date(m.createdAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }
  return '';
}

type CoachThread = {
  id: string;
  title: string;
  subject?: string;
  updatedAt: string;
  messages: CoachMessage[];
};

const MAX_THREADS = 16;

function threadStorageKey(username: string, role: string): string {
  return `ll_ai_threads:${username}:${role}`;
}

function nowHHMM(): string {
  try {
    return new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function shortModelLabel(model?: string | null): string {
  if (!model) return 'Claude';
  return model.replace(/-\d{8}$/, '');
}

function parseSseDataLines(frame: string): string | null {
  const lines = frame.split('\n').filter((l) => l.startsWith('data:'));
  if (!lines.length) return null;
  const payload = lines.map((l) => l.slice(5).replace(/^ /, '')).join('\n').trim();
  if (!payload || payload === '[DONE]') return null;
  return payload;
}

export default function AiCoachPage() {
  const { me, data, motionMode, toast } = useApp();
  const isManager = me.role === 'manager';

  const [status, setStatus] = useState<AiCoachStatus>(() => getAiCoachStatus());
  const [statusLoading, setStatusLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [threads, setThreads] = useState<CoachThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [managerScope, setManagerScope] = useState<string>('team');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSignals, setShowSignals] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [autoStick, setAutoStick] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const messagesBoxRef = useRef<HTMLDivElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const threadsRef = useRef<CoachThread[]>([]);
  threadsRef.current = threads;

  const storageKey = useMemo(() => threadStorageKey(me.username, me.role), [me.username, me.role]);
  const suggestions = useMemo(() => getSuggestionsForRole(me.role), [me.role]);

  // Fetch real server configuration status without leaking secrets
  useEffect(() => {
    let alive = true;
    setStatusLoading(true);
    fetch('/api/ai-coach', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok && j && typeof j.connected === 'boolean') {
          setStatus({
            connected: Boolean(j.connected),
            provider: String(j.provider || 'Anthropic Claude'),
            model: j.model ? String(j.model) : null,
            reason: String(j.reason || ''),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setStatusLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Load saved threads from local cache + Supabase per authenticated user
  useEffect(() => {
    let alive = true;
    let localThreads: CoachThread[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localThreads = parsed.filter(
            (t: any) => t && typeof t.id === 'string' && Array.isArray(t.messages),
          ) as CoachThread[];
        }
      }
    } catch {}

    setThreads(localThreads.slice(0, MAX_THREADS));
    setActiveThreadId(localThreads[0]?.id || '');

    fetch('/api/ai-coach/threads', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) return null;
        return r.json().catch(() => null);
      })
      .then((json) => {
        if (!alive || !json || json.storage !== 'supabase' || !Array.isArray(json.threads)) return;
        const remote = json.threads as CoachThread[];
        if (remote.length === 0) return;
        const map = new Map<string, CoachThread>();
        for (const t of [...remote, ...localThreads]) {
          const existing = map.get(t.id);
          if (!existing || String(t.updatedAt) > String(existing.updatedAt)) {
            map.set(t.id, t);
          }
        }
        const merged = [...map.values()]
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
          .slice(0, MAX_THREADS);
        setThreads(merged);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(merged));
        } catch {}
        setActiveThreadId((prev) => (prev && merged.some((x) => x.id === prev) ? prev : merged[0]?.id || ''));
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [storageKey]);

  const syncThreadToServer = useCallback(async (thread: CoachThread) => {
    try {
      await fetch('/api/ai-coach/threads', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          threadId: thread.id,
          title: thread.title,
          subject: thread.subject || 'self',
          messages: thread.messages,
        }),
      });
    } catch {}
  }, []);

  const persistThreads = useCallback(
    (next: CoachThread[], threadToSync?: CoachThread) => {
      const trimmed = next.slice(0, MAX_THREADS);
      setThreads(trimmed);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
      } catch {}
      if (threadToSync) void syncThreadToServer(threadToSync);
    },
    [storageKey, syncThreadToServer],
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId],
  );

  const messages = activeThread?.messages || [];

  useEffect(() => {
    if (!autoStick) return;
    threadEndRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, streamingText, streaming, autoStick]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function handleScrollMessages() {
    const el = messagesBoxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 84;
    setAutoStick(nearBottom);
    setShowScrollBottom(!nearBottom && el.scrollHeight > el.clientHeight + 80);
  }

  function scrollToBottom() {
    setAutoStick(true);
    setShowScrollBottom(false);
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  const sellers = useMemo(() => (data?.team || []).filter((m) => m.role === 'seller'), [data?.team]);

  const goalsByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const coachContext = useMemo(
    () =>
      buildAiCoachContext({
        viewerRole: me.role,
        viewerUsername: me.username,
        viewerDisplayName: me.display_name,
        subjectUsername: isManager ? managerScope : me.username,
        myEntries: (data?.myEntries || []) as Entry[],
        teamMembers: data?.team || [],
        monthlyGoals: data?.monthlyGoals || [],
        goalsByUser,
        dailyFocusToday: data?.dailyFocusToday ?? null,
        heroBaseStatus: data?.heroBaseStatus,
        today: data?.now?.slice(0, 10) || todayISO(),
      }),
    [me, isManager, managerScope, data, goalsByUser],
  );

  async function probeLiveConnection() {
    if (probing) return;
    setProbing(true);
    try {
      const res = await fetch('/api/ai-coach?probe=1', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (json && typeof json.connected === 'boolean') {
        setStatus({
          connected: Boolean(json.connected),
          provider: String(json.provider || 'Anthropic Claude'),
          model: json.model ? String(json.model) : null,
          reason: String(json.reason || ''),
        });
      }
      if (json?.liveProbe?.ok) {
        toast(`Anslutning verifierad (${shortModelLabel(json.liveProbe.modelUsed)}, ${json.liveProbe.latencyMs} ms).`);
      } else {
        toast(json?.liveProbe?.error || 'Kunde inte verifiera anslutning mot Anthropic Claude.', 'err');
      }
    } catch {
      toast('Nätverksfel vid kontroll mot AI-tjänsten.', 'err');
    } finally {
      setProbing(false);
    }
  }

  function startNewChat() {
    if (streaming) cancelGeneration();
    setActiveThreadId('');
    setDraft('');
    setAutoStick(true);
    textareaRef.current?.focus();
  }

  function deleteThread(id: string) {
    const next = threads.filter((t) => t.id !== id);
    persistThreads(next);
    if (activeThreadId === id) {
      setActiveThreadId(next[0]?.id || '');
    }
    fetch(`/api/ai-coach/threads?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    }).catch(() => {});
  }

  function cancelGeneration() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (streamingText.trim() && activeThreadId) {
      const partial: CoachMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: `${streamingText.trim()}\n\n*(Generering avbruten)*`,
        ts: nowHHMM(),
        model: status.model,
      };
      const target = threadsRef.current.find((t) => t.id === activeThreadId);
      if (target) {
        const updatedThread: CoachThread = {
          ...target,
          updatedAt: new Date().toISOString(),
          messages: [...target.messages, partial],
        };
        persistThreads(
          threadsRef.current.map((t) => (t.id === activeThreadId ? updatedThread : t)),
          updatedThread,
        );
      }
    }
    setStreaming(false);
    setStreamingText('');
  }

  async function copyContextBrief(customPrompt?: string) {
    const text = customPrompt
      ? `${coachContext.contextBriefText}\n\nFRÅGA:\n${customPrompt}`
      : coachContext.contextBriefText;
    try {
      await navigator.clipboard.writeText(text);
      toast('Dataunderlaget är kopierat till urklipp.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      toast('Kunde inte kopiera texten.', 'err');
    }
  }

  async function copyConversation() {
    if (!messages.length) return;
    const formatted = messages
      .map((m) => `${m.role === 'user' ? me.display_name : 'AI Coach'}:\n${m.content}`)
      .join('\n\n---\n\n');
    try {
      await navigator.clipboard.writeText(formatted);
      toast('Konversationen kopierades.');
    } catch {
      toast('Kunde inte kopiera konversationen.', 'err');
    }
  }

  const runPrompt = useCallback(
    async (baseMessages: CoachMessage[], targetThreadId: string, threadTitle: string) => {
      const apiTurns = baseMessages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

      if (!apiTurns.length || apiTurns[apiTurns.length - 1].role !== 'user') return;

      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      setStreamingText('');
      setAutoStick(true);

      const commitMessage = (msg: CoachMessage) => {
        const subject = isManager ? managerScope : me.username;
        const nextThread: CoachThread = {
          id: targetThreadId,
          title: threadTitle,
          subject,
          updatedAt: new Date().toISOString(),
          messages: [...baseMessages, msg],
        };
        setThreads((prev) => {
          const exists = prev.some((t) => t.id === targetThreadId);
          const updated = (exists
            ? prev.map((t) => (t.id === targetThreadId ? nextThread : t))
            : [nextThread, ...prev]
          ).slice(0, MAX_THREADS);
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        void syncThreadToServer(nextThread);
      };

      try {
        const res = await fetch('/api/ai-coach', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            accept: 'text/event-stream',
          },
          body: JSON.stringify({
            messages: apiTurns,
            subject: isManager ? managerScope : undefined,
            stream: true,
          }),
          signal: controller.signal,
        });

        const contentType = res.headers.get('content-type') || '';

        if (!res.ok || !contentType.includes('text/event-stream')) {
          const json = await res.json().catch(() => ({}));
          if (json?.connected === false) {
            setStatus((prev) => ({
              ...prev,
              connected: false,
              reason: json.error || prev.reason,
            }));
          }
          commitMessage({
            id: `e-${Date.now()}`,
            role: 'error',
            content: json?.error || status.reason || 'Kunde inte nå AI Coach just nu.',
            ts: nowHHMM(),
          });
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          commitMessage({
            id: `e-${Date.now()}`,
            role: 'error',
            content: 'Tom svarsström från AI Coach.',
            ts: nowHHMM(),
          });
          return;
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let resolvedModel = status.model;
        let streamErr = '';

        const handleEvent = (rawData: string) => {
          let evt: any;
          try {
            evt = JSON.parse(rawData);
          } catch {
            return;
          }
          if (evt?.type === 'start' && evt.model) {
            resolvedModel = String(evt.model);
          } else if (evt?.type === 'delta' && typeof evt.text === 'string') {
            accumulated += evt.text;
            setStreamingText(accumulated);
          } else if (evt?.type === 'error' && evt.error) {
            streamErr = String(evt.error);
          } else if (evt?.type === 'done' && evt.model) {
            resolvedModel = String(evt.model);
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
            const raw = parseSseDataLines(frame);
            if (raw) handleEvent(raw);
          }

          if (done) {
            const trailing = parseSseDataLines(buffer);
            if (trailing) handleEvent(trailing);
            break;
          }
        }

        if (streamErr && !accumulated.trim()) {
          commitMessage({
            id: `e-${Date.now()}`,
            role: 'error',
            content: streamErr,
            ts: nowHHMM(),
          });
        } else {
          setStatus((prev) => ({ ...prev, connected: true, model: resolvedModel || prev.model }));
          commitMessage({
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: accumulated.trim() || 'Inget svar mottogs från AI-modellen.',
            ts: nowHHMM(),
            model: resolvedModel,
          });
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          commitMessage({
            id: `e-${Date.now()}`,
            role: 'error',
            content: 'Anslutningen bröts. Försök igen om en stund.',
            ts: nowHHMM(),
          });
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
        setStreamingText('');
      }
    },
    [isManager, managerScope, me.username, status.model, status.reason, storageKey, syncThreadToServer],
  );

  async function sendPrompt(rawText: string) {
    const clean = rawText.trim();
    if (!clean || streaming) return;

    const userMsg: CoachMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      ts: nowHHMM(),
    };

    const existingThread = activeThread;
    const threadId = existingThread?.id || `th-${Date.now()}`;
    const title = existingThread?.title || (clean.length > 44 ? `${clean.slice(0, 44)}…` : clean);
    const nextMessages = [...(existingThread?.messages || []), userMsg];

    const nextThread: CoachThread = {
      id: threadId,
      title,
      subject: isManager ? managerScope : me.username,
      updatedAt: new Date().toISOString(),
      messages: nextMessages,
    };

    const nextThreads = existingThread
      ? threads.map((t) => (t.id === threadId ? nextThread : t))
      : [nextThread, ...threads];

    persistThreads(nextThreads, nextThread);
    setActiveThreadId(threadId);
    setDraft('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    await runPrompt(nextMessages, threadId, title);
  }

  async function regenerateAt(messageIndex: number) {
    if (!activeThread || streaming) return;
    let userIdx = messageIndex;
    while (userIdx >= 0 && activeThread.messages[userIdx]?.role !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;
    const truncated = activeThread.messages.slice(0, userIdx + 1);
    const updatedThread: CoachThread = {
      ...activeThread,
      messages: truncated,
      updatedAt: new Date().toISOString(),
    };
    persistThreads(
      threads.map((t) => (t.id === activeThread.id ? updatedThread : t)),
      updatedThread,
    );
    await runPrompt(truncated, activeThread.id, activeThread.title);
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">KONTO · PERSONLIG COACHING</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>AI Coach</h1>
          <p className="ll-subtitle">
            Analysera resultat, hitta förbättringsområden och planera pass utifrån din verifierade Label Lab-data.
          </p>
        </div>

        <div className="ll-actions">
          {isManager && sellers.length > 0 && (
            <select
              className="select"
              value={managerScope}
              onChange={(e) => setManagerScope(e.target.value)}
              aria-label="Välj datakontext"
            >
              <option value="team">Hela teamet (aggregerat)</option>
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>
                  {s.display_name} (offentliga KPI:er)
                </option>
              ))}
            </select>
          )}
          <Badge tone={status.connected ? 'aqua' : 'gold'}>
            {statusLoading
              ? 'Kontrollerar…'
              : status.connected
                ? `Ansluten · ${shortModelLabel(status.model)}`
                : 'Nyckel saknas i miljö'}
          </Badge>
          {status.connected && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => void probeLiveConnection()}
              disabled={probing || streaming}
              title="Gör ett skarpt testanrop mot Anthropic Claude"
            >
              <Icon name="refresh" size={13} /> {probing ? 'Testar…' : 'Testa AI'}
            </button>
          )}
        </div>
      </header>

      {!statusLoading && !status.connected && (
        <div className="ai-status-banner" role="status">
          <div className="ai-status-dot" />
          <div style={{ flex: 1 }}>
            <strong>{status.reason}</strong>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
              {status.provider} använder serverns miljövariabel <code>ANTHROPIC_API_KEY</code> (konfigurerad för Produktion i Vercel). Lägg till nyckeln i <code>.env.local</code> eller i Vercel-miljön (Production &amp; Preview) för live-chatt.
            </div>
          </div>
          <span className="tag">{status.provider}</span>
        </div>
      )}

      <div className="ai-layout">
        {/* Vänster: RBAC-verifierad kontext & Konversationshistorik */}
        <aside className="stack ai-sidebar-col" style={{ gap: 16 }}>
          <section className="card ai-context-card">
            <div className="ai-prism-row">
              <AiCoachPrism quiet={motionMode === 'quiet'} />
              <div>
                <div className="kicker">Verifierat dataunderlag</div>
                <div style={{ fontSize: 15, fontWeight: 650, marginTop: 4 }}>{coachContext.scopeLabel}</div>
                <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>
                  {isManager
                    ? 'Endast offentliga team-KPI:er — privata anteckningar delas aldrig.'
                    : 'Dina egna siffror, mål och fokus — strikt privat.'}
                </p>
              </div>
            </div>

            <div className="ll-kv-list" style={{ marginTop: 14 }}>
              <div className="ll-kv">
                <span>Sälj i månaden ({coachContext.salesPct}%)</span>
                <b>{fmt(coachContext.sales)} / {fmt(coachContext.salesTarget)} st</b>
              </div>
              <div className="ll-kv">
                <span>TB i månaden ({coachContext.tbPct}%)</span>
                <b style={{ color: 'var(--aqua-2)' }}>{fmtMoney(coachContext.tb)}</b>
              </div>
              <div className="ll-kv">
                <span>Behov / arbetsdag ({coachContext.remainingWorkdays} kvar)</span>
                <b>{coachContext.neededSalesPerDay != null ? `${f1(coachContext.neededSalesPerDay)} st/dag` : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Sälj / arbetad timme</span>
                <b>{coachContext.salesPerHour != null ? f1(coachContext.salesPerHour) : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Konvertering</span>
                <b>{coachContext.hasReliableConversion && coachContext.conversionPct != null ? `${f1(coachContext.conversionPct)}%` : 'Tunt underlag'}</b>
              </div>
            </div>

            {coachContext.recommendations.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--bd)' }}>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                  onClick={() => setShowSignals((v) => !v)}
                  aria-expanded={showSignals}
                >
                  <span>Databaserade signaler ({coachContext.recommendations.length})</span>
                  <Icon name={showSignals ? 'chevron-up' : 'chevron-down'} size={13} />
                </button>
                {showSignals && (
                  <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                    {coachContext.recommendations.map((rec) => (
                      <div key={rec.id} className="ai-roadmap-item">
                        <div className="ll-kicker" style={{ fontSize: 9.5 }}>{rec.area}</div>
                        <div style={{ fontSize: 12.5, fontWeight: 650, marginTop: 2 }}>{rec.title}</div>
                        <p className="muted" style={{ fontSize: 11.5, margin: '3px 0 0', lineHeight: 1.45 }}>{rec.detail}</p>
                      </div>
                    ))}
                    {!isManager && !coachContext.todayFocusText && (
                      <Link href="/" className="btn btn-xs btn-ghost">
                        <Icon name="target" size={12} /> Sätt dagens fokus på Dashboard →
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Sparade konversationer */}
          <section className="card" aria-label="Konversationshistorik">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <span className="ll-kicker">Konversationer</span>
              <button type="button" className="btn btn-xs btn-primary" onClick={startNewChat}>
                <Icon name="plus" size={12} /> Ny chatt
              </button>
            </div>
            {threads.length === 0 ? (
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                Dina tidigare coach-samtal sparas automatiskt här per konto.
              </p>
            ) : (
              <div className="ai-history-list">
                {threads.map((t) => (
                  <div key={t.id} className={`ai-history-item ${t.id === activeThreadId ? 'on' : ''}`}>
                    <button
                      type="button"
                      className="ai-history-btn"
                      onClick={() => !streaming && setActiveThreadId(t.id)}
                      title={t.title}
                    >
                      <span className="ai-history-title">{t.title}</span>
                      <span className="ai-history-meta">{t.messages.length} inlägg</span>
                    </button>
                    <button
                      type="button"
                      className="ai-history-del"
                      onClick={() => deleteThread(t.id)}
                      aria-label={`Ta bort ${t.title}`}
                      title="Ta bort konversation"
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        {/* Höger: AI Chat Studio */}
        <section className="card ai-chat-panel" aria-label="AI Coach konversationsyta">
          <div className="ai-chat-head">
            <div className="row" style={{ gap: 10, minWidth: 0 }}>
              <div className="ai-avatar">
                <Icon name="ai" size={16} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeThread ? activeThread.title : 'Ny coaching-session'}
                </div>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  {streaming
                    ? 'Analyserar dina siffror och skriver svar…'
                    : status.connected
                      ? `${status.provider} · Verifierad ${coachContext.scopeLabel}`
                      : 'Väntar på API-nyckel i miljön'}
                </div>
              </div>
            </div>

            <div className="row" style={{ gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
              {threads.length > 0 && (
                <select
                  className="ai-thread-select"
                  value={activeThreadId || ''}
                  onChange={(e) => {
                    if (streaming) return;
                    if (e.target.value === '') startNewChat();
                    else setActiveThreadId(e.target.value);
                  }}
                  aria-label="Byt konversation"
                  title="Välj tidigare konversation"
                >
                  <option value="">Ny coaching-session</option>
                  {threads.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title.length > 26 ? `${t.title.slice(0, 26)}…` : t.title} ({t.messages.length})
                    </option>
                  ))}
                </select>
              )}
              {messages.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => void copyConversation()}
                    title="Kopiera hela chatten"
                  >
                    <Icon name="copy" size={13} /> Chatt
                  </button>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={startNewChat} disabled={streaming}>
                    <Icon name="plus" size={13} /> Ny chatt
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void copyContextBrief(draft.trim() || undefined)}
              >
                <Icon name="copy" size={13} /> Kopiera underlag
              </button>
            </div>
          </div>

          <div
            ref={messagesBoxRef}
            className="ai-messages"
            onScroll={handleScrollMessages}
          >
            {messages.length === 0 && !streaming ? (
              <div className="ai-empty">
                <div className="ai-empty-badge">
                  <Icon name="sparkles" size={18} />
                </div>
                <h3>Vad vill du vässa idag, {me.display_name}?</h3>
                <p className="muted" style={{ maxWidth: 460, margin: '6px auto 18px', fontSize: 13 }}>
                  Ställ en egen fråga nedan eller starta med ett av förslagen. AI Coachen skiljer alltid på fakta, beräkningar och uppskattningar.
                </p>

                <div className="ai-suggestions-grid">
                  {suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="ai-suggestion-btn"
                      onClick={() => void sendPrompt(s.prompt)}
                    >
                      <span className="ll-kicker aqua" style={{ fontSize: 9.5 }}>{s.categoryLabel}</span>
                      <span className="ai-suggestion-title">{s.title}</span>
                      <span className="ai-suggestion-text">{s.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="ai-thread">
                {messages.map((m, idx) => (
                  <div key={`${m.id}-${idx}`} className={`ai-msg ${m.role}`}>
                    <div className="ai-msg-meta">
                      <span>
                        {m.role === 'user'
                          ? me.display_name
                          : m.role === 'error'
                            ? 'Kunde inte svara'
                            : 'Label Lab AI Coach'}
                      </span>
                      {m.role === 'assistant' && m.model && (
                        <span className="ai-model-tag">{shortModelLabel(m.model)}</span>
                      )}
                      {formatMsgTime(m) && <span>{formatMsgTime(m)}</span>}
                    </div>

                    <div className="ai-msg-bubble">
                      {m.role === 'assistant' ? (
                        <AiMarkdown content={m.content} />
                      ) : (
                        <span style={{ whiteSpace: 'pre-wrap' }}>{m.content}</span>
                      )}
                    </div>

                    {(m.role === 'assistant' || m.role === 'error') && !streaming && (
                      <div className="ai-msg-actions">
                        {m.role === 'assistant' && (
                          <button
                            type="button"
                            className="ai-msg-act-btn"
                            onClick={() => void copyMessage(m.id, m.content)}
                          >
                            <Icon name={copiedId === m.id ? 'check' : 'copy'} size={12} />
                            {copiedId === m.id ? 'Kopierad' : 'Kopiera'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="ai-msg-act-btn"
                          onClick={() => void regenerateAt(idx)}
                        >
                          <Icon name="refresh" size={12} />
                          {m.role === 'error' ? 'Försök igen' : 'Regenerera'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {streaming && (
                  <div className="ai-msg assistant" key="streaming-turn">
                    <div className="ai-msg-meta">
                      <span>Label Lab AI Coach</span>
                      <span className="ai-typing-label">
                        <span className="ai-typing-dot" /> Skriver…
                      </span>
                    </div>
                    <div className="ai-msg-bubble">
                      {streamingText ? (
                        <div key="stream-md" className="ai-stream-wrap">
                          <AiMarkdown content={streamingText} />
                          <span className="ai-stream-cursor" aria-hidden="true" />
                        </div>
                      ) : (
                        <div key="stream-wait" className="ai-thinking">
                          <span className="ai-typing-dot" />
                          <span>Läser verifierade siffror för {coachContext.scopeLabel}…</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div ref={threadEndRef} />
              </div>
            )}

            {showScrollBottom && (
              <button
                type="button"
                className="ai-scroll-bottom"
                onClick={scrollToBottom}
                aria-label="Hoppa till senaste meddelandet"
              >
                <Icon name="chevron-down" size={14} /> Senaste
              </button>
            )}
          </div>

          <form
            className="ai-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(draft);
            }}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              className="ai-textarea"
              placeholder="Skriv en fråga till AI Coach… (Enter skickar, Shift+Enter ger ny rad)"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && streaming) {
                  e.preventDefault();
                  cancelGeneration();
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void sendPrompt(draft);
                }
              }}
              maxLength={2200}
              disabled={streaming}
            />
            {streaming ? (
              <button type="button" className="btn btn-danger" onClick={cancelGeneration}>
                <Icon name="x" size={15} /> Avbryt
              </button>
            ) : (
              <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
                <Icon name="send" size={15} /> Skicka
              </button>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
