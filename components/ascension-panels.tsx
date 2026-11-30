'use client';

import { useState } from 'react';
import type {
  GapAnalysis,
  MomentumProfile,
  PredictivePerformanceReport,
  TeamConnectionsReport,
} from '@/lib/ascension';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { SpotlightSurface } from './experience-primitives';
import { Badge, Progress } from './ui';

export function GapAnalyzerCard({
  gap,
  title = 'Gap Analyzer · Vägen till månadsmålet',
}: {
  gap: GapAnalysis;
  title?: string;
}) {
  return (
    <SpotlightSurface className="card ll-gap-card" ariaLabel={title}>
      <div className="row-between" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker aqua" style={{ margin: 0 }}>GAP ANALYZER</span>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>{title}</h3>
        </div>
        <Badge tone={gap.remainingSales === 0 && gap.remainingTb === 0 ? 'mint' : 'aqua'}>
          {gap.statusText}
        </Badge>
      </div>

      {/* Unified Dual-Track Visual Comparison */}
      <div className="grid g-2" style={{ gap: 14, marginBottom: 14 }}>
        <div className="ll-gap-track">
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>Antal avtal (Resultat vs Mål)</span>
            <b className="num" style={{ fontSize: 13 }}>
              {fmt(gap.actualSales)} / {fmt(gap.targetSales)} ({gap.salesPct}%)
            </b>
          </div>
          <Progress value={gap.salesPct} tone="aqua" />
          <div className="row-between" style={{ fontSize: 12, marginTop: 6 }}>
            <span className="muted">Återstående avtal</span>
            <b className="num">{fmt(gap.remainingSales)} st</b>
          </div>
        </div>

        <div className="ll-gap-track">
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>TB (Resultat vs Mål)</span>
            <b className="num" style={{ fontSize: 13 }}>
              {fmtMoney(gap.actualTb)} / {fmtMoney(gap.targetTb)} ({gap.tbPct}%)
            </b>
          </div>
          <Progress value={gap.tbPct} tone="aqua" />
          <div className="row-between" style={{ fontSize: 12, marginTop: 6 }}>
            <span className="muted">Återstående TB</span>
            <b className="num">{fmtMoney(gap.remainingTb)}</b>
          </div>
        </div>
      </div>

      {/* Compact Required Pace Strip */}
      <div className="ll-gap-strip num">
        <div>
          <span>Nödvändig takt / dag</span>
          <b>{gap.neededSalesPerDay != null ? `${f1(gap.neededSalesPerDay)} avtal` : '—'}</b>
        </div>
        <div>
          <span>Nödvändig takt / timme</span>
          <b>{gap.neededSalesPerHour != null ? `${f1(gap.neededSalesPerHour)} avtal/h` : 'Lägg till planerade timmar'}</b>
        </div>
        <div>
          <span>Återstående planerade timmar</span>
          <b>{gap.remainingPlannedHours != null ? `${f1(gap.remainingPlannedHours)} h` : `${gap.remainingWorkdays} arbetsdagar`}</b>
        </div>
      </div>
    </SpotlightSurface>
  );
}

