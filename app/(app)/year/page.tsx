'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { SalesTrendPro } from '@/components/charts-pro';
import { DEFAULT_GOALS, fmt, fmtMoney, todayISO } from '@/lib/calc';
import { buildPeriodSeries, resolvePeriodWindow, defaultPeriodSelection } from '@/lib/period';
import type { Entry } from '@/lib/types';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun',
  'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec',
];

export default function YearOverviewPage() {
  const { me, data } = useApp();
  const currentYear = todayISO().slice(0, 4);
  const [year, setYear] = useState(currentYear);
  const isManager = me.role === 'manager';

  const entries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const raw = isManager ? data.team.flatMap((t) => t.entries as Entry[]) : data.myEntries;
    return raw.filter((e) => e.entry_date.startsWith(year));
  }, [data, isManager, year]);

  const monthly = useMemo(() => {
    return MONTHS.map((label, idx) => {
      const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
      const rows = entries.filter((e) => e.entry_date.startsWith(ym));
      const sales = rows.reduce((s, e) => s + e.sales, 0);
      const tb = rows.reduce((s, e) => s + e.tb_sek, 0);
      return { ym, label, sales, tb, days: rows.length };
    });
  }, [entries, year]);

  const totalSales = monthly.reduce((s, m) => s + m.sales, 0);
  const totalTb = monthly.reduce((s, m) => s + m.tb, 0);
  const avgTb = totalSales > 0 ? Math.round(totalTb / totalSales) : 0;
  const maxTb = Math.max(1, ...monthly.map((m) => m.tb));

  const activeMonths = monthly.filter((m) => m.tb > 0 || m.sales > 0);
  const bestMonth = activeMonths.length
    ? activeMonths.reduce((a, b) => (b.tb > a.tb ? b : a))
    : null;
  const weakestMonth = activeMonths.length > 1
    ? activeMonths.reduce((a, b) => (b.tb < a.tb ? b : a))
    : null;

  const sellerGoals = data?.team.find((t) => t.role === 'seller')?.goals || DEFAULT_GOALS;
  const yearWindow = useMemo(
    () => resolvePeriodWindow({ ...defaultPeriodSelection(todayISO()), mode: 'year', year: Number(year) }, sellerGoals, todayISO()),
    [year, sellerGoals],
  );
  const yearSeries = useMemo(
    () => buildPeriodSeries(entries, yearWindow, sellerGoals, todayISO()),
    [entries, yearWindow, sellerGoals],
  );

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Label Lab · Årsöversikt</div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em' }}>Helår {year}</h1>
        </div>
        <div className="sa-segmented">
          {['2025', '2026', '2027'].map((y) => (
            <button key={y} type="button" data-active={year === y} onClick={() => setYear(y)}>
              {y}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Year KPIs */}
      <section className="sa-card" style={{ padding: '18px 22px' }}>
        <div className="sa-grid-4" style={{ gap: 20 }}>
          <div>
            <div className="sa-label">Totalt sälj ({year})</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmt(totalSales)}</div>
          </div>
          <div>
            <div className="sa-label">Totalt TB ({year})</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmtMoney(totalTb)}</div>
          </div>
          <div>
            <div className="sa-label">Snitt-TB</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmtMoney(avgTb)}</div>
          </div>
          <div>
            <div className="sa-label">Bästa månad</div>
            <div className="sa-value-lg" style={{ marginTop: 6, color: 'var(--sa-accent)' }}>
              {bestMonth ? bestMonth.label : '—'}
            </div>
            {bestMonth && (
              <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>{fmtMoney(bestMonth.tb)}</div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive 12-Month Bar Chart */}
      <section className="sa-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div className="sa-label">Månadsutveckling</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Klicka på en månad för att öppna den i Command Center</div>
          </div>
          {weakestMonth && (
            <span style={{ fontSize: 12.5, color: 'var(--sa-muted)' }}>
              Svagast: {weakestMonth.label} ({fmtMoney(weakestMonth.tb)})
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 180, paddingTop: 16 }}>
          {monthly.map((m) => {
            const h = m.tb > 0 ? Math.max(10, Math.round((m.tb / maxTb) * 140)) : 4;
            return (
              <Link
                key={m.ym}
                href={`/?month=${m.ym}`}
                title={`${m.label} ${year}: ${fmtMoney(m.tb)} TB · ${m.sales} sälj`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  textDecoration: 'none',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: h,
                    borderRadius: 6,
                    background: m.tb > 0 ? 'var(--sa-accent)' : 'rgba(255,255,255,0.06)',
                    opacity: m.tb > 0 ? 0.85 : 1,
                    transition: 'opacity 0.15s ease',
                  }}
                />
                <span style={{ fontSize: 11.5, color: 'var(--sa-text-2)' }}>{m.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <SalesTrendPro
        series={yearSeries}
        dailyGoalSales={sellerGoals.daily_sales}
        dailyGoalTb={sellerGoals.daily_tb}
        windowLabel={yearWindow.label}
      />
    </div>
  );
}
