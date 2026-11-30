'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Progress } from '@/components/ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { SmartGoalSnapshot } from '@/lib/evolution-engine';

function statusBadgeTone(status: SmartGoalSnapshot['status']): 'mint' | 'aqua' | 'gold' {
  switch (status) {
    case 'achieved':
      return 'mint';
    case 'ahead':
      return 'aqua';
    case 'on_pace':
      return 'aqua';
    case 'behind':
      return 'gold';
  }
}

export function SmartGoalEngineCard({
  snapshot,
  canEditPlannedHours = false,
  onSavePlannedHours,
  className = '',
  children,
}: {
  snapshot: SmartGoalSnapshot;
  canEditPlannedHours?: boolean;
  onSavePlannedHours?: (plannedHours: number | null) => Promise<void>;
  className?: string;
  children?: React.ReactNode;
}) {
  const [editingHours, setEditingHours] = useState(false);
  const [hoursDraft, setHoursDraft] = useState(snapshot.plannedHours != null ? String(snapshot.plannedHours) : '140');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHoursDraft(snapshot.plannedHours != null ? String(snapshot.plannedHours) : '140');
  }, [snapshot.plannedHours, snapshot.monthKey, snapshot.username]);

  async function saveHours() {
    if (!onSavePlannedHours) return;
    const raw = hoursDraft.trim();
    const val = raw === '' ? null : Number(raw.replace(',', '.'));
    if (val !== null && (!Number.isFinite(val) || val < 0 || val > 744)) return;
    setSaving(true);
    try {
      await onSavePlannedHours(val);
      setEditingHours(false);
    } finally {
      setSaving(false);
    }
  }

  const forecastSales = snapshot.forecastSalesByHours ?? snapshot.forecastSalesByDays;
  const expectedPct =
    snapshot.capacityAdjustedExpectedSales != null && snapshot.targetSales > 0
      ? Math.min(100, Math.round((snapshot.capacityAdjustedExpectedSales / snapshot.targetSales) * 100))
      : snapshot.calendarExpectedPct;

  return (
    <section className={`card smart-pace-card ${className}`.trim()} aria-label="Smart Goal Engine">
      <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="ll-kicker aqua">Smart Goal Engine · Smart måltakt</span>
          <div className="row" style={{ gap: 10, marginTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: 17, fontWeight: 690 }}>
              {snapshot.displayName} · {snapshot.statusLabel}
            </h2>
            <Badge tone={statusBadgeTone(snapshot.status)}>
              {snapshot.capacityAdjustedPct != null
                ? `${snapshot.capacityAdjustedPct}% av timjusterat mål`
                : `${snapshot.salesPct}% av månadsmål`}
            </Badge>
          </div>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
            {snapshot.hoursLedger.dataQualityNote}
          </p>
        </div>

        {canEditPlannedHours && onSavePlannedHours && (
          <div>
            {!editingHours ? (
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => setEditingHours(true)}>
                <Icon name="clock" size={13} />
                {snapshot.plannedHours != null
                  ? `Planerat: ${f1(snapshot.plannedHours)}h (Ändra)`
                  : 'Ange planerade timmar'}
              </button>
            ) : (
              <div className="row" style={{ gap: 6 }}>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={744}
                  className="input"
                  style={{ width: 92, padding: '6px 9px', fontSize: 12.5 }}
                  aria-label="Planerade timmar denna månad"
                  value={hoursDraft}
                  onChange={(e) => setHoursDraft(e.target.value)}
                />
                <button type="button" className="btn btn-xs btn-primary" onClick={() => void saveHours()} disabled={saving}>
                  {saving ? '...' : 'Spara h'}
                </button>
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setEditingHours(false)}>
                  Avbryt
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Progress with capacity or calendar marker */}
      <div style={{ marginBottom: 14 }}>
        <div className="row-between num" style={{ fontSize: 12.5, marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
          <span>
            Resultat: <b>{fmt(snapshot.currentSales)}</b> / {fmt(snapshot.targetSales)} sälj ({snapshot.salesPct}%)
          </span>
          <span style={{ color: 'var(--aqua-2)' }}>
            <b>{fmtMoney(snapshot.currentTb)}</b> / {fmtMoney(snapshot.targetTb)} TB ({snapshot.tbPct}%)
          </span>
        </div>
        <div
          className="ll-pace-bar-wrap"
          title={
            snapshot.capacityAdjustedExpectedSales != null
              ? `Timjusterat förväntat utfall: ${f1(snapshot.capacityAdjustedExpectedSales)} sälj (${expectedPct}%)`
              : `Kalendertakt: ${expectedPct}%`
          }
        >
          <Progress value={snapshot.salesPct} tone="aqua" />
          <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPct)}%` }} />
        </div>
      </div>

      {/* 6 clean capacity & pacing metrics */}
      <div className="smart-goal-metrics-grid">
        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">Återstående mål</span>
          <strong className="smart-goal-val num">
            {snapshot.remainingSales === 0 ? 'Mål nått!' : `${fmt(snapshot.remainingSales)} sälj`}
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.remainingTb === 0 ? 'TB-mål nått' : `${fmtMoney(snapshot.remainingTb)} TB kvar`}
          </span>
        </div>

        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">Arbetad / Planerad tid</span>
          <strong className="smart-goal-val num">
            {snapshot.workedHours > 0 ? `${f1(snapshot.workedHours)}h` : '—'}
            <small style={{ fontWeight: 500, color: 'var(--mu)' }}>
              {' '}/ {snapshot.plannedHours != null ? `${f1(snapshot.plannedHours)}h` : 'ej satt'}
            </small>
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.remainingPlannedHours != null
              ? `${f1(snapshot.remainingPlannedHours)}h kvar planerat`
              : `${snapshot.hoursLedger.sourceLabel}`}
          </span>
        </div>

        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">Timnormaliserat riktmärke</span>
          <strong className="smart-goal-val num" style={{ color: 'var(--aqua-2)' }}>
            {snapshot.capacityAdjustedExpectedSales != null
              ? `${f1(snapshot.capacityAdjustedExpectedSales)} sälj`
              : `${snapshot.calendarExpectedPct}% takt`}
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.capacityPaceDeltaSales != null
              ? `${snapshot.capacityPaceDeltaSales >= 0 ? '+' : ''}${f1(snapshot.capacityPaceDeltaSales)} sälj vs timplan`
              : `Dag ${snapshot.elapsedWorkdays} av ${snapshot.totalWorkdays}`}
          </span>
        </div>

        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">Krävd takt framåt</span>
          <strong className="smart-goal-val num">
            {snapshot.requiredSalesPerHour != null
              ? `${f1(snapshot.requiredSalesPerHour)} sälj/h`
              : snapshot.requiredSalesPerDay != null
                ? `${f1(snapshot.requiredSalesPerDay)} sälj/dag`
                : '—'}
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.currentSalesPerHour != null
              ? `Nuvarande: ${f1(snapshot.currentSalesPerHour)} sälj/h`
              : snapshot.currentSalesPerDay != null
                ? `Nuvarande: ${f1(snapshot.currentSalesPerDay)} sälj/dag`
                : 'Behöver mer data'}
          </span>
        </div>

        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">Ärlig prognos</span>
          <strong className="smart-goal-val num">
            {forecastSales != null ? `~${fmt(forecastSales)} sälj` : 'För tidigt'}
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.forecastTb != null
              ? `~${fmtMoney(snapshot.forecastTb)} TB`
              : `${snapshot.remainingWorkdays} arbetsdagar kvar`}
          </span>
        </div>

        <div className="smart-goal-cell">
          <span className="smart-goal-lbl">HeroBase03 tidssynk</span>
          <strong className="smart-goal-val num">
            {snapshot.hoursLedger.heroBaseReadyHours > 0
              ? `${f1(snapshot.hoursLedger.heroBaseReadyHours)}h Ready`
              : snapshot.hoursLedger.manualHours > 0
                ? `${f1(snapshot.hoursLedger.manualHours)}h manuell`
                : 'Ingen tidsdata'}
          </strong>
          <span className="smart-goal-sub num">
            {snapshot.hoursLedger.heroBaseTalkHours > 0
              ? `${f1(snapshot.hoursLedger.heroBaseTalkHours)}h samtal · ${f1(snapshot.hoursLedger.heroBasePauseHours)}h paus`
              : 'Separerar samtal & Ready-tid'}
          </span>
        </div>
      </div>

      {children}
    </section>
  );
}
