'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import {
  MOTIVATION_CATEGORIES,
  MOTIVATION_QUOTES,
  type MotivationCategory,
  type MotivationQuote,
} from '@/lib/motivation-quotes';

type LaneDirection = 'ltr' | 'rtl' | 'diag-ltr' | 'diag-rtl';
type LaneTier = 'lead' | 'mid' | 'whisper';

type LaneSpec = {
  id: number;
  topPct: number;
  direction: LaneDirection;
  durationSec: number;
  delaySec: number;
  tier: LaneTier;
  accentAqua: boolean;
  mobileHidden?: boolean;
};

const LANES: readonly LaneSpec[] = [
  { id: 0, topPct: 6, direction: 'ltr', durationSec: 28, delaySec: -4, tier: 'whisper', accentAqua: false },
  { id: 1, topPct: 17, direction: 'rtl', durationSec: 23, delaySec: -11, tier: 'lead', accentAqua: true },
  { id: 2, topPct: 29, direction: 'diag-ltr', durationSec: 31, delaySec: -17, tier: 'mid', accentAqua: false, mobileHidden: true },
  { id: 3, topPct: 41, direction: 'ltr', durationSec: 21, delaySec: -7, tier: 'lead', accentAqua: false },
  { id: 4, topPct: 53, direction: 'diag-rtl', durationSec: 26, delaySec: -14, tier: 'mid', accentAqua: true },
  { id: 5, topPct: 65, direction: 'rtl', durationSec: 33, delaySec: -20, tier: 'whisper', accentAqua: false, mobileHidden: true },
  { id: 6, topPct: 77, direction: 'ltr', durationSec: 24, delaySec: -9, tier: 'lead', accentAqua: true },
  { id: 7, topPct: 88, direction: 'rtl', durationSec: 29, delaySec: -15, tier: 'mid', accentAqua: false, mobileHidden: true },
];

