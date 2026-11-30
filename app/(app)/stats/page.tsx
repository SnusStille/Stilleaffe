'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Badge, Delta, Skeleton } from '@/components/ui';
import { KpiSparkCard } from '@/components/kpi-spark-card';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { WhatIfSimulator } from '@/components/what-if-simulator';
import {
  buildBenchmarks,
  computeAdaptiveFunnel,
  computeSalesPerHourSummary,
} from '@/lib/analytics';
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
import {
  buildPeriodSeries,
  comparePeriod,
  computeKpis,
  defaultPeriodSelection,
  resolvePeriodWindow,
} from '@/lib/period';
import type { Entry } from '@/lib/types';

export default function StatsPage() {
  const { data, loading, me, openRegister } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const [who, setWho] = useState<string>('stille');
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const subject = useMemo(() => {
    if (!isManager) return data?.team.find((m) => m.username === me.username);
    return sellers.find((m) => m.username === who) || sellers[0];
  }, [isManager, data?.team, me.username, sellers, who]);

  const allTeamEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.size === 0 || sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const allEntries = useMemo<Entry[]>(() => {
    if (!subject) return [];
    return (isManager ? subject.entries : data?.myEntries || []) as Entry[];
  }, [subject, isManager, data?.myEntries]);

  const months = useMemo(
    () => monthOptions(allEntries.map((e) => ({ entry_date: e.entry_date })), curMonth).slice().reverse(),
    [allEntries, curMonth],
  );

  const filteredEntries = useMemo(() => {
    if (periodFilter === 'all') return allEntries;
    const { start, end } = monthBounds(selectedMonth);
    return allEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  }, [allEntries, periodFilter, selectedMonth]);

  const heatmapPool = useMemo(() => {
    const base = isManager ? allTeamEntries : allEntries;
    if (periodFilter === 'all') return base;
    const { start, end } = monthBounds(selectedMonth);
    return base.filter((e) => e.entry_date >= start && e.entry_date <= end);
  }, [isManager, allTeamEntries, allEntries, periodFilter, selectedMonth]);

  const funnel = useMemo(() => computeAdaptiveFunnel(filteredEntries), [filteredEntries]);

  const salesPerHourSummary = useMemo(
    () => computeSalesPerHourSummary({ entries: filteredEntries, heroBaseStatus: data?.heroBaseStatus }),
    [filteredEntries, data?.heroBaseStatus],
  );

  const metrics = useMemo(() => {
    const kpis = computeKpis(filteredEntries);
    const totalSales = filteredEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const totalTb = filteredEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const answeredCalls = filteredEntries.reduce((s, e) => s + Number(e.answered_calls || 0), 0);
    const unansweredCalls = filteredEntries.reduce((s, e) => s + Number(e.unanswered_calls || 0), 0);
    const hasHeroCalls = filteredEntries.some((e) => e.answered_calls != null);
    const brandSales = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
    const konsSales = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
    const unsplitSales = Math.max(0, totalSales - brandSales - konsSales);
    const brandTb = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
    const konsTb = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);
    const answerRate =
      hasHeroCalls && answeredCalls + unansweredCalls > 0
        ? (answeredCalls / (answeredCalls + unansweredCalls)) * 100
        : kpis.calls != null && kpis.calls > 0 && kpis.contacts != null
          ? (kpis.contacts / kpis.calls) * 100
          : null;

    return {
      kpis,
      answeredCalls,
      unansweredCalls,
      hasHeroCalls,
      answerRate,
      brandSales,
      konsSales,
      unsplitSales,
      brandTb,
      konsTb,
    };
  }, [filteredEntries]);

  const series = useMemo(() => {
    if (!subject) return [];
    const today = data?.now?.slice(0, 10) || todayISO();
    const earliest = allEntries.reduce(
      (min, e) => (e.entry_date < min ? e.entry_date : min),
      today,
    );
    const sel =
      periodFilter === 'all'
        ? { ...defaultPeriodSelection(today), mode: 'custom' as const, customStart: earliest, customEnd: today }
        : { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, subject.goals, today);
    return buildPeriodSeries(allEntries, win, subject.goals, today);
  }, [subject, data?.now, periodFilter, selectedMonth, allEntries]);

  const today = data?.now?.slice(0, 10) || todayISO();
  const benchmarks = useMemo(() => buildBenchmarks(allEntries, today), [allEntries, today]);

  const periodComparison = useMemo(() => {
    if (!subject || periodFilter !== 'month') return null;
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    return comparePeriod(allEntries, sel, subject.goals, today);
  }, [subject, periodFilter, today, selectedMonth, allEntries]);

  const callDaysEntries = useMemo(
    () => filteredEntries.filter((e) => e.calls != null && Number(e.calls) > 0),
    [filteredEntries],
  );

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={160} />
        <div className="grid g-2">
          <Skeleton height={210} />
          <Skeleton height={210} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data || !subject) {
    return (
      <div className="ll-page">
        <div className="card">
          <h3>Ingen statistik tillgänglig</h3>
        </div>
      </div>
    );
  }

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));

  return (
    <div className="ll-page">
      {/* Open Header */}
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">Statistik · {subject.display_name}</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Effektivitet, Timmar &amp; Tratt</h1>
          <p className="ll-subtitle">
            Endast verifierad data visas. Fält utan loggade siffror eller timstämplar förblir ärligt tomma (&ldquo;—&rdquo;).
          </p>
        </div>

        <div className="ll-actions">
          {isManager && sellers.length > 1 && (
            <select className="select" value={subject.username} onChange={(e) => setWho(e.target.value)} aria-label="Välj säljare">
              {sellers.map((m) => (
                <option key={m.username} value={m.username}>{m.display_name}</option>
              ))}
            </select>
          )}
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
        </div>
      </header>

      {/* 0. Periodjämförelse & Verifierade Snitt (KPI Sparkline Studio Cards) */}
      <section className="kpi-spark-grid" aria-label="Periodöversikt och jämförelse">
        <KpiSparkCard
          label="Försäljningar i urval"
          value={salesPerHourSummary.sales}
          format={(n) => `${fmt(n)} st`}
          tone="aqua"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.sales || 0)}
          delta={
            periodComparison?.deltas.sales != null
              ? `${periodComparison.deltas.sales >= 0 ? '+' : ''}${Math.round(periodComparison.deltas.sales)}%`
              : undefined
          }
          deltaTone={
            periodComparison?.deltas.sales != null
              ? periodComparison.deltas.sales >= 0 ? 'up' : 'down'
              : undefined
          }
          sub={
            periodComparison?.deltas.sales != null
              ? `mot ${periodComparison.window.prevLabel}`
              : `${salesPerHourSummary.entriesCount} registrerade dagar`
          }
        />

        <KpiSparkCard
          label="Total TB i urval"
          value={salesPerHourSummary.tb}
          format={(n) => fmtMoney(n)}
          tone="mint"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.tb || 0)}
          delta={
            periodComparison?.deltas.tb != null
              ? `${periodComparison.deltas.tb >= 0 ? '+' : ''}${Math.round(periodComparison.deltas.tb)}%`
              : undefined
          }
          deltaTone={
            periodComparison?.deltas.tb != null
              ? periodComparison.deltas.tb >= 0 ? 'up' : 'down'
              : undefined
          }
          sub={
            periodComparison?.deltas.tb != null
              ? `mot ${periodComparison.window.prevLabel}`
              : funnel.avgTbPerSale != null
                ? `Snitt ${fmtMoney(funnel.avgTbPerSale)} / affär`
                : 'Ingen TB registrerad'
          }
        />

        <KpiSparkCard
          label="Snitt per registrering"
          value={salesPerHourSummary.avgSalesPerEntry ?? 0}
          format={(n) => (salesPerHourSummary.avgSalesPerEntry != null ? f1(n) : '—')}
          tone="violet"
          series={series.filter((p) => p.isRegistered).slice(-14).map((p) => p.sales || 0)}
          sub={
            salesPerHourSummary.avgTbPerEntry != null
              ? `${fmtMoney(salesPerHourSummary.avgTbPerEntry)} TB / reg (${salesPerHourSummary.entriesCount} dgr)`
              : 'Inga registreringar'
          }
        />

        <KpiSparkCard
          label="Konvertering"
          value={funnel.hasReliableSample && funnel.overallCloseRatePct != null ? funnel.overallCloseRatePct : 0}
          format={(n) => (funnel.hasReliableSample && funnel.overallCloseRatePct != null ? `${f1(n)}%` : '—')}
          tone="amber"
          series={series.filter((p) => p.convPct != null).slice(-14).map((p) => p.convPct || 0)}
          sub={
            funnel.hasReliableSample
              ? `Baserad på ${funnel.telemetryDays} av ${funnel.totalEntriesCount} dgr`
              : funnel.stages.length > 0
                ? 'Behöver ≥5 samtal eller ≥3 kontakter'
                : 'Saknar samtalsdata'
          }
        />
      </section>

      {/* 1. Adaptive Conversion Funnel */}
      <ConversionFunnelCard funnel={funnel} />

      {/* 2. Sales per Hour + Verified HeroBase Telemetry */}
      <div className="grid g-2">
        <section className="card" aria-label="Försäljning och TB per timme">
          <div className="card-head" style={{ alignItems: 'flex-start' }}>
            <div>
              <span className="ll-kicker aqua">Sales per Hour</span>
              <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>Per faktiskt arbetad timme</h2>
            </div>
            <Badge tone={salesPerHourSummary.sourceMode === 'herobase_verified' ? 'mint' : 'default'}>
              {salesPerHourSummary.sourceMode === 'herobase_verified'
                ? 'HeroBase03 verifierad'
                : salesPerHourSummary.sourceMode === 'manual_hours'
                  ? 'Manuell tid'
                  : 'Ingen tid loggad'}
            </Badge>
          </div>

          <div className="ll-dual-grid" style={{ marginTop: 12 }}>
            <div className="ll-dual-col">
              <div className="ll-dual-big">
                {salesPerHourSummary.salesPerHour != null ? f1(salesPerHourSummary.salesPerHour) : '—'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 2 }}>Sälj / arbetad timme</div>
              <div style={{ fontSize: 11.5, color: 'var(--tx-2)', marginTop: 8 }}>
                30d snitt: <Delta value={benchmarks.salesPerHourDeltaPct} /> ·{' '}
                {benchmarks.salesPerDay != null ? (
                  <>
                    <b style={{ color: 'var(--tx)' }}>{f1(benchmarks.salesPerDay)}</b> sälj/dag <Delta value={benchmarks.salesPerDayDeltaPct} />
                  </>
                ) : (
                  '—'
                )}
              </div>
            </div>
            <div className="ll-dual-col ll-dual-divider">
              <div className="ll-dual-big" style={{ color: 'var(--mint)' }}>
                {salesPerHourSummary.tbPerHour != null ? fmtMoney(salesPerHourSummary.tbPerHour) : '—'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 2 }}>TB / arbetad timme</div>
              <div style={{ fontSize: 11.5, color: 'var(--tx-2)', marginTop: 8 }}>
                Snitt / affär: <b style={{ color: 'var(--tx)' }}>{benchmarks.avgTbPerSale != null ? fmtMoney(benchmarks.avgTbPerSale) : '—'}</b>
                {benchmarks.answerRatePct != null && (
                  <>
                    {' · '}Svar 30d: <b style={{ color: 'var(--ice)' }}>{f1(benchmarks.answerRatePct)}%</b>
                  </>
                )}
              </div>
            </div>
          </div>

          <p style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 12 }}>
            Källa: {salesPerHourSummary.sourceLabel}
            {salesPerHourSummary.isPartialCoverage && (
              <> · Beräknad enbart på {salesPerHourSummary.coverageDays} av {salesPerHourSummary.entriesCount} dagar med timdata</>
            )}
            {salesPerHourSummary.salesPerTalkHour != null && (
              <>
                {' · '}
                <b style={{ color: 'var(--tx-2)' }}>{f1(salesPerHourSummary.salesPerTalkHour)}</b> sälj / aktiv samtalstimme
              </>
            )}
          </p>
        </section>

        <section className="card" aria-label="Arbetstid och HeroBase-telemetri">
          <div className="card-head">
            <div>
              <span className="ll-kicker ice">Arbetstid &amp; HeroBase03</span>
              <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>Telemetri i urvalet</h2>
            </div>
            <Badge tone={salesPerHourSummary.heroBaseConfigured ? 'ice' : 'default'}>
              {salesPerHourSummary.heroBaseConfigured ? 'API konfigurerad' : 'Ej ansluten'}
            </Badge>
          </div>

          <div className="ll-kv-list" style={{ marginTop: 10 }}>
            <div className="ll-kv">
              <span>Manuellt loggade arbetstimmar</span>
              <b>
                {salesPerHourSummary.manualHours != null
                  ? `${f1(salesPerHourSummary.manualHours)} h (${salesPerHourSummary.manualCoverageDays}/${salesPerHourSummary.entriesCount} dgr)`
                  : '—'}
              </b>
            </div>
            <div className="ll-kv">
              <span>Faktisk inloggad Ready-tid (HeroBase)</span>
              <b>
                {salesPerHourSummary.readyHours != null
                  ? `${f1(salesPerHourSummary.readyHours)} h (${salesPerHourSummary.readyCoverageDays}/${salesPerHourSummary.entriesCount} dgr)`
                  : '—'}
              </b>
            </div>
            <div className="ll-kv">
              <span>Aktiv samtalstid (HeroBase)</span>
              <b>{salesPerHourSummary.activeTalkHours != null ? `${f1(salesPerHourSummary.activeTalkHours)} h` : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Paustid (HeroBase)</span>
              <b>{salesPerHourSummary.pauseMinutes != null ? `${fmt(salesPerHourSummary.pauseMinutes)} min` : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Besvarade / obesvarade samtal</span>
              <b>{metrics.hasHeroCalls ? `${fmt(metrics.answeredCalls)} / ${fmt(metrics.unansweredCalls)}` : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Snitt samtalstid</span>
              <b>{metrics.kpis.avgCallMinutes != null ? `${f1(metrics.kpis.avgCallMinutes)} min` : '—'}</b>
            </div>
          </div>
        </section>
      </div>

      {/* 3. Unified Hourly & 20-Week Performance Heatmap */}
      <HourlyPerformanceCard
        teamEntries={heatmapPool}
        sellers={isManager ? sellers.map((s) => ({ username: s.username, display_name: s.display_name })) : [{ username: subject.username, display_name: subject.display_name }]}
        today={today}
        dailyGoalSales={subject.goals.monthly_sales / workdays}
        canEdit={!isManager}
        defaultFilter={isManager ? 'team' : subject.username}
        onSelectDate={(iso) => openRegister({ date: iso })}
      />

      {/* 4. Trend & Product Split */}
      <div className="grid g-2">
        <SalesTrendPro
          series={series}
          dailyGoalSales={subject.goals.monthly_sales / workdays}
          dailyGoalTb={subject.goals.monthly_tb / workdays}
          windowLabel={periodFilter === 'all' ? 'All historik' : monthLabel(selectedMonth)}
          title="Daglig resultatutveckling"
          defaultMetric="tb"
          allowedMetrics={['tb', 'sales', 'conv']}
        />
        <ProductMixPro
          brandSales={metrics.brandSales}
          konsSales={metrics.konsSales}
          unsplitSales={metrics.unsplitSales}
          brandTb={metrics.brandTb}
          konsTb={metrics.konsTb}
        />
      </div>

      {/* 5. What-If Simulator */}
      <WhatIfSimulator
        key={`${subject.username}-${periodFilter}-${selectedMonth}`}
        defaultCallsPerDay={
          metrics.kpis.calls != null && callDaysEntries.length > 0
            ? metrics.kpis.calls / callDaysEntries.length
            : 45
        }
        defaultContactRatePct={funnel.contactAnswerRatePct ?? (metrics.answerRate != null ? metrics.answerRate : 35)}
        defaultConversionPct={
          funnel.hasReliableSample && (funnel.contactCloseRatePct ?? funnel.overallCloseRatePct) != null
            ? (funnel.contactCloseRatePct ?? funnel.overallCloseRatePct)!
            : 35
        }
        defaultAvgTb={metrics.kpis.avgTbPerSale != null ? metrics.kpis.avgTbPerSale : 450}
        workdays={workdays}
        salesTarget={subject.goals.monthly_sales}
        tbTarget={subject.goals.monthly_tb}
        hasHistoricalTelemetry={funnel.hasReliableSample}
      />
    </div>
  );
}
