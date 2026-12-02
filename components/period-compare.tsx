'use client';

import { useMemo, useState } from 'react';
import { SERVICE_COLOR } from '@/components/service-mix';
import { addDays, f1, fmt, fmtMoney } from '@/lib/calc';
import {
  PERIOD_PRESET_LABEL,
  buildTimeline,
  comparePeriods,
  resolvePeriod,
  summarizePeriod,
  type PeriodPreset,
  type PeriodSummary,
} from '@/lib/period-compare';
import type { Entry } from '@/lib/types';

const PRESETS = Object.keys(PERIOD_PRESET_LABEL) as PeriodPreset[];

const NO_TB = 'Ingen registrerad än';

function money(v: number | null): string {
  return v == null ? NO_TB : fmtMoney(v);
}

function signed(n: number, unit: string, fmtFn: (n: number) => string = fmt): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '±';
  return `${sign}${fmtFn(Math.abs(n))} ${unit}`.trim();
}

function Side({ title, range, summary }: { title: string; range: string; summary: PeriodSummary }) {
  return (
    <div className="pc-side">
      <span className="pc-side-title">{title}</span>
      <span className="pc-side-range muted">{range}</span>
      <span className="pc-side-days muted">
        {summary.activeDays === 0 ? 'Ingen registrering i perioden' : `${summary.activeDays} registrerade dagar`}
      </span>
    </div>
  );
}

/**
 * Jämför två perioder sida vid sida (sälj, TB, snitt-TB, tjänster) och visa en tidslinje.
 * Tar emot redan behörighetsfiltrerade registreringar. Saknad TB visas som "Ingen registrerad än".
 */
