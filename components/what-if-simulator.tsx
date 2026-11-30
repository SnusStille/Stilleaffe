'use client';

import { useEffect, useMemo, useState } from 'react';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { simulateHoursMonth, simulateMonth } from '@/lib/simulator';
import { Badge, Progress } from './ui';

export function WhatIfSimulator({
  defaultCallsPerDay,
  defaultContactRatePct,
  defaultConversionPct,
  defaultAvgTb,
  workdays,
  salesTarget,
  tbTarget,
  hasHistoricalTelemetry = true,
  actualSales = 0,
  actualTb = 0,
  defaultRemainingWorkdays,
  defaultFutureHours,
  defaultDealsPerHour,
}: {
  defaultCallsPerDay: number;
  defaultContactRatePct: number;
  defaultConversionPct: number;
  defaultAvgTb: number;
  workdays: number;
  salesTarget: number;
  tbTarget: number;
  hasHistoricalTelemetry?: boolean;
  actualSales?: number;
  actualTb?: number;
  defaultRemainingWorkdays?: number;
  defaultFutureHours?: number;
  defaultDealsPerHour?: number;
}) {
  const safeCalls = Math.max(10, Math.min(150, Math.round(defaultCallsPerDay || 45)));
  const safeContact = Math.max(10, Math.min(80, Math.round(defaultContactRatePct || 35)));
  const safeConv = Math.max(5, Math.min(80, Math.round(defaultConversionPct || 35)));
  const safeTb = Math.max(200, Math.min(2500, Math.round((defaultAvgTb || 450) / 25) * 25));

  const safeRemDays = Math.max(1, Math.min(25, Math.round(defaultRemainingWorkdays ?? workdays)));
  const safeFutureHrs = Math.max(4, Math.min(180, Math.round(defaultFutureHours ?? safeRemDays * 6)));
  const safeDph = Math.max(0.2, Math.min(3.5, Math.round((defaultDealsPerHour ?? 1.0) * 10) / 10));

  const [mode, setMode] = useState<'hours' | 'funnel'>(defaultFutureHours != null ? 'hours' : 'funnel');

  // Hours & Capacity mode sliders
  const [futureHours, setFutureHours] = useState(safeFutureHrs);
  const [dealsPerHour, setDealsPerHour] = useState(safeDph);
  const [simWorkdays, setSimWorkdays] = useState(safeRemDays);

  // Funnel mode sliders
  const [callsPerDay, setCallsPerDay] = useState(safeCalls);
  const [contactRatePct, setContactRatePct] = useState(safeContact);
  const [conversionPct, setConversionPct] = useState(safeConv);
  const [avgTb, setAvgTb] = useState(safeTb);

  useEffect(() => {
    setCallsPerDay(safeCalls);
    setContactRatePct(safeContact);
    setConversionPct(safeConv);
    setAvgTb(safeTb);
  }, [safeCalls, safeContact, safeConv, safeTb]);

  useEffect(() => {
    setFutureHours(safeFutureHrs);
    setDealsPerHour(safeDph);
    setSimWorkdays(safeRemDays);
  }, [safeFutureHrs, safeDph, safeRemDays]);

  const hoursOut = useMemo(
    () =>
      simulateHoursMonth({
        actualSales,
        actualTb,
        futureHours,
        dealsPerHour,
        avgTbPerSale: avgTb,
        remainingWorkdays: simWorkdays,
        salesTarget,
        tbTarget,
      }),
    [actualSales, actualTb, futureHours, dealsPerHour, avgTb, simWorkdays, salesTarget, tbTarget],
  );

  const funnelOut = useMemo(
    () =>
      simulateMonth({
        callsPerDay,
        contactRatePct,
        conversionPct,
        avgTbPerSale: avgTb,
        workdays,
        salesTarget,
        tbTarget,
      }),
    [callsPerDay, contactRatePct, conversionPct, avgTb, workdays, salesTarget, tbTarget],
  );

  function resetAll() {
    setFutureHours(safeFutureHrs);
    setDealsPerHour(safeDph);
    setSimWorkdays(safeRemDays);
    setCallsPerDay(safeCalls);
    setContactRatePct(safeContact);
    setConversionPct(safeConv);
    setAvgTb(safeTb);
  }

  function applyGoalTarget() {
    if (mode === 'hours') {
      const remaining = Math.max(0, salesTarget - actualSales);
      if (remaining <= 0) {
        setFutureHours(0);
        return;
      }
      const neededDph = futureHours > 0 ? Math.min(3.5, Math.max(0.2, Math.ceil((remaining / futureHours) * 20) / 20)) : 1.0;
      setDealsPerHour(neededDph);
    } else {
      const rate = (contactRatePct / 100) * (conversionPct / 100);
      if (rate <= 0 || workdays <= 0) return;
      const neededCalls = Math.ceil(salesTarget / (workdays * rate));
      setCallsPerDay(Math.max(10, Math.min(150, neededCalls)));
    }
  }

  const activeGoalPct = mode === 'hours' ? hoursOut.salesGoalPct : funnelOut.salesGoalPct;

  return (
    <section className="card" aria-label="Målkalkylator (What-If)">
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker ice">Målkalkylator · Icke-destruktiv prognos</span>
          <div className="row" style={{ gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 17, fontWeight: 680 }}>What-If Simulator</h3>
            <Badge tone={hasHistoricalTelemetry ? 'mint' : 'default'}>
              {hasHistoricalTelemetry ? 'Kalibrerad på historik' : 'Riktvärden — påverkar ej sparad data'}
            </Badge>
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <div className="segmented" role="tablist" aria-label="Välj simulatorläge">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'hours'}
              className={mode === 'hours' ? 'on' : ''}
              onClick={() => setMode('hours')}
            >
              Timmar &amp; Kapacitet
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'funnel'}
              className={mode === 'funnel' ? 'on' : ''}
              onClick={() => setMode('funnel')}
            >
              Samtal &amp; Tratt
            </button>
          </div>

          <Badge tone={activeGoalPct >= 100 ? 'mint' : 'default'}>
            {activeGoalPct}% av säljmål
          </Badge>
          <button type="button" className="btn btn-sm btn-ghost" onClick={resetAll}>
            Återställ
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={applyGoalTarget}
            title="Justera parameter så att månadsmålet nås"
          >
            Mål-läge (100%)
          </button>
        </div>
      </div>

      {mode === 'hours' ? (
        <div className="ll-sim-grid">
          <div className="stack" style={{ gap: 14 }}>
            <label className="ll-slider-row">
              <div className="row-between">
                <span>Framtida arbetstimmar</span>
                <b className="num">{futureHours} tim ({hoursOut.impliedHoursPerDay != null ? `${f1(hoursOut.impliedHoursPerDay)}h/dag` : '—'})</b>
              </div>
              <input
                type="range"
                min={0}
                max={180}
                step={2}
                value={futureHours}
                style={{ '--pct': `${(futureHours / 180) * 100}%` } as React.CSSProperties}
                onChange={(e) => setFutureHours(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Förväntade avtal per timme</span>
                <b className="num">{f1(dealsPerHour)} sälj/h (+{fmt(hoursOut.projectedFutureSales)} sälj)</b>
              </div>
              <input
                type="range"
                min={0.2}
                max={3.5}
                step={0.05}
                value={dealsPerHour}
                style={{ '--pct': `${((dealsPerHour - 0.2) / 3.3) * 100}%` } as React.CSSProperties}
                onChange={(e) => setDealsPerHour(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Genomsnittligt TB per avtal</span>
                <b className="num">{fmtMoney(avgTb)}</b>
              </div>
              <input
                type="range"
                min={200}
                max={2500}
                step={25}
                value={avgTb}
                style={{ '--pct': `${((avgTb - 200) / 2300) * 100}%` } as React.CSSProperties}
                onChange={(e) => setAvgTb(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Antal återstående arbetsdagar</span>
                <b className="num">{simWorkdays} dgr</b>
              </div>
              <input
                type="range"
                min={1}
                max={25}
                step={1}
                value={simWorkdays}
                style={{ '--pct': `${((simWorkdays - 1) / 24) * 100}%` } as React.CSSProperties}
                onChange={(e) => setSimWorkdays(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="ll-sim-result">
            <div className="row-between" style={{ gap: 8 }}>
              <span className="ll-kicker aqua">Simulerat slutresultat</span>
              <Badge tone={hoursOut.outcomeTone}>{hoursOut.outcomeLabel}</Badge>
            </div>
            <div style={{ fontSize: 32, fontWeight: 720, letterSpacing: '-0.03em', marginTop: 6 }} className="num">
              {fmt(hoursOut.finalSales)}{' '}
              <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>
                / {fmt(salesTarget)} sälj
              </span>
            </div>
            <p className="muted num" style={{ fontSize: 11.5, marginTop: 2 }}>
              Faktiskt hittills: {fmt(actualSales)} st + Simulerat framåt: {fmt(hoursOut.projectedFutureSales)} st
            </p>
            <div style={{ marginTop: 10, marginBottom: 14 }}>
              <Progress value={hoursOut.salesGoalPct} tone="aqua" />
            </div>

            <div className="ll-kv-list">
              <div className="ll-kv">
                <span>Simulerad månads-TB</span>
                <b className="num" style={{ color: hoursOut.tbGoalPct >= 100 ? 'var(--mint)' : 'var(--aqua-2)' }}>
                  {fmtMoney(hoursOut.finalTb)} ({hoursOut.tbGoalPct}%)
                </b>
              </div>
              <div className="ll-kv">
                <span>Behövlig dagstakt framåt</span>
                <b className="num">
                  {hoursOut.impliedSalesPerDay != null ? `${f1(hoursOut.impliedSalesPerDay)} sälj/dag` : '—'}
                </b>
              </div>
              <div className="ll-kv">
                <span>Förväntat utfall vs mål</span>
                <b className="num" style={{ color: hoursOut.salesDelta >= 0 ? 'var(--mint)' : 'var(--gold)' }}>
                  {hoursOut.salesDelta >= 0
                    ? `+${fmt(hoursOut.salesDelta)} sälj över mål`
                    : `${fmt(Math.abs(hoursOut.salesDelta))} sälj under mål`}
                </b>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="ll-sim-grid">
          <div className="stack" style={{ gap: 14 }}>
            <label className="ll-slider-row">
              <div className="row-between">
                <span>Samtal / dag</span>
                <b className="num">{callsPerDay} st</b>
              </div>
              <input
                type="range"
                min={10}
                max={150}
                step={1}
                value={callsPerDay}
                style={{ '--pct': `${((callsPerDay - 10) / 140) * 100}%` } as React.CSSProperties}
                onChange={(e) => setCallsPerDay(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Svarsfrekvens (samtal → kontakt)</span>
                <b className="num">{contactRatePct}% ({f1(funnelOut.contactsPerDay)}/dag)</b>
              </div>
              <input
                type="range"
                min={10}
                max={80}
                step={1}
                value={contactRatePct}
                style={{ '--pct': `${((contactRatePct - 10) / 70) * 100}%` } as React.CSSProperties}
                onChange={(e) => setContactRatePct(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Konvertering (kontakt → sälj)</span>
                <b className="num">{conversionPct}% ({f1(funnelOut.salesPerDay)} sälj/dag)</b>
              </div>
              <input
                type="range"
                min={5}
                max={80}
                step={1}
                value={conversionPct}
                style={{ '--pct': `${((conversionPct - 5) / 75) * 100}%` } as React.CSSProperties}
                onChange={(e) => setConversionPct(Number(e.target.value))}
              />
            </label>

            <label className="ll-slider-row">
              <div className="row-between">
                <span>Snitt-TB per affär</span>
                <b className="num">{fmtMoney(avgTb)}</b>
              </div>
              <input
                type="range"
                min={200}
                max={2500}
                step={25}
                value={avgTb}
                style={{ '--pct': `${((avgTb - 200) / 2300) * 100}%` } as React.CSSProperties}
                onChange={(e) => setAvgTb(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="ll-sim-result">
            <span className="ll-kicker aqua">Beräknat månadsresultat ({workdays} dgr)</span>
            <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 6 }} className="num">
              {fmt(funnelOut.monthlySales)}{' '}
              <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>
                / {fmt(salesTarget)} sälj
              </span>
            </div>
            <div style={{ marginTop: 10, marginBottom: 14 }}>
              <Progress value={funnelOut.salesGoalPct} />
            </div>

            <div className="ll-kv-list">
              <div className="ll-kv">
                <span>Beräknad TB</span>
                <b className="num" style={{ color: funnelOut.tbGoalPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>
                  {fmtMoney(funnelOut.monthlyTb)} ({funnelOut.tbGoalPct}%)
                </b>
              </div>
              <div className="ll-kv">
                <span>Dagstakt</span>
                <b className="num">{f1(funnelOut.salesPerDay)} sälj / dag</b>
              </div>
              <div className="ll-kv">
                <span>Diff mot säljmål</span>
                <b className="num" style={{ color: funnelOut.salesDelta >= 0 ? 'var(--mint)' : 'var(--amber)' }}>
                  {funnelOut.salesDelta >= 0 ? `+${fmt(funnelOut.salesDelta)} över` : `${fmt(Math.abs(funnelOut.salesDelta))} under`}
                </b>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
