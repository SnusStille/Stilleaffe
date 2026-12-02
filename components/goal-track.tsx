'use client';

import { useEffect, useRef, useState } from 'react';
import { useOptionalApp } from './app-provider';
import { buildGoalTrack } from '@/lib/goal-track';
import { fmt } from '@/lib/calc';

/**
 * Målprogression med milstolpar. Visar hur nära nästa mål man är utan att kräva
 * analys av diagram. Animationen är ren presentation: siffror och procent kommer
 * från befintliga värden och ändras aldrig av rörelsen.
 *
 * - Fyllnadsanimation via CSS-transition (ingen loop, ingen RAF-kedja).
 * - Quiet-läge & prefers-reduced-motion: ingen animation alls.
 * - En milstolpe som nås under sessionen får en kort, diskret puls (ingen ljud).
 */
export function GoalTrack({
  value,
  target,
  unit = 'avtal',
  tone = 'aqua',
  ariaLabel,
}: {
  value: number;
  target: number;
  unit?: string;
  tone?: 'aqua' | 'ice' | 'gold' | 'mint';
  ariaLabel?: string;
}) {
  const app = useOptionalApp();
  const quiet = !app || app.motionMode === 'quiet' || app.reducedMotion;
  const state = buildGoalTrack({ value, target });

  // Pulsar endast för milstolpar som nåtts efter första render (inte vid sidladdning).
  const [justReached, setJustReached] = useState<number | null>(null);
  const prevReached = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevReached.current;
    prevReached.current = state.reachedCount;
    if (prev == null || quiet) return;
    if (state.reachedCount > prev) {
      const newly = state.marks.filter((m) => m.reached).at(-1);
      if (!newly) return;
      setJustReached(newly.percent);
      const t = window.setTimeout(() => setJustReached(null), 1400);
      return () => window.clearTimeout(t);
    }
  }, [state.reachedCount, state.marks, quiet]);

  const footLeft = state.goalReached
    ? 'Målet nått'
    : state.next
      ? `Nästa ${state.next.percent}% · ${fmt(state.next.remaining)} ${unit} kvar`
      : `${fmt(state.remaining)} ${unit} kvar`;

  return (
    <div className={`goal-track tone-${tone}${quiet ? ' is-quiet' : ''}${state.goalReached ? ' is-done' : ''}`}>
      <div
        className="goal-track-rail"
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(state.percent)}
      >
        <span className="goal-track-fill" style={{ width: `${state.percent}%` }} />
        {state.marks.map((m) => (
          <span
            key={m.percent}
            className={`goal-track-mark${m.reached ? ' on' : ''}${justReached === m.percent ? ' pop' : ''}`}
            style={{ left: `${m.percent}%` }}
            title={`${m.percent}% · ${fmt(m.threshold)} ${unit}${m.reached ? ' · nådd' : ''}`}
            aria-hidden="true"
          />
        ))}
      </div>
      <div className="goal-track-foot num">
        <span>{footLeft}</span>
        <span className="goal-track-count" title="Milstolpar nådda">
          {state.reachedCount}/{state.marks.length}
        </span>
      </div>
    </div>
  );
}
