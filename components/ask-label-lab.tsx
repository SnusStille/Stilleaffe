'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from './app-provider';
import { Icon } from './icons';
import { Badge } from './ui';
import {
  ASK_SUGGESTED_QUESTIONS,
  answerLabelLabQuestion,
  type AskAnswer,
} from '@/lib/ask-engine';
import { currentMonthKey, todayISO } from '@/lib/calc';

export function AskLabelLabWorkspace({
  monthKey,
  compact = false,
  onToggleFullscreen,
  isFullscreen = false,
  onClose,
}: {
  monthKey?: string;
  compact?: boolean;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  onClose?: () => void;
}) {
  const { me, data } = useApp();
  const today = data?.now?.slice(0, 10) || todayISO();
  const activeMonth = monthKey || currentMonthKey();
  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data?.team]);

  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AskAnswer[]>(() => {
    if (!data) return [];
    return [
      answerLabelLabQuestion({
        question: 'Hur ligger teamet till mot målet?',
        sellers,
        monthlyGoals: data.monthlyGoals || [],
        monthKey: activeMonth,
        viewerUsername: me.username,
        heroBaseStatus: data.heroBaseStatus,
        today,
      }),
    ];
  });

  function ask(questionText: string) {
    const clean = questionText.trim();
    if (!clean || !data) return;
    const ans = answerLabelLabQuestion({
      question: clean,
      sellers,
      monthlyGoals: data.monthlyGoals || [],
      monthKey: activeMonth,
      viewerUsername: me.username,
      heroBaseStatus: data.heroBaseStatus,
      today,
    });
    setHistory((prev) => [ans, ...prev.slice(0, 11)]);
    setInput('');
  }

  return (
    <div className={`ll-ask-workspace ${compact ? 'is-compact' : 'is-full'}`}>
      <header className="ll-ask-head">
        <div>
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="ll-kicker aqua" style={{ margin: 0 }}>ASK LABEL LAB · VERIFIERAD AI</span>
            <Badge tone="aqua">Faktabaserad analys</Badge>
          </div>
          <h2 style={{ fontSize: compact ? 17 : 20, fontWeight: 720, marginTop: 4 }}>
            Fråga Label Lab om siffror, prognoser &amp; trender
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Varje svar visar exakt period och verifierade datapunkter som analysen bygger på.
          </p>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <Link href="/ai-coach" className="btn btn-xs btn-ghost" onClick={onClose}>
            <Icon name="ai" size={13} /> Claude Coach
          </Link>
          {onToggleFullscreen && (
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Kompakt läge' : 'Öppna stort analysläge'}
              title={isFullscreen ? 'Minska analysfönster' : 'Öppna stort analysläge'}
            >
              <Icon name={isFullscreen ? 'minimize' : 'maximize'} size={13} />
              {isFullscreen ? 'Kompakt' : 'Stort analysläge'}
            </button>
          )}
          {onClose && (
            <button type="button" className="modal-x" onClick={onClose} aria-label="Stäng Ask Label Lab">
              <Icon name="x" size={15} />
            </button>
          )}
        </div>
      </header>

      {/* Ask Input */}
      <form
        className="ll-ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          type="text"
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="T.ex. Vem har förbättrat sig mest denna månad?"
          aria-label="Ställ en fråga till Ask Label Lab"
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!input.trim()}>
          <Icon name="send" size={14} /> Analysera
        </button>
      </form>

      {/* Prompt Pills */}
      <div className="ll-ask-chips" role="list" aria-label="Snabbfrågor">
        {ASK_SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="ll-ask-chip"
            onClick={() => ask(q)}
          >
            <Icon name="sparkles" size={12} /> {q}
          </button>
        ))}
      </div>

      {/* Verified Answers Feed */}
      <div className="ll-ask-answers">
        {history.length === 0 && (
          <div className="ll-info-box" style={{ fontSize: 13 }}>
            Välj en snabbfråga ovan eller skriv din egen fråga för att få en verifierad genomgång.
          </div>
        )}

        {history.map((item) => (
          <article key={item.id} className="card ll-ask-answer-card">
            <div className="row-between" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              <span className="ll-ask-q">“{item.question}”</span>
              <Badge
                tone={
                  item.coverageLabel === 'Verifierad data'
                    ? 'mint'
                    : item.coverageLabel === 'Partiell datatäckning'
                      ? 'gold'
                      : 'red'
                }
              >
                {item.coverageLabel}
              </Badge>
            </div>

            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ice)', marginBottom: 6 }}>
              {item.headline}
            </h3>
            <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--tx-2)' }}>{item.summary}</p>

            {item.bullets.length > 0 && (
              <ul className="ll-ask-bullets">
                {item.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}

            {/* Provenance footer: Exact period + underlying verified data points */}
            <div className="ll-ask-provenance">
              <div className="ll-ask-period">
                <Icon name="calendar" size={12} />
                <span>
                  <b>Period:</b> {item.period}
                </span>
              </div>
              <div className="ll-ask-dp-grid">
                {item.dataPoints.map((dp, i) => (
                  <div key={i} className="ll-ask-dp">
                    <span className="ll-ask-dp-kind">{dp.kind}</span>
                    <span className="ll-ask-dp-lbl">{dp.label}</span>
                    <strong className="ll-ask-dp-val num">{dp.value}</strong>
                  </div>
                ))}
              </div>
            </div>

            {item.followUps.length > 0 && (
              <div className="ll-ask-followups">
                {item.followUps.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className="ll-ask-follow-btn"
                    onClick={() => ask(f)}
                  >
                    {f} <Icon name="arrow-right" size={11} />
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

export function AskLabelLabFloating() {
  const { motionMode, reducedMotion, data } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  if (!data) return null;

  return (
    <>
      <button
        type="button"
        className="ll-ask-fab"
        onClick={() => setOpen(true)}
        aria-label="Öppna Ask Label Lab AI-assistent"
        title="Ask Label Lab — Fråga om statistik & prognos"
      >
        <Icon name="sparkles" size={15} />
        <span>Ask Label Lab</span>
      </button>

      <AnimatePresence>
        {open && (
          <div
            className="ll-ask-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Ask Label Lab AI-assistent"
            onClick={() => setOpen(false)}
          >
            <motion.div
              className={`ll-ask-drawer ${fullscreen ? 'is-fullscreen' : ''}`}
              onClick={(e) => e.stopPropagation()}
              initial={quiet ? false : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={quiet ? undefined : { opacity: 0, x: 20 }}
              transition={{ duration: quiet ? 0 : 0.22 }}
            >
              <AskLabelLabWorkspace
                compact={!fullscreen}
                isFullscreen={fullscreen}
                onToggleFullscreen={() => setFullscreen((f) => !f)}
                onClose={() => setOpen(false)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
