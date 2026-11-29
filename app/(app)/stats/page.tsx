'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Badge, Delta, Skeleton } from '@/components/ui';
import { ActivityHeatmapPro } from '@/components/activity-heatmap';
import { EfficiencyChartPro, ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { WhatIfSimulator } from '@/components/what-if-simulator';
import { WinPatternsCard } from '@/components/win-patterns';
import { buildBenchmarks } from '@/lib/achievements';
import { analyzeWinPatterns } from '@/lib/patterns';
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
import { buildPeriodSeries, computeKpis, resolvePeriodWindow, defaultPeriodSelection } from '@/lib/period';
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

  const metrics = useMemo(() => {
    const kpis = computeKpis(filteredEntries);
    const totalSales = filteredEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const totalTb = filteredEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const totalHours = filteredEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
    const answeredCalls = filteredEntries.reduce((s, e) => s + Number(e.answered_calls || 0), 0);
    const unansweredCalls = filteredEntries.reduce((s, e) => s + Number(e.unanswered_calls || 0), 0);
    const hasHeroCalls = filteredEntries.some((e) => e.answered_calls != null);
    const readyMinutes = filteredEntries.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0);
    const hasReady = filteredEntries.some((e) => e.logged_in_minutes != null);
    const pauseMinutes = filteredEntries.reduce((s, e) => s + Number(e.pause_minutes || 0), 0);
    const hasPause = filteredEntries.some((e) => e.pause_minutes != null);

    const brandSales = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
    const konsSales = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
    const unsplitSales = Math.max(0, totalSales - brandSales - konsSales);
    const brandTb = filteredEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
    const konsTb = filteredEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);

    const salesPerHour = totalHours > 0 ? totalSales / totalHours : null;
    const tbPerHour = totalHours > 0 ? totalTb / totalHours : null;
    const callsPerHour = totalHours > 0 && kpis.calls != null ? kpis.calls / totalHours : null;
    const contactsPerHour = totalHours > 0 && kpis.contacts != null ? kpis.contacts / totalHours : null;
    const answerRate =
      hasHeroCalls && answeredCalls + unansweredCalls > 0
        ? (answeredCalls / (answeredCalls + unansweredCalls)) * 100
        : kpis.calls != null && kpis.calls > 0 && kpis.contacts != null
          ? (kpis.contacts / kpis.calls) * 100
          : null;

    return {
      kpis,
      totalSales,
      totalTb,
      totalHours,
      salesPerHour,
      tbPerHour,
      callsPerHour,
      contactsPerHour,
      answeredCalls,
      unansweredCalls,
      hasHeroCalls,
      answerRate,
      readyHours: hasReady ? readyMinutes / 60 : null,
      pauseMinutes: hasPause ? pauseMinutes : null,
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
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, subject.goals, today);
    return buildPeriodSeries(allEntries, win, subject.goals, today);
  }, [subject, data?.now, selectedMonth, allEntries]);

  const winPatterns = useMemo(() => analyzeWinPatterns(allEntries), [allEntries]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={106} />
        <div className="grid g-2">
          <Skeleton height={210} />
          <Skeleton height={210} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data || !subject) {
    return <div className="ll-page"><div className="card"><h3>Ingen statistik tillgänglig</h3></div></div>;
  }

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));
  const today = data?.now?.slice(0, 10) || todayISO();
  const benchmarks = buildBenchmarks(allEntries, today);

  return (
    <div className="ll-page">
      {/* Open Header */}
      <header className="ll-header">
        <div>
          <span className="ll-kicker mint">Statistik · {subject.display_name}</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Effektivitet &amp; Tratt</h1>
          <p className="ll-subtitle">
            Ärliga nyckeltal per arbetad timme och konvertering. Fält utan data visas alltid som &ldquo;—&rdquo;.
          </p>
        </div>

        <div className="ll-actions">
          {isManager && sellers.length > 1 && (
            <select className="select" value={subject.username} onChange={(e) => setWho(e.target.value)} aria-label="Välj säljare">
              {sellers.map((m) => <option key={m.username} value={m.username}>{m.display_name}</option>)}
            </select>
          )}
          <div className="segmented">
            <button type="button" className={periodFilter === 'month' ? 'on' : ''} onClick={() => setPeriodFilter('month')}>Månad</button>
            <button type="button" className={periodFilter === 'all' ? 'on' : ''} onClick={() => setPeriodFilter('all')}>Totalt</button>
          </div>
          {periodFilter === 'month' && (
            <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
          )}
        </div>
      </header>

      {/* Clean 4-Step Funnel */}
      <section className="ll-funnel" aria-label="Säljtratt">
        <div className="ll-funnel-step">
          <span className="ll-kicker">1 · Samtal</span>
          <span className="f-val">{metrics.kpis.calls != null ? fmt(metrics.kpis.calls) : '—'}</span>
          <span className="f-sub">{metrics.callsPerHour != null ? `${f1(metrics.callsPerHour)} samtal/h` : 'Ej loggat eller synkat'}</span>
        </div>
        <div className="ll-funnel-step">
          <span className="ll-kicker">2 · Kontakter</span>
          <span className="f-val">{metrics.kpis.contacts != null ? fmt(metrics.kpis.contacts) : '—'}</span>
          <span className="f-sub">{metrics.answerRate != null ? `Svarsfrekvens ${f1(metrics.answerRate)}%` : '—'}</span>
        </div>
        <div className="ll-funnel-step">
          <span className="ll-kicker mint">3 · Affärer</span>
          <span className="f-val" style={{ color: 'var(--mint)' }}>{fmt(metrics.totalSales)}</span>
          <span className="f-sub">{metrics.kpis.conversionPct != null ? `Konvertering ${f1(metrics.kpis.conversionPct)}%` : '—'}</span>
        </div>
        <div className="ll-funnel-step">
          <span className="ll-kicker ice">4 · Total TB</span>
          <span className="f-val">{fmtMoney(metrics.totalTb)}</span>
          <span className="f-sub">{metrics.kpis.avgTbPerSale != null ? `Snitt ${fmtMoney(metrics.kpis.avgTbPerSale)} / affär` : '—'}</span>
        </div>
      </section>

      {/* Rolling 30-Day Benchmarks vs Preceding 30 Days */}
      <section aria-label="Rullande 30-dagars jämförelse">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <span className="ll-kicker">Rullande 30 dagar · vs föregående 30 dagar</span>
          <Badge>{benchmarks.recentDays} loggade dagar</Badge>
        </div>
        <div className="ll-strip">
          <div className="ll-strip-item">
            <span className="ll-strip-label">Sälj / loggad dag</span>
            <span className="ll-strip-val">
              {benchmarks.salesPerDay != null ? f1(benchmarks.salesPerDay) : '—'}
            </span>
            <span className="ll-strip-sub">
              <Delta value={benchmarks.salesPerDayDeltaPct} /> mot föreg. 30d
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Snitt-TB / affär</span>
            <span className="ll-strip-val">
              {benchmarks.avgTbPerSale != null ? fmtMoney(benchmarks.avgTbPerSale) : '—'}
            </span>
            <span className="ll-strip-sub">
              <Delta value={benchmarks.avgTbDeltaPct} /> mot föreg. 30d
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Sälj / arbetstimme</span>
            <span className="ll-strip-val">
              {benchmarks.salesPerHour != null ? f1(benchmarks.salesPerHour) : '—'}
            </span>
            <span className="ll-strip-sub">
              <Delta value={benchmarks.salesPerHourDeltaPct} /> mot föreg. 30d
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Svarsfrekvens</span>
            <span className="ll-strip-val">
              {benchmarks.answerRatePct != null ? `${benchmarks.answerRatePct}%` : '—'}
            </span>
            <span className="ll-strip-sub">
              <Delta value={benchmarks.answerRateDeltaPts} suffix=" enh." /> mot föreg. 30d
            </span>
          </div>
        </div>
      </section>

      {/* Two Clean Key-Value Cards */}
      <div className="grid g-2">
        <section className="card" aria-label="Effektivitet per arbetad timme">
          <div className="card-head">
            <div>
              <span className="ll-kicker">Produktivitet</span>
              <h3>Per arbetad timme</h3>
            </div>
          </div>
          <div className="ll-kv-list">
            <div className="ll-kv">
              <span>Försäljning / timme</span>
              <b>{metrics.salesPerHour != null ? f1(metrics.salesPerHour) : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>TB / timme</span>
              <b>{metrics.tbPerHour != null ? fmtMoney(metrics.tbPerHour) : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Samtal / timme</span>
              <b>{metrics.callsPerHour != null ? f1(metrics.callsPerHour) : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Kontakter / timme</span>
              <b>{metrics.contactsPerHour != null ? f1(metrics.contactsPerHour) : '—'}</b>
            </div>
          </div>
        </section>

        <section className="card" aria-label="Arbetstid och HeroBase-telemetri">
          <div className="card-head">
            <div>
              <span className="ll-kicker">Tid &amp; Telemetri</span>
              <h3>Arbetstid &amp; HeroBase03</h3>
            </div>
          </div>
          <div className="ll-kv-list">
            <div className="ll-kv">
              <span>Arbetade timmar (loggade)</span>
              <b>{metrics.totalHours > 0 ? `${f1(metrics.totalHours)} h` : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Ready-tid (HeroBase)</span>
              <b>{metrics.readyHours != null ? `${f1(metrics.readyHours)} h` : '—'}</b>
            </div>
            <div className="ll-kv">
              <span>Paustid (HeroBase)</span>
              <b>{metrics.pauseMinutes != null ? `${fmt(metrics.pauseMinutes)} min` : '—'}</b>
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

      {/* Main Trend Chart */}
      <SalesTrendPro
        series={series}
        dailyGoalSales={subject.goals.monthly_sales / workdays}
        dailyGoalTb={subject.goals.monthly_tb / workdays}
        windowLabel={monthLabel(selectedMonth)}
      />

      {/* 20-Week Activity Heatmap & Weekday DNA */}
      <ActivityHeatmapPro
        entries={allEntries}
        today={today}
        dailyGoalSales={subject.goals.monthly_sales / workdays}
        canEdit={!isManager}
        onSelectDate={(iso) => openRegister({ date: iso })}
      />

      {/* Funnel & Product Split */}
      <div className="grid g-2">
        <EfficiencyChartPro series={series} onOpenRegister={!isManager ? () => openRegister() : undefined} />
        <ProductMixPro
          brandSales={metrics.brandSales}
          konsSales={metrics.konsSales}
          unsplitSales={metrics.unsplitSales}
          brandTb={metrics.brandTb}
          konsTb={metrics.konsTb}
        />
      </div>

      {/* Win Patterns & Shift DNA (tags, mood, rating, unit TB, shift notes) */}
      <WinPatternsCard
        patterns={winPatterns}
        onSelectNoteDate={!isManager ? (iso) => openRegister({ date: iso, entry: allEntries.find((e) => e.entry_date === iso) || null }) : undefined}
      />

      {/* What-If Simulator */}
      <WhatIfSimulator
        defaultCallsPerDay={
          metrics.kpis.calls != null && filteredEntries.length > 0
            ? metrics.kpis.calls / Math.max(1, filteredEntries.length)
            : 45
        }
        defaultContactRatePct={metrics.answerRate != null ? metrics.answerRate : 35}
        defaultConversionPct={metrics.kpis.conversionPct != null ? metrics.kpis.conversionPct : 35}
        defaultAvgTb={metrics.kpis.avgTbPerSale != null ? metrics.kpis.avgTbPerSale : 450}
        workdays={workdays}
        salesTarget={subject.goals.monthly_sales}
        tbTarget={subject.goals.monthly_tb}
      />
    </div>
  );
}
