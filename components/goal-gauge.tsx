'use client';

import { useId } from 'react';
import { fmt } from '@/lib/calc';

export function GoalGauge({
  value,
  target,
  expectedRatio,
  label,
  unit = 'sälj',
  formatValue = (v) => fmt(v),
}: {
  value: number;
  target: number;
  /** Elapsed workdays / total workdays in the month (0..1). */
  expectedRatio?: number;
  label: string;
  unit?: string;
  formatValue?: (v: number) => string;
}) {
  const id = useId().replace(/:/g, '');
  const ratio = target > 0 ? Math.max(0, value / target) : 0;
  const clamped = Math.min(1, ratio);
  const pct = Math.round(ratio * 100);
  const cx = 100;
  const cy = 96;
  const r = 74;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - clamped);

  // Compute expected pace marker point along the semicircle (from PI to 0)
  const exp = expectedRatio !== undefined ? Math.max(0, Math.min(1, expectedRatio)) : null;
  const angle = exp !== null ? Math.PI * (1 - exp) : null;
  const tickInner = angle !== null ? { x: cx + (r - 8) * Math.cos(angle), y: cy - (r - 8) * Math.sin(angle) } : null;
  const tickOuter = angle !== null ? { x: cx + (r + 8) * Math.cos(angle), y: cy - (r + 8) * Math.sin(angle) } : null;

  const paceDiff = exp !== null ? pct - Math.round(exp * 100) : null;

  return (
    <div className="goal-gauge">
      <svg viewBox="0 0 200 112" className="goal-gauge-svg" role="img" aria-label={`${label}: ${pct}%`}>
        <defs>
          <linearGradient id={`gg-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#89F7F4" />
            <stop offset="55%" stopColor="#55DDE0" />
            <stop offset="100%" stopColor="#20BFC7" />
          </linearGradient>
          <filter id={`gg-glow-${id}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.6" floodColor="rgba(85, 221, 224, 0.42)" />
          </filter>
        </defs>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(148, 163, 184, 0.12)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={`url(#gg-${id})`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={dashOffset}
          filter={`url(#gg-glow-${id})`}
          style={{ transition: 'stroke-dashoffset 640ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        {tickInner && tickOuter && (
          <line
            x1={tickInner.x}
            y1={tickInner.y}
            x2={tickOuter.x}
            y2={tickOuter.y}
            stroke="rgba(248, 250, 252, 0.85)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}
        <text x={cx} y={cy - 18} textAnchor="middle" className="goal-gauge-pct">
          {pct}%
        </text>
        <text x={cx} y={cy - 1} textAnchor="middle" className="goal-gauge-cap">
          {formatValue(value)} / {formatValue(target)} {unit}
        </text>
      </svg>
      <div className="goal-gauge-foot">
        <span className="goal-gauge-lbl">{label}</span>
        {paceDiff !== null && (
          <span className={`goal-gauge-pace ${paceDiff >= 0 ? 'ahead' : 'behind'}`}>
            {paceDiff >= 0 ? `+${paceDiff}% vs idealtakt` : `${paceDiff}% vs idealtakt`}
          </span>
        )}
      </div>
    </div>
  );
}
