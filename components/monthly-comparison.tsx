'use client';

import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Delta } from '@/components/ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { MonthlyComparisonSummary } from '@/lib/analytics';

function useCanChart() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined' && document.body.clientWidth > 0) setOk(true);
  }, []);
  return ok;
}

export function MonthlyComparisonCard({
  comparison,
  selectedMonth,
  onSelectMonth,
  scopeOptions,
  scopeValue,
  onScopeChange,
  showSelectedSummary = true,
}: {
  comparison: MonthlyComparisonSummary;
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  scopeOptions?: { value: string; label: string }[];
  scopeValue?: string;
  onScopeChange?: (val: string) => void;
  showSelectedSummary?: boolean;
}) {
  const canChart = useCanChart();
  const [chartMetric, setChartMetric] = useState<'sales' | 'tb'>('sales');
  const { selected, previous, historicalAvg, rowsChronological, rowsNewestFirst } = comparison;

  return (
    <section className="card" aria-label="Månadsjämförelse och historik">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker ice">Månadsjämförelse · All bevarad historik</span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>
            {selected.label} mot tidigare månader
          </h2>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {scopeOptions && scopeOptions.length > 1 && onScopeChange && (
            <select
              className="select"
              value={scopeValue || scopeOptions[0].value}
              onChange={(e) => onScopeChange(e.target.value)}
              aria-label="Filtrera månadsjämförelse"
            >
              {scopeOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
          <div className="segmented" aria-label="Mått i månadsjämförelse">
            <button type="button" className={chartMetric === 'sales' ? 'on' : ''} onClick={() => setChartMetric('sales')}>
              Sälj
            </button>
            <button type="button" className={chartMetric === 'tb' ? 'on' : ''} onClick={() => setChartMetric('tb')}>
              TB (kr)
            </button>
          </div>
        </div>
      </div>

      {/* Concise comparison summary: omits repeated selected-month totals when parent summary strip is shown */}
      <div className={`ll-strip ${showSelectedSummary ? '' : 'll-strip-2'}`} style={{ marginBottom: 18 }}>
        {showSelectedSummary && (
          <div className="ll-strip-item">
            <span className="ll-strip-label">{selected.label}</span>
            <span className="ll-strip-val">
              {chartMetric === 'sales' ? `${fmt(selected.sales)} st` : fmtMoney(selected.tb)}
            </span>
            <span className="ll-strip-sub">
              {selected.loggedDays} loggade dgr · {selected.salesGoalPct}% av mål
            </span>
          </div>
        )}

        <div className="ll-strip-item">
          <span className="ll-strip-label">Föregående ({previous ? previous.shortLabel : 'saknas'})</span>
          <span className="ll-strip-val">
            {previous ? (chartMetric === 'sales' ? `${fmt(previous.sales)} st` : fmtMoney(previous.tb)) : '—'}
          </span>
          <span className="ll-strip-sub">
            {previous ? (
              <>
                <Delta value={chartMetric === 'sales' ? comparison.vsPreviousSalesPct : comparison.vsPreviousTbPct} />{' '}
                mot {previous.shortLabel}
              </>
            ) : (
              'Ingen logg i föregående månad'
            )}
          </span>
        </div>

        <div className="ll-strip-item">
          <span className="ll-strip-label">
            Historiskt snitt ({historicalAvg ? `${historicalAvg.monthsCount} mån` : '—'})
          </span>
          <span className="ll-strip-val">
            {historicalAvg
              ? chartMetric === 'sales'
                ? `${fmt(historicalAvg.avgSales)} st`
                : fmtMoney(historicalAvg.avgTb)
              : '—'}
          </span>
          <span className="ll-strip-sub">
            {historicalAvg ? (
              <>
                <Delta value={comparison.vsHistoricalAvgSalesPct} /> mot snitt
              </>
            ) : (
              'Visas när 2+ månader loggats'
            )}
          </span>
        </div>
      </div>

      {/* Multi-Month Highlight Bar Chart (MIT pattern from dashboardcn/goal-chart-card) */}
      {rowsChronological.length > 0 && (
        <div style={{ width: '100%', height: 210, minWidth: 0, marginBottom: 18 }}>
          {!canChart ? (
            <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--mu)', fontSize: 13 }}>
              Laddar månadsjämförelse…
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rowsChronological} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="llMcHit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6ee7b7" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.62} />
                  </linearGradient>
                  <linearGradient id="llMcSel" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#67e8f9" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#0891b2" stopOpacity={0.68} />
                  </linearGradient>
                  <linearGradient id="llMcIdle" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(148, 163, 184, 0.36)" />
                    <stop offset="100%" stopColor="rgba(100, 116, 139, 0.14)" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.055)" vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#8b98ad', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#8b98ad', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v: number) =>
                    chartMetric === 'sales' ? fmt(v) : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                  }
                />
                {selected.salesTarget > 0 && chartMetric === 'sales' && (
                  <ReferenceLine
                    y={selected.salesTarget}
                    stroke="rgba(245, 194, 107, 0.55)"
                    strokeDasharray="4 4"
                    label={{ value: `Mål ${fmt(selected.salesTarget)}`, position: 'insideTopRight', fill: '#f5c26b', fontSize: 10 }}
                  />
                )}
                {selected.tbTarget > 0 && chartMetric === 'tb' && (
                  <ReferenceLine
                    y={selected.tbTarget}
                    stroke="rgba(245, 194, 107, 0.55)"
                    strokeDasharray="4 4"
                    label={{ value: `Mål ${fmtMoney(selected.tbTarget)}`, position: 'insideTopRight', fill: '#f5c26b', fontSize: 10 }}
                  />
                )}
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="cc-tooltip">
                        <div style={{ fontWeight: 650, marginBottom: 4, color: '#fafafa' }}>{row.label}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                          <span style={{ color: '#a1a1aa' }}>Sälj:</span>
                          <b style={{ color: '#34d399' }}>{fmt(row.sales)} st ({row.salesGoalPct}%)</b>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                          <span style={{ color: '#a1a1aa' }}>TB:</span>
                          <b style={{ color: '#38bdf8' }}>{fmtMoney(row.tb)}</b>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                          <span style={{ color: '#a1a1aa' }}>Loggade dagar:</span>
                          <span>{row.loggedDays}</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey={chartMetric}
                  radius={[7, 7, 2, 2]}
                  maxBarSize={38}
                  onClick={(barData) => {
                    if (barData?.monthKey) onSelectMonth(barData.monthKey);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {rowsChronological.map((row) => {
                    const isSelected = row.monthKey === selectedMonth;
                    const fill = row.hitGoal
                      ? 'url(#llMcHit)'
                      : isSelected
                        ? 'url(#llMcSel)'
                        : 'url(#llMcIdle)';
                    return <Cell key={row.monthKey} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      )}

      {/* Historical Months Table */}
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Månad</th>
              <th className="r">Sälj</th>
              <th className="r">TB</th>
              <th className="r">Dagar</th>
              <th className="r hide-mobile">Sälj/dag</th>
              <th className="r">Sälj / h</th>
              <th className="r hide-mobile">Snitt-TB</th>
              <th className="r">Mål</th>
              <th className="r">MoM</th>
            </tr>
          </thead>
          <tbody>
            {rowsNewestFirst.map((row) => {
              const active = row.monthKey === selectedMonth;
              return (
                <tr
                  key={row.monthKey}
                  style={
                    active
                      ? { background: 'rgba(34, 211, 238, 0.08)', boxShadow: 'inset 3px 0 0 var(--aqua)' }
                      : undefined
                  }
                >
                  <td>
                    <button
                      type="button"
                      onClick={() => onSelectMonth(row.monthKey)}
                      style={{
                        background: 'none',
                        border: 0,
                        padding: 0,
                        color: active ? 'var(--aqua)' : 'var(--tx)',
                        fontWeight: active ? 700 : 550,
                        cursor: 'pointer',
                        textTransform: 'capitalize',
                      }}
                    >
                      {row.label}
                    </button>
                  </td>
                  <td className="r num"><b>{fmt(row.sales)}</b></td>
                  <td className="r num">{fmtMoney(row.tb)}</td>
                  <td className="r num">{row.loggedDays}</td>
                  <td className="r num hide-mobile">{row.salesPerDay != null ? f1(row.salesPerDay) : '—'}</td>
                  <td className="r num">{row.salesPerHour != null ? f1(row.salesPerHour) : '—'}</td>
                  <td className="r num hide-mobile">{row.avgTbPerSale != null ? fmtMoney(row.avgTbPerSale) : '—'}</td>
                  <td className="r">
                    <Badge tone={row.hitGoal ? 'mint' : 'default'}>{row.salesGoalPct}%</Badge>
                  </td>
                  <td className="r num">
                    <Delta value={row.momSalesDeltaPct} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
