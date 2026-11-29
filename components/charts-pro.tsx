'use client';

import { useEffect, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmt, fmtMoney } from '@/lib/calc';
import type { SeriesPoint } from '@/lib/period';

function useCanChart() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const w = typeof window !== 'undefined' ? document.body.clientWidth : 0;
    if (w > 0) setOk(true);
  }, []);
  return ok;
}

type TrendMetric = 'tb' | 'sales' | 'cum';

export function SalesTrendPro({
  series,
  dailyGoalSales,
  dailyGoalTb,
  windowLabel,
}: {
  series: SeriesPoint[];
  dailyGoalSales: number;
  dailyGoalTb: number;
  windowLabel: string;
}) {
  const canChart = useCanChart();
  const [metric, setMetric] = useState<TrendMetric>('tb');
  const registeredCount = series.filter((s) => s.isRegistered).length;

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <div className="sa-label">Resultatutveckling · {windowLabel}</div>
          <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>
            {metric === 'tb'
              ? 'Täckningsbidrag (TB)'
              : metric === 'sales'
                ? 'Antal affärer'
                : 'Ackumulerad TB vs Måltakt'}
          </div>
        </div>
        <div className="sa-segmented" role="tablist" aria-label="Diagrammått">
          <button type="button" data-active={metric === 'tb'} onClick={() => setMetric('tb')}>
            TB (kr)
          </button>
          <button type="button" data-active={metric === 'sales'} onClick={() => setMetric('sales')}>
            Sälj
          </button>
          <button type="button" data-active={metric === 'cum'} onClick={() => setMetric('cum')}>
            Ack. TB
          </button>
        </div>
      </div>

      <div style={{ width: '100%', height: 270, minWidth: 0 }}>
        {!canChart ? (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--sa-muted)', fontSize: 13 }}>
            Laddar diagram…
          </div>
        ) : registeredCount === 0 ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: 12,
              border: '1px dashed rgba(255,255,255,0.1)',
              color: 'var(--sa-text-2)',
              fontSize: 13,
              textAlign: 'center',
              padding: 20,
            }}
          >
            <b style={{ color: 'var(--sa-text)' }}>Inga registreringar i vald period</b>
            <span style={{ color: 'var(--sa-muted)' }}>
              Dagar utan registrering visas som luckor och räknas aldrig som 0.
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 12, right: 12, left: -6, bottom: 0 }}>
              <defs>
                <linearGradient id="ccEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="ccIceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#8c98a8', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tick={{ fill: '#8c98a8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v: number) =>
                  metric === 'sales' ? fmt(v) : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as SeriesPoint;
                  return (
                    <div className="cc-tooltip">
                      <div style={{ fontWeight: 600, marginBottom: 6, color: '#fafafa' }}>{pt.subLabel}</div>
                      {!pt.isRegistered ? (
                        <div style={{ color: '#8c98a8' }}>Ej registrerat (räknas ej som 0)</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                            <span style={{ color: '#a1a1aa' }}>TB:</span>
                            <b style={{ color: '#34d399' }}>{fmtMoney(pt.tb || 0)}</b>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                            <span style={{ color: '#a1a1aa' }}>Sälj:</span>
                            <b>{fmt(pt.sales || 0)} st</b>
                          </div>
                          {metric === 'cum' && pt.cumTb != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 4, marginTop: 2 }}>
                              <span style={{ color: '#a1a1aa' }}>Ack. TB:</span>
                              <b style={{ color: '#38bdf8' }}>{fmtMoney(pt.cumTb)}</b>
                            </div>
                          )}
                          {pt.calls != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                              <span style={{ color: '#a1a1aa' }}>Samtal:</span>
                              <span>{fmt(pt.calls)}{pt.contacts != null ? ` (${fmt(pt.contacts)} kont.)` : ''}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }}
              />

              {metric === 'tb' && (
                <>
                  {dailyGoalTb > 0 && series.length <= 62 && (
                    <ReferenceLine
                      y={dailyGoalTb}
                      stroke="rgba(245, 194, 107, 0.55)"
                      strokeDasharray="4 4"
                      label={{ value: `Dagsmål ${fmtMoney(dailyGoalTb)}`, position: 'insideTopRight', fill: '#f5c26b', fontSize: 10 }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="tb"
                    name="TB"
                    stroke="#34d399"
                    strokeWidth={2.2}
                    fill="url(#ccEmeraldGrad)"
                    connectNulls={false}
                    dot={{ r: 3, fill: '#34d399', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: '#fafafa', stroke: '#10b981', strokeWidth: 2 }}
                  />
                </>
              )}

              {metric === 'sales' && (
                <>
                  {dailyGoalSales > 0 && series.length <= 62 && (
                    <ReferenceLine
                      y={dailyGoalSales}
                      stroke="rgba(245, 194, 107, 0.55)"
                      strokeDasharray="4 4"
                      label={{ value: `Dagsmål ${dailyGoalSales} sälj`, position: 'insideTopRight', fill: '#f5c26b', fontSize: 10 }}
                    />
                  )}
                  <Bar
                    dataKey="sales"
                    name="Sälj"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  >
                    {series.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={
                          !entry.isRegistered
                            ? 'rgba(255,255,255,0.04)'
                            : (entry.sales || 0) >= entry.goalSales && entry.goalSales > 0
                              ? '#34d399'
                              : '#38bdf8'
                        }
                      />
                    ))}
                  </Bar>
                </>
              )}

              {metric === 'cum' && (
                <>
                  <Line
                    type="monotone"
                    dataKey="targetCumTb"
                    name="Måltakt"
                    stroke="rgba(245, 194, 107, 0.65)"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls
                  />
                  <Area
                    type="monotone"
                    dataKey="cumTb"
                    name="Ackumulerat TB"
                    stroke="#38bdf8"
                    strokeWidth={2.4}
                    fill="url(#ccIceGrad)"
                    connectNulls={false}
                    dot={false}
                    activeDot={{ r: 5, fill: '#fafafa', stroke: '#38bdf8', strokeWidth: 2 }}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: 'var(--sa-muted)' }}>
        <span>{registeredCount} registrerade perioder i urvalet · luckor bryter linjen utan fejkade nollor.</span>
        {metric === 'sales' && dailyGoalSales > 0 && (
          <span>Grön stapel = nått mål · Blå stapel = under mål</span>
        )}
      </div>
    </div>
  );
}

