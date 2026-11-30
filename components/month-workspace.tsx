'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { ProductMixPro } from '@/components/charts-pro';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { SmartGoalEngineCard } from '@/components/smart-goal-engine-card';
import { SellerDnaPanel } from '@/components/seller-dna-panel';
import { TeamVsMeCard } from '@/components/team-vs-me';
import {
  GapAnalyzerCard,
  MomentumCard,
  PredictivePerformanceCard,
} from '@/components/ascension-panels';
import {
  buildGapAnalysis,
  buildPredictivePerformance,
  computeMomentumProfile,
} from '@/lib/ascension';
import {
  buildMonthCsv,
  currentMonthKey,
  dateLabel,
  downloadText,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOptions,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import {
  computeAdaptiveFunnel,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
  computeTeamVsMe,
} from '@/lib/analytics';
import { buildSellerDnaProfile, buildSmartGoalEngine } from '@/lib/evolution-engine';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import type { Entry, Goals } from '@/lib/types';

export type MonthViewTab = 'overview' | 'analys';

function useCanChart() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined' && document.body.clientWidth > 0) setOk(true);
  }, []);
  return ok;
}

export function MonthWorkspace({ defaultView = 'overview' }: { defaultView?: MonthViewTab }) {
  const { data, loading, me, openRegister, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const canChart = useCanChart();

  const [view, setView] = useState<MonthViewTab>(defaultView);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [selectedSeller, setSelectedSeller] = useState<string>('stille');
  const [chartMetric, setChartMetric] = useState<'sales' | 'tb'>('sales');
  const [analysisPeriod, setAnalysisPeriod] = useState<'month' | 'all'>('month');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    const m = params.get('month');
    const p = params.get('period');
    if (v === 'analys') setView('analys');
    else if (v === 'overview') setView('overview');
    if (m && /^\d{4}-\d{2}$/.test(m)) setSelectedMonth(m);
    if (p === 'all' || p === 'month') setAnalysisPeriod(p);
  }, []);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);

  const activeSellerUsername = useMemo(() => {
    if (!isManager) return me.username;
    if (sellers.some((s) => s.username === selectedSeller)) return selectedSeller;
    return sellers[0]?.username || me.username;
  }, [isManager, me.username, sellers, selectedSeller]);

  const activeSeller = useMemo(
    () => (data?.team || []).find((t) => t.username === activeSellerUsername) || sellers[0],
    [data?.team, activeSellerUsername, sellers],
  );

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

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], selectedMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, selectedMonth, data?.team, baselineByUser],
  );

  const bounds = useMemo(() => monthBounds(selectedMonth), [selectedMonth]);

  const personalAllEntries = useMemo(
    () => (isManager ? activeSeller?.entries || [] : data?.myEntries || []) as Entry[],
    [isManager, activeSeller?.entries, data?.myEntries],
  );

  const personalMonthEntries = useMemo(
    () =>
      personalAllEntries
        .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [personalAllEntries, bounds],
  );

  const teamMonthEntries = useMemo(
    () =>
      allTeamEntries
        .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allTeamEntries, bounds],
  );

  const activeEntries = personalMonthEntries;
  const personalTarget = resolvedGoals.personal[activeSellerUsername] || {
    sales_target: activeSeller?.goals.monthly_sales || 140,
    tb_target: activeSeller?.goals.monthly_tb || 60000,
    goal_note: '',
  };

  const activeSalesTarget = personalTarget.sales_target;
  const activeTbTarget = personalTarget.tb_target;
  const activeNote = personalTarget.goal_note;

  const sales = useMemo(() => activeEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [activeEntries]);
  const tb = useMemo(() => activeEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [activeEntries]);
  const loggedDays = useMemo(() => new Set(activeEntries.map((e) => e.entry_date)).size, [activeEntries]);

  const teamTotalSales = useMemo(
    () => teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0),
    [teamMonthEntries],
  );

  const hourSummary = useMemo(
    () => computeSalesPerHourSummary({ entries: activeEntries, heroBaseStatus: data?.heroBaseStatus }),
    [activeEntries, data?.heroBaseStatus],
  );

  const today = data?.now?.slice(0, 10) || todayISO();
  const isCurrentMonth = selectedMonth === curMonth;
  const workdays = Math.max(1, workdaysInMonth(selectedMonth));
  const elapsed = isCurrentMonth
    ? Math.max(0, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today))
    : selectedMonth < curMonth
      ? workdays
      : 0;
  const remainingWorkdays = isCurrentMonth
    ? Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0))
    : selectedMonth > curMonth
      ? workdays
      : 0;

  const salesPct = pct(sales, activeSalesTarget);
  const tbPct = pct(tb, activeTbTarget);
  const expectedPct = isCurrentMonth ? pct(elapsed, workdays) : selectedMonth < curMonth ? 100 : 0;

  const remainingSales = Math.max(0, activeSalesTarget - sales);
  const remainingTb = Math.max(0, activeTbTarget - tb);

  const needInfo = requiredDailyRate({
    current: sales,
    target: activeSalesTarget,
    remainingWorkdays,
  });

  const forecast = useMemo(() => {
    if (!isCurrentMonth) return null;
    return computeMonthlyForecast({
      entries: activeEntries,
      currentSales: sales,
      currentTb: tb,
      targetSales: activeSalesTarget,
      targetTb: activeTbTarget,
      elapsedWorkdays: elapsed,
      totalWorkdays: workdays,
      remainingWorkdays,
    });
  }, [isCurrentMonth, activeEntries, sales, tb, activeSalesTarget, activeTbTarget, elapsed, workdays, remainingWorkdays]);

  const dailyGoalSales = activeSalesTarget / workdays;
  const dailyGoalTb = activeTbTarget / workdays;

  const activePlannedHours =
    resolvedGoals.personal[activeSellerUsername]?.planned_hours ?? activeSeller?.goals.planned_hours ?? null;

  const smartGoalSnapshot = useMemo(
    () =>
      buildSmartGoalEngine({
        scope: 'personal',
        username: activeSellerUsername,
        displayName: activeSeller?.display_name || me.display_name,
        monthKey: selectedMonth,
        entries: personalAllEntries,
        targetSales: activeSalesTarget,
        targetTb: activeTbTarget,
        explicitPlannedHours: activePlannedHours,
        defaultHoursPerWorkday: data?.dailyMissionBridge?.workHours ?? null,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [
      activeSellerUsername,
      activeSeller?.display_name,
      me.display_name,
      selectedMonth,
      personalAllEntries,
      activeSalesTarget,
      activeTbTarget,
      activePlannedHours,
      data?.dailyMissionBridge?.workHours,
      data?.heroBaseStatus,
      today,
    ],
  );

  const gapAnalysis = useMemo(
    () =>
      buildGapAnalysis({
        actualSales: sales,
        targetSales: activeSalesTarget,
        actualTb: tb,
        targetTb: activeTbTarget,
        remainingWorkdays,
        workedHours: smartGoalSnapshot.workedHours,
        plannedHours: smartGoalSnapshot.plannedHours,
      }),
    [sales, activeSalesTarget, tb, activeTbTarget, remainingWorkdays, smartGoalSnapshot.workedHours, smartGoalSnapshot.plannedHours],
  );

  const predictiveReport = useMemo(
    () =>
      buildPredictivePerformance({
        sellers,
        monthlyGoals: data?.monthlyGoals || [],
        monthKey: selectedMonth,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [sellers, data?.monthlyGoals, selectedMonth, data?.heroBaseStatus, today],
  );

  const momentumProfiles = useMemo(() => {
    const list = sellers.filter((s) => s.username === activeSellerUsername);
    return list.map((s) =>
      computeMomentumProfile({
        username: s.username,
        displayName: s.display_name,
        entries: (isManager ? s.entries : s.username === me.username ? data?.myEntries || s.entries : s.entries) as Entry[],
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    );
  }, [sellers, activeSellerUsername, isManager, me.username, data?.myEntries, data?.heroBaseStatus, today]);

  const sellerDna = useMemo(() => {
    if (!activeSeller) return null;
    const entries =
      !isManager && activeSeller.username === me.username && data?.myEntries
        ? data.myEntries
        : (activeSeller.entries as Entry[]);
    return buildSellerDnaProfile({
      username: activeSeller.username,
      displayName: activeSeller.display_name,
      monthKey: selectedMonth,
      entries,
      monthlyGoals: data?.monthlyGoals || [],
      baselineGoals: activeSeller.goals,
      heroBaseStatus: data?.heroBaseStatus,
      today,
    });
  }, [activeSeller, isManager, me.username, data?.myEntries, selectedMonth, data?.monthlyGoals, data?.heroBaseStatus, today]);

  const teamVsMe = useMemo(
    () =>
      computeTeamVsMe({
        subjectUsername: activeSellerUsername,
        members: data?.team || [],
        start: bounds.start,
        end: bounds.end,
      }),
    [activeSellerUsername, data?.team, bounds],
  );

  // Clean daily chart points for selected month
  const dailyChartData = useMemo(() => {
    const byDate = new Map<string, { sales: number; tb: number }>();
    for (const e of activeEntries) {
      const prev = byDate.get(e.entry_date) || { sales: 0, tb: 0 };
      prev.sales += Number(e.sales || 0);
      prev.tb += Number(e.tb_sek || 0);
      byDate.set(e.entry_date, prev);
    }

    const totalDays = Number(bounds.end.slice(8, 10));
    const list: { day: string; date: string; sales: number; tb: number; logged: boolean }[] = [];
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      const hit = byDate.get(iso);
      if (isWorkday(iso) || hit) {
        list.push({
          day: String(d),
          date: iso,
          sales: hit ? hit.sales : 0,
          tb: hit ? hit.tb : 0,
          logged: Boolean(hit),
        });
      }
    }
    return list;
  }, [activeEntries, bounds.end, selectedMonth]);

  // Analysis-tab datasets (real telemetry only)
  const analysisEntries = useMemo(() => {
    if (analysisPeriod === 'all') return personalAllEntries;
    return personalAllEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
  }, [personalAllEntries, analysisPeriod, bounds]);

  const funnel = useMemo(() => computeAdaptiveFunnel(analysisEntries), [analysisEntries]);
  const totalSalesAnalysis = analysisEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const brandSales = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
  const konsSales = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
  const unsplitSales = Math.max(0, totalSalesAnalysis - brandSales - konsSales);
  const brandTb = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
  const konsTb = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);
  const hasProductSplit = brandSales > 0 || konsSales > 0;

  function exportCsv() {
    if (!activeEntries.length) return toast('Inga rader att exportera i vald månad.', 'info');
    const members = (data?.team || [])
      .filter((t) => t.username === activeSellerUsername)
      .map((t) => ({ ...t, entries: (!isManager && t.username === me.username ? data?.myEntries || [] : t.entries) as Entry[] }));
    downloadText(`label-lab-${selectedMonth}.csv`, buildMonthCsv(selectedMonth, members), 'text/csv;charset=utf-8');
    toast(`Exporterade ${monthLabel(selectedMonth)} som CSV.`);
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={56} />
        <Skeleton height={220} />
        <Skeleton height={260} />
      </div>
    );
  }

  const scopeLabel = activeSeller?.display_name || me.display_name;
  const avgSalesPerDay = loggedDays > 0 ? sales / loggedDays : null;
  const avgTbPerDay = loggedDays > 0 ? tb / loggedDays : null;

  const forecastStatus = (() => {
    if (!forecast) return { tone: 'default' as const, text: selectedMonth < curMonth ? 'Avslutad' : 'Planerad' };
    if (forecast.status === 'achieved') return { tone: 'mint' as const, text: 'Mål nått' };
    if (!forecast.reliable) return { tone: 'default' as const, text: 'Behöver ≥ 2 dgr' };
    if (forecast.status === 'ahead') return { tone: 'mint' as const, text: 'Före mål' };
    if (forecast.status === 'on_pace') return { tone: 'aqua' as const, text: 'I fas' };
    return { tone: 'gold' as const, text: 'Behöver öka' };
  })();

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">PERSONLIGT · {monthLabel(selectedMonth).toUpperCase()}</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Månad</h1>
          <p className="ll-subtitle">
            {view === 'overview'
              ? 'Tydlig månadsbild: mål, uppnått resultat, nuvarande takt och vad som krävs framåt.'
              : 'Fördjupad säljanalys med tratt, timmönster och what-if-kalkylator.'}
          </p>
        </div>

        <div className="ll-actions">
          <div className="segmented" role="tablist" aria-label="Välj månadsvy">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'overview'}
              className={view === 'overview' ? 'on' : ''}
              onClick={() => setView('overview')}
            >
              Resultat &amp; TB
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'analys'}
              className={view === 'analys' ? 'on' : ''}
              onClick={() => setView('analys')}
            >
              Personlig analys &amp; DNA
            </button>
          </div>
          {!isManager && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openRegister()}>
              <Icon name="plus" size={14} /> Registrera dag
            </button>
          )}
        </div>
      </header>

      {/* Filter & Actions strip */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {!(view === 'analys' && analysisPeriod === 'all') && (
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                  {m === curMonth ? ' (nu)' : ''}
                </option>
              ))}
            </select>
          )}

          {isManager && sellers.length > 0 && (
            <select
              className="select"
              value={activeSellerUsername}
              onChange={(e) => setSelectedSeller(e.target.value)}
              aria-label="Välj säljare"
            >
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>
                  {s.display_name}
                </option>
              ))}
            </select>
          )}

          {view === 'analys' && (
            <div className="segmented" role="group" aria-label="Analysperiod">
              <button
                type="button"
                className={analysisPeriod === 'month' ? 'on' : ''}
                onClick={() => setAnalysisPeriod('month')}
              >
                Månad
              </button>
              <button
                type="button"
                className={analysisPeriod === 'all' ? 'on' : ''}
                onClick={() => setAnalysisPeriod('all')}
              >
                All historik
              </button>
            </div>
          )}
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {isManager && (
            <Link href="/team" className="btn btn-sm btn-ghost">
              <Icon name="team" size={14} /> Teamöversikt
            </Link>
          )}
          {view === 'analys' && (
            <Link href="/tools?tool=simulator" className="btn btn-sm btn-ghost">
              <Icon name="sliders" size={14} /> What-If Simulator
            </Link>
          )}
          <Link href="/goals" className="btn btn-sm btn-ghost">
            <Icon name="goals" size={14} /> Mina mål
          </Link>
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            <Icon name="download" size={14} /> Exportera CSV
          </button>
        </div>
      </div>

      {view === 'overview' ? (
        <>
          {/* 1. ENDA TYDLIGA MÅNADSÖVERSIKTEN */}
          <section className="card month-summary-hero" aria-label="Månadens sammanfattning">
            <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
              <div>
                <span className="ll-kicker aqua">{scopeLabel} · {monthLabel(selectedMonth)}</span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4 }}>
                  Månadens resultat &amp; måluppfyllnad
                </h2>
              </div>
              <Badge tone={forecastStatus.tone}>{forecastStatus.text}</Badge>
            </div>

            <div className="grid g-2" style={{ gap: 20 }}>
              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 13, color: 'var(--mu)' }}>Antal sälj</span>
                  <span style={{ fontSize: 13, fontWeight: 650, color: salesPct >= 100 ? 'var(--mint)' : 'var(--aqua-2)' }}>
                    {salesPct}%
                  </span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 720, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  <AnimatedNumber value={sales} />{' '}
                  <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>
                    / {fmt(activeSalesTarget)} st
                  </span>
                </div>
                <div className="ll-pace-bar-wrap" title={`Tid passerad i månaden: ${expectedPct}%`}>
                  <Progress value={salesPct} tone="aqua" />
                  {isCurrentMonth && (
                    <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPct)}%` }} />
                  )}
                </div>
              </div>

              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 13, color: 'var(--mu)' }}>Täckningsbidrag (TB)</span>
                  <span style={{ fontSize: 13, fontWeight: 650, color: tbPct >= 100 ? 'var(--mint)' : 'var(--aqua-2)' }}>
                    {tbPct}%
                  </span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 720, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  <AnimatedNumber value={tb} format={(n) => fmtMoney(n)} />{' '}
                  <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>
                    / {fmtMoney(activeTbTarget)}
                  </span>
                </div>
                <Progress value={tbPct} tone="ice" />
              </div>
            </div>

            <div className="ll-card-foot cols-5" style={{ marginTop: 20 }}>
              <div>
                <div className="ll-card-foot-label">Uppnått hittills</div>
                <div className="ll-card-foot-val">{fmt(sales)} st</div>
                <div className="ll-card-foot-sub">{loggedDays} loggade dgr</div>
              </div>
              <div>
                <div className="ll-card-foot-label">Kvar till mål</div>
                <div className="ll-card-foot-val" style={remainingSales === 0 ? { color: 'var(--mint)' } : undefined}>
                  {remainingSales === 0 ? 'Mål nått!' : `${fmt(remainingSales)} st`}
                </div>
                <div className="ll-card-foot-sub">
                  {remainingTb === 0 ? 'TB-mål nått' : `${fmtMoney(remainingTb)} kvar`}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Nuvarande takt</div>
                <div className="ll-card-foot-val">{avgSalesPerDay != null ? `${f1(avgSalesPerDay)}/dag` : '—'}</div>
                <div className="ll-card-foot-sub">
                  {hourSummary.salesPerHour != null
                    ? `${f1(hourSummary.salesPerHour)} sälj/timme`
                    : avgTbPerDay != null
                      ? `${fmtMoney(avgTbPerDay)}/dag`
                      : 'Ingen loggad data'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Krävs/arbetsdag</div>
                <div className="ll-card-foot-val" style={{ color: 'var(--aqua-2)' }}>
                  {needInfo.done ? 'Klart!' : needInfo.perDay != null ? `${f1(needInfo.perDay)}/dag` : '—'}
                </div>
                <div className="ll-card-foot-sub">{remainingWorkdays} arbetsdagar kvar</div>
              </div>
              <div>
                <div className="ll-card-foot-label">Slutprognos</div>
                <div className="ll-card-foot-val">
                  {forecast?.reliable && forecast.projectedSales != null ? `~${fmt(forecast.projectedSales)} st` : '—'}
                </div>
                <div className="ll-card-foot-sub">
                  {forecast?.reliable && forecast.projectedTb != null
                    ? `~${fmtMoney(forecast.projectedTb)}`
                    : isCurrentMonth
                      ? 'Minst 2 dgr krävs'
                      : `${workdays} arbetsdagar`}
                </div>
              </div>
            </div>

            <div className="month-meta-foot">
              {activeNote && (
                <span>
                  <strong style={{ color: 'var(--ice)' }}>Fokus:</strong> {activeNote}
                </span>
              )}
              <span className="muted">
                Teamets månad: <b>{fmt(teamTotalSales)}</b> / {fmt(resolvedGoals.team.sales_target)} sälj ({pct(teamTotalSales, resolvedGoals.team.sales_target)}%)
              </span>
            </div>
          </section>

          {/* 1B. GAP ANALYZER — Tydlig visuell gap-bild mot månadsmålet */}
          <GapAnalyzerCard
            gap={gapAnalysis}
            title={`Gap Analyzer · ${scopeLabel} (${monthLabel(selectedMonth, 'short')})`}
          />

          {/* 2. EN TYDLIG GRAF + LÄNK TILL HISTORIK */}
          <section className="card" aria-label="Daglig utveckling i månaden">
            <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <div>
                <span className="ll-kicker">Daglig takt</span>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
                  Dag för dag · {monthLabel(selectedMonth)}
                </h2>
              </div>

              <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <div className="segmented" aria-label="Välj mått i graf">
                  <button
                    type="button"
                    className={chartMetric === 'sales' ? 'on' : ''}
                    onClick={() => setChartMetric('sales')}
                  >
                    Sälj
                  </button>
                  <button
                    type="button"
                    className={chartMetric === 'tb' ? 'on' : ''}
                    onClick={() => setChartMetric('tb')}
                  >
                    TB (kr)
                  </button>
                </div>
                <Link href="/history" className="btn btn-xs btn-ghost">
                  Se alla rader i Historik <Icon name="arrow-right" size={12} />
                </Link>
              </div>
            </div>

            {activeEntries.length === 0 ? (
              <div style={{ padding: '24px 0', textAlign: 'center' }} className="muted">
                Inga registrerade dagar ännu i {monthLabel(selectedMonth)}.
              </div>
            ) : (
              <div style={{ width: '100%', height: 220 }}>
                {canChart ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis
                        dataKey="day"
                        tick={{ fill: '#8b9ab0', fontSize: 11 }}
                        axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#8b9ab0', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => (chartMetric === 'tb' && v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                        contentStyle={{
                          background: '#0d131d',
                          border: '1px solid rgba(56, 189, 248, 0.25)',
                          borderRadius: 10,
                          fontSize: 12,
                          color: '#f4f7fb',
                        }}
                        formatter={(val: any) =>
                          chartMetric === 'tb' ? [fmtMoney(Number(val)), 'TB'] : [`${fmt(Number(val))} st`, 'Sälj']
                        }
                        labelFormatter={(_label: any, payload: any[]) => {
                          const iso = payload?.[0]?.payload?.date;
                          return iso ? dateLabel(iso) : '';
                        }}
                      />
                      <ReferenceLine
                        y={chartMetric === 'tb' ? Math.round(dailyGoalTb) : Number(dailyGoalSales.toFixed(1))}
                        stroke="rgba(56, 189, 248, 0.45)"
                        strokeDasharray="4 4"
                      />
                      <Bar dataKey={chartMetric} radius={[5, 5, 0, 0]} maxBarSize={22}>
                        {dailyChartData.map((d) => {
                          const val = chartMetric === 'tb' ? d.tb : d.sales;
                          const goal = chartMetric === 'tb' ? dailyGoalTb : dailyGoalSales;
                          const fill = !d.logged
                            ? 'rgba(255,255,255,0.06)'
                            : val >= goal
                              ? '#38bdf8'
                              : '#0ea5e9';
                          return <Cell key={d.date} fill={fill} fillOpacity={!d.logged ? 0.4 : val >= goal ? 0.95 : 0.65} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="muted" style={{ fontSize: 12.5, paddingTop: 24 }}>
                    Daglig graf laddas i webbläsaren ({loggedDays} loggade dagar).
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* 1. MÅL, DNA & STÄLLNING */}
          <div className="stack" style={{ gap: 14 }}>
            <div className="ll-section-head">
              <span className="ll-kicker aqua">1 · Mål, DNA &amp; ställning</span>
              <span className="muted" style={{ fontSize: 12 }}>Takt mot månadsmål och personlig säljprofil</span>
            </div>

            <SmartGoalEngineCard snapshot={smartGoalSnapshot} />

            {(teamVsMe.multiSeller || sellerDna) && (
              <div className={teamVsMe.multiSeller && sellerDna ? 'grid g-2' : 'stack'}>
                {teamVsMe.multiSeller && (
                  <TeamVsMeCard
                    summary={teamVsMe}
                    monthLabelText={monthLabel(selectedMonth)}
                    targetSales={resolvedGoals.team.sales_target}
                  />
                )}
                {sellerDna && (
                  <SellerDnaPanel
                    profile={sellerDna}
                    sellerChoices={isManager ? sellers.map((s) => ({ username: s.username, display_name: s.display_name })) : []}
                    onSelectSeller={(u) => setSelectedSeller(u)}
                  />
                )}
              </div>
            )}
          </div>

          {/* 2. PROGNOS, MOMENTUM & VERKTYG */}
          <div className="stack" style={{ gap: 14 }}>
            <div className="ll-section-head">
              <span className="ll-kicker ice">2 · Prognos, momentum &amp; verktyg</span>
              <span className="muted" style={{ fontSize: 12 }}>Utveckling över tid och genvägar till simulatorer</span>
            </div>

            <div className="grid g-2">
              <PredictivePerformanceCard
                report={predictiveReport}
                focusUsername={activeSellerUsername}
              />
              <MomentumCard profiles={momentumProfiles} />
            </div>

            <section className="card" aria-label="Genväg till Verktyg och Simulator">
              <div className="row-between" style={{ gap: 14, flexWrap: 'wrap' }}>
                <div>
                  <span className="ll-kicker aqua">VERKTYG</span>
                  <h2 style={{ fontSize: 16.5, fontWeight: 650, marginTop: 3 }}>
                    What-If Simulator, Dagsplanerare &amp; Pacing
                  </h2>
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                    Alla interaktiva simulatorer och dagsplaneringshjälpmedel finns samlade under Verktyg.
                  </p>
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Link href="/tools?tool=simulator" className="btn btn-sm btn-primary">
                    <Icon name="sliders" size={14} /> Öppna What-If Simulator
                  </Link>
                  <Link href="/tools?tool=planner" className="btn btn-sm btn-ghost">
                    <Icon name="clock" size={14} /> Dagsplanerare
                  </Link>
                  <Link href="/tools?tool=impact" className="btn btn-sm btn-ghost">
                    Pacing &amp; Impact
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* 3. AKTIVITET, KONVERTERING & PRODUKTMIX */}
          <div className="stack" style={{ gap: 14 }}>
            <div className="ll-section-head">
              <span className="ll-kicker">3 · Aktivitet, konvertering &amp; produktmix</span>
              <span className="muted" style={{ fontSize: 12 }}>Samtal, timmönster och fördelning mellan produkter</span>
            </div>

            <div className={hasProductSplit ? 'grid g-2' : 'stack'}>
              <ConversionFunnelCard funnel={funnel} />
              {hasProductSplit && (
                <ProductMixPro
                  brandSales={brandSales}
                  konsSales={konsSales}
                  unsplitSales={unsplitSales}
                  brandTb={brandTb}
                  konsTb={konsTb}
                />
              )}
            </div>

            <HourlyPerformanceCard
              teamEntries={analysisEntries}
              sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
              today={today}
              dailyGoalSales={Math.max(1, Math.round(dailyGoalSales))}
            />
          </div>
        </>
      )}
    </div>
  );
}
