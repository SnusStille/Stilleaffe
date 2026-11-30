'use client';

import { useEffect, useMemo, useState } from 'react';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { simulateMonth } from '@/lib/simulator';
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
}: {
  defaultCallsPerDay: number;
  defaultContactRatePct: number;
  defaultConversionPct: number;
  defaultAvgTb: number;
  workdays: number;
  salesTarget: number;
  tbTarget: number;
  hasHistoricalTelemetry?: boolean;
}) {
  const safeCalls = Math.max(10, Math.min(150, Math.round(defaultCallsPerDay || 45)));
  const safeContact = Math.max(10, Math.min(80, Math.round(defaultContactRatePct || 35)));
  const safeConv = Math.max(5, Math.min(80, Math.round(defaultConversionPct || 35)));
  const safeTb = Math.max(200, Math.min(2500, Math.round((defaultAvgTb || 450) / 25) * 25));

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

  const out = useMemo(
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

  function reset() {
    setCallsPerDay(safeCalls);
    setContactRatePct(safeContact);
    setConversionPct(safeConv);
    setAvgTb(safeTb);
  }

  function applyGoalMode() {
    const rate = (contactRatePct / 100) * (conversionPct / 100);
    if (rate <= 0 || workdays <= 0) return;
    const neededCalls = Math.ceil(salesTarget / (workdays * rate));
    setCallsPerDay(Math.max(10, Math.min(150, neededCalls)));
  }

  return (
    <section className="card" aria-label="Målkalkylator (What-If)">
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker ice">Målkalkylator · {workdays} arbetsdagar</span>
          <div className="row" style={{ gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 17, fontWeight: 650 }}>What-If Simulator</h3>
            <Badge tone={hasHistoricalTelemetry ? 'mint' : 'default'}>
              {hasHistoricalTelemetry ? 'Kalibrerad på historik' : 'Riktvärden (logga samtal för egen baslinje)'}
            </Badge>
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Badge tone={out.salesGoalPct >= 100 ? 'mint' : 'default'}>
            {out.salesGoalPct}% av säljmål
          </Badge>
          <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>
            Nuvarande snitt
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setCallsPerDay((c) => Math.min(150, Math.round(c * 1.15)))}
          >
            +15% samtal
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={applyGoalMode}
            title="Kalibrera samtal/dag för att exakt nå månadsmålet"
          >
            Mål-läge (100%)
          </button>
        </div>
      </div>

      <div className="ll-sim-grid">
        <div className="stack" style={{ gap: 14 }}>
          <label className="ll-slider-row">
            <div className="row-between">
              <span>Samtal / dag</span>
              <b>{callsPerDay} st</b>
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
              <b>{contactRatePct}% ({f1(out.contactsPerDay)}/dag)</b>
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
              <b>{conversionPct}% ({f1(out.salesPerDay)} sälj/dag)</b>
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
              <b>{fmtMoney(avgTb)}</b>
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
          <span className="ll-kicker aqua">Beräknat månadsresultat</span>
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 6 }}>
            {fmt(out.monthlySales)}{' '}
            <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>
              / {fmt(salesTarget)} sälj
            </span>
          </div>
          <div style={{ marginTop: 10, marginBottom: 14 }}>
            <Progress value={out.salesGoalPct} />
          </div>

          <div className="ll-kv-list">
            <div className="ll-kv">
              <span>Beräknad TB</span>
              <b style={{ color: out.tbGoalPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>
                {fmtMoney(out.monthlyTb)} ({out.tbGoalPct}%)
              </b>
            </div>
            <div className="ll-kv">
              <span>Dagstakt</span>
              <b>{f1(out.salesPerDay)} sälj / dag</b>
            </div>
            <div className="ll-kv">
              <span>Diff mot säljmål</span>
              <b style={{ color: out.salesDelta >= 0 ? 'var(--mint)' : 'var(--amber)' }}>
                {out.salesDelta >= 0 ? `+${fmt(out.salesDelta)} över` : `${fmt(Math.abs(out.salesDelta))} under`}
              </b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
