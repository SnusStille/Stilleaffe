'use client';

import { useId, useRef } from 'react';
import { AnimatedNumber } from './animated-number';
import { useApp } from './app-provider';

export type KpiTone = 'aqua' | 'mint' | 'violet' | 'amber' | 'neutral';

export function KpiSparkCard({
  label,
  value,
  format = (n) => Math.round(n).toLocaleString('sv-SE'),
  sub,
  delta,
  deltaTone,
  series = [],
  tone = 'aqua',
  accent,
  highlight,
}: {
  label: string;
  value: number;
  format?: (n: number) => string;
  sub?: React.ReactNode;
  delta?: string;
  deltaTone?: 'up' | 'down' | 'neutral';
  series?: number[];
  tone?: KpiTone;
  accent?: string;
  highlight?: boolean;
}) {
  const { reducedMotion, motionMode } = useApp();
  const cardRef = useRef<HTMLDivElement>(null);
  const gradId = useId().replace(/:/g, '');

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || motionMode === 'quiet') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  // Build real inline SVG sparkline path only when >= 2 genuine data points exist
  const cleanSeries = series.filter((n) => Number.isFinite(n));
  let linePath = '';
  let areaPath = '';
  let lastX = 0;
  let lastY = 0;
  if (cleanSeries.length >= 2) {
    const w = 160;
    const h = 34;
    const padY = 4;
    const min = Math.min(...cleanSeries);
    const max = Math.max(...cleanSeries);
    const span = max - min || 1;
    const pts = cleanSeries.map((v, i) => {
      const x = (i / (cleanSeries.length - 1)) * w;
      const y = h - padY - ((v - min) / span) * (h - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });
    linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
    areaPath = `${linePath} L${pts[pts.length - 1].x},${h} L0,${h} Z`;
    lastX = pts[pts.length - 1].x;
    lastY = pts[pts.length - 1].y;
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`kpi-spark tone-${tone}${highlight ? ' highlight' : ''}`}
      style={accent ? ({ '--kpi-accent': accent } as React.CSSProperties) : undefined}
    >
      <div className="kpi-spark-head">
        <span className="kpi-spark-label">
          <span className={`status-pip ${tone}`} aria-hidden="true" />
          {label}
        </span>
        {delta && (
          <span className={`kpi-spark-delta ${deltaTone || 'neutral'}`}>
            {delta}
          </span>
        )}
      </div>

      <div className="kpi-spark-val">
        <AnimatedNumber value={value} format={format} />
      </div>

      {sub && <div className="kpi-spark-sub">{sub}</div>}

      {cleanSeries.length >= 2 ? (
        <div className="kpi-spark-viz" aria-hidden="true">
          <svg viewBox="0 0 160 34" preserveAspectRatio="none" className="kpi-spark-svg">
            <defs>
              <linearGradient id={`ksg-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--kpi-accent, var(--cyan))" stopOpacity="0.26" />
                <stop offset="100%" stopColor="var(--kpi-accent, var(--cyan))" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#ksg-${gradId})`} />
            <path d={linePath} fill="none" stroke="var(--kpi-accent, var(--cyan))" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={lastX} cy={lastY} r="2.4" fill="var(--kpi-accent, var(--cyan))" />
          </svg>
        </div>
      ) : (
        <div className="kpi-spark-rule" aria-hidden="true" />
      )}
    </div>
  );
}
