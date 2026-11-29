'use client';

import { useMemo } from 'react';
import { fmt, fmtMoney, todayISO, weekToDate } from '@/lib/calc';
import type { Entry } from '@/lib/types';

export function WeeklyRecap({ entries }: { entries: Entry[] }) {
  const today = todayISO();
  const wow = useMemo(() => weekToDate(entries, today), [entries, today]);

  const weekEntries = useMemo(() => {
    const d = new Date(today + 'T00:00:00Z');
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - (day - 1));
    const start = d.toISOString().slice(0, 10);
    return entries.filter((e) => e.entry_date >= start && e.entry_date <= today);
  }, [entries, today]);

  const weekTb = weekEntries.reduce((s, e) => s + e.tb_sek, 0);
  const weekSales = weekEntries.reduce((s, e) => s + e.sales, 0);
  const avgTb = weekSales > 0 ? Math.round(weekTb / weekSales) : 0;

  return (
    <div className="sa-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <div className="sa-label">Weekly Recap</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Veckans sammanfattning</div>
        </div>
        {wow.pct != null && (
          <span className={`sa-pill ${wow.pct >= 0 ? 'sa-pill-accent' : 'sa-pill-amber'}`}>
            {wow.pct >= 0 ? `+${wow.pct}%` : `${wow.pct}%`} vs förra veckan
          </span>
        )}
      </div>
      <div className="sa-grid-3">
        <div>
          <div className="sa-label">Sälj denna vecka</div>
          <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{fmt(weekSales)}</div>
        </div>
        <div>
          <div className="sa-label">TB denna vecka</div>
          <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{fmtMoney(weekTb)}</div>
        </div>
        <div>
          <div className="sa-label">Snitt-TB</div>
          <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{fmtMoney(avgTb)}</div>
        </div>
      </div>
    </div>
  );
}
