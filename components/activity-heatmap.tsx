'use client';

import { useMemo, useState } from 'react';
import { dateLabel, f1, fmt, fmtMoney } from '@/lib/calc';
import { buildActivityMatrix, buildWeekdayDna, type HeatmapCell } from '@/lib/heatmap';
import type { Entry } from '@/lib/types';

export function ActivityHeatmapPro({
  entries,
  today,
  dailyGoalSales,
  canEdit,
  onSelectDate,
}: {
  entries: Pick<Entry, 'id' | 'entry_date' | 'sales' | 'tb_sek' | 'hours' | 'calls'>[];
  today: string;
  dailyGoalSales: number;
  canEdit?: boolean;
  onSelectDate?: (iso: string) => void;
}) {
  const matrix = useMemo(
    () => buildActivityMatrix({ entries, today, dailyGoalSales, weeksCount: 20 }),
    [entries, today, dailyGoalSales],
  );
  const weekdayDna = useMemo(() => buildWeekdayDna(entries), [entries]);
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  const bestWeekday = weekdayDna.find((w) => w.isBest);
  const maxWeekdayAvg = Math.max(1, ...weekdayDna.map((w) => w.avgSales));

  return (
    <section className="card" aria-label="Aktivitetsmatris och Veckodags-DNA">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker mint">Aktivitetsmatris · Senaste 20 veckorna</span>
          <h3 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>
            Säljrytm &amp; Veckodags-DNA
          </h3>
        </div>
        <div className="row" style={{ gap: 14, fontSize: 12, color: 'var(--tx-2)' }}>
          <span>
            Aktiva dagar: <b style={{ color: 'var(--tx)' }}>{matrix.activeDays}</b>
          </span>
          <span>
            Dagsmål nått: <b style={{ color: 'var(--mint)' }}>{matrix.goalDays}</b>
          </span>
          <span>
            Svit just nu: <b style={{ color: 'var(--amber)' }}>{matrix.currentStreak} d</b>
          </span>
        </div>
      </div>

      <div className="ll-heatmap-layout">
        {/* GitHub-style 20-week Contribution Matrix */}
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
            <div className="ll-heatmap-grid" role="grid" aria-label="Aktivitetsmatris dag för dag">
              {matrix.weeks.map((week, wi) => (
                <div className="ll-heatmap-col" key={wi}>
                  {week.map((cell) => {
                    const isSelected = selectedCell?.iso === cell.iso;
                    const title = cell.hasEntry
                      ? `${dateLabel(cell.iso)} · ${fmt(cell.sales)} sälj · ${fmtMoney(cell.tb)}`
                      : `${dateLabel(cell.iso)} · ${cell.isFuture ? 'Kommande' : 'Ej registrerad'}`;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => setSelectedCell(cell)}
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
              {selectedCell ? (
                <span style={{ color: 'var(--tx-2)' }}>
                  <b style={{ color: 'var(--tx)' }}>{dateLabel(selectedCell.iso)}</b>:{' '}
                  {selectedCell.hasEntry
                    ? `${fmt(selectedCell.sales)} sälj · ${fmtMoney(selectedCell.tb)}${selectedCell.hours > 0 ? ` · ${f1(selectedCell.hours)} h` : ''}`
                    : 'Ingen registrering'}
                  {canEdit && !selectedCell.isFuture && onSelectDate && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => onSelectDate(selectedCell.iso)}
                        style={{
                          background: 'none',
                          border: 0,
                          color: 'var(--mint)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {selectedCell.hasEntry ? 'Redigera' : 'Logga dag'}
                      </button>
                    </>
                  )}
                </span>
              ) : matrix.bestDay ? (
                <span>
                  Bästa dag i perioden:{' '}
                  <b style={{ color: 'var(--tx)' }}>{dateLabel(matrix.bestDay.iso)}</b> ({fmt(matrix.bestDay.sales)} sälj)
                </span>
              ) : (
                <span>Klicka på en ruta för detaljer</span>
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

        {/* Weekday DNA */}
        <div className="ll-weekday-dna">
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11.5, color: 'var(--mu)', fontWeight: 600 }}>Veckodags-DNA (snitt)</div>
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
                      className={`ll-dna-fill ${w.isBest ? 'best' : ''}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <span className="ll-dna-val">
                    {w.days > 0 ? `${f1(w.avgSales)}` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
