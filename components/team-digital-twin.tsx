'use client';

import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts';
import { EChartsView } from './charts/echarts-view';
import { Icon } from './icons';
import { SpotlightSurface } from './experience-primitives';
import { Avatar, Badge, Progress } from './ui';
import { f1, fmt, fmtMoney, isWorkday, monthBounds, monthLabel, monthOf, todayISO, workdaysBetween, workdaysInMonth } from '@/lib/calc';
import {
  createDefaultTwinOverrides,
  simulateTeamDigitalTwin,
  type SellerTwinOverride,
} from '@/lib/next-evolution';
import type { HeroBaseVerificationStatus, MonthlyGoalRow, TeamMember } from '@/lib/types';

export function TeamDigitalTwinPanel({
  sellers,
  monthlyGoals,
  monthKey,
  heroBaseStatus,
  isManager,
  today,
}: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  isManager: boolean;
  today?: string;
}) {
  const refToday = today || todayISO();
  const { start, end } = monthBounds(monthKey);
  const totalWd = Math.max(1, workdaysInMonth(monthKey));
  const curMonth = monthOf(refToday);
  const elapsed =
    monthKey === curMonth
      ? Math.max(0, refToday < start ? 0 : workdaysBetween(start, refToday > end ? end : refToday))
      : monthKey < curMonth
        ? totalWd
        : 0;
  const defaultRemDays =
    monthKey === curMonth
      ? Math.max(1, totalWd - elapsed + (isWorkday(refToday) && refToday <= end ? 1 : 0))
      : monthKey > curMonth
        ? totalWd
        : 5;

  const [remainingWorkdays, setRemainingWorkdays] = useState<number>(defaultRemDays);
  const [globalHoursPerDay, setGlobalHoursPerDay] = useState<number>(7.5);
  const [globalPaceDeltaPct, setGlobalPaceDeltaPct] = useState<number>(0);
  const [globalTbLiftPerDeal, setGlobalTbLiftPerDeal] = useState<number>(0);
  const [sellerOverrides, setSellerOverrides] = useState<Record<string, SellerTwinOverride>>(() =>
    createDefaultTwinOverrides({ sellers, monthlyGoals, monthKey }),
  );

  function resetTwin() {
    setRemainingWorkdays(defaultRemDays);
    setGlobalHoursPerDay(7.5);
    setGlobalPaceDeltaPct(0);
    setGlobalTbLiftPerDeal(0);
    setSellerOverrides(createDefaultTwinOverrides({ sellers, monthlyGoals, monthKey }));
  }

  function applyPreset(preset: 'base' | 'plus1h' | 'pace15' | 'tb40' | 'beast') {
    if (preset === 'base') {
      resetTwin();
      return;
    }
    if (preset === 'plus1h') {
      setGlobalHoursPerDay(8.5);
      setGlobalPaceDeltaPct(0);
      setGlobalTbLiftPerDeal(0);
    } else if (preset === 'pace15') {
      setGlobalHoursPerDay(7.5);
      setGlobalPaceDeltaPct(15);
      setGlobalTbLiftPerDeal(0);
    } else if (preset === 'tb40') {
      setGlobalHoursPerDay(7.5);
      setGlobalPaceDeltaPct(0);
      setGlobalTbLiftPerDeal(40);
    } else {
      setGlobalHoursPerDay(8.5);
      setGlobalPaceDeltaPct(18);
      setGlobalTbLiftPerDeal(35);
    }
  }

  function updateSeller(username: string, patch: Partial<SellerTwinOverride>) {
    setSellerOverrides((prev) => ({
      ...prev,
      [username]: {
        ...(prev[username] || {
          username,
          extraHoursTotal: 0,
          paceDeltaPct: 0,
          tbLiftPerDeal: 0,
          goalSales: 140,
          goalTb: 60000,
        }),
        ...patch,
      },
    }));
  }

  const output = useMemo(
    () =>
      simulateTeamDigitalTwin({
        sellers,
        monthlyGoals,
        monthKey,
        remainingWorkdays,
        globalHoursPerDay,
        globalPaceDeltaPct,
        globalTbLiftPerDeal,
        sellerOverrides,
        heroBaseStatus,
        today: refToday,
      }),
    [
      sellers,
      monthlyGoals,
      monthKey,
      remainingWorkdays,
      globalHoursPerDay,
      globalPaceDeltaPct,
      globalTbLiftPerDeal,
      sellerOverrides,
      heroBaseStatus,
      refToday,
    ],
  );

  const chartOption = useMemo<EChartsCoreOption>(() => {
    const names = [...output.sellers.map((s) => s.displayName), 'Hela teamet'];
    const actualArr = [...output.sellers.map((s) => s.actualSales), output.actualTeamSales];
    const projectedArr = [...output.sellers.map((s) => s.projectedAdditionalSales), output.simulatedFinalSales - output.actualTeamSales];
    const goalArr = [...output.sellers.map((s) => s.goalSales), output.teamGoalSales];

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(10, 16, 26, 0.94)',
        borderColor: 'rgba(85, 221, 224, 0.28)',
        textStyle: { color: '#EAF2FA', fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: '#9DB0C4', fontSize: 11 },
      },
      grid: { left: 42, right: 18, top: 38, bottom: 28 },
      xAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
        axisLabel: { color: '#DCE7F3', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
        axisLabel: { color: '#8CA0B6', fontSize: 11 },
      },
      series: [
        {
          name: 'Bokfört hittills',
          type: 'bar',
          stack: 'sim',
          barMaxWidth: 40,
          itemStyle: { color: '#4CE0B3', borderRadius: [0, 0, 4, 4] },
          data: actualArr,
        },
        {
          name: 'Simulerad återstående',
          type: 'bar',
          stack: 'sim',
          barMaxWidth: 40,
          itemStyle: { color: '#55DDE0', borderRadius: [6, 6, 0, 0] },
          data: projectedArr,
        },
        {
          name: 'Mål',
          type: 'line',
          symbol: 'diamond',
          symbolSize: 8,
          lineStyle: { color: '#F5B841', width: 2, type: 'dashed' },
          itemStyle: { color: '#F5B841' },
          data: goalArr,
        },
      ],
    };
  }, [output]);

  return (
    <SpotlightSurface className="card ll-twin-card" ariaLabel="Team Digital Twin">
      <div className="row-between" style={{ gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="ll-kicker aqua" style={{ margin: 0 }}>TEAM DIGITAL TWIN · {monthLabel(monthKey).toUpperCase()}</span>
            <Badge tone="gold">Simulerat scenario · Påverkar ej verklig data</Badge>
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
            {isManager ? 'Exekutiv teamsimulering (Affe & Fredland)' : 'Teamets digitala tvilling & målsimulering'}
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Testa extra arbetstimmar, höjd takt, högre TB/avtal, individuella mål och antal arbetsdagar utan att ändra bokförd statistik.
          </p>
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset('base')}>Nuläge</button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset('plus1h')}>+1h / dag</button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset('pace15')}>+15% takt</button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset('tb40')}>+40 kr TB</button>
          <button type="button" className="btn btn-xs on-aqua" onClick={() => applyPreset('beast')}>Slutspurt</button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={resetTwin}>
            <Icon name="reset" size={12} /> Återställ
          </button>
        </div>
      </div>

      {/* Top outcome comparison strip */}
      <div className="ll-twin-summary-grid">
        <div className="ll-twin-stat">
          <span className="ll-kicker">Bokfört nu</span>
          <strong className="num">{fmt(output.actualTeamSales)} avtal</strong>
          <span className="muted num">{fmtMoney(output.actualTeamTb)} TB</span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker">Nulägesprognos</span>
          <strong className="num">{fmt(output.baselineForecastSales)} avtal</strong>
          <span className="muted num">{fmtMoney(output.baselineForecastTb)} TB</span>
        </div>
        <div className="ll-twin-stat highlight">
          <span className="ll-kicker aqua">Simulerat slutresultat</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>{fmt(output.simulatedFinalSales)} avtal ({output.teamSalesPct}%)</strong>
          <span className="num" style={{ color: 'var(--mint)', fontSize: 12.5 }}>
            {fmtMoney(output.simulatedFinalTb)} TB ({output.teamTbPct}%)
          </span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker">Effekt mot nuläge</span>
          <strong className="num" style={{ color: output.salesVsBaseline >= 0 ? 'var(--mint)' : 'var(--red)' }}>
            {output.salesVsBaseline >= 0 ? '+' : ''}{fmt(output.salesVsBaseline)} avtal
          </strong>
          <span className="num" style={{ fontSize: 12, color: output.tbVsBaseline >= 0 ? 'var(--aqua-2)' : 'var(--red)' }}>
            {output.tbVsBaseline >= 0 ? '+' : ''}{fmtMoney(output.tbVsBaseline)} TB
          </span>
        </div>
      </div>

      {/* Global Levers + ECharts Trajectory */}
      <div className="ll-twin-body">
        <div className="ll-twin-controls">
          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="twin-days">Kvarvarande arbetsdagar</label>
              <strong className="num">{remainingWorkdays} dgr</strong>
            </div>
            <input
              id="twin-days"
              type="range"
              min={1}
              max={25}
              step={1}
              value={remainingWorkdays}
              onChange={(e) => setRemainingWorkdays(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="twin-hours">Planerade timmar / arbetsdag</label>
              <strong className="num">{f1(globalHoursPerDay)} h/dag</strong>
            </div>
            <input
              id="twin-hours"
              type="range"
              min={4}
              max={11}
              step={0.5}
              value={globalHoursPerDay}
              onChange={(e) => setGlobalHoursPerDay(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="twin-pace">Försäljningstakt (% mot nuläge)</label>
              <strong className="num">{globalPaceDeltaPct >= 0 ? `+${globalPaceDeltaPct}%` : `${globalPaceDeltaPct}%`}</strong>
            </div>
            <input
              id="twin-pace"
              type="range"
              min={-25}
              max={50}
              step={5}
              value={globalPaceDeltaPct}
              onChange={(e) => setGlobalPaceDeltaPct(Number(e.target.value))}
            />
          </div>

          <div className="ll-slider-row">
            <div className="row-between">
              <label htmlFor="twin-tb">Förbättrat snitt-TB / avtal</label>
              <strong className="num">{globalTbLiftPerDeal >= 0 ? `+${globalTbLiftPerDeal} kr` : `${globalTbLiftPerDeal} kr`}</strong>
            </div>
            <input
              id="twin-tb"
              type="range"
              min={-100}
              max={250}
              step={10}
              value={globalTbLiftPerDeal}
              onChange={(e) => setGlobalTbLiftPerDeal(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="ll-twin-chart-wrap">
          <EChartsView option={chartOption} height={260} ariaLabel="Team Digital Twin simulerat utfall per säljare och team" />
        </div>
      </div>

      {/* Per-Seller Interactive Twin Matrix */}
      <div className="ll-twin-sellers">
        <span className="ll-kicker">Individuella scenarion per säljare</span>
        <div className="ll-twin-seller-grid">
          {output.sellers.map((s) => {
            const ov = sellerOverrides[s.username];
            return (
              <div key={s.username} className="ll-twin-seller-card">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <Avatar name={s.displayName} role="seller" size="sm" />
                    <div>
                      <strong style={{ fontSize: 13.5 }}>{s.displayName}</strong>
                      <div className="muted num" style={{ fontSize: 11.5 }}>
                        Nu: {fmt(s.actualSales)} st · {f1(s.simulatedDealsPerHour)} st/h · {fmtMoney(s.simulatedAvgTbPerSale)}/avtal
                      </div>
                    </div>
                  </div>
                  <Badge tone={s.goalPct >= 100 ? 'mint' : 'aqua'}>{s.goalPct}%</Badge>
                </div>

                <Progress value={s.goalPct} tone="aqua" />

                <div className="row-between num" style={{ fontSize: 12, marginTop: 8 }}>
                  <span>Prognos: <b>{fmt(s.simulatedFinalSales)}</b> / {fmt(s.goalSales)} sälj</span>
                  <span style={{ color: 'var(--mint)' }}>{fmtMoney(s.simulatedFinalTb)}</span>
                </div>

                <div className="ll-twin-mini-inputs">
                  <label>
                    <span>Extra timmar (totalt)</span>
                    <input
                      type="number"
                      className="input"
                      step={2}
                      value={ov?.extraHoursTotal ?? 0}
                      onChange={(e) => updateSeller(s.username, { extraHoursTotal: Number(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    <span>Takt (%)</span>
                    <input
                      type="number"
                      className="input"
                      step={5}
                      value={ov?.paceDeltaPct ?? 0}
                      onChange={(e) => updateSeller(s.username, { paceDeltaPct: Number(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    <span>Simulerat säljmål</span>
                    <input
                      type="number"
                      className="input"
                      min={1}
                      step={5}
                      value={ov?.goalSales ?? s.goalSales}
                      onChange={(e) => updateSeller(s.username, { goalSales: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SpotlightSurface>
  );
}