function buildShuffledIndices(count: number, seedOffset = 0): number[] {
  const arr = Array.from({ length: count }, (_, i) => i);
  // Deterministic start rotation + Fisher-Yates shuffle
  for (let i = arr.length - 1; i > 0; i--) {
    const r = Math.floor(((Math.random() + ((i + seedOffset) % 7) * 0.03) % 1) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[r];
    arr[r] = tmp;
  }
  return arr;
}

export default function MotivationPage() {
  const { motionMode, reducedMotion } = useApp();
  const prefersCalm = reducedMotion || motionMode === 'quiet';

  const [categoryFilter, setCategoryFilter] = useState<'Alla' | MotivationCategory>('Alla');
  const [calmMode, setCalmMode] = useState<boolean>(prefersCalm);
  const [paused, setPaused] = useState<boolean>(false);
  const [tabHidden, setTabHidden] = useState<boolean>(false);
  const [laneEpoch, setLaneEpoch] = useState<number>(0);

  const pool = useMemo<readonly MotivationQuote[]>(() => {
    if (categoryFilter === 'Alla') return MOTIVATION_QUOTES;
    return MOTIVATION_QUOTES.filter((q) => q.category === categoryFilter);
  }, [categoryFilter]);

  const deckRef = useRef<{ indices: number[]; cursor: number }>({
    indices: [],
    cursor: 0,
  });

  const drawNextQuote = useCallback(
    (src: readonly MotivationQuote[]): MotivationQuote => {
      const len = src.length;
      if (len === 0) return MOTIVATION_QUOTES[0];
      if (deckRef.current.indices.length !== len || deckRef.current.cursor >= len) {
        deckRef.current = { indices: buildShuffledIndices(len), cursor: 0 };
      }
      const idx = deckRef.current.indices[deckRef.current.cursor++];
      return src[idx] || src[0];
    },
    [],
  );

  const [laneQuotes, setLaneQuotes] = useState<MotivationQuote[]>(() => {
    const startIdx = buildShuffledIndices(MOTIVATION_QUOTES.length, 3);
    return LANES.map((_, i) => MOTIVATION_QUOTES[startIdx[i % startIdx.length]]);
  });

  const [spotlight, setSpotlight] = useState<MotivationQuote>(() => MOTIVATION_QUOTES[0]);
  const [spotlightKey, setSpotlightKey] = useState<number>(1);
  const [streamFlash, setStreamFlash] = useState<boolean>(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Sync automatic calm mode if user turns on OS reduced motion or Quiet app mode
  useEffect(() => {
    if (prefersCalm) setCalmMode(true);
  }, [prefersCalm]);

  // Pause floating animations cleanly when browser tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setTabHidden(Boolean(document.hidden));
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Re-draw fresh quotes when category filter changes
  useEffect(() => {
    deckRef.current = { indices: buildShuffledIndices(pool.length), cursor: 0 };
    setLaneQuotes(LANES.map(() => drawNextQuote(pool)));
    setSpotlight(drawNextQuote(pool));
    setSpotlightKey((k) => k + 1);
    setLaneEpoch((e) => e + 1);
  }, [pool, drawNextQuote]);

  const advanceLane = useCallback(
    (laneIndex: number) => {
      setLaneQuotes((prev) => {
        const next = [...prev];
        next[laneIndex] = drawNextQuote(pool);
        return next;
      });
    },
    [drawNextQuote, pool],
  );

  const showNewQuote = useCallback(() => {
    const fresh = drawNextQuote(pool);
    setSpotlight(fresh);
    setSpotlightKey((k) => k + 1);
    if (!calmMode) {
      setLaneQuotes((prev) =>
        prev.map((q, idx) => (idx === 1 || idx === 3 ? drawNextQuote(pool) : q)),
      );
      setStreamFlash(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setStreamFlash(false), 4500);
    }
  }, [calmMode, drawNextQuote, pool]);

  // Gentle auto-advance in calm mode every 8s when active & not paused
  useEffect(() => {
    if (!calmMode || paused || tabHidden) return;
    const timer = window.setInterval(() => {
      setSpotlight(drawNextQuote(pool));
      setSpotlightKey((k) => k + 1);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [calmMode, paused, tabHidden, drawNextQuote, pool]);

  const effectivePaused = paused || tabHidden;

  return (
    <div className="ll-page mot-page">
      <header className="mot-header">
        <div>
          <span className="ll-kicker aqua">
            <span className="live-dot aqua" /> MOTIVATION
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Din inställning avgör nästa steg.</h1>
        </div>

        <div className="mot-filter-row" role="group" aria-label="Välj fokusområde">
          <button
            type="button"
            className={`mot-chip ${categoryFilter === 'Alla' ? 'on' : ''}`}
            onClick={() => setCategoryFilter('Alla')}
          >
            Alla
          </button>
          {MOTIVATION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`mot-chip ${categoryFilter === cat ? 'on' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      <section
        className={`mot-stage ${calmMode ? 'is-calm' : 'is-stream'} ${effectivePaused ? 'is-paused' : ''}`}
        aria-label="Motiverande flöde"
        aria-live={calmMode ? 'polite' : 'off'}
      >
        <div className="mot-ambient" aria-hidden="true" />

        {calmMode ? (
          <div className="mot-calm-center">
            <div key={spotlightKey} className="mot-calm-card">
              <span className="mot-calm-cat">{spotlight.category}</span>
              <blockquote className="mot-calm-quote">“{spotlight.text}”</blockquote>
            </div>
          </div>
        ) : (
          <div className="mot-lanes" key={laneEpoch}>
            {LANES.map((lane, idx) => {
              const quote = laneQuotes[idx] || MOTIVATION_QUOTES[idx];
              return (
                <div
                  key={`${lane.id}-${laneEpoch}`}
                  className={[
                    'mot-lane',
                    `dir-${lane.direction}`,
                    `tier-${lane.tier}`,
                    lane.accentAqua ? 'has-aqua' : '',
                    lane.mobileHidden ? 'mot-hide-sm' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    top: `${lane.topPct}%`,
                    animationDuration: `${lane.durationSec}s`,
                    animationDelay: `${lane.delaySec}s`,
                  }}
                  onAnimationIteration={() => advanceLane(idx)}
                >
                  <button
                    type="button"
                    className="mot-pill"
                    onClick={() => {
                      setSpotlight(quote);
                      setSpotlightKey((k) => k + 1);
                      setCalmMode(true);
                    }}
                    title={`${quote.category} — klicka för att fokusera på denna mening`}
                  >
                    <span className="mot-pill-text">{quote.text}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {!calmMode && streamFlash && (
          <div className="mot-flash-overlay" key={`flash-${spotlightKey}`}>
            <button
              type="button"
              className="mot-flash-card"
              onClick={() => {
                setStreamFlash(false);
                setCalmMode(true);
              }}
              title="Klicka för att visa i lugnt fokusläge"
            >
              <span className="mot-calm-cat">{spotlight.category}</span>
              <span className="mot-flash-quote">“{spotlight.text}”</span>
            </button>
          </div>
        )}
      </section>

      <footer className="mot-controls" aria-label="Kontroller för motivation">
        <div className="mot-controls-group">
          {!calmMode && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
            >
              <Icon name={paused ? 'play' : 'pause'} size={14} />
              {paused ? 'Starta igen' : 'Pausa rörelse'}
            </button>
          )}

          {calmMode && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
            >
              <Icon name={paused ? 'play' : 'pause'} size={14} />
              {paused ? 'Återuppta växling' : 'Stanna vid denna'}
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={showNewQuote}
          >
            <Icon name="sparkles" size={14} /> Ny mening
          </button>

          <button
            type="button"
            className={`btn btn-sm ${calmMode ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => {
              setStreamFlash(false);
              setCalmMode((c) => !c);
            }}
            aria-pressed={calmMode}
          >
            {calmMode ? 'Visa rörligt flöde' : 'Lugnt läge'}
          </button>
        </div>

        {prefersCalm && !calmMode && (
          <span className="mot-pool-note">Reducerad rörelse aktiv i systemet</span>
        )}
      </footer>
    </div>
  );
}
