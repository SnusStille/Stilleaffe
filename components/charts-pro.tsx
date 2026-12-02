'use client';

import { useMemo, useState, useEffect } from 'react';
import {
  Area,
  Bar,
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

type TrendMetric = 'tb' | 'sales' | 'cum' | 'conv';

const TREND_TAB_LABELS: Record<TrendMetric, string> = {
  tb: 'TB (kr)',
  sales: 'Sälj',
  cum: 'Månadsloppet',
  conv: 'Konv.%',
};

export function SalesTrendPro({
  series,
  dailyGoalSales,
  dailyGoalTb,
  windowLabel,
  title = 'Resultatutveckling',
  defaultMetric = 'tb',
  allowedMetrics = ['tb', 'sales', 'cum', 'conv'],
}: {
  series: SeriesPoint[];
  dailyGoalSales: number;
  dailyGoalTb: number;
  windowLabel: string;
  title?: string;
  defaultMetric?: TrendMetric;
  allowedMetrics?: TrendMetric[];
}) {
  const canChart = useCanChart();
  const initialMetric = allowedMetrics.includes(defaultMetric) ? defaultMetric : allowedMetrics[0] || 'tb';
  const [metric, setMetric] = useState<TrendMetric>(initialMetric);
  const [cumMode, setCumMode] = useState<'sales' | 'tb'>('sales');
  const [showMa, setShowMa] = useState(true);

  useEffect(() => {
    if (!allowedMetrics.includes(metric)) {
      setMetric(allowedMetrics[0] || 'tb');
    }
  }, [allowedMetrics, metric]);

  const regPoints = useMemo(() => series.filter((s) => s.isRegistered), [series]);
  const convPointsCount = useMemo(() => series.filter((s) => s.convPct != null).length, [series]);

  const summary = useMemo(() => {
    if (!regPoints.length) return null;
    const sumTb = regPoints.reduce((s, p) => s + (p.tb || 0), 0);
    const sumSales = regPoints.reduce((s, p) => s + (p.sales || 0), 0);
    const peakTb = regPoints.reduce((best, p) => ((p.tb || 0) > (best.tb || 0) ? p : best), regPoints[0]);
    const latestElapsed = [...series].reverse().find((p) => p.cumSales != null || p.cumTb != null);
    const cumSalesDiff =
      latestElapsed && latestElapsed.cumSales != null && latestElapsed.targetCumSales != null
        ? latestElapsed.cumSales - latestElapsed.targetCumSales
        : null;
    const cumTbDiff =
      latestElapsed && latestElapsed.cumTb != null && latestElapsed.targetCumTb != null
        ? latestElapsed.cumTb - latestElapsed.targetCumTb
        : null;
    return {
      avgTb: Math.round(sumTb / regPoints.length),
      avgSales: (sumSales / regPoints.length).toFixed(1).replace('.', ','),
      peakLabel: peakTb.subLabel,
      peakTb: peakTb.tb || 0,
      peakSales: peakTb.sales || 0,
      cumSalesDiff,
      cumTbDiff,
    };
  }, [regPoints, series]);

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <div className="sa-label">{title} · {windowLabel}</div>
          <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>
            {metric === 'tb'
              ? 'Täckningsbidrag (TB)'
              : metric === 'sales'
                ? 'Antal affärer'
                : metric === 'cum'
                  ? `Månadsloppet (${cumMode === 'sales' ? 'Sälj' : 'TB'}) vs Måltakt`
                  : 'Konverteringsgrad över tid (%)'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {(metric === 'tb' || metric === 'sales') && regPoints.length >= 3 && (
            <button
              type="button"
              className={`cc-preset-btn ${showMa ? 'on' : ''}`}
              onClick={() => setShowMa((v) => !v)}
              title="Visa glidande 7-periodssnitt"
            >
              7p snitt
            </button>
          )}
          {metric === 'cum' && (
            <button
              type="button"
              className="cc-preset-btn on"
              onClick={() => setCumMode((m) => (m === 'sales' ? 'tb' : 'sales'))}
              title="Växla mellan ackumulerat antal sälj och ackumulerat TB"
            >
              Visa: {cumMode === 'sales' ? 'Sälj' : 'TB (kr)'}
            </button>
          )}
          {allowedMetrics.length > 1 && (
            <div className="sa-segmented" role="tablist" aria-label="Diagrammått">
              {allowedMetrics.map((m) => (
                <button key={m} type="button" data-active={metric === m} onClick={() => setMetric(m)}>
                  {TREND_TAB_LABELS[m]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {summary && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14, fontSize: 12, color: 'var(--sa-text-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            <span>
              Snitt/reg: <strong style={{ color: '#fafafa' }}>{fmtMoney(summary.avgTb)}</strong> ·{' '}
              <strong style={{ color: '#34d399' }}>{summary.avgSales} sälj</strong>
            </span>
            <span>
              Topp: <strong style={{ color: '#f5c26b' }}>{summary.peakLabel}</strong> ({fmtMoney(summary.peakTb)} · {fmt(summary.peakSales)} st)
            </span>
          </div>
          {metric === 'cum' && ((cumMode === 'sales' && summary.cumSalesDiff != null) || (cumMode === 'tb' && summary.cumTbDiff != null)) && (
            <span style={{ fontWeight: 650, color: (cumMode === 'sales' ? summary.cumSalesDiff! : summary.cumTbDiff!) >= 0 ? '#34d399' : '#f5c26b' }}>
              {cumMode === 'sales'
                ? `${summary.cumSalesDiff! >= 0 ? `+${fmt(summary.cumSalesDiff!)} sälj före` : `${fmt(Math.abs(summary.cumSalesDiff!))} sälj efter`} idealtakt`
                : `${summary.cumTbDiff! >= 0 ? `+${fmtMoney(summary.cumTbDiff!)} före` : `${fmtMoney(Math.abs(summary.cumTbDiff!))} efter`} idealtakt`}
            </span>
          )}
        </div>
      )}

      <div style={{ width: '100%', height: 270, minWidth: 0 }}>
        {!canChart ? (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--sa-muted)', fontSize: 13 }}>
            Laddar diagram…
          </div>
        ) : regPoints.length === 0 ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.015)',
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
        ) : metric === 'conv' && convPointsCount === 0 ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.015)',
              color: 'var(--sa-text-2)',
              fontSize: 13,
              textAlign: 'center',
              padding: 20,
            }}
          >
            <b style={{ color: 'var(--sa-text)' }}>Ingen samtals- eller kontaktdata i vald period</b>
            <span style={{ color: 'var(--sa-muted)' }}>
              Logga samtal eller kontakter vid dagsregistrering för att följa konverteringstrenden.
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 12, right: 12, left: -6, bottom: 0 }}>
              <defs>
                <linearGradient id="ccEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#55DDE0" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#20BFC7" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="ccIceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#78F0ED" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#20BFC7" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="ccVioletGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="llBarHit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.7} />
                </linearGradient>
                <linearGradient id="llBarIce" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#78F0ED" stopOpacity={0.92} />
                  <stop offset="100%" stopColor="#20BFC7" stopOpacity={0.62} />
                </linearGradient>
                <filter id="llLineGlow" x="-8%" y="-25%" width="116%" height="150%">
                  <feGaussianBlur stdDeviation="2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.055)" vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#8b98ad', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis
                tick={{ fill: '#8b98ad', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v: number) =>
                  metric === 'conv'
                    ? `${v}%`
                    : metric === 'sales' || (metric === 'cum' && cumMode === 'sales')
                      ? fmt(v)
                      : v >= 1000
                        ? `${Math.round(v / 1000)}k`
                        : String(v)
                }
              />
              <Tooltip
                cursor={{ stroke: 'rgba(85, 221, 224, 0.3)', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as SeriesPoint;
                  const cumGapSales = pt.cumSales != null && pt.targetCumSales != null ? pt.cumSales - pt.targetCumSales : null;
                  const cumGapTb = pt.cumTb != null && pt.targetCumTb != null ? pt.cumTb - pt.targetCumTb : null;
                  return (
                    <div className="cc-tooltip">
                      <div style={{ fontWeight: 600, marginBottom: 6, color: '#fafafa' }}>{pt.subLabel}</div>
                      {!pt.isRegistered && metric !== 'cum' ? (
                        <div style={{ color: '#8c98a8' }}>Ej registrerat (räknas ej som 0)</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          {pt.isRegistered && (
                            <>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                <span style={{ color: '#a1a1aa' }}>TB:</span>
                                <b style={{ color: '#34d399' }}>{fmtMoney(pt.tb || 0)}</b>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                <span style={{ color: '#a1a1aa' }}>Sälj:</span>
                                <b>{fmt(pt.sales || 0)} st</b>
                              </div>
                            </>
                          )}
                          {showMa && metric === 'tb' && pt.ma7Tb != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                              <span style={{ color: '#a1a1aa' }}>7p snitt:</span>
                              <b style={{ color: '#f5c26b' }}>{fmtMoney(pt.ma7Tb)}</b>
                            </div>
                          )}
                          {showMa && metric === 'sales' && pt.ma7Sales != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                              <span style={{ color: '#a1a1aa' }}>7p snitt:</span>
                              <b style={{ color: '#f5c26b' }}>{String(pt.ma7Sales).replace('.', ',')} st</b>
                            </div>
                          )}
                          {metric === 'cum' && cumMode === 'sales' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, borderTop: pt.isRegistered ? '1px solid rgba(255,255,255,0.08)' : undefined, paddingTop: pt.isRegistered ? 4 : 0, marginTop: pt.isRegistered ? 2 : 0 }}>
                              {pt.cumSales != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Ack. sälj:</span>
                                  <b style={{ color: '#34d399' }}>{fmt(pt.cumSales)} st</b>
                                </div>
                              )}
                              {pt.forecastCumSales != null && pt.cumSales == null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Prognos:</span>
                                  <b style={{ color: '#34d399' }}>~{fmt(pt.forecastCumSales)} st</b>
                                </div>
                              )}
                              {pt.targetCumSales != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Måltakt:</span>
                                  <b style={{ color: '#f5c26b' }}>{fmt(pt.targetCumSales)} st</b>
                                </div>
                              )}
                              {cumGapSales != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Gap:</span>
                                  <b style={{ color: cumGapSales >= 0 ? '#34d399' : '#f5c26b' }}>
                                    {cumGapSales >= 0 ? `+${fmt(cumGapSales)} st` : `−${fmt(Math.abs(cumGapSales))} st`}
                                  </b>
                                </div>
                              )}
                            </div>
                          )}
                          {metric === 'cum' && cumMode === 'tb' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, borderTop: pt.isRegistered ? '1px solid rgba(255,255,255,0.08)' : undefined, paddingTop: pt.isRegistered ? 4 : 0, marginTop: pt.isRegistered ? 2 : 0 }}>
                              {pt.cumTb != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Ack. TB:</span>
                                  <b style={{ color: '#38bdf8' }}>{fmtMoney(pt.cumTb)}</b>
                                </div>
                              )}
                              {pt.forecastCumTb != null && pt.cumTb == null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Prognos:</span>
                                  <b style={{ color: '#38bdf8' }}>~{fmtMoney(pt.forecastCumTb)}</b>
                                </div>
                              )}
                              {pt.targetCumTb != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Måltakt:</span>
                                  <b style={{ color: '#f5c26b' }}>{fmtMoney(pt.targetCumTb)}</b>
                                </div>
                              )}
                              {cumGapTb != null && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                                  <span style={{ color: '#a1a1aa' }}>Gap:</span>
                                  <b style={{ color: cumGapTb >= 0 ? '#34d399' : '#f5c26b' }}>
                                    {cumGapTb >= 0 ? `+${fmtMoney(cumGapTb)}` : `−${fmtMoney(Math.abs(cumGapTb))}`}
                                  </b>
                                </div>
                              )}
                            </div>
                          )}
                          {pt.calls != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                              <span style={{ color: '#a1a1aa' }}>Samtal:</span>
                              <span>{fmt(pt.calls)}{pt.contacts != null ? ` (${fmt(pt.contacts)} kont.)` : ''}</span>
                            </div>
                          )}
                          {pt.convPct != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                              <span style={{ color: '#a1a1aa' }}>Konvertering:</span>
                              <b style={{ color: '#a78bfa' }}>{String(pt.convPct).replace('.', ',')}%</b>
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
                    stroke="#55DDE0"
                    strokeWidth={2.2}
                    fill="url(#ccEmeraldGrad)"
                    filter="url(#llLineGlow)"
                    connectNulls={false}
                    dot={{ r: 3, fill: '#55DDE0', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: '#F2F7F8', stroke: '#20BFC7', strokeWidth: 2 }}
                  />
                  {showMa && (
                    <Line
                      type="monotone"
                      dataKey="ma7Tb"
                      name="7p snitt"
                      stroke="#f5c26b"
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                      dot={false}
                      connectNulls
                    />
                  )}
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
                  <Bar dataKey="sales" name="Sälj" radius={[7, 7, 2, 2]} maxBarSize={28}>
                    {series.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={
                          !entry.isRegistered
                            ? 'rgba(255,255,255,0.04)'
                            : (entry.sales || 0) >= entry.goalSales && entry.goalSales > 0
                              ? 'url(#llBarHit)'
                              : 'url(#llBarIce)'
                        }
                      />
                    ))}
                  </Bar>
                  {showMa && (
                    <Line
                      type="monotone"
                      dataKey="ma7Sales"
                      name="7p snitt"
                      stroke="#f5c26b"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                      dot={false}
                      connectNulls
                    />
                  )}
                </>
              )}

              {metric === 'cum' && (
                <>
                  <Line
                    type="monotone"
                    dataKey={cumMode === 'sales' ? 'targetCumSales' : 'targetCumTb'}
                    name="Måltakt"
                    stroke="rgba(245, 194, 107, 0.7)"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey={cumMode === 'sales' ? 'forecastCumSales' : 'forecastCumTb'}
                    name="Prognos (aktuell takt)"
                    stroke={cumMode === 'sales' ? 'rgba(52, 211, 153, 0.65)' : 'rgba(56, 189, 248, 0.65)'}
                    strokeWidth={1.7}
                    strokeDasharray="3 4"
                    dot={false}
                    connectNulls={false}
                  />
                  <Area
                    type="monotone"
                    dataKey={cumMode === 'sales' ? 'cumSales' : 'cumTb'}
                    name={cumMode === 'sales' ? 'Ackumulerat sälj' : 'Ackumulerat TB'}
                    stroke={cumMode === 'sales' ? '#34d399' : '#38bdf8'}
                    strokeWidth={2.4}
                    fill={cumMode === 'sales' ? 'url(#ccEmeraldGrad)' : 'url(#ccIceGrad)'}
                    filter="url(#llLineGlow)"
                    connectNulls={false}
                    dot={false}
                    activeDot={{ r: 5, fill: '#fafafa', stroke: cumMode === 'sales' ? '#34d399' : '#38bdf8', strokeWidth: 2 }}
                  />
                </>
              )}

              {metric === 'conv' && (
                <Area
                  type="monotone"
                  dataKey="convPct"
                  name="Konvertering %"
                  stroke="#60a5fa"
                  strokeWidth={2.2}
                  fill="url(#ccVioletGrad)"
                  filter="url(#llLineGlow)"
                  connectNulls={false}
                  dot={{ r: 3.5, fill: '#60a5fa', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#f8fafc', stroke: '#60a5fa', strokeWidth: 2 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: 'var(--sa-muted)' }}>
        <span>{regPoints.length} registrerade perioder i urvalet · luckor bryter linjen utan fejkade nollor.</span>
        {metric === 'sales' && dailyGoalSales > 0 && (
          <span>Grön stapel = nått mål · Blå stapel = under mål</span>
        )}
        {metric === 'cum' && (
          <span>Heldragen = Utfall · Streckad = Prognostakt · Guld = Måltakt</span>
        )}
      </div>
    </div>
  );
}

export function ProductMixPro({
  brandSales,
  konsSales,
  bolagSales,
  unsplitSales,
  brandTb,
  konsTb,
  bolagTb,
}: {
  brandSales: number;
  konsSales: number;
  bolagSales: number;
  unsplitSales: number;
  brandTb: number;
  konsTb: number;
  bolagTb: number;
}) {
  const canChart = useCanChart();
  const total = brandSales + konsSales + bolagSales + unsplitSales;
  const segments = [
    { name: 'Brandkollen', value: brandSales, tb: brandTb, color: '#55DDE0' },
    { name: 'Konsumentkollen', value: konsSales, tb: konsTb, color: '#3b82f6' },
    { name: 'Bolagskollen', value: bolagSales, tb: bolagTb, color: '#C8D4DC' },
    { name: 'Ej uppdelat', value: unsplitSales, tb: 0, color: '#64748b' },
  ].filter((s) => s.value > 0);

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <div className="sa-label">Produktmix</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>Brandkollen · Konsumentkollen · Bolagskollen</div>
      </div>

      {total === 0 ? (
        <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--sa-muted)', fontSize: 13 }}>
          Ingen uppdelad eller registrerad försäljning i denna period ännu.
        </div>
      ) : (
        <div className="ll-mix-grid">
          <div style={{ width: 148, height: 148, position: 'relative' }}>
            {canChart && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={segments}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={66}
                    cornerRadius={5}
                    paddingAngle={4}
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
                        <div className="cc-tooltip" style={{ minWidth: 148 }}>
                          <div style={{ fontWeight: 600 }}>{d.name}</div>
                          <div style={{ color: '#a1a1aa' }}>
                            {fmt(d.value)} sälj ({Math.round((d.value / total) * 100)}%)
                          </div>
                          {d.tb > 0 && (
                            <div style={{ color: '#34d399', marginTop: 2 }}>
                              {fmtMoney(d.tb)} TB · snitt {fmtMoney(d.tb / d.value)}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
            <div className="ll-donut-center" aria-hidden="true">
              <b>{fmt(total)}</b>
              <span>sälj</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {segments.map((s) => {
              const share = Math.round((s.value / total) * 100);
              const avg = s.tb > 0 && s.value > 0 ? Math.round(s.tb / s.value) : null;
              return (
                <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                    <span style={{ color: 'var(--sa-text-2)' }}>{s.name}</span>
                  </div>
                  <div style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                    <b>{fmt(s.value)}</b> <span style={{ color: 'var(--sa-muted)', fontSize: 12 }}>({share}%)</span>
                    {avg != null && (
                      <div style={{ fontSize: 10.5, color: 'var(--sa-muted)' }}>snitt {fmtMoney(avg)}</div>
                    )}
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
