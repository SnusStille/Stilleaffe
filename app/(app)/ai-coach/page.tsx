'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AiCoachPrism } from '@/components/platinum-backdrop';
import { Badge } from '@/components/ui';
import { AI_COACH_ROADMAP, AI_COACH_SUGGESTIONS, getAiCoachStatus } from '@/lib/ai-coach';
import { currentMonthKey, fmt, fmtMoney, monthBounds } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

type LocalCoachMessage = {
  id: string;
  role: 'user' | 'system';
  text: string;
  ts: string;
};

export default function AiCoachPage() {
  const { me, data, motionMode } = useApp();
  const status = getAiCoachStatus();
  const [messages, setMessages] = useState<LocalCoachMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const curMonth = currentMonthKey();
  const bounds = useMemo(() => monthBounds(curMonth), [curMonth]);

  const contextSnapshot = useMemo(() => {
    const entries = (me.role === 'seller'
      ? data?.myEntries || []
      : (data?.team || []).filter((t) => t.role === 'seller').flatMap((t) => t.entries as Entry[]));
    const monthRows = entries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
    const sales = monthRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    const tb = monthRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const baseline: Record<string, Goals> = {};
    for (const m of data?.team || []) baseline[m.username] = m.goals;
    const resolved = resolveMonthGoals(data?.monthlyGoals || [], curMonth, data?.team || [], baseline);
    const targetSales =
      me.role === 'seller'
        ? resolved.personal[me.username]?.sales_target || 140
        : resolved.team.sales_target;
    return {
      sales,
      targetSales,
      avgTb: sales > 0 ? Math.round(tb / sales) : 0,
      focusToday: data?.dailyFocusToday?.focus_area || data?.dailyFocusToday?.goal_text || null,
    };
  }, [data, me, bounds, curMonth]);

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
          <span className="ll-kicker ice">PERSONLIGT · AI COACH</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Label Lab AI Coach</h1>
          <p className="ll-subtitle">
            Personlig säljcoachning kopplad till dina riktiga mål, samtalstakter och dagliga fokusområden.
          </p>
        </div>
        <div className="ll-actions">
          <Badge tone="gold">{status.connected ? 'Ansluten' : 'API ej ansluten ännu'}</Badge>
        </div>
      </header>

      {/* Ärlig statusbanner — zero fabricated AI */}
      <div className="ai-status-banner" role="status">
        <div className="ai-status-dot" />
        <div style={{ flex: 1 }}>
          <strong>{status.reason}</strong>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Gränssnittet, konversationsytan och din verkliga datakontext är klara. Inga påhittade eller simulerade AI-svar genereras förrän API-kopplingen aktiveras.
          </div>
        </div>
        <span className="tag">{status.provider}</span>
      </div>

      <div className="ai-layout">
        {/* Vänster: 3D-kristall + Datakontext + Framtida moduler */}
        <aside className="stack" style={{ gap: 16 }}>
          <section className="card ai-context-card">
            <div className="ai-prism-row">
              <AiCoachPrism quiet={motionMode === 'quiet'} />
              <div>
                <div className="kicker">Redo datakontext</div>
                <div style={{ fontSize: 15, fontWeight: 650, marginTop: 4 }}>{me.display_name}</div>
                <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>
                  När API:t ansluts läser coachen dessa siffror i realtid:
                </p>
              </div>
            </div>
            <div className="ll-kv-list" style={{ marginTop: 14 }}>
              <div className="ll-kv">
                <span>Månadens sälj</span>
                <b>{fmt(contextSnapshot.sales)} / {fmt(contextSnapshot.targetSales)} st</b>
              </div>
              <div className="ll-kv">
                <span>Snitt-TB / affär</span>
                <b>{contextSnapshot.avgTb > 0 ? fmtMoney(contextSnapshot.avgTb) : '—'}</b>
              </div>
              <div className="ll-kv">
                <span>Dagens fokus</span>
                <b>{contextSnapshot.focusToday || 'Ej satt idag'}</b>
              </div>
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
            {messages.length > 0 && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setMessages([])}>
                Rensa ytan
              </button>
            )}
          </div>

          <div className="ai-messages">
            {messages.length === 0 ? (
              <div className="ai-empty">
                <div className="ai-empty-badge">
                  <Icon name="sparkles" size={18} />
                </div>
                <h3>Vad vill du vässa idag, {me.display_name}?</h3>
                <p className="muted" style={{ maxWidth: 440, margin: '6px auto 18px', fontSize: 13 }}>
                  Välj ett frågeförslag nedan eller skriv en egen fråga för att testa konversationsflödet. Svar aktiveras när AI-API:t kopplas på.
                </p>

                <div className="ai-suggestions-grid">
                  {AI_COACH_SUGGESTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="ai-suggestion-btn"
                      onClick={() => void sendPrompt(s.prompt)}
                    >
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