export function PeriodCompareCard({
  entries,
  today,
  scopeLabel,
}: {
  entries: Entry[];
  today: string;
  scopeLabel: string;
}) {
  const [presetA, setPresetA] = useState<PeriodPreset>('this_month');
  const [presetB, setPresetB] = useState<PeriodPreset>('last_month');
  const [customA, setCustomA] = useState({ from: addDays(today, -6), to: today });
  const [customB, setCustomB] = useState({ from: addDays(today, -13), to: addDays(today, -7) });

  const periodA = useMemo(() => resolvePeriod(presetA, today, customA), [presetA, today, customA]);
  const periodB = useMemo(() => resolvePeriod(presetB, today, customB), [presetB, today, customB]);

  const model = useMemo(() => {
    if (!periodA || !periodB) return null;
    const a = summarizePeriod(entries, periodA.start, periodA.end);
    const b = summarizePeriod(entries, periodB.start, periodB.end);
    return {
      a,
      b,
      cmp: comparePeriods(a, b),
      timeline: buildTimeline(entries, periodA.start, periodA.end),
    };
  }, [entries, periodA, periodB]);

  const maxBucketSales = model ? Math.max(1, ...model.timeline.buckets.map((b) => b.sales)) : 1;

  return (
    <section className="card pc-card" aria-label="Jämför perioder">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <span className="ll-kicker aqua">PERIODJÄMFÖRELSE</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Två perioder sida vid sida</h2>
          <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>{scopeLabel} · period A jämförs mot period B</p>
        </div>
      </div>

      <div className="pc-controls">
        <fieldset className="pc-field">
          <legend>Period A</legend>
          <select className="input" value={presetA} onChange={(e) => setPresetA(e.target.value as PeriodPreset)} aria-label="Period A">
            {PRESETS.map((p) => (
              <option key={p} value={p}>{PERIOD_PRESET_LABEL[p]}</option>
            ))}
          </select>
          {presetA === 'custom' && (
            <div className="pc-dates">
              <input className="input" type="date" max={today} value={customA.from} onChange={(e) => setCustomA({ ...customA, from: e.target.value })} aria-label="Period A från" />
              <input className="input" type="date" max={today} value={customA.to} onChange={(e) => setCustomA({ ...customA, to: e.target.value })} aria-label="Period A till" />
            </div>
          )}
        </fieldset>
        <fieldset className="pc-field">
          <legend>Period B</legend>
          <select className="input" value={presetB} onChange={(e) => setPresetB(e.target.value as PeriodPreset)} aria-label="Period B">
            {PRESETS.map((p) => (
              <option key={p} value={p}>{PERIOD_PRESET_LABEL[p]}</option>
            ))}
          </select>
          {presetB === 'custom' && (
            <div className="pc-dates">
              <input className="input" type="date" max={today} value={customB.from} onChange={(e) => setCustomB({ ...customB, from: e.target.value })} aria-label="Period B från" />
              <input className="input" type="date" max={today} value={customB.to} onChange={(e) => setCustomB({ ...customB, to: e.target.value })} aria-label="Period B till" />
            </div>
          )}
        </fieldset>
      </div>

      {!model || !periodA || !periodB ? (
        <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>Ogiltigt datumintervall. Kontrollera att startdatum ligger före slutdatum och inte i framtiden.</p>
      ) : (
        <>
          <div className="pc-sides">
            <Side title="Period A" range={`${periodA.label}`} summary={model.a} />
            <Side title="Period B" range={`${periodB.label}`} summary={model.b} />
          </div>

          {model.a.activeDays > 0 && model.b.activeDays > 0 && model.a.activeDays !== model.b.activeDays && (
            <p className="pc-note">
              Perioderna har olika antal registrerade dagar ({model.a.activeDays} resp. {model.b.activeDays}).
              Bedömningen görs därför per registrerad dag. Totaler visas som information.
            </p>
          )}

          <div className="pc-table" role="table" aria-label="Jämförelse av nyckeltal">
            <div className="pc-row pc-head" role="row">
              <span role="columnheader">Nyckeltal</span>
              <span role="columnheader">A</span>
              <span role="columnheader">B</span>
              <span role="columnheader">Förändring</span>
            </div>
            {model.cmp.metrics.map((m) => {
              const isCount = m.key === 'sales' || m.key === 'salesPerDay';
              const cell = (v: number | null) => {
                if (isCount) return v == null ? 'Ingen registrering' : m.key === 'salesPerDay' ? `${f1(v)} st/dag` : `${fmt(v)} st`;
                return money(v);
              };
              let deltaText = 'Ingen jämförelse';
              if (m.delta != null) {
                const base = isCount
                  ? `${m.delta > 0 ? '+' : '−'}${f1(Math.abs(m.delta))} ${m.key === 'salesPerDay' ? 'st/dag' : 'st'}`
                  : signed(m.delta, 'kr');
                const pctText = m.deltaPct != null ? ` (${m.delta > 0 ? '+' : '−'}${Math.abs(Math.round(m.deltaPct * 100))} %)` : '';
                deltaText = m.delta === 0 ? 'Oförändrat' : `${base}${pctText}`;
              }
              return (
                <div className="pc-row" role="row" key={m.key}>
                  <span role="cell" className="pc-metric">{m.judge ? m.label : <>{m.label} <span className="muted pc-total">totalt</span></>}</span>
                  <span role="cell" className="num">{cell(m.a)}</span>
                  <span role="cell" className="num muted">{cell(m.b)}</span>
                  <span role="cell" className={`num pc-delta ${m.direction ?? ''}`}>{deltaText}</span>
                </div>
              );
            })}
          </div>

          <div className="pc-services" aria-label="Tjänster i jämförelsen">
            {model.cmp.services.map((s) => (
              <div className="pc-svc" key={s.key}>
                <span className="pc-svc-name">
                  <span className="svc-mix-dot" style={{ background: SERVICE_COLOR[s.key] }} aria-hidden="true" />
                  {s.label}
                </span>
                <span className="num">{fmt(s.salesA)} st <span className="muted">vs {fmt(s.salesB)}</span></span>
                <span className={`num pc-delta ${s.salesDelta > 0 ? 'up' : s.salesDelta < 0 ? 'down' : ''}`}>
                  {s.salesPerDayDelta == null
                    ? 'Ingen jämförelse'
                    : Math.abs(s.salesPerDayDelta) < 0.05
                      ? 'Oförändrat per dag'
                      : `${s.salesPerDayDelta > 0 ? '+' : '−'}${f1(Math.abs(s.salesPerDayDelta))} st/dag`}
                </span>
                <span className="num muted pc-svc-tb">TB {money(s.tbA)} vs {money(s.tbB)}</span>
              </div>
            ))}
          </div>

          <div className="pc-verdict">
            <div>
              <span className="ll-kicker mint">FÖRBÄTTRAT</span>
              {model.cmp.improved.length ? (
                <ul>{model.cmp.improved.map((t) => <li key={t}>{t}</li>)}</ul>
              ) : (
                <p className="muted">Inga tydliga förbättringar i jämförelsen.</p>
              )}
            </div>
            <div>
              <span className="ll-kicker gold">FÖRSÄMRAT</span>
              {model.cmp.worsened.length ? (
                <ul>{model.cmp.worsened.map((t) => <li key={t}>{t}</li>)}</ul>
              ) : (
                <p className="muted">Inga tydliga försämringar i jämförelsen.</p>
              )}
            </div>
          </div>

          <div className="pc-timeline" aria-label="Tidslinje för period A">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="ll-kicker aqua">TIDSLINJE · PERIOD A</span>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {model.timeline.granularity === 'day' ? 'per dag' : 'per vecka'}
              </span>
            </div>
            {model.timeline.buckets.length === 0 ? (
              <p className="muted" style={{ fontSize: 12.5 }}>Ingen tidslinje för perioden.</p>
            ) : (
              <div className="pc-bars" role="list">
                {model.timeline.buckets.map((b) => {
                  const h = b.activeDays === 0 ? 0 : Math.max(6, Math.round((b.sales / maxBucketSales) * 100));
                  const title = b.activeDays === 0
                    ? `${b.label}: ingen registrering`
                    : `${b.label}: ${fmt(b.sales)} sälj${b.tb ? `, ${fmtMoney(b.tb)} TB` : ''}`;
                  return (
                    <span role="listitem" key={b.key} className={`pc-bar ${b.activeDays === 0 ? 'empty' : ''}`} title={title} aria-label={title}>
                      <span style={{ height: `${h}%` }} />
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

