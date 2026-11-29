'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { fmt, fmtMoney } from '@/lib/calc';

type Props = {
  currentTb: number;
  remainingWorkdays: number;
  actualCallsPerDay: number | null;
  actualAnswerRatePct: number | null;
  actualCloseRatePct: number | null;
  actualAvgTb: number | null;
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function GoalSimulator({
  currentTb,
  remainingWorkdays,
  actualCallsPerDay,
  actualAnswerRatePct,
  actualCloseRatePct,
  actualAvgTb,
}: Props) {
  const defaults = useMemo(
    () => ({
      callsPerDay: clamp(Math.round(actualCallsPerDay ?? 50), 10, 150),
      answerPct: clamp(Math.round(actualAnswerRatePct ?? 35), 10, 80),
      closePct: clamp(Number((actualCloseRatePct ?? 14).toFixed(1)), 2, 50),
      avgTb: clamp(Math.round((actualAvgTb ?? 3200) / 100) * 100, 500, 12000),
    }),
    [actualCallsPerDay, actualAnswerRatePct, actualCloseRatePct, actualAvgTb],
  );

  const [callsPerDay, setCallsPerDay] = useState(defaults.callsPerDay);
  const [answerPct, setAnswerPct] = useState(defaults.answerPct);
  const [closePct, setClosePct] = useState(defaults.closePct);
  const [avgTb, setAvgTb] = useState(defaults.avgTb);

  useEffect(() => {
    setCallsPerDay(defaults.callsPerDay);
    setAnswerPct(defaults.answerPct);
    setClosePct(defaults.closePct);
    setAvgTb(defaults.avgTb);
  }, [defaults]);

  const contactsPerDay = (callsPerDay * answerPct) / 100;
  const salesPerDay = (contactsPerDay * closePct) / 100;
  const tbPerDay = Math.round(salesPerDay * avgTb);
  const projectedAddedTb = tbPerDay * Math.max(0, remainingWorkdays);
  const projectedMonthTb = currentTb + projectedAddedTb;

  const pct100k = Math.min(100, Math.round((projectedMonthTb / 100000) * 100));
  const gapTo100k = Math.max(0, 100000 - currentTb);
  const daysTo100k = tbPerDay > 0 ? Math.ceil(gapTo100k / tbPerDay) : null;

  const applyPreset = (tier: '60k' | '80k' | '100k') => {
    const target = tier === '60k' ? 60000 : tier === '80k' ? 80000 : 100000;
    const remTb = Math.max(5000, target - currentTb);
    const days = Math.max(1, remainingWorkdays);
    const neededPerDay = remTb / days;
    const neededSalesPerDay = neededPerDay / Math.max(500, avgTb);
    const estCalls = Math.round((neededSalesPerDay / ((answerPct / 100) * (closePct / 100))));
    setCallsPerDay(clamp(estCalls, 10, 150));
  };

  const tierTone = projectedMonthTb >= 100000 ? '#f5c26b' : projectedMonthTb >= 80000 ? '#34d399' : projectedMonthTb >= 60000 ? '#38bdf8' : '#a1a1aa';
  const tierLabel =
    projectedMonthTb >= 100000
      ? 'BEAST MODE 100K+'
      : projectedMonthTb >= 80000
        ? 'MAIN TARGET 80K+'
        : projectedMonthTb >= 60000
          ? 'MINIMUM 60K+'
          : 'UNDER 60K';

  return (
    <section className="sa-card cc-sim" aria-label="Interaktiv 100K Målsimulator">
      <div className="cc-sim-head">
        <div>
          <div className="sa-label" style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name="sliders" size={13} /> WHAT-IF TELEMETRI · MÅLSIMULATOR
          </div>
          <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 3 }}>
            Hur når du 100K TB denna månad?
          </h2>
          <p style={{ fontSize: 12.5, color: 'var(--sa-text-2)', marginTop: 2 }}>
            Dra i reglagen för att simulera samtalsvolym, svarsfrekvens, close-rate och snitt-TB mot {remainingWorkdays} återstående arbetsdagar.
          </p>
        </div>

        <div className="cc-preset-row">
          <button type="button" className="cc-preset-btn" onClick={() => applyPreset('60k')}>
            Sikta 60K
          </button>
          <button type="button" className="cc-preset-btn" onClick={() => applyPreset('80k')}>
            Sikta 80K
          </button>
          <button type="button" className="cc-preset-btn on" onClick={() => applyPreset('100k')}>
            Sikta 100K Beast
          </button>
          <button
            type="button"
            className="cc-preset-btn"
            onClick={() => {
              setCallsPerDay(defaults.callsPerDay);
              setAnswerPct(defaults.answerPct);
              setClosePct(defaults.closePct);
              setAvgTb(defaults.avgTb);
            }}
          >
            Verkligt snitt
          </button>
        </div>
      </div>

      <div className="cc-sim-grid">
        <div className="cc-sim-controls">
          <label className="cc-sim-slider">
            <div className="cc-sim-shead">
              <span>Samtal / arbetsdag</span>
              <b>{callsPerDay} samtal</b>
            </div>
            <input type="range" min={10} max={150} step={5} value={callsPerDay} onChange={(e) => setCallsPerDay(Number(e.target.value))} />
          </label>

          <label className="cc-sim-slider">
            <div className="cc-sim-shead">
              <span>Svarsfrekvens</span>
              <b>{answerPct}% ({contactsPerDay.toFixed(1).replace('.', ',')} kont./dag)</b>
            </div>
            <input type="range" min={10} max={80} step={1} value={answerPct} onChange={(e) => setAnswerPct(Number(e.target.value))} />
          </label>

          <label className="cc-sim-slider">
            <div className="cc-sim-shead">
              <span>Close-rate (affärer / kontakt)</span>
              <b>{closePct.toFixed(1).replace('.', ',')}%</b>
            </div>
            <input type="range" min={2} max={50} step={0.5} value={closePct} onChange={(e) => setClosePct(Number(e.target.value))} />
          </label>

          <label className="cc-sim-slider">
            <div className="cc-sim-shead">
              <span>Snitt-TB / affär</span>
              <b>{fmtMoney(avgTb)}</b>
            </div>
            <input type="range" min={500} max={12000} step={100} value={avgTb} onChange={(e) => setAvgTb(Number(e.target.value))} />
          </label>
        </div>

        <div className="cc-sim-output">
          <div className="cc-sim-badge" style={{ color: tierTone, borderColor: `${tierTone}44`, background: `${tierTone}14` }}>
            {tierLabel}
          </div>

          <div className="cc-sim-proj">
            <span className="sa-label">Projicerat månads-TB</span>
            <div className="cc-sim-big" style={{ color: tierTone }}>
              {fmtMoney(projectedMonthTb)}
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--sa-text-2)' }}>
              Nuvarande {fmtMoney(currentTb)} + {fmtMoney(projectedAddedTb)} ({remainingWorkdays} dagar kvar)
            </span>
          </div>

          <div className="sa-progress-track" style={{ height: 8 }}>
            <div
              className="sa-progress-fill"
              style={{
                width: `${pct100k}%`,
                background: `linear-gradient(90deg, #34d399, ${tierTone})`,
              }}
            />
          </div>

          <div className="cc-sim-stats">
            <div>
              <span>Affärer / dag</span>
              <b>{salesPerDay.toFixed(1).replace('.', ',')} st</b>
            </div>
            <div>
              <span>TB / arbetsdag</span>
              <b>{fmtMoney(tbPerDay)}</b>
            </div>
            <div>
              <span>Dagar till 100K</span>
              <b>{gapTo100k === 0 ? 'Klar!' : daysTo100k == null ? '—' : `${fmt(daysTo100k)} d`}</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
