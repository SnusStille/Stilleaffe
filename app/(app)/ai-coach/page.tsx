'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AiCoachPrism } from '@/components/platinum-backdrop';
import { Badge } from '@/components/ui';
import {
  AI_COACH_ROADMAP,
  AI_COACH_SUGGESTIONS,
  buildAiCoachContext,
  getAiCoachStatus,
} from '@/lib/ai-coach';
import { f1, fmt, fmtMoney, todayISO } from '@/lib/calc';
import type { Entry, Goals } from '@/lib/types';

type LocalCoachMessage = {
  id: string;
  role: 'user' | 'system';
  text: string;
  ts: string;
};

export default function AiCoachPage() {
  const { me, data, motionMode, toast } = useApp();
  const status = getAiCoachStatus();
  const isManager = me.role === 'manager';
  const [messages, setMessages] = useState<LocalCoachMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [managerScope, setManagerScope] = useState<string>('team');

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

  async function copyContextBrief(customPrompt?: string) {
    const text = customPrompt
      ? `${coachContext.contextBriefText}\n\nFRÅGA:\n${customPrompt}`
      : coachContext.contextBriefText;
    try {
      await navigator.clipboard.writeText(text);
      toast('Coaching-underlaget är kopierat till urklipp.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function sendPrompt(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    const now = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
    const userMsg: LocalCoachMessage = { id: `u-${Date.now()}`, role: 'user', text: clean, ts: now };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setSending(true);

    try {
      const res = await fetch('/api/ai-coach', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: clean }),
      });
      const json = await res.json().catch(() => ({}));
      const sysMsg: LocalCoachMessage = {
        id: `s-${Date.now() + 1}`,
        role: 'system',
        text: json?.error || status.reason,
        ts: now,
      };
      setMessages((prev) => [...prev, sysMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `s-${Date.now() + 1}`,
          role: 'system',
          text: status.reason,
          ts: now,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker ice">KONTO · AI COACH</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Label Lab AI Coach</h1>
          <p className="ll-subtitle">
            Förberedelse inför pass, måluppföljning och reflektion kopplad till din verifierade prestation — strikt avgränsad efter behörighet.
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
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void copyContextBrief()}>
            <Icon name="copy" size={14} /> Kopiera underlag
          </button>
          <Badge tone="gold">{status.connected ? 'Ansluten' : 'API ej ansluten ännu'}</Badge>
        </div>
      </header>

      {/* Ärlig statusbanner — zero fabricated AI */}
      <div className="ai-status-banner" role="status">
        <div className="ai-status-dot" />
        <div style={{ flex: 1 }}>
          <strong>{status.reason}</strong>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Underlaget nedan sammanställs i realtid från dina faktiska mål och registreringar. Inga påhittade eller simulerade AI-svar genereras förrän API-kopplingen aktiveras.
          </div>
        </div>
        <span className="tag">{status.provider}</span>
      </div>

      {/* Verifierade Fokusförslag & Historiksignaler */}
      {coachContext.recommendations.length > 0 && (
        <section aria-label="Automatiska fokusförslag från din data">
          <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="ll-kicker mint">Databaserade fokusområden · {coachContext.monthLabelText}</span>
              <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
                Fakta att ta med in i dagens pass
              </h2>
            </div>
            {!isManager && !coachContext.todayFocusText && (
              <Link href="/" className="btn btn-xs btn-ghost">
                <Icon name="target" size={12} /> Sätt dagens fokus →
              </Link>
            )}
          </div>
          <div className="grid g-2">
            {coachContext.recommendations.map((rec) => (
              <div key={rec.id} className="card" style={{ padding: '14px 16px' }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span className={`ll-kicker ${rec.tone === 'slate' ? '' : rec.tone}`}>{rec.area}</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--tx)' }}>{rec.title}</div>
                <p style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 4, lineHeight: 1.5 }}>{rec.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="ai-layout">
        {/* Vänster: 3D-kristall + Verifierad Datakontext + Framtida moduler */}
        <aside className="stack" style={{ gap: 16 }}>
          <section className="card ai-context-card">
            <div className="ai-prism-row">
              <AiCoachPrism quiet={motionMode === 'quiet'} />
              <div>
                <div className="kicker">RBAC-säkrad kontext</div>
                <div style={{ fontSize: 15, fontWeight: 650, marginTop: 4 }}>{coachContext.scopeLabel}</div>
                <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>
                  {isManager
                    ? 'Inkluderar endast aggregerade nyckeltal — inga privata anteckningar eller humör.'
                    : 'Dina personliga mål, takt och historik — aldrig delade med andra säljare.'}
                </p>
              </div>
            </div>
            <div className="ll-kv-list" style={{ marginTop: 14 }}>
              <div className="ll-kv">
                <span>Månadens sälj ({coachContext.salesPct}%)</span>
                <b>{fmt(coachContext.sales)} / {fmt(coachContext.salesTarget)} st</b>
              </div>
              <div className="ll-kv">
                <span>Månadens TB ({coachContext.tbPct}%)</span>
                <b style={{ color: 'var(--mint)' }}>{fmtMoney(coachContext.tb)} / {fmtMoney(coachContext.tbTarget)}</b>
              </div>
              <div className="ll-kv">
                <span>Behov / kvarvarande dag ({coachContext.remainingWorkdays} dgr)</span>
                <b>{coachContext.neededSalesPerDay != null ? `${f1(coachContext.neededSalesPerDay)} st/dag` : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Snitt-TB / affär</span>
                <b>{coachContext.avgTbPerSale != null ? fmtMoney(coachContext.avgTbPerSale) : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Sälj / arbetad timme</span>
                <b>{coachContext.salesPerHour != null ? f1(coachContext.salesPerHour) : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Konvertering</span>
                <b>{coachContext.hasReliableConversion && coachContext.conversionPct != null ? `${f1(coachContext.conversionPct)}%` : 'Otillräckligt underlag'}</b>
              </div>
              <div className="ll-kv">
                <span>30d dagstakt</span>
                <b>
                  {coachContext.recent30dSalesPerDay != null
                    ? `${f1(coachContext.recent30dSalesPerDay)}/dag${coachContext.salesPerDayDeltaPct != null ? ` (${coachContext.salesPerDayDeltaPct > 0 ? '+' : ''}${coachContext.salesPerDayDeltaPct}%)` : ''}`
                    : '—'}
                </b>
              </div>
              {!isManager && (
                <div className="ll-kv">
                  <span>Dagens fokus</span>
                  <b>{coachContext.todayFocusText || 'Ej satt idag'}</b>
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <span className="ll-kicker">Kommande AI-moduler</span>
            <h2 style={{ fontSize: 15.5, fontWeight: 650, margin: '4px 0 12px' }}>Nästa steg efter API-koppling</h2>
            <div className="stack" style={{ gap: 10 }}>
              {AI_COACH_ROADMAP.map((item) => (
                <div key={item.id} className="ai-roadmap-item">
                  <div className="row-between" style={{ gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{item.title}</strong>
                    <span className="tag">{item.eta}</span>
                  </div>
                  <p className="muted" style={{ fontSize: 12, margin: '4px 0 0', lineHeight: 1.5 }}>{item.description}</p>
                </div>
              ))}
            </div>
          </section>
        </aside>

        {/* Höger: Chatt-studio */}
        <section className="card ai-chat-panel" aria-label="AI Coach konversationsyta">
          <div className="ai-chat-head">
            <div className="row" style={{ gap: 10 }}>
              <div className="ai-avatar">
                <Icon name="ai" size={16} />
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650 }}>Coaching-session</div>
                <div className="muted" style={{ fontSize: 11.5 }}>Utkastläge · Väntar på API-anslutning</div>
              </div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void copyContextBrief(draft.trim() || undefined)}
              >
                <Icon name="copy" size={13} /> Kopiera underlag
              </button>
              {messages.length > 0 && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setMessages([])}>
                  Rensa ytan
                </button>
              )}
            </div>
          </div>

          <div className="ai-messages">
            {messages.length === 0 ? (
              <div className="ai-empty">
                <div className="ai-empty-badge">
                  <Icon name="sparkles" size={18} />
                </div>
                <h3>Vad vill du vässa idag, {me.display_name}?</h3>
                <p className="muted" style={{ maxWidth: 460, margin: '6px auto 18px', fontSize: 13 }}>
                  Välj ett coaching-fokus nedan eller kopiera ditt färdiga dataunderlag. Live-svar aktiveras så snart AI-API:t ansluts.
                </p>

                <div className="ai-suggestions-grid">
                  {AI_COACH_SUGGESTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="ai-suggestion-btn"
                      onClick={() => void sendPrompt(s.prompt)}
                    >
                      <span className="ll-kicker ice" style={{ fontSize: 9.5 }}>{s.categoryLabel}</span>
                      <span className="ai-suggestion-title">{s.title}</span>
                      <span className="ai-suggestion-text">{s.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="ai-thread">
                {messages.map((m) => (
                  <div key={m.id} className={`ai-msg ${m.role}`}>
                    <div className="ai-msg-meta">
                      <span>{m.role === 'user' ? me.display_name : 'Systemstatus'}</span>
                      <span>{m.ts}</span>
                    </div>
                    <div className="ai-msg-bubble">{m.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            className="ai-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(draft);
            }}
          >
            <input
              type="text"
              className="input"
              placeholder="Skriv en coaching-fråga till AI Coach…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={1000}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
              <Icon name="send" size={15} /> Skicka
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
