'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Skeleton } from '@/components/ui';
import { LOOP_SCRIPT, STRATEGY_TABS, scriptToPlainText, type StrategyTabId } from '@/lib/strategies';

export default function StrategiesPage() {
  const { loading, toast, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const [tab, setTab] = useState<StrategyTabId>('loop');
  const [copied, setCopied] = useState(false);

  // Deep links: /strategies?tab=storytelling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = (new URLSearchParams(window.location.search).get('tab') || '').toLowerCase();
    if (q === 'loop' || q === 'storytelling' || q === 'konk') setTab(q);
  }, []);

  function selectTab(id: StrategyTabId) {
    setTab(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', id);
      window.history.replaceState(null, '', url.toString());
    }
  }

  const plainText = useMemo(() => scriptToPlainText(LOOP_SCRIPT), []);

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast('Manuset är kopierat till urklipp.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={40} />
        <Skeleton height={320} />
      </div>
    );
  }

  return (
    <div className="ll-page strategies-page">
      <header className="strategies-head">
        <div>
          <span className="ll-kicker aqua">SÄLJSTRATEGIER</span>
          <h1 className="ll-title" style={{ marginTop: 4 }}>Manus &amp; samtalsstrategier</h1>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            Teamets fastställda manus — läsbart direkt i samtalet.
          </p>
        </div>
      </header>

      <nav className="ll-radar-tabs" aria-label="Välj strategi">
        {STRATEGY_TABS.map((t) => {
          const isOn = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => selectTab(t.id)}
              aria-current={isOn ? 'page' : undefined}
              title={t.sub}
            >
              {isOn && !quiet && (
                <motion.span
                  layoutId="strategies-tab-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <span>{t.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {tab === 'loop' && (
        <article className="card script-card" aria-label={LOOP_SCRIPT.title}>
          <div className="script-card-head">
            <div style={{ minWidth: 0 }}>
              <span className="ll-kicker ice">LOOP</span>
              <h2 className="script-title">{LOOP_SCRIPT.title}</h2>
            </div>
            <button
              type="button"
              className="btn btn-xs btn-ghost script-copy-btn"
              onClick={() => void copyScript()}
              title="Kopiera hela manuset som text"
            >
              <Icon name={copied ? 'check' : 'copy'} size={13} />
              {copied ? 'Kopierat' : 'Kopiera manus'}
            </button>
          </div>
          <div className="script-body">
            {LOOP_SCRIPT.paragraphs.map((p, i) => (
              <p key={i}>
                {p.map((s, j) =>
                  s.b ? <strong key={j}>{s.t}</strong> : <span key={j}>{s.t}</span>,
                )}
              </p>
            ))}
          </div>
        </article>
      )}

      {tab === 'storytelling' && (
        <section className="card strategies-empty" aria-label="Story telling">
          <div className="strategies-empty-ic" aria-hidden="true">
            <Icon name="bulb" size={20} />
          </div>
          <h2>Story telling</h2>
          <p className="muted">
            Här samlar vi berättelser och kundcase som bygger förtroende i samtalet.
            Strukturen är klar — innehåll läggs in snart.
          </p>
        </section>
      )}

      {tab === 'konk' && (
        <section className="card strategies-empty" aria-label="Konk">
          <div className="strategies-empty-ic" aria-hidden="true">
            <Icon name="layers" size={20} />
          </div>
          <h2>Konk</h2>
          <p className="muted">
            Här samlar vi manus för konkurrenthantering och svar på invändningar.
            Strukturen är klar — innehåll läggs in snart.
          </p>
        </section>
      )}
    </div>
  );
}
