'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Badge, Delta, Progress, Skeleton } from '@/components/ui';
import { TiltCard } from '@/components/tilt-card';
import { GoalGauge } from '@/components/goal-gauge';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import { MonthlyForecastCard } from '@/components/monthly-forecast';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { WhatIfSimulator } from '@/components/what-if-simulator';
import {
  addDays,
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
  buildBenchmarks,
  computeAdaptiveFunnel,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
} from '@/lib/analytics';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, computeKpis, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import { buildShareText, buildWeeklyDigest } from '@/lib/report';
import type { Entry, Goals } from '@/lib/types';

export type MonthViewTab = 'overview' | 'analys';

function nextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
}

export function MonthWorkspace({ defaultView = 'overview' }: { defaultView?: MonthViewTab }) {
  const { data, loading, me, openRegister, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const upcomingMonth = nextMonthKey(curMonth);

  const [view, setView] = useState<MonthViewTab>(defaultView);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [analysisPeriod, setAnalysisPeriod] = useState<'month' | 'all'>('month');
  const [selectedSeller, setSelectedSeller] = useState<string>('stille');
  const [goalModal, setGoalModal] = useState<{ scope: 'team' | 'personal'; username?: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    if (v === 'analys') setView('analys');
    else if (v === 'overview') setView('overview');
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

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.size === 0 || sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const activeMonths = [curMonth, upcomingMonth];
  const allKnownMonths = useMemo(
    () => monthOptions(allEntries.map((e) => ({ entry_date: e.entry_date })), curMonth).slice().reverse(),
    [allEntries, curMonth],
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

  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, bounds],
  );

  const teamSales = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [teamMonthEntries]);
  const teamTb = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [teamMonthEntries]);
  const teamSalesTarget = resolvedGoals.team.sales_target;
  const teamTbTarget = resolvedGoals.team.tb_target;
  const teamSalesPct = pct(teamSales, teamSalesTarget);
  const teamTbPct = pct(teamTb, teamTbTarget);

  const personalAllEntries = useMemo(() => {
    return (isManager ? activeSeller?.entries || [] : data?.myEntries || []) as Entry[];
  }, [isManager, activeSeller?.entries, data?.myEntries]);

  const personalEntries = useMemo(
    () =>
      personalAllEntries
        .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => b.entry_date.localeCompare(a.entry_date)),
    [personalAllEntries, bounds],
  );

  const mySales = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [personalEntries]);
  const myTb = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [personalEntries]);
  const myHourRows = useMemo(() => personalEntries.filter((e) => e.hours != null && Number(e.hours) > 0), [personalEntries]);
  const myHours = useMemo(() => myHourRows.reduce((s, e) => s + Number(e.hours || 0), 0), [myHourRows]);
  const myMatchedHourTb = useMemo(() => myHourRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [myHourRows]);
  const myBrandTb = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0), [personalEntries]);
  const myKonsTb = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0), [personalEntries]);

  const personalTarget = resolvedGoals.personal[activeSellerUsername] || {
    sales_target: activeSeller?.goals.monthly_sales || 140,
    tb_target: activeSeller?.goals.monthly_tb || 60000,
    goal_note: '',
    isExplicit: false,
    updated_by: null,
    updated_at: null,
  };
  const mySalesPct = pct(mySales, personalTarget.sales_target);
  const myTbPct = pct(myTb, personalTarget.tb_target);

  const today = data?.now?.slice(0, 10) || todayISO();
  const workdays = useMemo(() => Math.max(1, workdaysInMonth(selectedMonth)), [selectedMonth]);
  const elapsed = useMemo(
    () => (today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today)),
    [today, bounds],
  );
  const teamDailyGoalSales = teamSalesTarget / workdays;
  const teamDailyGoalTb = teamTbTarget / workdays;
  const personalDailyGoalSales = personalTarget.sales_target / workdays;

  const teamProjection = useMemo(() => {
    if (selectedMonth !== curMonth) return null;
    const remaining = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
    return computeMonthlyForecast({
      entries: teamMonthEntries,
      currentSales: teamSales,
      currentTb: teamTb,
      targetSales: teamSalesTarget,
      targetTb: teamTbTarget,
      elapsedWorkdays: elapsed,
      totalWorkdays: workdays,
      remainingWorkdays: remaining,
    });
  }, [selectedMonth, curMonth, teamMonthEntries, teamSales, teamTb, teamSalesTarget, teamTbTarget, elapsed, workdays, today, bounds.end]);

  const personalProjection = useMemo(() => {
    if (selectedMonth !== curMonth) return null;
    const remaining = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
    return computeMonthlyForecast({
      entries: personalEntries,
      currentSales: mySales,
      currentTb: myTb,
      targetSales: personalTarget.sales_target,
      targetTb: personalTarget.tb_target,
      elapsedWorkdays: elapsed,
      totalWorkdays: workdays,
      remainingWorkdays: remaining,
    });
  }, [selectedMonth, curMonth, personalEntries, mySales, myTb, personalTarget, elapsed, workdays, today, bounds.end]);

  const rhythmDays = useMemo(() => {
    const byDate = new Map<string, { sales: number; tb: number; entry?: Entry }>();
    const source = isManager ? teamMonthEntries : personalEntries;
    for (const e of source) {
      const prev = byDate.get(e.entry_date);
      if (prev) {
        prev.sales += Number(e.sales || 0);
        prev.tb += Number(e.tb_sek || 0);
      } else {
        byDate.set(e.entry_date, {
          sales: Number(e.sales || 0),
          tb: Number(e.tb_sek || 0),
          entry: !isManager ? e : undefined,
        });
      }
    }
    const targetForDay = isManager ? teamDailyGoalSales : personalDailyGoalSales;
    const out: {
      iso: string;
      dayNum: number;
      workday: boolean;
      isToday: boolean;
      isFuture: boolean;
      sales: number | null;
      tb: number;
      entry?: Entry;
      cls: string;
    }[] = [];
    for (let d = bounds.start; d <= bounds.end; d = addDays(d, 1)) {
      const dayNum = Number(d.slice(8, 10));
      const workday = isWorkday(d);
      const isToday = d === today;
      const isFuture = d > today;
      const agg = byDate.get(d);
      const sales = agg ? agg.sales : null;
      let cls = '';
      if (!workday && sales == null) cls = 'weekend';
      else if (sales != null) {
        if (sales === 0) cls = 'zero';
        else if (sales >= targetForDay) cls = 'hit';
        else cls = 'reg';
      } else if (isFuture) {
        cls = 'future';
      }
      if (isToday) cls = `${cls} today`.trim();
      out.push({ iso: d, dayNum, workday, isToday, isFuture, sales, tb: agg?.tb || 0, entry: agg?.entry, cls });
    }
    return out;
  }, [bounds.start, bounds.end, today, isManager, teamMonthEntries, personalEntries, teamDailyGoalSales, personalDailyGoalSales]);

  const monthSeries = useMemo(() => {
    const fakeGoals: Goals = {
      daily_sales: teamDailyGoalSales,
      daily_tb: teamDailyGoalTb,
      weekly_sales: teamDailyGoalSales * 5,
      weekly_tb: teamDailyGoalTb * 5,
      monthly_sales: teamSalesTarget,
      monthly_tb: teamTbTarget,
    };
    const w = resolvePeriodWindow({ ...defaultPeriodSelection(today), mode: 'month', month: selectedMonth }, fakeGoals, today);
    return buildPeriodSeries(isManager ? teamMonthEntries : personalEntries, w, fakeGoals, today);
  }, [today, selectedMonth, teamDailyGoalSales, teamDailyGoalTb, teamSalesTarget, teamTbTarget, isManager, teamMonthEntries, personalEntries]);

  // Analysis-tab scoped calculations (without duplicating overview numbers)
  const analysisEntries = useMemo(() => {
    if (analysisPeriod === 'all') return personalAllEntries;
    return personalEntries;
  }, [analysisPeriod, personalAllEntries, personalEntries]);

  const heatmapPool = useMemo(() => {
    const base = isManager ? allEntries : personalAllEntries;
    if (analysisPeriod === 'all') return base;
    return base.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
  }, [isManager, allEntries, personalAllEntries, analysisPeriod, bounds]);

  const funnel = useMemo(() => computeAdaptiveFunnel(analysisEntries), [analysisEntries]);
  const salesPerHourSummary = useMemo(
    () => computeSalesPerHourSummary({ entries: analysisEntries, heroBaseStatus: data?.heroBaseStatus }),
    [analysisEntries, data?.heroBaseStatus],
  );
  const benchmarks = useMemo(() => buildBenchmarks(personalAllEntries, today), [personalAllEntries, today]);

  const analysisMetrics = useMemo(() => {
    const kpis = computeKpis(analysisEntries);
    const totalSales = analysisEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const answeredCalls = analysisEntries.reduce((s, e) => s + Number(e.answered_calls || 0), 0);
    const unansweredCalls = analysisEntries.reduce((s, e) => s + Number(e.unanswered_calls || 0), 0);
    const hasHeroCalls = analysisEntries.some((e) => e.answered_calls != null);
    const brandSales = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
    const konsSales = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
    const unsplitSales = Math.max(0, totalSales - brandSales - konsSales);
    const brandTb = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
    const konsTb = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);
    const answerRate =
      hasHeroCalls && answeredCalls + unansweredCalls > 0
        ? (answeredCalls / (answeredCalls + unansweredCalls)) * 100
        : kpis.calls != null && kpis.calls > 0 && kpis.contacts != null
          ? (kpis.contacts / kpis.calls) * 100
          : null;
    const callDays = analysisEntries.filter((e) => e.calls != null && Number(e.calls) > 0);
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
      callDaysCount: callDays.length,
    };
  }, [analysisEntries]);

  function exportCsv() {
    const rows = isManager ? teamMonthEntries : personalEntries;
    if (!rows.length) {
      toast('Inga registreringar att exportera för den här månaden.', 'info');
      return;
    }
    const membersForCsv = (data?.team || [])
      .filter((t) => isManager || t.username === me.username)
      .map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const csv = buildMonthCsv(selectedMonth, membersForCsv);
    downloadText(`label-lab-${selectedMonth}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`Exporterade ${monthLabel(selectedMonth)} som CSV.`);
  }

  async function copyShareReport() {
    if (!data) return;
    const membersForReport = data.team.map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const text = buildShareText(selectedMonth, membersForReport, me, today);
    try {
      await navigator.clipboard.writeText(text);
      toast(`Kopierade månadsrapport för ${monthLabel(selectedMonth)} till urklipp.`);
    } catch {
      downloadText(`label-lab-${selectedMonth}-rapport.txt`, text, 'text/plain;charset=utf-8');
      toast('Sparade månadsrapporten som textfil.');
    }
  }

  async function copyWeeklyDigest() {
    if (!data) return;
    const membersForReport = data.team.map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const text = buildWeeklyDigest(membersForReport, me, today);
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopierade veckobrevet till urklipp.');
    } catch {
      downloadText(`label-lab-veckobrev-${today}.txt`, text, 'text/plain;charset=utf-8');
      toast('Sparade veckobrevet som textfil.');
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={240} />
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data) {
    return <div className="ll-page"><div className="card"><h3>Kunde inte ladda månadsöversikten</h3></div></div>;
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">ARBETE · MÅNAD &amp; ANALYS · {workdays} arbetsdagar</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>{monthLabel(selectedMonth)}</h1>
          <p className="ll-subtitle">
            {view === 'overview'
              ? 'Hur går månaden? Måluppfyllelse, TB-ekonomi, dag-för-dag-rytm och månadskalkyl.'
              : 'Fördjupning i samtalskonvertering, arbetstid per timme, timmönster, produktmix och kalkylator.'}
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
              Analys &amp; Simulator
            </button>
          </div>
          <Link href="/goals" className="btn btn-sm btn-ghost">
            <Icon name="goals" size={14} /> Mål
          </Link>
          <Link href="/history" className="btn btn-sm btn-ghost">
            <Icon name="history" size={14} /> Historik
          </Link>
        </div>
      </header>

      {/* Sub-controls bar */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {view === 'overview' ? (
            <div className="segmented">
              {activeMonths.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={selectedMonth === m ? 'on' : ''}
                  onClick={() => setSelectedMonth(m)}
                >
                  {m === curMonth ? `${monthLabel(m, 'short')} · Nu` : `${monthLabel(m, 'short')} (Plan)`}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="segmented">
                <button type="button" className={analysisPeriod === 'month' ? 'on' : ''} onClick={() => setAnalysisPeriod('month')}>
                  Vald månad
                </button>
                <button type="button" className={analysisPeriod === 'all' ? 'on' : ''} onClick={() => setAnalysisPeriod('all')}>
                  All historik
                </button>
              </div>
              {analysisPeriod === 'month' && (
                <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
                  {allKnownMonths.map((m) => (
                    <option key={m} value={m}>{monthLabel(m)}</option>
                  ))}
                </select>
              )}
            </>
          )}

          {isManager && sellers.length > 1 && (
            <select className="select" value={activeSellerUsername} onChange={(e) => setSelectedSeller(e.target.value)} aria-label="Välj säljare">
              {sellers.map((s) => <option key={s.username} value={s.username}>{s.display_name}</option>)}
            </select>
          )}
        </div>

        <div className="ll-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={copyWeeklyDigest}>
            <Icon name="mail" size={14} /> Veckobrev
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={copyShareReport}>
            <Icon name="share" size={14} /> Dela rapport
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            <Icon name="download" size={14} /> CSV
          </button>
          {!isManager && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => openRegister({ date: selectedMonth === curMonth ? todayISO() : `${selectedMonth}-01` })}
              disabled={selectedMonth > curMonth}
            >
              <Icon name="plus" size={14} /> Registrera dag
            </button>
          )}
        </div>
      </div>

      {view === 'overview' ? (
        <>
          {/* Personlig & Team Månadsöversikt */}
          <div className="grid g-2">
            <TiltCard>
              <section className="card" aria-label="Personlig månadsöversikt & TB" style={{ display: 'flex', flexDirection: 'column', gap: 20, height: '100%' }}>
                <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div>
                    <span className="ll-kicker ice">{isManager ? 'Säljarprestation & TB' : 'Min månad & TB-ekonomi'}</span>
                    <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
                      {activeSeller?.display_name || me.display_name} · {monthLabel(selectedMonth)}
                    </h2>
                  </div>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setGoalModal({ scope: 'personal', username: activeSellerUsername })}>
                    <Icon name="edit" size={14} /> {isManager ? 'Ändra mål' : 'Mitt månadsmål'}
                  </button>
                </div>

                <div className="goal-card-split">
                  <div className="stack" style={{ gap: 14 }}>
                    <div>
                      <div className="row-between" style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Försäljningar</span>
                        <span style={{ fontSize: 12.5, fontWeight: 650, color: mySalesPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{mySalesPct}%</span>
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 6 }}>
                        <AnimatedNumber value={mySales} /> <span style={{ fontSize: 13.5, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)}</span>
                      </div>
                      <Progress value={mySalesPct} tone="ice" />
                    </div>

                    <div>
                      <div className="row-between" style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Detaljerat TB (Täckningsbidrag)</span>
                        <span style={{ fontSize: 12.5, fontWeight: 650, color: myTbPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{myTbPct}%</span>
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 6, color: 'var(--aqua-2)' }}>
                        <AnimatedNumber value={myTb} format={(n) => fmtMoney(n)} /> <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmtMoney(personalTarget.tb_target)}</span>
                      </div>
                      <Progress value={myTbPct} tone="aqua" />
                    </div>
                  </div>

                  <GoalGauge
                    value={mySales}
                    target={personalTarget.sales_target}
                    expectedRatio={elapsed / workdays}
                    label="Personlig takt"
                  />
                </div>

                <div className="ll-card-foot cols-4">
                  <div>
                    <div className="ll-card-foot-label">Snitt-TB / affär</div>
                    <div className="ll-card-foot-val">{mySales > 0 ? fmtMoney(myTb / mySales) : '—'}</div>
                  </div>
                  <div>
                    <div className="ll-card-foot-label">TB / arbetad h</div>
                    <div className="ll-card-foot-val">
                      {myHours > 0 ? fmtMoney(myMatchedHourTb / myHours) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="ll-card-foot-label">Brandkollen TB</div>
                    <div className="ll-card-foot-val">{myBrandTb > 0 ? fmtMoney(myBrandTb) : '—'}</div>
                  </div>
                  <div>
                    <div className="ll-card-foot-label">Konsumentkollen TB</div>
                    <div className="ll-card-foot-val">{myKonsTb > 0 ? fmtMoney(myKonsTb) : '—'}</div>
                  </div>
                </div>

                {personalTarget.goal_note && (
                  <div style={{ fontSize: 12.5, color: 'var(--tx-2)', paddingTop: 4 }}>
                    <span style={{ color: 'var(--ice)', fontWeight: 600, marginRight: 6 }}>Målnotis:</span>
                    {personalTarget.goal_note}
                  </div>
                )}
              </section>
            </TiltCard>

            <TiltCard>
              <section className="card" aria-label="Teamets månadssummering" style={{ display: 'flex', flexDirection: 'column', gap: 20, height: '100%' }}>
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <span className="ll-kicker mint">Team · Gemensamt mål</span>
                    <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
                      Lagets månad · {monthLabel(selectedMonth)}
                    </h2>
                  </div>
                  {isManager && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setGoalModal({ scope: 'team' })}>
                      <Icon name="target" size={14} /> Sätt teammål
                    </button>
                  )}
                </div>

                <div className="goal-card-split">
                  <div className="stack" style={{ gap: 14 }}>
                    <div>
                      <div className="row-between" style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Teamets försäljningar</span>
                        <span style={{ fontSize: 12.5, fontWeight: 650, color: teamSalesPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{teamSalesPct}%</span>
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 6 }}>
                        <AnimatedNumber value={teamSales} /> <span style={{ fontSize: 13.5, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(teamSalesTarget)}</span>
                      </div>
                      <Progress value={teamSalesPct} />
                    </div>

                    <div>
                      <div className="row-between" style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Teamets TB</span>
                        <span style={{ fontSize: 12.5, fontWeight: 650, color: teamTbPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{teamTbPct}%</span>
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 6 }}>
                        <AnimatedNumber value={teamTb} format={(n) => fmtMoney(n)} /> <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmtMoney(teamTbTarget)}</span>
                      </div>
                      <Progress value={teamTbPct} />
                    </div>
                  </div>

                  <GoalGauge
                    value={teamSales}
                    target={teamSalesTarget}
                    expectedRatio={elapsed / workdays}
                    label="Teamets takt"
                  />
                </div>

                <div className="ll-card-foot">
                  <div>
                    <div className="ll-card-foot-label">Lagets snitt / affär</div>
                    <div className="ll-card-foot-val">{teamSales > 0 ? fmtMoney(teamTb / teamSales) : '—'}</div>
                  </div>
                  <div>
                    <div className="ll-card-foot-label">Arbetsdagar</div>
                    <div className="ll-card-foot-val">{elapsed} / {workdays}</div>
                  </div>
                  <div>
                    <div className="ll-card-foot-label">Kvar till teammål</div>
                    <div className="ll-card-foot-val" style={teamSales >= teamSalesTarget ? { color: 'var(--mint)' } : undefined}>
                      {teamSales >= teamSalesTarget ? 'Uppnått!' : `${fmt(teamSalesTarget - teamSales)} st`}
                    </div>
                  </div>
                </div>

                {resolvedGoals.team.goal_note && (
                  <div style={{ fontSize: 12.5, color: 'var(--tx-2)', paddingTop: 4 }}>
                    <span style={{ color: 'var(--mint)', fontWeight: 600, marginRight: 6 }}>Teamfokus:</span>
                    {resolvedGoals.team.goal_note}
                  </div>
                )}
              </section>
            </TiltCard>
          </div>

          {/* Month Rhythm Strip (1–31) */}
          <section className="card" aria-label="Månadsrytm dag för dag">
            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="ll-kicker">Månadsrytm</span>
                <h3 style={{ fontSize: 15, fontWeight: 650, marginTop: 2 }}>
                  Dag för dag · {isManager ? 'Teamets loggar' : activeSeller?.display_name || me.display_name}
                </h3>
              </div>
              <div className="row" style={{ gap: 12, fontSize: 11.5, color: 'var(--mu)' }}>
                <span className="row" style={{ gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: 'var(--mint)' }} /> Dagsmål ({Math.round(isManager ? teamDailyGoalSales : personalDailyGoalSales)}+)</span>
                <span className="row" style={{ gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: 'var(--ice)' }} /> Loggad</span>
                {!isManager && <span style={{ color: 'var(--tx-2)' }}>Klicka på en dag för att logga</span>}
              </div>
            </div>
            <div className="ll-rhythm">
              {rhythmDays.map((d) => {
                const titleText = d.sales != null
                  ? `${dateLabel(d.iso)} · ${fmt(d.sales)} sälj · ${fmtMoney(d.tb)}`
                  : `${dateLabel(d.iso)} · ${d.workday ? 'Ej loggad' : 'Helg/röd dag'}`;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    className={`ll-rhythm-day ${d.cls}`}
                    title={titleText}
                    disabled={isManager || d.isFuture}
                    onClick={() => !isManager && !d.isFuture && openRegister({ date: d.iso, entry: d.entry || null })}
                  >
                    <span>{d.dayNum}</span>
                    <b>{d.sales != null ? fmt(d.sales) : d.workday && !d.isFuture ? '·' : ''}</b>
                  </button>
                );
              })}
            </div>
          </section>

          {selectedMonth === curMonth && teamProjection && (
            <MonthlyForecastCard
              teamForecast={teamProjection}
              personalForecast={personalProjection}
              personalLabel={isManager ? (activeSeller?.display_name || 'Säljare') : 'Min'}
              monthLabelText={monthLabel(selectedMonth)}
              defaultScope={isManager ? 'team' : 'personal'}
            />
          )}

          <SalesTrendPro
            series={monthSeries}
            dailyGoalSales={isManager ? teamDailyGoalSales : personalDailyGoalSales}
            dailyGoalTb={isManager ? teamDailyGoalTb : personalTarget.tb_target / workdays}
            windowLabel={monthLabel(selectedMonth)}
            title="Månadsloppet & måltakt"
            defaultMetric="cum"
            allowedMetrics={['cum', 'sales', 'tb']}
          />
        </>
      ) : (
        <>
          {/* Analys & Simulator — zero duplication with Resultat & TB */}
          <ConversionFunnelCard funnel={funnel} />

          <div className="grid g-2">
            <section className="card" aria-label="Försäljning och TB per timme">
              <div className="card-head" style={{ alignItems: 'flex-start' }}>
                <div>
                  <span className="ll-kicker aqua">Effektivitet per timme</span>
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
                    <div className="ll-dual-big" style={{ color: 'var(--aqua-2)' }}>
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
                  <> · Beräknad på {salesPerHourSummary.coverageDays} av {salesPerHourSummary.entriesCount} dagar med timdata</>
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
                  <span>Inloggad Ready-tid (HeroBase)</span>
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
                  <b>{analysisMetrics.hasHeroCalls ? `${fmt(analysisMetrics.answeredCalls)} / ${fmt(analysisMetrics.unansweredCalls)}` : '—'}</b>
                </div>
                <div className="ll-kv">
                  <span>Snitt samtalstid</span>
                  <b>{analysisMetrics.kpis.avgCallMinutes != null ? `${f1(analysisMetrics.kpis.avgCallMinutes)} min` : '—'}</b>
                </div>
              </div>
            </section>
          </div>

          <HourlyPerformanceCard
            teamEntries={heatmapPool}
            sellers={
              isManager
                ? sellers.map((s) => ({ username: s.username, display_name: s.display_name }))
                : [{ username: activeSellerUsername, display_name: activeSeller?.display_name || me.display_name }]
            }
            today={today}
            dailyGoalSales={personalDailyGoalSales}
            canEdit={!isManager}
            defaultFilter={isManager ? 'team' : activeSellerUsername}
            onSelectDate={(iso) => openRegister({ date: iso })}
          />

          <div className="grid g-2">
            <ProductMixPro
              brandSales={analysisMetrics.brandSales}
              konsSales={analysisMetrics.konsSales}
              unsplitSales={analysisMetrics.unsplitSales}
              brandTb={analysisMetrics.brandTb}
              konsTb={analysisMetrics.konsTb}
            />
            <WhatIfSimulator
              key={`${activeSellerUsername}-${analysisPeriod}-${selectedMonth}`}
              defaultCallsPerDay={
                analysisMetrics.kpis.calls != null && analysisMetrics.callDaysCount > 0
                  ? analysisMetrics.kpis.calls / analysisMetrics.callDaysCount
                  : 45
              }
              defaultContactRatePct={funnel.contactAnswerRatePct ?? (analysisMetrics.answerRate != null ? analysisMetrics.answerRate : 35)}
              defaultConversionPct={
                funnel.hasReliableSample && (funnel.contactCloseRatePct ?? funnel.overallCloseRatePct) != null
                  ? (funnel.contactCloseRatePct ?? funnel.overallCloseRatePct)!
                  : 35
              }
              defaultAvgTb={analysisMetrics.kpis.avgTbPerSale != null ? analysisMetrics.kpis.avgTbPerSale : 450}
              workdays={workdays}
              salesTarget={personalTarget.sales_target}
              tbTarget={personalTarget.tb_target}
              hasHistoricalTelemetry={funnel.hasReliableSample}
            />
          </div>
        </>
      )}

      {goalModal && (
        <MonthlyGoalModal
          open
          onClose={() => setGoalModal(null)}
          monthKey={selectedMonth}
          scope={goalModal.scope}
          username={goalModal.username}
          displayName={goalModal.scope === 'personal' ? activeSeller?.display_name || me.display_name : undefined}
          initialSales={goalModal.scope === 'team' ? resolvedGoals.team.sales_target : personalTarget.sales_target}
          initialTb={goalModal.scope === 'team' ? resolvedGoals.team.tb_target : personalTarget.tb_target}
          initialNote={goalModal.scope === 'team' ? resolvedGoals.team.goal_note : personalTarget.goal_note}
          onSaved={async () => {
            await reload();
            toast('Månadsmålet är sparat.');
          }}
        />
      )}
    </div>
  );
}
