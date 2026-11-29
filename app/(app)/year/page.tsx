'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { SalesTrendPro } from '@/components/charts-pro';
import { DEFAULT_GOALS, downloadText, fmt, fmtMoney, todayISO } from '@/lib/calc';
import { buildPeriodSeries, computeKpis, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import type { Entry } from '@/lib/types';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun',
  'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec',
];

export default function YearOverviewPage() {
  const { me, data, toast } = useApp();
  const today = data?.now?.slice(0, 10) || todayISO();
  const currentYear = today.slice(0, 4);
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
      const k = computeKpis(rows);
      return {
        ym,
        label,
        sales: k.sales,
        tb: k.tb,
        calls: k.calls,
        contacts: k.contacts,
        conversionPct: k.conversionPct,
        avgTbPerSale: k.avgTbPerSale,
        days: rows.length,
      };
    });
  }, [entries, year]);

  const yearKpis = useMemo(() => computeKpis(entries), [entries]);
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
    () => resolvePeriodWindow({ ...defaultPeriodSelection(today), mode: 'year', year: Number(year) }, sellerGoals, today),
    [year, sellerGoals, today],
  );
  const yearSeries = useMemo(
    () => buildPeriodSeries(entries, yearWindow, sellerGoals, today),
    [entries, yearWindow, sellerGoals, today],
  );

  function exportYearCsv() {
    const headers = ['månad', 'sälj', 'tb_sek', 'samtal', 'kontakter', 'konvertering_pct', 'snitt_tb', 'registrerade_dagar'];
    const lines = [
      headers.join(';'),
      ...monthly.map((m) =>
        [
          m.ym,
          m.sales,
          m.tb,
          m.calls ?? '',
          m.contacts ?? '',
          m.conversionPct != null ? m.conversionPct.toFixed(1) : '',
          m.avgTbPerSale ?? '',
          m.days,
        ].join(';'),
      ),
    ];
    downloadText(`label-lab-helår-${year}.csv`, `\uFEFF${lines.join('\n')}`);
    toast(`Årsöversikt ${year} exporterad.`);
  }

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Label Lab · Årsöversikt</div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em' }}>Helår {year}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="sa-segmented">
            {['2025', '2026', '2027'].map((y) => (
              <button key={y} type="button" data-active={year === y} onClick={() => setYear(y)}>
                {y}
              </button>
            ))}
          </div>
          <button type="button" className="sa-btn" onClick={exportYearCsv}>
            Exportera CSV
          </button>
        </div>
      </div>

      {/* Unified Year KPIs */}
      <section className="sa-card" style={{ padding: '18px 22px' }}>
        <div className="sa-grid-4" style={{ gap: 20 }}>
          <div>
            <div className="sa-label">Totalt sälj ({year})</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmt(yearKpis.sales)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>{yearKpis.entriesCount} loggade dagar</div>
          </div>
          <div>
            <div className="sa-label">Totalt TB ({year})</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmtMoney(yearKpis.tb)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>
              Snitt {yearKpis.avgTbPerSale != null ? fmtMoney(yearKpis.avgTbPerSale) : '—'} / affär
            </div>
          </div>
          <div>
            <div className="sa-label">Samtal &amp; Konvertering</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>
              {yearKpis.calls != null ? fmt(yearKpis.calls) : '—'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>
              Konv.: {yearKpis.conversionPct != null ? `${yearKpis.conversionPct.toFixed(1).replace('.', ',')}%` : 'Ej loggat'}
            </div>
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

      {/* Complete 12-Month Breakdown Table */}
      <section className="sa-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <div className="sa-label">Månadsrapport</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Samtliga månader i {year}</div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Månad</th>
                <th className="r">Sälj</th>
                <th className="r">TB</th>
                <th className="r">Snitt-TB</th>
                <th className="r">Samtal</th>
                <th className="r">Kontakter</th>
                <th className="r">Konv.%</th>
                <th className="r">Dagar</th>
              </tr>
            </thead>
            <tbody>
              {monthly.map((m) => (
                <tr key={m.ym}>
                  <td>
                    <Link href={`/?month=${m.ym}`} style={{ color: m.days > 0 ? '#34d399' : 'var(--sa-muted)', fontWeight: 600 }}>
                      {m.label} {year}
                    </Link>
                  </td>
                  <td className="r strong">{m.days > 0 ? fmt(m.sales) : '—'}</td>
                  <td className="r">{m.days > 0 ? fmtMoney(m.tb) : '—'}</td>
                  <td className="r">{m.avgTbPerSale != null ? fmtMoney(m.avgTbPerSale) : '—'}</td>
                  <td className="r">{m.calls != null ? fmt(m.calls) : '—'}</td>
                  <td className="r">{m.contacts != null ? fmt(m.contacts) : '—'}</td>
                  <td className="r">{m.conversionPct != null ? `${m.conversionPct.toFixed(1).replace('.', ',')}%` : '—'}</td>
                  <td className="r">{m.days > 0 ? m.days : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
