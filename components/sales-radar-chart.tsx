'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui';
import { AnimatedNumber } from '@/components/animated-number';
import type { RadarAxisKey, RadarAxisPoint, SalesRadarResult } from '@/lib/evolution-engine';

const CX = 180;
const CY = 160;
const MAX_R = 112;

function polarPoint(index: number, total: number, value01: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index / total) * Math.PI * 2;
  const r = Math.max(0.06, Math.min(1, value01)) * MAX_R;
  return {
    x: Math.round((CX + Math.cos(angle) * r) * 10) / 10,
    y: Math.round((CY + Math.sin(angle) * r) * 10) / 10,
  };
}

function labelAnchor(index: number, total: number): { x: number; y: number; anchor: 'middle' | 'start' | 'end' } {
  const angle = -Math.PI / 2 + (index / total) * Math.PI * 2;
  const r = MAX_R + 24;
  const x = Math.round((CX + Math.cos(angle) * r) * 10) / 10;
  const y = Math.round((CY + Math.sin(angle) * r) * 10) / 10;
  const cos = Math.cos(angle);
  const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
  return { x, y, anchor };
}

export function SalesRadarCard({
  radar,
  scopes,
  selectedScope,
  onSelectScope,
  compareBaseline = true,
}: {
  radar: SalesRadarResult;
  scopes: { id: string; label: string; badge?: string }[];
  selectedScope: string;
  onSelectScope: (id: string) => void;
  compareBaseline?: boolean;
}) {
  const [activeAxisKey, setActiveAxisKey] = useState<RadarAxisKey>('pace');
  const [showBaseline, setShowBaseline] = useState(compareBaseline);

  const axes = radar.axes;
  const n = axes.length;
  const selectedAxis: RadarAxisPoint = axes.find((a) => a.key === activeAxisKey) || axes[0];

  const currentPoly = axes
    .map((a, i) => {
      const p = polarPoint(i, n, a.available ? a.score / 100 : 0.08);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const baselinePoly = axes
    .map((a, i) => {
      const p = polarPoint(i, n, a.baselineScore / 100);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const ringLevels = [0.25, 0.5, 0.75, 1];

  return (
    <section className="card radar-card" aria-label="Sales Radar">
      <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="ll-kicker aqua">SALES RADAR · MULTI-DIMENSIONELL PULS</span>
          <div className="row" style={{ gap: 10, marginTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>{radar.displayName}</h2>
            <Badge tone={radar.overallScore >= 80 ? 'mint' : radar.overallScore >= 60 ? 'aqua' : 'gold'}>
              Radarindex <AnimatedNumber value={radar.overallScore} />/100
            </Badge>
            <span className="muted num" style={{ fontSize: 12 }}>
              {radar.availableAxesCount}/6 axlar verifierade
            </span>
          </div>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {scopes.length > 1 && (
            <div className="segmented" role="tablist" aria-label="Välj nivå på Sales Radar">
              {scopes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedScope === s.id}
                  className={selectedScope === s.id ? 'on' : ''}
                  onClick={() => onSelectScope(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={`btn btn-xs ${showBaseline ? 'btn-ghost' : 'btn-ghost'}`}
            onClick={() => setShowBaseline((b) => !b)}
            aria-pressed={showBaseline}
          >
            {showBaseline ? 'Dölj jämförelselinje' : 'Visa jämförelselinje'}
          </button>
        </div>
      </div>

      <div className="radar-layout">
        {/* Left: Crisp Polar SVG Radar */}
        <div className="radar-svg-wrap">
          <svg
            viewBox="0 0 360 320"
            className="radar-svg"
            role="img"
            aria-label={`Sales Radar för ${radar.displayName}`}
          >
            <defs>
              <radialGradient id="radar-fill-aqua" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="rgba(120, 240, 237, 0.36)" />
                <stop offset="100%" stopColor="rgba(56, 189, 248, 0.08)" />
              </radialGradient>
              <filter id="radar-glow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="rgba(85, 221, 224, 0.45)" />
              </filter>
            </defs>

            {/* Concentric grid polygons */}
            {ringLevels.map((lvl) => {
              const pts = axes
                .map((_, i) => {
                  const p = polarPoint(i, n, lvl);
                  return `${p.x},${p.y}`;
                })
                .join(' ');
              return (
                <polygon
                  key={lvl}
                  points={pts}
                  fill="none"
                  stroke={lvl === 0.75 ? 'rgba(85, 221, 224, 0.22)' : 'rgba(145, 160, 170, 0.14)'}
                  strokeWidth={lvl === 0.75 ? 1.15 : 0.9}
                  strokeDasharray={lvl === 0.75 ? '4 4' : undefined}
                />
              );
            })}

            {/* Radial spokes */}
            {axes.map((a, i) => {
              const outer = polarPoint(i, n, 1);
              const isSelected = a.key === selectedAxis.key;
              return (
                <line
                  key={a.key}
                  x1={CX}
                  y1={CY}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={isSelected ? 'rgba(120, 240, 237, 0.5)' : 'rgba(145, 160, 170, 0.16)'}
                  strokeWidth={isSelected ? 1.4 : 0.9}
                />
              );
            })}

            {/* Baseline comparison polygon */}
            {showBaseline && (
              <polygon
                points={baselinePoly}
                fill="rgba(145, 160, 170, 0.05)"
                stroke="rgba(145, 160, 170, 0.45)"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
            )}

            {/* Current live data polygon */}
            <polygon
              points={currentPoly}
              fill="url(#radar-fill-aqua)"
              stroke="#78F0ED"
              strokeWidth="2"
              strokeLinejoin="round"
              filter="url(#radar-glow)"
            />

            {/* Interactive axis nodes & labels */}
            {axes.map((a, i) => {
              const p = polarPoint(i, n, a.available ? a.score / 100 : 0.08);
              const lbl = labelAnchor(i, n);
              const isSelected = a.key === selectedAxis.key;
              return (
                <g
                  key={a.key}
                  className="radar-node-group"
                  onClick={() => setActiveAxisKey(a.key)}
                  onMouseEnter={() => setActiveAxisKey(a.key)}
                  style={{ cursor: 'pointer' }}
                >
                  {isSelected && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={10.5}
                      fill="rgba(120, 240, 237, 0.14)"
                      stroke="rgba(120, 240, 237, 0.42)"
                      strokeWidth="1"
                    />
                  )}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? 6.2 : 4.2}
                    fill={a.available ? (isSelected ? '#78F0ED' : '#55DDE0') : '#687883'}
                    stroke="#07090D"
                    strokeWidth="2"
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor={lbl.anchor}
                    dominantBaseline="middle"
                    className={`radar-axis-text ${isSelected ? 'active' : ''}`}
                  >
                    {a.shortLabel}
                  </text>
                  <text
                    x={lbl.x}
                    y={lbl.y + 13}
                    textAnchor={lbl.anchor}
                    dominantBaseline="middle"
                    className="radar-axis-score"
                  >
                    {a.available ? `${a.score}` : '—'}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="radar-legend-row">
            <span className="radar-legend-item">
              <span className="radar-swatch aqua" /> Aktuell nivå
            </span>
            {showBaseline && (
              <span className="radar-legend-item">
                <span className="radar-swatch base" /> Referens / målnivå
              </span>
            )}
          </div>
        </div>

        {/* Right: Clickable 6-axis breakdown + Deep inspector */}
        <div className="radar-inspector-col">
          <div className="radar-axes-list" role="list">
            {axes.map((a) => {
              const isSelected = a.key === selectedAxis.key;
              return (
                <button
                  key={a.key}
                  type="button"
                  className={`radar-axis-btn ${isSelected ? 'on' : ''}`}
                  onClick={() => setActiveAxisKey(a.key)}
                >
                  <div className="row-between" style={{ gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 620 }}>{a.label}</span>
                    <span className="num" style={{ fontSize: 12.5, fontWeight: 700, color: a.available ? 'var(--aqua-2)' : 'var(--mu)' }}>
                      {a.available ? `${a.score}/100` : 'Saknas'}
                    </span>
                  </div>
                  <div className="row-between" style={{ marginTop: 4, fontSize: 11.5, color: 'var(--mu)' }}>
                    <span className="num">{a.rawDisplay}</span>
                    {a.deltaDisplay && <span className="num">{a.deltaDisplay}</span>}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="radar-detail-box">
            <div className="row-between" style={{ gap: 8, marginBottom: 6 }}>
              <strong style={{ fontSize: 13.5 }}>{selectedAxis.label}</strong>
              <Badge tone={selectedAxis.kind === 'missing' ? 'default' : 'aqua'}>
                {selectedAxis.kind === 'fact'
                  ? 'FAKTISK DATA'
                  : selectedAxis.kind === 'calculation'
                    ? 'BERÄKNING'
                    : 'SAKNAR DATA'}
              </Badge>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--tx-2)', lineHeight: 1.55 }}>{selectedAxis.detailText}</p>
            <div className="row-between" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 11.5, color: 'var(--mu)' }}>
              <span>Uppmätt: <b style={{ color: 'var(--tx)' }} className="num">{selectedAxis.rawDisplay}</b></span>
              <span>Riktmärke: <b className="num">{selectedAxis.targetDisplay}</b></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
