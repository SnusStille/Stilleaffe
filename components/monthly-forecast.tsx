'use client';

import { useId, useState } from 'react';
import { Badge } from '@/components/ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { MonthlyForecast } from '@/lib/analytics';

export function MonthlyForecastCard({
  teamForecast,
  personalForecast,
  personalLabel = 'Min',
  monthLabelText,
  defaultScope = 'personal',
}: {
  teamForecast: MonthlyForecast;
  personalForecast?: MonthlyForecast | null;
  personalLabel?: string;
  monthLabelText: string;
  defaultScope?: 'personal' | 'team';
}) {
  const hasPersonal = Boolean(personalForecast);
  const [scope, setScope] = useState<'personal' | 'team'>(
    defaultScope === 'personal' && hasPersonal ? 'personal' : 'team',
  );
  const uid = useId().replace(/:/g, '');

  const active = scope === 'personal' && personalForecast ? personalForecast : teamForecast;
  const reliable = active.reliable && active.projectedSales != null;
  const projected = reliable ? active.projectedSales! : active.currentSales;
  const target = Math.max(0, active.targetSales);
  const current = Math.max(0, active.currentSales);

  const scaleMax = Math.max(1, target, projected, current) * 1.08;
  const actualPct = Math.min(100, Math.round((current / scaleMax) * 1000) / 10);
  const projPct = reliable ? Math.min(100, Math.round((projected / scaleMax) * 1000) / 10) : actualPct;
  const targetPct = Math.min(100, Math.round((target / scaleMax) * 1000) / 10);

  const dayRatio = Math.max(
    0.08,
    Math.min(0.92, active.effectiveDays / Math.max(1, active.totalWorkdays)),
  );
  const W = 420;
  const H = 74;
  const padL = 8;
  const padR = 14;
  const padT = 14;
  const padB = 10;
  const iw = W - padL - padR;
  const ih = H - padT - padB;
  const yOf = (v: number) => padT + ih - Math.max(0, Math.min(1, v / scaleMax)) * ih;

  const nowX = padL + dayRatio * iw;
  const startY = yOf(0);
  const nowY = yOf(current);
  const projY = yOf(projected);
  const targetY = yOf(target);

  const c1x = padL + (nowX - padL) * 0.48;
  const actualPath = `M${padL},${startY} C${c1x},${startY} ${c1x},${nowY} ${nowX},${nowY}`;
  const actualArea = `${actualPath} L${nowX},${startY} L${padL},${startY} Z`;

  const p1x = nowX + (W - padR - nowX) * 0.45;
  const projPath = `M${nowX},${nowY} C${p1x},${nowY} ${p1x},${projY} ${W - padR},${projY}`;

  const diffToTarget = reliable ? projected - target : current - target;
  const statusBadge = (() => {
    if (active.status === 'achieved') return { tone: 'mint' as const, text: 'Mål nått' };
    if (!reliable) return { tone: 'default' as const, text: 'Behöver ≥ 2 dgr' };
    if (active.status === 'ahead') {
      return { tone: 'mint' as const, text: diffToTarget > 0 ? `Före mål (+${fmt(diffToTarget)})` : 'Före mål' };
    }
    if (active.status === 'on_pace') return { tone: 'ice' as const, text: 'I fas med mål' };
    return {
      tone: 'gold' as const,
      text: `${active.salesForecastPct ?? 0}% (${diffToTarget < 0 ? `−${fmt(Math.abs(diffToTarget))}` : diffToTarget})`,
    };
  })();

  const isHealthy = active.status === 'achieved' || active.status === 'ahead' || active.status === 'on_pace';
  const strokePrimary = scope === 'team' ? '#34d399' : '#38bdf8';
  const strokeGlow = isHealthy ? strokePrimary : '#fbbf24';
  const avgTbPerSale = current > 0 ? Math.round(active.currentTb / current) : null;
  const projLabelY = Math.abs(projY - targetY) < 13 ? (projY >= targetY ? Math.min(H - 6, projY + 13) : Math.max(11, projY - 8)) : Math.max(11, projY - 7);

  return (
    <section className="card ll-forecast-card" aria-label="Monthly Forecast">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div>
          <span className={`ll-kicker ${scope === 'team' ? 'mint' : 'ice'}`}>
            <span className="live-dot" style={scope === 'personal' ? { background: 'var(--ice)', boxShadow: '0 0 10px rgba(56, 189, 248, 0.7)' } : undefined} />
            Monthly Forecast · {monthLabelText}
          </span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
            {scope === 'team' ? 'Lagets slutprognos' : `${personalLabel} slutprognos`}
          </h2>
        </div>

        <div className="row" style={{ gap: 8 }}>
          {hasPersonal && (
            <div className="segmented" role="group" aria-label="Välj prognosnivå">
              <button
                type="button"
                className={scope === 'personal' ? 'on' : ''}
                onClick={() => setScope('personal')}
              >
                {personalLabel === 'Min' ? 'Jag' : personalLabel}
              </button>
              <button
                type="button"
                className={scope === 'team' ? 'on' : ''}
                onClick={() => setScope('team')}
              >
                Lag
              </button>
            </div>
          )}
          <Badge tone={statusBadge.tone}>{statusBadge.text}</Badge>
        </div>
      </div>

      {/* Signature 32 -> 48 · mål 50 readout */}
      <div className="ll-fc-hero">
        <div className="ll-fc-equation">
          <div className="ll-fc-step">
            <span className="ll-fc-num">{fmt(current)}</span>
            <span className="ll-fc-lbl">sålda</span>
          </div>
          <span className="ll-fc-arrow" aria-hidden="true">→</span>
          <div className="ll-fc-step">
            <span
              className="ll-fc-num"
              style={{
                color: !reliable
                  ? 'var(--mu)'
                  : isHealthy
                    ? strokePrimary
                    : 'var(--amber)',
              }}
            >
              {reliable ? fmt(projected) : '—'}
            </span>
            <span className="ll-fc-lbl">prognos</span>
          </div>
          <span className="ll-fc-dot" aria-hidden="true">·</span>
          <div className="ll-fc-step">
            <span className="ll-fc-num muted-num">{fmt(target)}</span>
            <span className="ll-fc-lbl">mål</span>
          </div>
        </div>

        <div className="ll-fc-tb">
          <span>
            {reliable && active.projectedTb != null
              ? `~${fmtMoney(active.projectedTb)}`
              : fmtMoney(active.currentTb)}
          </span>
          <small>
            {reliable
              ? `Prognos TB · mål ${fmtMoney(active.targetTb)}`
              : avgTbPerSale != null
                ? `Snitt ${fmtMoney(avgTbPerSale)}/affär · ≥ 2 dgr krävs`
                : 'Prognos aktiveras efter 2 loggade dagar'}
          </small>
        </div>
      </div>

      {/* ForecastIQ-inspired Trajectory Curve + Bullet Gauge */}
      <div className="ll-fc-visual">
        <svg
          className="ll-fc-svg"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`fcArea-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokePrimary} stopOpacity="0.24" />
              <stop offset="100%" stopColor={strokePrimary} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Ideal linear goal pace line */}
          <line
            x1={padL}
            y1={startY}
            x2={W - padR}
            y2={targetY}
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth="1"
          />

          {/* Horizontal goal horizon */}
          <line
            x1={padL}
            x2={W - padR}
            y1={targetY}
            y2={targetY}
            stroke="rgba(255, 255, 255, 0.16)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <text
            x={padL + 2}
            y={Math.max(10, targetY - 4)}
            textAnchor="start"
            fontSize="9.5"
            fontWeight="600"
            fill="rgba(203, 213, 225, 0.65)"
          >
            Mål {fmt(target)}
          </text>

          {/* Today vertical marker */}
          <line
            x1={nowX}
            x2={nowX}
            y1={padT - 4}
            y2={startY}
            stroke="rgba(255, 255, 255, 0.1)"
            strokeWidth="1"
          />

          {/* Actual curve + soft fill */}
          <path d={actualArea} fill={`url(#fcArea-${uid})`} />
          <path
            d={actualPath}
            fill="none"
            stroke={strokePrimary}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Projected dashed trajectory */}
          {reliable && (
            <>
              <path
                d={projPath}
                fill="none"
                stroke={strokeGlow}
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
                opacity="0.9"
              />
              <circle cx={W - padR} cy={projY} r="4.5" fill={strokeGlow} opacity="0.26" />
              <circle cx={W - padR} cy={projY} r="2.7" fill={strokeGlow} stroke="#04060b" strokeWidth="1" />
              <text
                x={W - padR}
                y={projLabelY}
                textAnchor="end"
                fontSize="9.5"
                fontWeight="700"
                fill={strokeGlow}
              >
                ~{fmt(projected)}
              </text>
            </>
          )}

          {/* Current node */}
          <circle cx={nowX} cy={nowY} r="3.4" fill="#f8fafc" stroke={strokePrimary} strokeWidth="2" />
        </svg>

        {/* Precision Bullet Trajectory Bar */}
        <div className="ll-fc-bullet" role="img" aria-label={`Nuvarande ${current}, prognos ${reliable ? projected : 'ej klar'}, mål ${target}`}>
          {reliable && projPct > actualPct && (
            <div
              className={`ll-fc-bullet-proj ${isHealthy ? (scope === 'team' ? 'mint' : 'ice') : 'amber'}`}
              style={{ width: `${projPct}%` }}
            />
          )}
          <div
            className={`ll-fc-bullet-now ${scope === 'team' ? 'mint' : 'ice'}`}
            style={{ width: `${actualPct}%` }}
          />
          {target > 0 && (
            <div
              className="ll-fc-bullet-goal"
              style={{ left: `${targetPct}%` }}
              title={`Mål: ${fmt(target)} sälj`}
            />
          )}
        </div>
      </div>

      {/* Minimal 3-metric footer */}
      <div className="ll-card-foot">
        <div>
          <div className="ll-card-foot-label">Nuvarande takt</div>
          <div className="ll-card-foot-val">
            {active.paceSalesPerDay != null ? `${f1(active.paceSalesPerDay)} / dag` : '—'}
          </div>
        </div>
        <div>
          <div className="ll-card-foot-label">Kvar av månaden</div>
          <div className="ll-card-foot-val">{active.remainingWorkdays} arbetsdgr</div>
        </div>
        <div>
          <div className="ll-card-foot-label">{active.neededSalesPerDay === 0 ? 'Status' : 'Behov / dag'}</div>
          <div
            className="ll-card-foot-val"
            style={{ color: active.neededSalesPerDay === 0 ? 'var(--mint)' : undefined }}
          >
            {active.neededSalesPerDay === 0
              ? 'Mål uppnått'
              : active.neededSalesPerDay != null
                ? `${f1(active.neededSalesPerDay)} / dag`
                : '—'}
          </div>
        </div>
      </div>
    </section>
  );
}
