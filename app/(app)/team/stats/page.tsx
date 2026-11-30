'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Skeleton } from '@/components/ui';
import { KpiSparkCard } from '@/components/kpi-spark-card';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { DailySalesRhythmCard } from '@/components/daily-rhythm';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { computeAdaptiveFunnel, computeSalesPerHourSummary } from '@/lib/analytics';
import {
  currentMonthKey,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, comparePeriod, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import type { Entry, Goals } from '@/lib/types';

export default function TeamStatsPage() {
  const { data, loading, me, openRegister } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const allTeamEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.size === 0 || sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const months = useMemo(
    () => monthOptions(allTeamEntries.map((e) => ({ entry_date: e.entry_date })), curMonth).slice().reverse(),
    [allTeamEntries, curMonth],
  );

  const filteredEntries = useMemo(() => {
    if (periodFilter === 'all') return allTeamEntries;
    const { start, end } = monthBounds(selectedMonth);
    return allTeamEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  }, [allTeamEntries, periodFilter, selectedMonth]);

  const today = data?.now?.slice(0, 10) || todayISO();
  const teamTodayEntries = useMemo(
    () => allTeamEntries.filter((e) => e.entry_date === today),
    [allTeamEntries, today],
  );

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], selectedMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, selectedMonth, data?.team, baselineByUser],
  );

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));

  const series = useMemo(() => {
    const earliest = allTeamEntries.reduce((min, e) => (e.entry_date < min ? e.entry_date : min), today);
    const fakeGoals: Goals = {
      daily_sales: resolvedGoals.team.sales_target / workdays,
      daily_tb: resolvedGoals.team.tb_target / workdays,
      weekly_sales: (resolvedGoals.team.sales_target / workdays) * 5,
      weekly_tb: (resolvedGoals.team.tb_target / workdays) * 5,
      monthly_sales: resolvedGoals.team.sales_target,
      monthly_tb: resolvedGoals.team.tb_target,
    };
    const sel =
      periodFilter === 'all'
        ? { ...defaultPeriodSelection(today), mode: 'custom' as const, customStart: earliest, customEnd: today }
        : { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, fakeGoals, today);
    return buildPeriodSeries(allTeamEntries, win, fakeGoals, today);
  }, [allTeamEntries, today, resolvedGoals.team, workdays, periodFilter, selectedMonth]);

  const funnel = useMemo(() => computeAdaptiveFunnel(filteredEntries), [filteredEntries]);
  const hourSummary = useMemo(
    () => computeSalesPerHourSummary({ entries: filteredEntries, heroBaseStatus: data?.heroBaseStatus }),
    [filteredEntries, data?.heroBaseStatus],
  );
  const teamComparison = useMemo(() => {
    if (periodFilter !== 'month') return null;
    const fakeGoals: Goals = {
      daily_sales: resolvedGoals.team.sales_target / workdays,
      daily_tb: resolvedGoals.team.tb_target / workdays,
      weekly_sales: (resolvedGoals.team.sales_target / workdays) * 5,
      weekly_tb: (resolvedGoals.team.tb_target / workdays) * 5,
      monthly_sales: resolvedGoals.team.sales_target,
      monthly_tb: resolvedGoals.team.tb_target,
    };
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    return comparePeriod(allTeamEntries, sel, fakeGoals, today);
  }, [periodFilter, resolvedGoals.team, workdays, today, selectedMonth, allTeamEntries]);

  const totalSales = filteredEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const totalTb = filteredEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const brandSales = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
  const konsSales = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
  const unsplitSales = Math.max(0, totalSales - brandSales - konsSales);
  const brandTb = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
  const konsTb = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={160} />
        <Skeleton height={280} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">TEAM · GEMENSAM UTVECKLING</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Teamets Statistik</h1>
          <p className="ll-subtitle">
            Lagets gemensamma konvertering, timrytm, produktmix och samlade utveckling över tid. Privata säljanteckningar delas aldrig.
          </p>
        </div>

        <div className="ll-actions">
          <div className="segmented">
            <button type="button" className={periodFilter === 'month' ? 'on' : ''} onClick={() => setPeriodFilter('month')}>
              Månad
            </button>
            <button type="button" className={periodFilter === 'all' ? 'on' : ''} onClick={() => setPeriodFilter('all')}>
              Totalt
            </button>
          </div>
          {periodFilter === 'month' && (
            <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
          )}
          <Link href="/team" className="btn btn-sm btn-ghost">
            Team Dashboard →
          </Link>
        </div>
      </header>

      {/* Teamets nyckeltal för perioden (Studio Sparkline KPI Cards) */}
      <section className="kpi-spark-grid" aria-label="Teamets statistiköversikt">
        <KpiSparkCard
          label="Teamets sälj"
          value={totalSales}
          format={(n) => fmt(n)}
          tone="aqua"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.sales || 0)}
          delta={
            teamComparison?.deltas.sales != null
              ? `${teamComparison.deltas.sales >= 0 ? '+' : ''}${Math.round(teamComparison.deltas.sales)}%`
              : undefined
          }
          deltaTone={
            teamComparison?.deltas.sales != null
              ? teamComparison.deltas.sales >= 0 ? 'up' : 'down'
              : undefined
          }
          sub={
            teamComparison?.deltas.sales != null
              ? `${teamComparison.deltas.sales >= 0 ? '+' : ''}${teamComparison.deltas.sales}% mot ${teamComparison.window.prevLabel}`
              : periodFilter === 'all'
                ? 'Hela historiken'
                : monthLabel(selectedMonth)
          }
        />

        <KpiSparkCard
          label="Teamets TB"
          value={totalTb}
          format={(n) => fmtMoney(n)}
          tone="mint"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.tb || 0)}
          delta={
            teamComparison?.deltas.tb != null
              ? `${teamComparison.deltas.tb >= 0 ? '+' : ''}${Math.round(teamComparison.deltas.tb)}%`
              : undefined
          }
          deltaTone={
            teamComparison?.deltas.tb != null
              ? teamComparison.deltas.tb >= 0 ? 'up' : 'down'
              : undefined
          }
          sub={
            <>
              {totalSales > 0 ? `${fmtMoney(totalTb / totalSales)} / affär` : '—'}
              {hourSummary.avgSalesPerEntry != null ? ` · ${f1(hourSummary.avgSalesPerEntry)} sälj/reg` : ''}
            </>
          }
        />

        <KpiSparkCard
          label="Lagets sälj / timme"
          value={hourSummary.salesPerHour ?? 0}
          format={(n) => (hourSummary.salesPerHour != null ? f1(n) : '—')}
          tone="violet"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.sales || 0)}
          sub={
            hourSummary.workedHours != null
              ? `${f1(hourSummary.workedHours)} h (${hourSummary.coverageDays}/${hourSummary.entriesCount} dgr)`
              : 'Ingen arbetstid loggad'
          }
        />

        <KpiSparkCard
          label="TB / timme"
          value={hourSummary.tbPerHour ?? 0}
          format={(n) => (hourSummary.tbPerHour != null ? fmtMoney(n) : '—')}
          tone={hourSummary.sourceMode === 'herobase_verified' ? 'mint' : 'neutral'}
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.tb || 0)}
          sub={
            hourSummary.sourceMode === 'herobase_verified'
              ? 'HeroBase verifierad'
              : hourSummary.sourceMode === 'manual_hours'
                ? 'Manuell timtid'
                : 'Verifierad teamdata'
          }
        />
      </section>

      {/* Gemensam utveckling */}
      <SalesTrendPro
        series={series}
        dailyGoalSales={resolvedGoals.team.sales_target / workdays}
        dailyGoalTb={resolvedGoals.team.tb_target / workdays}
        windowLabel={periodFilter === 'all' ? 'Hela lagets historik' : `Team · ${monthLabel(selectedMonth)}`}
        title="Lagets resultatutveckling"
        defaultMetric="sales"
        allowedMetrics={['sales', 'tb', 'cum']}
      />

      {/* Teamets Dagsrytm + 2D Heatmap */}
      <DailySalesRhythmCard
        todayEntries={teamTodayEntries}
        periodEntries={filteredEntries}
        teamTodayEntries={teamTodayEntries}
        teamPeriodEntries={filteredEntries}
        periodLabel={periodFilter === 'all' ? 'Totalt' : monthLabel(selectedMonth, 'short')}
        subjectLabel="Hela teamet"
        isManager={true}
      />

      <HourlyPerformanceCard
        teamEntries={filteredEntries}
        sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
        today={today}
        dailyGoalSales={resolvedGoals.team.sales_target / workdays}
        canEdit={!isManager}
        defaultFilter="team"
        onSelectDate={(iso) => openRegister({ date: iso })}
      />

      {/* Konvertering & Produktmix */}
      <ConversionFunnelCard funnel={funnel} />

      <ProductMixPro
        brandSales={brandSales}
        konsSales={konsSales}
        unsplitSales={unsplitSales}
        brandTb={brandTb}
        konsTb={konsTb}
      />
    </div>
  );
}
