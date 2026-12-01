'use client';

import { useId, useMemo } from 'react';
import { useApp } from './app-provider';

/**
 * Daily Pulse — dagens säljtakt som en ren SVG-pulskurva.
 *
 * Designprinciper lånade från ztd-charts (MIT): ren SVG utan runtime-beroenden,
 * en enda accentfärg, ärlig diskret data (trappsteg för timvis ackumulering),
 * inbyggd a11y-text och full respekt för reduced-motion / Tyst-läge.
 *
 * Noll animation frames — endast en GPU-vänlig CSS-puls på slutpunkten.
 */

const WIN_START = 8; // 08:00
const WIN_END = 21; // 21:00
const W = 200;
const H = 56;
const TOP = 8;
const BASE = 46; // x-axelns y-läge (under: tidsmarkörer)

export type DailyPulseInput = {
  /** Timstämplad försäljning { "13": { sales: 2 } } — aggregerad för teamet i chefsläge. */
  hourly?: Record<string, { sales?: number | null } | null> | null;
  /** Dagens totala försäljning (spegel mot `hourly` för ärlighet). */
  total: number;
  /** Dagens avtalsmål. */
  target: number;
  /** Nuvarande klockslag i Stockholm som decimaltal (t.ex. 13.5). */
  nowHour: number;
};

export type DailyPulseGeometry = {
  planPath: string;
  linePath: string;
  areaPath: string;
  nowX: number;
  endX: number;
  endY: number;
  expectedNow: number;
  hasData: boolean;
};

/** Ren geometriberäkning — testbar utan React. */
export function buildDailyPulseGeometry({ hourly, total, target, nowHour }: DailyPulseInput): DailyPulseGeometry {
  const span = WIN_END - WIN_START;
  const x = (h: number) => ((Math.min(WIN_END, Math.max(WIN_START, h)) - WIN_START) / span) * W;
  const yMax = Math.max(target, total, 1) * 1.12;
  const y = (v: number) => BASE - (Math.min(v, yMax) / yMax) * (BASE - TOP);
  const nowX = x(nowHour);
  const expectedNow = target * Math.min(1, Math.max(0, (nowHour - WIN_START) / span));

  // Planlinje: linjär takt från 08:00 mot målet vid 21:00.
  const planPath = `M 0 ${y(0)} L ${W} ${y(target)}`;

  // Faktisk kurva: trappsteg över observerade timmar, sedan ut till "nu".
  const buckets = Object.entries(hourly || {})
    .map(([h, b]) => ({ h: Number(h), sales: Number(b?.sales || 0) }))
    .filter((b) => Number.isInteger(b.h) && b.h >= 0 && b.h <= 23 && b.sales > 0)
    .sort((a, b) => a.h - b.h);

  let acc = 0;
  let d = `M 0 ${y(0)}`;
  let hasSteps = false;
  for (const b of buckets) {
    if (b.h >= WIN_END) continue;
    acc += b.sales;
    const stepX = Math.min(b.h + 1, nowHour > WIN_START ? Math.min(nowHour, WIN_END) : b.h + 1);
    const bx = x(stepX);
    d += ` L ${bx.toFixed(1)} ${y(acc - b.sales).toFixed(1)} L ${bx.toFixed(1)} ${y(acc).toFixed(1)}`;
    hasSteps = true;
  }
  // Dra alltid ut linjen till "nu" med senaste kända nivå (ärligt: inga hittills-timmar → platt/rak till total).
  const endX = Math.max(nowX, 0.1);
  const endVal = hasSteps ? acc : total;
  if (endX > 0) d += ` L ${endX.toFixed(1)} ${y(endVal).toFixed(1)}`;
  const endY = y(endVal);
  const areaPath = `${d} L ${endX.toFixed(1)} ${BASE} L 0 ${BASE} Z`;

  return { planPath, linePath: d, areaPath, nowX, endX, endY, expectedNow, hasData: total > 0 || hasSteps };
}

export function DailyPulse({ hourly, total, target, nowHour }: DailyPulseInput) {
  const { motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const uid = useId().replace(/:/g, '');

  const geom = useMemo(
    () => buildDailyPulseGeometry({ hourly, total, target, nowHour }),
    [hourly, total, target, nowHour],
  );

  const ahead = total >= geom.expectedNow;
  const accent = ahead ? 'var(--aqua-2)' : 'var(--aqua)';
  const label = `Dagens puls: ${total} av ${target} avtal, klockan ${Math.floor(nowHour)}.${ahead ? ' Före plan.' : ' Under plan.'}`;
  // HTML-positionerade element (dot/ring/labels) töjs aldrig — SVG:n bär bara kurvorna.
  const dotLeft = `${(geom.endX / W) * 100}%`;
  const dotTop = `${(geom.endY / H) * 100}%`;
  const nowLeft = `${(geom.nowX / W) * 100}%`;

  return (
    <div className="daily-pulse-wrap" role="img" aria-label={label}>
      <svg
        className="daily-pulse"
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`dp-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(85, 221, 224, 0.20)" />
            <stop offset="100%" stopColor="rgba(85, 221, 224, 0)" />
          </linearGradient>
        </defs>

        {/* Baslinje */}
        <line x1="0" y1={BASE} x2={W} y2={BASE} stroke="rgba(148, 163, 184, 0.16)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />

        {/* Plan */}
        <path d={geom.planPath} fill="none" stroke="rgba(148, 163, 184, 0.38)" strokeWidth="0.9" strokeDasharray="3 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

        {/* Faktiskt område + linje */}
        {geom.hasData && (
          <>
            <path d={geom.areaPath} fill={`url(#dp-area-${uid})`} stroke="none" />
            <path d={geom.linePath} fill="none" stroke={accent} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </>
        )}

        {/* Nu-markör */}
        {geom.nowX > 0.5 && geom.nowX < W - 0.5 && (
          <line x1={geom.nowX} y1={TOP - 2} x2={geom.nowX} y2={BASE} stroke="rgba(200, 212, 220, 0.30)" strokeWidth="0.7" strokeDasharray="2 2.4" vectorEffect="non-scaling-stroke" />
        )}
      </svg>

      {/* Slutpunkt + puls (HTML — förblir cirkulär på alla bredder) */}
      {geom.hasData && (
        <>
          <span className="daily-pulse-dot" style={{ left: dotLeft, top: dotTop, background: accent }} />
          {!quiet && (
            <span className="daily-pulse-ring" style={{ left: dotLeft, top: dotTop, borderColor: accent }} aria-hidden="true" />
          )}
        </>
      )}

      {/* Tidsmarkörer */}
      <div className="daily-pulse-ticks" aria-hidden="true">
        <span>08</span>
        <span>14</span>
        <span>21</span>
      </div>
      {geom.nowX > 14 && geom.nowX < W - 14 && (
        <span className="daily-pulse-now" style={{ left: nowLeft }} aria-hidden="true">nu</span>
      )}
    </div>
  );
}