export function PredictivePerformanceCard({
  report,
  focusUsername,
}: {
  report: PredictivePerformanceReport;
  focusUsername?: string;
}) {
  const [showIndividuals, setShowIndividuals] = useState(Boolean(focusUsername));

  const mainRow =
    (focusUsername && report.individuals.find((r) => r.username === focusUsername)) || report.team;
  const confTone =
    mainRow.confidence === 'high' ? 'mint' : mainRow.confidence === 'medium' ? 'gold' : 'red';

  return (
    <SpotlightSurface className="card ll-pred-card" ariaLabel="Predictive Performance">
      <div className="row-between" style={{ gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div>
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="ll-kicker aqua" style={{ margin: 0 }}>PREDICTIVE PERFORMANCE</span>
            <Badge tone={confTone}>{report.dataQualityLabel}</Badge>
          </div>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>
            Prognos för månadsslut · {mainRow.displayName}
          </h3>
        </div>
        {report.individuals.length > 0 && (
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setShowIndividuals((v) => !v)}
            aria-expanded={showIndividuals}
          >
            {showIndividuals ? 'Dölj per säljare' : 'Visa team & säljare'}
          </button>
        )}
      </div>

      <div className="ll-pred-hero num">
        <div>
          <span className="muted" style={{ fontSize: 12 }}>Förväntade avtal</span>
          <b style={{ fontSize: 22 }}>
            {mainRow.projectedSales != null ? `${fmt(mainRow.projectedSales)} st` : '—'}
          </b>
          <span className="muted" style={{ fontSize: 11.5 }}>
            {mainRow.rangeLowSales != null && mainRow.rangeHighSales != null
              ? `Intervall ${fmt(mainRow.rangeLowSales)}–${fmt(mainRow.rangeHighSales)} (mål ${fmt(mainRow.targetSales)})`
              : mainRow.note}
          </span>
        </div>
        <div>
          <span className="muted" style={{ fontSize: 12 }}>Förväntat TB</span>
          <b style={{ fontSize: 22 }}>
            {mainRow.projectedTb != null ? fmtMoney(mainRow.projectedTb) : '—'}
          </b>
          <span className="muted" style={{ fontSize: 11.5 }}>
            {mainRow.hoursModeUsed === 'hours_capacity'
              ? 'Beräknat via arbetstid + kvarvarande timmar'
              : 'Beräknat via kalendertakt'}
          </span>
        </div>
      </div>

      {showIndividuals && (
        <div className="ll-pred-table">
          {[report.team, ...report.individuals].map((row) => (
            <div key={row.username} className="ll-pred-row num">
              <span style={{ fontWeight: row.username === 'team' ? 700 : 500 }}>{row.displayName}</span>
              <span>Nu {fmt(row.actualSales)}/{fmt(row.targetSales)}</span>
              <span>
                Prognos:{' '}
                <b>
                  {row.projectedSales != null
                    ? `${fmt(row.projectedSales)} (${fmt(row.rangeLowSales || 0)}–${fmt(row.rangeHighSales || 0)})`
                    : 'Otillräcklig data'}
                </b>
              </span>
              <span>{row.projectedTb != null ? fmtMoney(row.projectedTb) : '—'}</span>
            </div>
          ))}
        </div>
      )}

      <p className="muted" style={{ fontSize: 11.5, marginTop: 10, lineHeight: 1.45 }}>
        {report.disclaimer} {mainRow.note}
      </p>
    </SpotlightSurface>
  );
}

export function MomentumCard({ profiles }: { profiles: MomentumProfile[] }) {
  return (
    <SpotlightSurface className="card ll-mom-card" ariaLabel="Momentum Engine">
      <div className="row-between" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker mint" style={{ margin: 0 }}>MOMENTUM ENGINE</span>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>
            Utveckling över tid mot egen historik
          </h3>
        </div>
        <span className="muted" style={{ fontSize: 12 }}>Verkliga förändringar · Inga påhittade poäng</span>
      </div>

      <div className="stack" style={{ gap: 10 }}>
        {profiles.map((p) => {
          const tone =
            p.direction === 'improving'
              ? 'mint'
              : p.direction === 'declining'
                ? 'gold'
                : p.direction === 'stable'
                  ? 'aqua'
                  : 'red';
          return (
            <div key={p.username} className="ll-mom-row">
              <div className="row-between" style={{ gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <b style={{ fontSize: 14 }}>{p.displayName}</b>
                  <Badge tone={tone}>{p.directionLabel}</Badge>
                </div>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  {p.baselineWindowLabel} → {p.recentWindowLabel}
                </span>
              </div>
              <p className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>{p.summary}</p>
              {p.direction !== 'insufficient' && (
                <div className="ll-mom-metrics num">
                  <div>
                    <span>Sälj / dag</span>
                    <b>
                      {f1(p.recentSalesPerDay || 0)} ({p.salesPerDayDeltaPct != null ? `${p.salesPerDayDeltaPct >= 0 ? '+' : ''}${p.salesPerDayDeltaPct}%` : '—'})
                    </b>
                  </div>
                  <div>
                    <span>Sälj / timme</span>
                    <b>
                      {p.recentSalesPerHour != null ? f1(p.recentSalesPerHour) : '—'}{' '}
                      {p.salesPerHourDeltaPct != null ? `(${p.salesPerHourDeltaPct >= 0 ? '+' : ''}${p.salesPerHourDeltaPct}%)` : ''}
                    </b>
                  </div>
                  <div>
                    <span>Snitt-TB / avtal</span>
                    <b>
                      {p.recentAvgTb != null ? fmtMoney(p.recentAvgTb) : '—'}{' '}
                      {p.avgTbDeltaPct != null ? `(${p.avgTbDeltaPct >= 0 ? '+' : ''}${p.avgTbDeltaPct}%)` : ''}
                    </b>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SpotlightSurface>
  );
}

export function TeamConnectionsCard({ report }: { report: TeamConnectionsReport }) {
  return (
    <SpotlightSurface className="card ll-conn-card" ariaLabel="Team Connections">
      <div className="row-between" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker aqua" style={{ margin: 0 }}>TEAM CONNECTIONS</span>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>
            Statistiska samband i arbetssätt &amp; resultat
          </h3>
        </div>
        <Badge tone="ice">Korrelation ≠ orsakssamband</Badge>
      </div>

      <div className="grid g-3" style={{ gap: 12 }}>
        {report.signals.map((sig) => (
          <div key={sig.id} className="ll-conn-box">
            <div className="row-between" style={{ gap: 6, marginBottom: 6 }}>
              <b style={{ fontSize: 13.5 }}>{sig.pairLabel}</b>
              <Badge tone={sig.reliable ? 'aqua' : 'gold'}>{sig.strengthLabel}</Badge>
            </div>
            <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.5, marginBottom: 8 }}>
              {sig.summary}
            </p>
            <div className="row-between" style={{ fontSize: 11.5 }}>
              <span className="muted">Urval: {sig.sampleSize} dgr</span>
              <span className="muted">{sig.correlationR != null ? `r = ${sig.correlationR}` : 'n < 5'}</span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4, lineHeight: 1.4 }}>
              {sig.cautionNote}
            </div>
          </div>
        ))}
      </div>

      <p className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>{report.disclaimer}</p>
    </SpotlightSurface>
  );
}
