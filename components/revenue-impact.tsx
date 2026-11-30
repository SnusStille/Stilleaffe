'use client';

import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts';
import { EChartsView } from './charts/echarts-view';
import { SpotlightSurface } from './experience-primitives';
import { Badge } from './ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { computeRevenueImpact } from '@/lib/next-evolution';

export function RevenueImpactPanel({
  baselineDailySales,
  baselineAvgTbPerSale,
  baselineDailyHours,
  baselineSalesPerHour,
  workdaysInMonth,
}: {
  baselineDailySales: number;
  baselineAvgTbPerSale: number;
  baselineDailyHours: number;
  baselineSalesPerHour: number;
  workdaysInMonth: number;
}) {
  const [extraDealsPerDay, setExtraDealsPerDay] = useState<number>(1);
  const [extraTbPerDeal, setExtraTbPerDeal] = useState<number>(10);
  const [extraHoursPerDay, setExtraHoursPerDay] = useState<number>(1);
  const [paceLiftPct, setPaceLiftPct] = useState<number>(5);

  const impact = useMemo(
    () =>
      computeRevenueImpact({
        baselineDailySales,
        baselineAvgTbPerSale,
        baselineDailyHours,
        baselineSalesPerHour,
        workdaysInMonth,
        extraDealsPerDay,
        extraTbPerDeal,
        extraHoursPerDay,
        paceLiftPct,
      }),
    [
      baselineDailySales,
      baselineAvgTbPerSale,
      baselineDailyHours,
      baselineSalesPerHour,
      workdaysInMonth,
      extraDealsPerDay,
      extraTbPerDeal,
      extraHoursPerDay,
      paceLiftPct,
    ],
  );

  const chartOption = useMemo<EChartsCoreOption>(() => {
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(10, 16, 26, 0.94)',
        borderColor: 'rgba(85, 221, 224, 0.28)',
        textStyle: { color: '#EAF2FA', fontSize: 12 },
      },
      legend: { top: 0, textStyle: { color: '#9DB0C4', fontSize: 11 } },
      grid: { left: 54, right: 16, top: 36, bottom: 26 },
      xAxis: {
        type: 'category',
        data: ['1 Vecka (5 dgr)', `1 Månad (${workdaysInMonth} dgr)`],
        axisLine: { lineStyle: { color: 'rgba(255,255,255,0.14)' } },
        axisLabel: { color: '#DCE7F3', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
        axisLabel: { color: '#8CA0B6', fontSize: 11 },
      },
      series: [
        {
          name: 'Nuvarande TB',
          type: 'bar',
          barMaxWidth: 44,
          itemStyle: { color: 'rgba(148, 163, 184, 0.45)', borderRadius: [6, 6, 0, 0] },
          data: [impact.baselineWeeklyTb, impact.baselineMonthlyTb],
        },
        {
          name: 'Med små förbättringar (TB)',
          type: 'bar',
          barMaxWidth: 44,
          itemStyle: { color: '#55DDE0', borderRadius: [6, 6, 0, 0] },
          data: [impact.improvedWeeklyTb, impact.improvedMonthlyTb],
        },
      ],
    };
  }, [impact, workdaysInMonth]);

  return (
    <SpotlightSurface className="card ll-impact-card" ariaLabel="Revenue Impact">
      <div className="row-between" style={{ gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker aqua">REVENUE IMPACT · EFFEKT AV SMÅ FÖRBÄTTRINGAR</span>
          <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
            Hur små vardagslyft multipliceras över vecka &amp; månad
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Baserat på nuvarande baslinje ({f1(baselineDailySales)} avtal/dag · {fmtMoney(Math.round(baselineAvgTbPerSale))}/avtal · {f1(baselineSalesPerHour)} sälj/timme).
          </p>
        </div>
        <Badge tone="mint">+{fmtMoney(impact.monthlyDeltaTb)} / månad</Badge>
      </div>

      {/* Big Weekly vs Monthly Deltas */}
      <div className="ll-twin-summary-grid">
        <div className="ll-twin-stat">
          <span className="ll-kicker">Skillnad på 1 vecka</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>+{fmt(impact.weeklyDeltaSales)} avtal</strong>
          <span className="num" style={{ color: 'var(--mint)', fontSize: 12.5 }}>
            +{fmtMoney(impact.weeklyDeltaTb)} extra TB
          </span>
        </div>
        <div className="ll-twin-stat highlight">
          <span className="ll-kicker aqua">Skillnad på 1 hel månad</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>+{fmt(impact.monthlyDeltaSales)} avtal</strong>
          <span className="num" style={{ color: 'var(--mint)', fontSize: 12.5 }}>
            +{fmtMoney(impact.monthlyDeltaTb)} extra TB
          </span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker">Nuläge månad</span>
          <strong className="num">{fmt(impact.baselineMonthlySales)} st</strong>
          <span className="muted num">{fmtMoney(impact.baselineMonthlyTb)}</span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker mint">Ny månadsnivå</span>
          <strong className="num" style={{ color: 'var(--mint)' }}>{fmt(impact.improvedMonthlySales)} st</strong>
          <span className="muted num">{fmtMoney(impact.improvedMonthlyTb)}</span>
        </div>
      </div>

      <div className="ll-twin-body">
        <div className="ll-twin-controls">
          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="imp-deals">Extra avtal / arbetsdag</label>
              <strong className="num">+{extraDealsPerDay} st/dag</strong>
            </div>
            <input
              id="imp-deals"
              type="range"
              min={0}
              max={5}
              step={1}
              value={extraDealsPerDay}
              onChange={(e) => setExtraDealsPerDay(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="imp-tb">Högre genomsnittligt TB / avtal</label>
              <strong className="num">+{extraTbPerDeal} kr/avtal</strong>
            </div>
            <input
              id="imp-tb"
              type="range"
              min={0}
              max={150}
              step={10}
              value={extraTbPerDeal}
              onChange={(e) => setExtraTbPerDeal(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="imp-hours">Extra arbetstimme / dag</label>
              <strong className="num">+{f1(extraHoursPerDay)} tim/dag</strong>
            </div>
            <input
              id="imp-hours"
              type="range"
              min={0}
              max={3}
              step={0.5}
              value={extraHoursPerDay}
              onChange={(e) => setExtraHoursPerDay(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="imp-pace">Förbättrad försäljningstakt</label>
              <strong className="num">+{paceLiftPct}%</strong>
            </div>
            <input
              id="imp-pace"
              type="range"
              min={0}
              max={35}
              step={5}
              value={paceLiftPct}
              onChange={(e) => setPaceLiftPct(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="ll-twin-chart-wrap">
          <EChartsView option={chartOption} height={240} ariaLabel="Revenue Impact över vecka och månad" />
        </div>
      </div>

      {/* Per-Habit Breakdown Strip */}
      <div className="ll-impact-breakdown">
        {impact.breakdown.map((b) => (
          <div key={b.label} className="ll-impact-pill">
            <span className="ll-kicker">{b.label}</span>
            <div className="num" style={{ fontSize: 13, fontWeight: 700, color: 'var(--aqua-2)' }}>
              Vecka: +{fmtMoney(b.weeklyTbDelta)}
              {b.weeklySalesDelta > 0 ? ` (+${b.weeklySalesDelta} st)` : ''}
            </div>
            <div className="num muted" style={{ fontSize: 12 }}>
              Månad: +{fmtMoney(b.monthlyTbDelta)}
              {b.monthlySalesDelta > 0 ? ` (+${b.monthlySalesDelta} st)` : ''}
            </div>
          </div>
        ))}
      </div>
    </SpotlightSurface>
  );
}
