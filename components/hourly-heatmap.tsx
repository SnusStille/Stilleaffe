'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui';
import { dateLabel, f1, fmt, fmtMoney } from '@/lib/calc';
import { buildHourlyPerformanceMatrix, type HourlyMatrixCell } from '@/lib/analytics';
import { buildActivityMatrix, buildWeekdayDna, type HeatmapCell } from '@/lib/heatmap';
import type { Entry } from '@/lib/types';

export type HeatmapSellerOption = {
  username: string;
  display_name: string;
};

export function HourlyPerformanceCard({
  teamEntries,
  sellers,
  today,
  dailyGoalSales,
  canEdit,
  defaultFilter = 'team',
  hideSellerFilter = false,
  onSelectDate,
}: {
  teamEntries: Entry[];
  sellers: HeatmapSellerOption[];
  today: string;
  dailyGoalSales: number;
  canEdit?: boolean;
  defaultFilter?: string;
  hideSellerFilter?: boolean;
  onSelectDate?: (iso: string) => void;
}) {
  const [sellerFilter, setSellerFilter] = useState<string>(defaultFilter);
  const [tab, setTab] = useState<'hourly' | 'calendar'>('hourly');
  const [metric, setMetric] = useState<'sales' | 'calls' | 'conversion'>('sales');
  const [selectedSlot, setSelectedSlot] = useState<HourlyMatrixCell | null>(null);
  const [selectedDay, setSelectedDay] = useState<HeatmapCell | null>(null);

  const scopedEntries = useMemo(() => {
    if (sellerFilter === 'team') {
      const sellerIds = new Set(sellers.map((s) => s.username));
      return sellerIds.size > 0 ? teamEntries.filter((e) => sellerIds.has(e.seller_username)) : teamEntries;
    }
    return teamEntries.filter((e) => e.seller_username === sellerFilter);
  }, [teamEntries, sellers, sellerFilter]);

  const scopedAvgTbPerSale = useMemo(() => {
    const s = scopedEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
    const t = scopedEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
    return s > 0 ? Math.round(t / s) : null;
  }, [scopedEntries]);

  const hourlyMatrix = useMemo(
    () => buildHourlyPerformanceMatrix({ entries: scopedEntries, metric }),
    [scopedEntries, metric],
  );

  const calendarMatrix = useMemo(
    () => buildActivityMatrix({ entries: scopedEntries, today, dailyGoalSales, weeksCount: 20 }),
    [scopedEntries, today, dailyGoalSales],
  );
  const weekdayDna = useMemo(() => buildWeekdayDna(scopedEntries), [scopedEntries]);
  const maxWeekdayAvg = Math.max(1, ...weekdayDna.map((w) => w.avgSales));
  const bestWeekday = weekdayDna.find((w) => w.isBest);

  const filterLabel =
    sellerFilter === 'team'
      ? 'Hela laget'
      : sellers.find((s) => s.username === sellerFilter)?.display_name || sellerFilter;

  return (
    <section className="card" aria-label="Tim- och veckodags-heatmap">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker aqua">
            {tab === 'hourly' ? 'Prestation per dag & timme' : 'Aktivitetsmatris · Senaste 20 veckorna'}
          </span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>
            {tab === 'hourly' ? `Heatmap · ${filterLabel}` : `Säljrytm · ${filterLabel}`}
          </h2>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {!hideSellerFilter && sellers.length > 0 && (
            <select
              className="select"
              value={sellerFilter}
              onChange={(e) => {
                setSellerFilter(e.target.value);
                setSelectedSlot(null);
                setSelectedDay(null);
              }}
              aria-label="Filtrera heatmap på lag eller säljare"
            >
              <option value="team">Lag (alla säljare)</option>
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>
                  {s.display_name}
                </option>
              ))}
            </select>
          )}

          {tab === 'hourly' && hourlyMatrix.hasHourlyData && (
            <div className="segmented" aria-label="Mått i timmatris">
              <button type="button" className={metric === 'sales' ? 'on' : ''} onClick={() => setMetric('sales')}>
                Sälj
              </button>
              <button type="button" className={metric === 'calls' ? 'on' : ''} onClick={() => setMetric('calls')}>
                Samtal
              </button>
              <button type="button" className={metric === 'conversion' ? 'on' : ''} onClick={() => setMetric('conversion')}>
                Konv.%
              </button>
            </div>
          )}

          <div className="segmented" aria-label="Heatmap-vy">
            <button type="button" className={tab === 'hourly' ? 'on' : ''} onClick={() => setTab('hourly')}>
              Dag × Timme
            </button>
            <button type="button" className={tab === 'calendar' ? 'on' : ''} onClick={() => setTab('calendar')}>
              20 veckor
            </button>
          </div>
        </div>
      </div>

      {tab === 'hourly' ? (
        <div className="ll-heatmap-layout">
          <div className="ll-heatmap-panel">
            {!hourlyMatrix.hasHourlyData ? (
              <div className="ll-honest-hourly">
                <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <Badge tone="ice">Kräver timstämplar från HeroBase03</Badge>
                  <span style={{ fontSize: 12, color: 'var(--mu)' }}>
                    Visar ej påhittade timsiffror
                  </span>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--tx-2)', lineHeight: 1.55, marginBottom: 14 }}>
                  Dagens loggade poster innehåller bara dagssummor utan klockslag. Så fort HeroBase03-synk hämtar
                  samtalens starttider fylls timrutnätet ({String(hourlyMatrix.hours[0]).padStart(2, '0')}:00–
                  {String(hourlyMatrix.hours[hourlyMatrix.hours.length - 1]).padStart(2, '0')}:00) automatiskt med verkliga sälj och samtal.
                </p>

                {/* Honest unlogged shell grid preview (adapted from rutopio/shadcn-heatmap + thilakbhat/heatmap-ui gap semantics) */}
                <div
                  className="ll-hour-matrix-wrap"
                  aria-hidden="true"
                  style={{ '--hour-cols': hourlyMatrix.hours.length } as React.CSSProperties}
                >
                  <div className="ll-hour-header">
                    <span className="ll-hour-row-lbl" />
                    {hourlyMatrix.hours.map((h) => (
                      <span key={h} className="ll-hour-col-lbl">{String(h).padStart(2, '0')}</span>
                    ))}
                    <span className="ll-hour-col-lbl">Snitt</span>
                  </div>
                  {hourlyMatrix.rows.map((row) => (
                    <div key={row.weekday} className="ll-hour-row">
                      <span className="ll-hour-row-lbl">{row.short}</span>
                      {row.cells.map((cell) => (
                        <span key={`${row.weekday}-${cell.hour}`} className="ll-hour-cell unlogged" />
                      ))}
                      <span className="ll-hour-sum">
                        {row.dailyEntryCount > 0 ? f1(row.dailyAvgSales) : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div
                  className="ll-hour-matrix-wrap"
                  role="grid"
                  aria-label="Försäljning per veckodag och timme"
                  style={{ '--hour-cols': hourlyMatrix.hours.length } as React.CSSProperties}
                >
                  <div className="ll-hour-header">
                    <span className="ll-hour-row-lbl" />
                    {hourlyMatrix.hours.map((h) => (
                      <span key={h} className="ll-hour-col-lbl">{String(h).padStart(2, '0')}</span>
                    ))}
                    <span className="ll-hour-col-lbl">Totalt</span>
                  </div>
                  {hourlyMatrix.rows.map((row) => (
                    <div key={row.weekday} className="ll-hour-row">
                      <span className="ll-hour-row-lbl">{row.short}</span>
                      {row.cells.map((cell) => {
                        const active =
                          selectedSlot?.weekday === cell.weekday && selectedSlot?.hour === cell.hour;
                        const label = cell.observed
                          ? `${row.label} ${cell.hourLabel}:00 · ${fmt(cell.sales)} sälj · ${fmt(cell.calls)} samtal`
                          : `${row.label} ${cell.hourLabel}:00 · Ingen observerad aktivitet`;
                        return (
                          <button
                            key={`${cell.weekday}-${cell.hour}`}
                            type="button"
                            onClick={() => setSelectedSlot(cell)}
                            title={label}
                            aria-label={label}
                            className={`ll-hour-cell ${cell.observed ? `lvl-${cell.level}` : 'unlogged'}${active ? ' selected' : ''}`}
                          >
                            {cell.observed
                              ? metric === 'sales'
                                ? cell.sales > 0
                                  ? cell.sales
                                  : ''
                                : metric === 'calls'
                                  ? cell.calls > 0
                                    ? cell.calls
                                    : ''
                                  : cell.calls > 0 && cell.sales > 0
                                    ? `${Math.round((cell.sales / cell.calls) * 100)}%`
                                    : ''
                              : ''}
                          </button>
                        );
                      })}
                      <span className="ll-hour-sum">
                        {metric === 'sales'
                          ? fmt(row.rowSales)
                          : metric === 'calls'
                            ? fmt(row.rowCalls)
                            : row.rowCalls > 0
                              ? `${f1((row.rowSales / row.rowCalls) * 100)}%`
                              : '—'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="row-between" style={{ marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ fontSize: 12, color: 'var(--mu)' }}>
                    {selectedSlot ? (
                      <span style={{ color: 'var(--tx-2)' }}>
                        <b style={{ color: 'var(--tx)' }}>
                          {selectedSlot.weekdayShort} {selectedSlot.hourLabel}:00
                        </b>
                        :{' '}
                        {selectedSlot.observed
                          ? `${fmt(selectedSlot.sales)} sälj · ${fmt(selectedSlot.calls)} samtal · ${fmt(selectedSlot.contacts)} kontakter${selectedSlot.sales > 0 && scopedAvgTbPerSale != null ? ` · ~${fmtMoney(selectedSlot.sales * scopedAvgTbPerSale)} est. TB` : ''}`
                          : 'Ingen observerad aktivitet (lucka)'}
                      </span>
                    ) : hourlyMatrix.peakSlot ? (
                      <span>
                        Starkast timme:{' '}
                        <b style={{ color: 'var(--mint)' }}>
                          {hourlyMatrix.peakSlot.weekdayLabel} kl {hourlyMatrix.peakSlot.hourLabel}
                        </b>{' '}
                        ({fmt(hourlyMatrix.peakSlot.sales)} sälj · {fmt(hourlyMatrix.peakSlot.calls)} samtal)
                        {hourlyMatrix.morningVsAfternoon.strongerHalf && (
                          <>
                            {' · '}
                            FM {fmt(hourlyMatrix.morningVsAfternoon.morningSales)} vs EM {fmt(hourlyMatrix.morningVsAfternoon.afternoonSales)} sälj
                          </>
                        )}
                      </span>
                    ) : (
                      <span>Klicka på en ruta för timdetaljer</span>
                    )}
                  </div>

                  <div className="row" style={{ gap: 5, fontSize: 11, color: 'var(--mu)' }}>
                    <span>Saknas</span>
                    <span className="ll-hour-cell unlogged legend" />
                    <span style={{ marginLeft: 4 }}>Låg</span>
                    <span className="ll-hour-cell lvl-1 legend" />
                    <span className="ll-hour-cell lvl-2 legend" />
                    <span className="ll-hour-cell lvl-3 legend" />
                    <span className="ll-hour-cell lvl-4 legend" />
                    <span>Topp</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Real Weekday DNA column (always powered by real Supabase daily rows) */}
          <div className="ll-weekday-dna">
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 11.5, color: 'var(--mu)', fontWeight: 600 }}>Veckodagssnitt (riktiga loggar)</div>
              <div style={{ fontSize: 13, color: 'var(--tx-2)', marginTop: 2 }}>
                {bestWeekday
                  ? `Starkast på ${bestWeekday.label.toLowerCase()}ar (${f1(bestWeekday.avgSales)} sälj/dag)`
                  : 'Logga fler dagar för att se veckodagsmönster'}
              </div>
            </div>

            <div className="stack" style={{ gap: 9 }}>
              {weekdayDna.map((w) => {
                const barPct = w.days > 0 ? Math.max(8, Math.round((w.avgSales / maxWeekdayAvg) * 100)) : 0;
                return (
                  <div key={w.weekday} className="ll-dna-row">
                    <span className="ll-dna-day" style={{ color: w.isBest ? 'var(--mint)' : 'var(--tx-2)' }}>
                      {w.short}
                    </span>
                    <div className="ll-dna-track">
                      <div
                        className="ll-dna-fill"
                        style={{
                          width: `${barPct}%`,
                          background: w.isBest
                            ? 'linear-gradient(90deg, #34d399, #10b981)'
                            : 'linear-gradient(90deg, rgba(56,189,248,0.7), rgba(56,189,248,0.35))',
                        }}
                      />
                    </div>
                    <span className="ll-dna-val" title={w.days > 0 ? `${f1(w.avgSales)} sälj/dag · ${fmtMoney(w.avgTb)} TB/dag` : undefined}>
                      {w.days > 0 ? `${f1(w.avgSales)}/d · ${fmtMoney(w.avgTb)}` : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* 20-week Activity Calendar view */
        <div className="ll-heatmap-panel">
          <div className="ll-heatmap-scroll">
            <div className="ll-heatmap-days-col" aria-hidden="true">
              <span>Mån</span>
              <span />
              <span>Ons</span>
              <span />
              <span>Fre</span>
              <span />
              <span />
            </div>
            <div className="ll-heatmap-grid" role="grid" aria-label="20 veckors aktivitetskalender">
              {calendarMatrix.weeks.map((week, wi) => (
                <div className="ll-heatmap-col" key={wi}>
                  {week.map((cell) => {
                    const isSelected = selectedDay?.iso === cell.iso;
                    const title = cell.hasEntry
                      ? `${dateLabel(cell.iso)} · ${fmt(cell.sales)} sälj · ${fmtMoney(cell.tb)}`
                      : `${dateLabel(cell.iso)} · ${cell.isFuture ? 'Kommande' : 'Ej registrerad'}`;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => setSelectedDay(cell)}
                        title={title}
                        aria-label={title}
                        className={`ll-heatmap-cell lvl-${cell.level} ${cell.isToday ? 'today' : ''} ${cell.isFuture ? 'future' : ''} ${isSelected ? 'selected' : ''}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="row-between" style={{ marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--mu)' }}>
              {selectedDay ? (
                <span style={{ color: 'var(--tx-2)' }}>
                  <b style={{ color: 'var(--tx)' }}>{dateLabel(selectedDay.iso)}</b>:{' '}
                  {selectedDay.hasEntry
                    ? `${fmt(selectedDay.sales)} sälj · ${fmtMoney(selectedDay.tb)}${selectedDay.hours > 0 ? ` · ${f1(selectedDay.hours)} h` : ''}`
                    : 'Ingen registrering'}
                  {canEdit && !selectedDay.isFuture && onSelectDate && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => onSelectDate(selectedDay.iso)}
                        style={{
                          background: 'none',
                          border: 0,
                          color: 'var(--aqua)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {selectedDay.hasEntry ? 'Redigera' : 'Logga dag'}
                      </button>
                    </>
                  )}
                </span>
              ) : (
                <span>
                  {calendarMatrix.activeDays} aktiva dagar · {calendarMatrix.goalDays} dagar på mål
                </span>
              )}
            </div>

            <div className="row" style={{ gap: 5, fontSize: 11, color: 'var(--mu)' }}>
              <span>Mindre</span>
              <span className="ll-heatmap-cell lvl-0 legend" />
              <span className="ll-heatmap-cell lvl-1 legend" />
              <span className="ll-heatmap-cell lvl-2 legend" />
              <span className="ll-heatmap-cell lvl-3 legend" />
              <span className="ll-heatmap-cell lvl-4 legend" />
              <span>Mer</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