export function EfficiencyChartPro({
  series,
  onOpenRegister,
}: {
  series: SeriesPoint[];
  onOpenRegister?: () => void;
}) {
  const canChart = useCanChart();
  const hasCalls = series.some((s) => s.calls != null || s.contacts != null);
  const chartData = series.filter((s) => s.isRegistered && (s.calls != null || s.contacts != null));

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <div className="sa-label">Aktivitet &amp; Tratt</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>Samtal, Kontakter &amp; Sälj</div>
      </div>

      <div style={{ width: '100%', height: 230, minWidth: 0 }}>
        {!canChart ? (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--sa-muted)', fontSize: 13 }}>
            Laddar diagram…
          </div>
        ) : !hasCalls || chartData.length === 0 ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderRadius: 12,
              border: '1px dashed rgba(255,255,255,0.1)',
              padding: 18,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--sa-text)' }}>
              Inga samtal eller kontakter loggade ännu
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--sa-muted)', maxWidth: 280 }}>
              Fyll i valfria aktivitetsfält (samtal, kontakter, snitt samtalstid) när du registrerar för att låsa upp konverteringsanalys.
            </div>
            {onOpenRegister && (
              <button type="button" className="sa-btn" style={{ marginTop: 4 }} onClick={onOpenRegister}>
                Logga aktivitet nu
              </button>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#8c98a8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#8c98a8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as SeriesPoint;
                  return (
                    <div className="cc-tooltip">
                      <div style={{ fontWeight: 600, marginBottom: 6 }}>{pt.subLabel}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span style={{ color: '#a1a1aa' }}>Samtal:</span>
                        <b>{pt.calls == null ? '—' : fmt(pt.calls)}</b>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span style={{ color: '#a1a1aa' }}>Kontakter:</span>
                        <b style={{ color: '#38bdf8' }}>{pt.contacts == null ? '—' : fmt(pt.contacts)}</b>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span style={{ color: '#a1a1aa' }}>Sälj:</span>
                        <b style={{ color: '#34d399' }}>{fmt(pt.sales || 0)}</b>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="calls" name="Samtal" fill="rgba(161, 161, 170, 0.35)" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="contacts" name="Kontakter" fill="#38bdf8" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="sales" name="Sälj" fill="#34d399" radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export function ProductMixPro({
  brandSales,
  konsSales,
  unsplitSales,
  brandTb,
  konsTb,
}: {
  brandSales: number;
  konsSales: number;
  unsplitSales: number;
  brandTb: number;
  konsTb: number;
}) {
  const canChart = useCanChart();
  const total = brandSales + konsSales + unsplitSales;
  const segments = [
    { name: 'Brandkollen', value: brandSales, tb: brandTb, color: '#34d399' },
    { name: 'Konsumentkollen', value: konsSales, tb: konsTb, color: '#38bdf8' },
    { name: 'Ej uppdelat', value: unsplitSales, tb: 0, color: '#52525b' },
  ].filter((s) => s.value > 0);

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div className="sa-label">Produktmix</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>Brandkollen vs Konsumentkollen</div>
      </div>

      {total === 0 ? (
        <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--sa-muted)', fontSize: 13 }}>
          Ingen uppdelad eller registrerad försäljning i denna period ännu.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 16, alignItems: 'center' }}>
          <div style={{ width: 140, height: 140 }}>
            {canChart && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={segments}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={62}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {segments.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as (typeof segments)[number];
                      return (
                        <div className="cc-tooltip" style={{ minWidth: 140 }}>
                          <div style={{ fontWeight: 600 }}>{d.name}</div>
                          <div style={{ color: '#a1a1aa' }}>
                            {fmt(d.value)} sälj ({Math.round((d.value / total) * 100)}%)
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {segments.map((s) => {
              const share = Math.round((s.value / total) * 100);
              return (
                <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                    <span style={{ color: 'var(--sa-text-2)' }}>{s.name}</span>
                  </div>
                  <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                    <b>{fmt(s.value)}</b> <span style={{ color: 'var(--sa-muted)', fontSize: 12 }}>({share}%)</span>
                  </div>
                </div>
              );
            })}
            <div style={{ fontSize: 11, color: 'var(--sa-muted)', marginTop: 4 }}>
              Historik utan produktfördelning lämnas ärligt som Ej uppdelat.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
