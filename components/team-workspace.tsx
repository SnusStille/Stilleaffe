'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '@/components/app-provider';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon, type IconName } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro-lazy';
import { ServiceBySellerTable } from '@/components/service-mix';
import { TeamMapCard } from '@/components/team-map';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { PredictivePerformanceCard, TeamConnectionsCard } from '@/components/ascension-panels';
import { analyzeTeamConnections, buildPredictivePerformance } from '@/lib/ascension';
import { computeAdaptiveFunnel, computeManagerCoverage } from '@/lib/analytics';
import { buildManagerInsightFeed } from '@/lib/manager-insights';
import { ManagerInsightsPanel } from '@/components/manager-insights';
import { addDays, currentMonthKey, dateLabel, f1, fmt, fmtMoney, isoWeekKey, isWorkday, monthBounds, monthLabel, monthOf, monthOptions, pct, todayISO, weekMonday, workdaysBetween, workdaysInMonth, previousMonthKey } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import { buildWeeklyDigest } from '@/lib/report';
import type { Entry, Goals } from '@/lib/types';

export type TeamViewTab = 'overview' | 'analys' | 'activity';

const TEAM_TABS: { id: TeamViewTab; label: string; sub: string; icon: IconName }[] = [
  { id: 'overview', label: 'Ranking & Profiler', sub: 'Teamprofiler, individuella resultat vs teamet, ranking och arbetsvecka', icon: 'team' },
  { id: 'analys', label: 'Utveckling & Prognos', sub: 'Månadens utveckling, samband, prognos och teamrekord', icon: 'trend' },
  { id: 'activity', label: 'Aktivitet & Mix', sub: 'Timmönster, samtalstratt och fördelning mellan produkter', icon: 'clock' },
];

const WEEKDAY_NAMES = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag'];

export function TeamWorkspace({ defaultView = 'overview' }: { defaultView?: TeamViewTab }) {
  const { data, loading, me, openRegister, reload, toast, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();

  const [view, setView] = useState<TeamViewTab>(defaultView);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [analysisPeriod, setAnalysisPeriod] = useState<'month' | 'all'>('month');
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [canChart, setCanChart] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && document.body.clientWidth > 0) setCanChart(true);
  }, []);

  useEffect(() => {
    if (!actionsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) setActionsOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [actionsOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    const monthParam = params.get('month');
    if (v === 'analys' || v === 'forecast') setView('analys');
    else if (v === 'activity') setView('activity');
    else if (v === 'overview') setView('overview');
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) setSelectedMonth(monthParam);
  }, []);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const managers = useMemo(() => (data?.team || []).filter((t) => t.role === 'manager'), [data]);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.size === 0 || sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const months = useMemo(
    () => monthOptions(allEntries, curMonth).slice().reverse(),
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

  const monthTeamEntries = useMemo(
    () => allEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end),
    [allEntries, bounds],
  );

  const teamSales = monthTeamEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTb = monthTeamEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const teamCalls = monthTeamEntries.reduce((s, e) => s + Number(e.calls || 0), 0);
  const teamHours = monthTeamEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
  const teamLoggedDaysCount = useMemo(
    () => new Set(monthTeamEntries.map((e) => e.entry_date)).size,
    [monthTeamEntries],
  );

  const teamSalesPct = pct(teamSales, resolvedGoals.team.sales_target);
  const teamTbPct = pct(teamTb, resolvedGoals.team.tb_target);

  const today = data?.now?.slice(0, 10) || todayISO();
  const teamWorkdays = Math.max(1, workdaysInMonth(selectedMonth));
  const teamElapsedWorkdays =
    selectedMonth === curMonth
      ? Math.max(1, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today))
      : selectedMonth < curMonth
        ? teamWorkdays
        : 0;
  const teamRemainingWorkdays =
    selectedMonth === curMonth
      ? Math.max(0, teamWorkdays - teamElapsedWorkdays + (isWorkday(today) && today <= bounds.end ? 1 : 0))
      : selectedMonth > curMonth
        ? teamWorkdays
        : 0;
  const teamExpectedPct = pct(teamElapsedWorkdays, teamWorkdays);
  const teamNeed = requiredDailyRate({
    current: teamSales,
    target: resolvedGoals.team.sales_target,
    remainingWorkdays: teamRemainingWorkdays,
  });

  // Ranking & individuella resultat vs teamet (strikt publika KPI:er)
  const sellerProfiles = useMemo(() => {
    return sellers
      .map((s) => {
        const mRows = (s.entries as Entry[]).filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
        const sales = mRows.reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const tb = mRows.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
        const calls = mRows.reduce((sum, e) => sum + Number(e.calls || 0), 0);
        const hours = mRows.reduce((sum, e) => sum + Number(e.hours || 0), 0);
        const todaySales = mRows
          .filter((e) => e.entry_date === today)
          .reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const targetSales = resolvedGoals.personal[s.username]?.sales_target ?? s.goals.monthly_sales ?? 140;
        const targetTb = resolvedGoals.personal[s.username]?.tb_target ?? s.goals.monthly_tb ?? 60000;
        const dailyTarget =
          s.goals?.daily_sales && s.goals.daily_sales > 0
            ? s.goals.daily_sales
            : Math.max(1, Math.round(targetSales / teamWorkdays));
        const goalPct = pct(sales, targetSales);
        const shareOfTeamSales = teamSales > 0 ? Math.round((sales / teamSales) * 100) : 0;
        const shareOfTeamTb = teamTb > 0 ? Math.round((tb / teamTb) * 100) : 0;
        const avgTbPerSale = sales > 0 ? Math.round(tb / sales) : null;
        const salesPerDay = mRows.length > 0 ? sales / mRows.length : null;
        return {
          username: s.username,
          displayName: s.display_name,
          role: s.role,
          sales,
          tb,
          calls,
          hours,
          todaySales,
          dailyTarget,
          targetSales,
          targetTb,
          goalPct,
          shareOfTeamSales,
          shareOfTeamTb,
          avgTbPerSale,
          salesPerDay,
          loggedDays: mRows.length,
        };
      })
      .sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  }, [sellers, bounds, today, resolvedGoals.personal, teamWorkdays, teamSales, teamTb]);

  // All-time team records
  const teamRecords = useMemo(() => {
    const byDate = new Map<string, { sales: number; tb: number }>();
    const byMonth = new Map<string, { sales: number; tb: number }>();
    let lifetimeSales = 0;
    let lifetimeTb = 0;

    for (const e of allEntries) {
      const s = Number(e.sales || 0);
      const t = Number(e.tb_sek || 0);
      lifetimeSales += s;
      lifetimeTb += t;

      const dAgg = byDate.get(e.entry_date) || { sales: 0, tb: 0 };
      dAgg.sales += s;
      dAgg.tb += t;
      byDate.set(e.entry_date, dAgg);

      const mk = e.entry_date.slice(0, 7);
      const mAgg = byMonth.get(mk) || { sales: 0, tb: 0 };
      mAgg.sales += s;
      mAgg.tb += t;
      byMonth.set(mk, mAgg);
    }

    let bestDay: { date: string; sales: number; tb: number } | null = null;
    for (const [date, agg] of byDate.entries()) {
      if (!bestDay || agg.sales > bestDay.sales) bestDay = { date, ...agg };
    }

    let bestMonth: { monthKey: string; sales: number; tb: number } | null = null;
    for (const [monthKey, agg] of byMonth.entries()) {
      if (!bestMonth || agg.sales > bestMonth.sales) bestMonth = { monthKey, ...agg };
    }

    return {
      bestDay,
      bestMonth,
      lifetimeSales,
      lifetimeTb,
      activeDates: byDate.size,
    };
  }, [allEntries]);

  // Team weekly summary (Mon-Fri)
  const teamWeek = useMemo(() => {
    const monday = weekMonday(today);
    const friday = addDays(monday, 4);
    const days = Array.from({ length: 5 }, (_, i) => {
      const date = addDays(monday, i);
      const rows = allEntries.filter((e) => e.entry_date === date);
      const sales = rows.reduce((sum, r) => sum + Number(r.sales || 0), 0);
      const tb = rows.reduce((sum, r) => sum + Number(r.tb_sek || 0), 0);
      const calls = rows.reduce((sum, r) => sum + Number(r.calls || 0), 0);
      const hours = rows.reduce((sum, r) => sum + Number(r.hours || 0), 0);
      return {
        date,
        label: WEEKDAY_NAMES[i],
        shortDate: dateLabel(date),
        future: date > today,
        logged: rows.length > 0,
        sales,
        tb,
        calls,
        hours,
      };
    });

    return {
      weekKey: isoWeekKey(today),
      rangeLabel: `${dateLabel(monday)} – ${dateLabel(friday)}`,
      days,
      totalSales: days.reduce((s, d) => s + d.sales, 0),
      totalTb: days.reduce((s, d) => s + d.tb, 0),
      totalCalls: days.reduce((s, d) => s + d.calls, 0),
      totalHours: days.reduce((s, d) => s + d.hours, 0),
    };
  }, [allEntries, today]);

  async function copyWeeklyDigest() {
    if (!data) return;
    const members = data.team.map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const text = buildWeeklyDigest(members, me, today);
    try {
      await navigator.clipboard.writeText(text);
      toast('Veckobrevet är kopierat till urklipp.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
    setActionsOpen(false);
  }

  const managerCoverage = useMemo(() => {
    if (!isManager) return null;
    return computeManagerCoverage({
      sellers,
      monthKey: selectedMonth,
      today,
    });
  }, [isManager, sellers, selectedMonth, today]);

  // Manager Intelligence — proaktiv insiktsfeed för innevarande månad.
  // "Innevarande" accepterar både serverns datum (data.now) och klientklockan
  // — de kan skilja sig åt vid månadsskifte eller i testmiljö.
  const managerFeed = useMemo(() => {
    const feedMonth = monthOf(today);
    if (!isManager || (selectedMonth !== feedMonth && selectedMonth !== curMonth)) return [];
    return buildManagerInsightFeed({
      members: (data?.team || []).map((t) => ({
        username: t.username,
        display_name: t.display_name,
        role: t.role,
        goals: t.goals,
        entries: (t.entries as Entry[]) || [],
      })),
      sellers: (data?.team || []).filter((t) => t.role === 'seller'),
      monthlyGoals: data?.monthlyGoals || [],
      monthKey: feedMonth,
      heroBaseStatus: data?.heroBaseStatus,
      today,
      maxItems: 6,
    });
  }, [isManager, selectedMonth, curMonth, today, data?.team, data?.monthlyGoals, data?.heroBaseStatus]);

  const analysisEntries = useMemo(() => {
    if (analysisPeriod === 'all') return allEntries;
    return monthTeamEntries;
  }, [allEntries, analysisPeriod, monthTeamEntries]);

  // Säljarnas poster i analysperioden (managers egna poster ingår inte i jämförelsen)
  // Föregående månads säljarposter, för trend i teamkartan (tom när hela historiken visas)
  const previousSellerEntries = useMemo(() => {
    if (analysisPeriod === 'all') return [] as Entry[];
    const prevKey = previousMonthKey(selectedMonth);
    const names = new Set(sellers.map((s) => s.username));
    return allEntries.filter((e) => names.has(e.seller_username) && e.entry_date.startsWith(prevKey));
  }, [allEntries, analysisPeriod, selectedMonth, sellers]);

  const sellerAnalysisEntries = useMemo(() => {
    const names = new Set(sellers.map((s) => s.username));
    return analysisEntries.filter((e) => names.has(e.seller_username));
  }, [analysisEntries, sellers]);

  const teamSeries = useMemo(() => {
    const earliest = allEntries.reduce((min, e) => (e.entry_date < min ? e.entry_date : min), today);
    const fakeGoals: Goals = {
      daily_sales: resolvedGoals.team.sales_target / teamWorkdays,
      daily_tb: resolvedGoals.team.tb_target / teamWorkdays,
      weekly_sales: (resolvedGoals.team.sales_target / teamWorkdays) * 5,
      weekly_tb: (resolvedGoals.team.tb_target / teamWorkdays) * 5,
      monthly_sales: resolvedGoals.team.sales_target,
      monthly_tb: resolvedGoals.team.tb_target,
    };
    const sel =
      analysisPeriod === 'all'
        ? { ...defaultPeriodSelection(today), mode: 'custom' as const, customStart: earliest, customEnd: today }
        : { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, fakeGoals, today);
    return buildPeriodSeries(allEntries, win, fakeGoals, today);
  }, [allEntries, today, resolvedGoals.team, teamWorkdays, analysisPeriod, selectedMonth]);

  const funnel = useMemo(() => computeAdaptiveFunnel(analysisEntries), [analysisEntries]);
  const totalSalesAnalysis = analysisEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const brandSales = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
  const konsSales = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
  const bolagSales = analysisEntries.reduce((s, e) => s + Number(e.bolagskollen_sales || 0), 0);
  const unsplitSales = Math.max(0, totalSalesAnalysis - brandSales - konsSales - bolagSales);
  const brandTb = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
  const konsTb = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);
  const bolagTb = analysisEntries.reduce((s, e) => s + Number(e.bolagskollen_tb || 0), 0);

  const connectionsReport = useMemo(
    () =>
      analyzeTeamConnections({
        sellers,
        myEntries: data?.myEntries as Entry[] | undefined,
        viewerRole: me.role,
        viewerUsername: me.username,
      }),
    [sellers, data?.myEntries, me.role, me.username],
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

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={106} />
        <Skeleton height={240} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ll-page">
        <div className="card"><h3>Kunde inte ladda teamet</h3></div>
      </div>
    );
  }

  const currentTeamTabMeta = TEAM_TABS.find((t) => t.id === view) || TEAM_TABS[0];
  const avgTeamTbPerSale = teamSales > 0 ? Math.round(teamTb / teamSales) : null;
  const projectedTeamSales = teamElapsedWorkdays > 0 ? Math.round((teamSales / teamElapsedWorkdays) * teamWorkdays) : null;

  return (
    <div className="ll-page">
      <SpotlightSurface className="card" ariaLabel="Teamhuvud" beam>
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">TEAM · {monthLabel(selectedMonth).toUpperCase()}</span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Team</h1>
            <p className="ll-subtitle" style={{ marginTop: 4, maxWidth: 640 }}>
              Profiler, individuell prestation jämfört med teamet, ranking och samlad månadsutveckling.
            </p>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap', position: 'relative' }}>
            <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>

            <Link href="/team/chat" className="btn btn-sm btn-ghost">
              <Icon name="comments" size={14} /> Chatt
            </Link>

            {isManager && (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModalOpen(true)}>
                  <Icon name="target" size={14} /> Teammål
                </button>
                <div ref={actionsRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setActionsOpen((o) => !o)}
                    aria-expanded={actionsOpen}
                  >
                    <Icon name="sliders" size={14} /> Åtgärder <Icon name="chevron-down" size={13} />
                  </button>
                  {actionsOpen && (
                    <div className="ll-popover-menu" role="menu">
                      <button type="button" className="ll-popover-item" onClick={() => void copyWeeklyDigest()}>
                        <Icon name="copy" size={14} /> Kopiera veckobrev
                      </button>
                      <Link href="/tools?tool=twin" className="ll-popover-item" onClick={() => setActionsOpen(false)}>
                        <Icon name="wrench" size={14} /> Team Digital Twin
                      </Link>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </SpotlightSurface>

      {/* 4 Nyckeltal för hela teamet */}
      <section className="ll-strip" aria-label="Lagets totalsummering">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Teamets avtal</span>
          <span className="ll-strip-val">
            <AnimatedNumber value={teamSales} />{' '}
            <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)}</small>
          </span>
          <span className="ll-strip-sub" style={{ color: 'var(--aqua-2)' }}>{teamSalesPct}% uppfyllt · idealtakt {teamExpectedPct}%</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Teamets TB</span>
          <span className="ll-strip-val"><AnimatedNumber value={teamTb} format={(n) => fmtMoney(n)} /></span>
          <span className="ll-strip-sub">
            {teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}
            {avgTeamTbPerSale ? ` · snitt ${fmtMoney(avgTeamTbPerSale)}/avtal` : ''}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Tempo &amp; Prognos</span>
          <span className="ll-strip-val">{projectedTeamSales != null ? `~${fmt(projectedTeamSales)} st` : '—'}</span>
          <span className="ll-strip-sub">
            {teamNeed.done
              ? 'Teammålet nått'
              : teamNeed.perDay != null
                ? `Krav: ${f1(teamNeed.perDay)} st/dag (${fmt(teamRemainingWorkdays)} dgr kvar)`
                : `${fmt(teamNeed.remaining)} kvar`}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Aktivitet</span>
          <span className="ll-strip-val">{teamCalls > 0 ? `${fmt(teamCalls)} samtal` : `${fmt(teamLoggedDaysCount)} dgr`}</span>
          <span className="ll-strip-sub">
            {teamHours > 0 ? `${f1(teamHours)} loggade timmar · ${fmt(teamLoggedDaysCount)} dgr` : `${sellers.length} aktiva säljare`}
          </span>
        </div>
      </section>

      <nav className="ll-radar-tabs" role="tablist" aria-label="Välj teamvy">
        {TEAM_TABS.map((tab) => {
          const isOn = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isOn}
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => setView(tab.id)}
            >
              {isOn && !quiet && (
                <motion.span
                  layoutId="team-tab-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <Icon name={tab.icon} size={14} />
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="row-between" style={{ padding: '0 2px', gap: 10, flexWrap: 'wrap' }}>
        <div className="muted" style={{ fontSize: 12.5 }}>
          <strong style={{ color: 'var(--tx)' }}>{currentTeamTabMeta.label}</strong> — {currentTeamTabMeta.sub}
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {(view === 'analys' || view === 'activity') && (
            <div className="segmented" role="group" aria-label="Analysperiod">
              <button type="button" className={analysisPeriod === 'month' ? 'on' : ''} onClick={() => setAnalysisPeriod('month')}>
                Månad
              </button>
              <button type="button" className={analysisPeriod === 'all' ? 'on' : ''} onClick={() => setAnalysisPeriod('all')}>
                Totalt
              </button>
            </div>
          )}
          <Badge tone="aqua">{sellers.length + managers.length} i teamet · {monthLabel(selectedMonth, 'short')}</Badge>
        </div>
      </div>

      {view === 'overview' && (
        <div className="stack" style={{ gap: 16 }}>
          {isManager && managerFeed.length > 0 && (
            <ManagerInsightsPanel items={managerFeed} subtitle={monthLabel(monthOf(today), 'short')} />
          )}
          {/* Ranking & Individuella resultat vs Teamets resultat */}
          <section className="team-compare-grid" aria-label="Teammedlemmar, ranking och jämförelse">
            <div className="card team-ranking-card">
              <div className="row-between" style={{ marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <span className="ll-kicker aqua">RANKING &amp; PRESTATION · {monthLabel(selectedMonth, 'short').toUpperCase()}</span>
                  <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 3 }}>Individuellt resultat vs teamet</h2>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {managers.map((m) => (
                    <span key={m.username} className="team-mgr-chip">
                      {m.display_name} · Chef
                    </span>
                  ))}
                </div>
              </div>

              <div className="team-member-list">
                {sellerProfiles.map((p, idx) => (
                  <article key={p.username} className={`team-member-row${idx === 0 ? ' is-leader' : ''}${p.username === me.username ? ' is-me' : ''}`}>
                    <div className="team-member-head">
                      <div className="row" style={{ gap: 10, minWidth: 0 }}>
                        <span className={`team-rank-badge${idx === 0 ? ' first' : ''}`}>#{idx + 1}</span>
                        <Avatar name={p.displayName} role="seller" size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                            <strong style={{ fontSize: 14.5 }}>{p.displayName}</strong>
                            {p.username === me.username && <Badge tone="aqua">Du</Badge>}
                          </div>
                          <span className="muted num" style={{ fontSize: 11.5 }}>
                            Säljare · {p.loggedDays} loggade dagar · idag {fmt(p.todaySales)}/{fmt(p.dailyTarget)} st
                          </span>
                        </div>
                      </div>

                      <div className="team-member-scores num">
                        <div className="team-member-primary">
                          <strong>{fmt(p.sales)}</strong> <span>/ {fmt(p.targetSales)} avtal</span>
                          <Badge tone={p.goalPct >= 100 ? 'mint' : 'aqua'}>{p.goalPct}%</Badge>
                        </div>
                        <div className="team-member-secondary">
                          <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>{fmtMoney(p.tb)} TB</span>
                          {p.avgTbPerSale != null && <span>· {fmtMoney(p.avgTbPerSale)}/avtal</span>}
                          <span>· {p.shareOfTeamSales}% av teamet</span>
                        </div>
                      </div>
                    </div>

                    {/* Två jämförelsemätare: Eget mål + Andel av teamets total */}
                    <div className="team-member-bars">
                      <div className="team-bar-block">
                        <div className="row-between num" style={{ fontSize: 11, color: 'var(--mu)', marginBottom: 4 }}>
                          <span>Eget månadsmål</span>
                          <span>{p.goalPct}%</span>
                        </div>
                        <Progress value={p.goalPct} tone={idx === 0 ? 'aqua' : 'ice'} />
                      </div>
                      <div className="team-bar-block">
                        <div className="row-between num" style={{ fontSize: 11, color: 'var(--mu)', marginBottom: 4 }}>
                          <span>Andel av teamets resultat ({fmt(p.sales)} / {fmt(teamSales)})</span>
                          <span>{p.shareOfTeamSales}%</span>
                        </div>
                        <Progress value={p.shareOfTeamSales} tone="gold" />
                      </div>
                    </div>

                    <div className="team-member-meta num">
                      <span>Snitt/dag: <b>{p.salesPerDay != null ? f1(p.salesPerDay) : '—'}</b></span>
                      <span>Samtal: <b>{p.calls > 0 ? fmt(p.calls) : '—'}</b></span>
                      <span>Timmar: <b>{p.hours > 0 ? `${f1(p.hours)} h` : '—'}</b></span>
                      <span>Andel TB: <b>{p.shareOfTeamTb}%</b></span>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Jämförande Diagram + Teamets Täckning */}
            <div className="stack" style={{ gap: 16 }}>
              <section className="card" aria-label="Jämförelsediagram sälj och TB">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <div>
                    <span className="ll-kicker aqua">JÄMFÖRELSE</span>
                    <h2 style={{ fontSize: 16, fontWeight: 680, marginTop: 2 }}>Avtal &amp; andel per säljare</h2>
                  </div>
                  <Badge tone="default">vs Team ({fmt(teamSales)})</Badge>
                </div>

                {canChart && sellerProfiles.length > 0 ? (
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={sellerProfiles.map((p) => ({
                          name: p.displayName,
                          Avtal: p.sales,
                          Mål: p.targetSales,
                        }))}
                        margin={{ top: 8, right: 12, left: -14, bottom: 4 }}
                      >
                        <CartesianGrid stroke="rgba(148, 163, 184, 0.1)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: '#9aa8b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#9aa8b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            background: 'rgba(11, 16, 26, 0.96)',
                            border: '1px solid rgba(148, 163, 184, 0.2)',
                            borderRadius: 10,
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="Avtal" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {sellerProfiles.map((_, i) => (
                            <Cell key={i} fill={i === 0 ? '#55dde0' : '#38bdf8'} />
                          ))}
                        </Bar>
                        <Bar dataKey="Mål" fill="rgba(148, 163, 184, 0.24)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ height: 180 }} />
                )}
              </section>

              {isManager && managerCoverage && (
                <section className="card" aria-label="Lagets täckningskontroll">
                  <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <span className="ll-kicker gold">TÄCKNING</span>
                      <h2 style={{ fontSize: 15.5, fontWeight: 650, marginTop: 2 }}>Rapporterade dagar i {monthLabel(selectedMonth, 'short')}</h2>
                    </div>
                    <Badge tone={managerCoverage.totalMissingWorkdays === 0 ? 'mint' : 'gold'}>
                      {managerCoverage.overallCoveragePct != null ? `${managerCoverage.overallCoveragePct}%` : '—'}
                    </Badge>
                  </div>
                  <p className="muted" style={{ fontSize: 12, marginTop: 6, marginBottom: 0 }}>
                    {managerCoverage.totalMissingWorkdays === 0
                      ? 'Alla förväntade arbetsdagar i teamet är inrapporterade.'
                      : `${managerCoverage.totalMissingWorkdays} arbetsdag(ar) saknar rapport i laget · ${managerCoverage.totalZeroSalesDays} dagar med 0 avtal.`}
                  </p>
                </section>
              )}
            </div>
          </section>

          {/* Teamets arbetsvecka */}
          <section className="card" aria-label="Teamets arbetsvecka">
            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <span className="ll-kicker aqua">TEAMETS ARBETSVECKA · {teamWeek.rangeLabel}</span>
                <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Samlad dagsutveckling (Mån–Fre)</h2>
              </div>
              <Badge tone="aqua">{teamWeek.weekKey}</Badge>
            </div>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Nyckeltal</th>
                    {teamWeek.days.map((d) => (
                      <th key={d.date} className="r">
                        {d.label.slice(0, 3)} <span className="muted" style={{ fontWeight: 400 }}>{d.shortDate}</span>
                      </th>
                    ))}
                    <th className="r">Vecka totalt</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><b>Avtal (st)</b></td>
                    {teamWeek.days.map((d) => (
                      <td key={d.date} className="r num">
                        {d.future ? '·' : d.logged ? fmt(d.sales) : '—'}
                      </td>
                    ))}
                    <td className="r num"><b>{fmt(teamWeek.totalSales)}</b></td>
                  </tr>
                  <tr>
                    <td><b>TB (kr)</b></td>
                    {teamWeek.days.map((d) => (
                      <td key={d.date} className="r num" style={{ color: d.logged ? 'var(--aqua-2)' : undefined }}>
                        {d.future ? '·' : d.logged ? fmtMoney(d.tb) : '—'}
                      </td>
                    ))}
                    <td className="r num" style={{ color: 'var(--aqua-2)' }}><b>{fmtMoney(teamWeek.totalTb)}</b></td>
                  </tr>
                  <tr>
                    <td><b>Samtal</b></td>
                    {teamWeek.days.map((d) => (
                      <td key={d.date} className="r num">
                        {d.future ? '·' : d.calls > 0 ? fmt(d.calls) : '—'}
                      </td>
                    ))}
                    <td className="r num"><b>{teamWeek.totalCalls > 0 ? fmt(teamWeek.totalCalls) : '—'}</b></td>
                  </tr>
                  <tr>
                    <td><b>Arbetade timmar</b></td>
                    {teamWeek.days.map((d) => (
                      <td key={d.date} className="r num">
                        {d.future ? '·' : d.hours > 0 ? `${f1(d.hours)} h` : '—'}
                      </td>
                    ))}
                    <td className="r num"><b>{teamWeek.totalHours > 0 ? `${f1(teamWeek.totalHours)} h` : '—'}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {view === 'analys' && (
        <div className="stack" style={{ gap: 16 }}>
          <SalesTrendPro
            series={teamSeries}
            dailyGoalSales={resolvedGoals.team.sales_target / teamWorkdays}
            dailyGoalTb={resolvedGoals.team.tb_target / teamWorkdays}
            windowLabel={analysisPeriod === 'all' ? 'Hela lagets historik' : `Team · ${monthLabel(selectedMonth)}`}
            title="Månadens resultatutveckling"
            defaultMetric="sales"
            allowedMetrics={['sales', 'tb', 'cum']}
          />

          <div className="ll-strip" aria-label="Lagets historiska toppnoteringar">
            <div className="ll-strip-item">
              <span className="ll-strip-label">Bästa teamdag</span>
              <span className="ll-strip-val">{teamRecords.bestDay ? `${fmt(teamRecords.bestDay.sales)} st` : '—'}</span>
              <span className="ll-strip-sub">
                {teamRecords.bestDay
                  ? `${dateLabel(teamRecords.bestDay.date)} · ${fmtMoney(teamRecords.bestDay.tb)}`
                  : 'Inga loggade dagar än'}
              </span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Bästa teammånad</span>
              <span className="ll-strip-val">{teamRecords.bestMonth ? `${fmt(teamRecords.bestMonth.sales)} st` : '—'}</span>
              <span className="ll-strip-sub">
                {teamRecords.bestMonth
                  ? `${monthLabel(teamRecords.bestMonth.monthKey)} · ${fmtMoney(teamRecords.bestMonth.tb)}`
                  : '—'}
              </span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Total historik</span>
              <span className="ll-strip-val">{fmt(teamRecords.lifetimeSales)} st</span>
              <span className="ll-strip-sub">{fmtMoney(teamRecords.lifetimeTb)}</span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Aktiva säljdagar</span>
              <span className="ll-strip-val">{fmt(teamRecords.activeDates)}</span>
              <span className="ll-strip-sub">Unika datum totalt</span>
            </div>
          </div>

          <TeamMapCard
            entries={sellerAnalysisEntries}
            previousEntries={previousSellerEntries}
            sellers={sellers}
            periodLabel={analysisPeriod === 'all' ? 'Hela historiken' : monthLabel(selectedMonth)}
          />

          <div className="grid g-2">
            <TeamConnectionsCard report={connectionsReport} />
            <PredictivePerformanceCard report={predictiveReport} />
          </div>
        </div>
      )}

      {view === 'activity' && (
        <div className="stack" style={{ gap: 16 }}>
          <HourlyPerformanceCard
            teamEntries={analysisEntries}
            sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
            today={today}
            dailyGoalSales={resolvedGoals.team.sales_target / teamWorkdays}
            canEdit={!isManager}
            defaultFilter="team"
            onSelectDate={(iso) => openRegister({ date: iso })}
          />

          <div className="grid g-2">
            <ConversionFunnelCard funnel={funnel} />
            <ProductMixPro
              brandSales={brandSales}
              konsSales={konsSales}
              bolagSales={bolagSales}
              unsplitSales={unsplitSales}
              brandTb={brandTb}
              konsTb={konsTb}
              bolagTb={bolagTb}
            />
          </div>

          <ServiceBySellerTable
            sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
            entries={sellerAnalysisEntries}
          />
        </div>
      )}

      {goalModalOpen && (
        <MonthlyGoalModal
          open
          onClose={() => setGoalModalOpen(false)}
          monthKey={selectedMonth}
          scope="team"
          initialSales={resolvedGoals.team.sales_target}
          initialTb={resolvedGoals.team.tb_target}
          initialNote={resolvedGoals.team.goal_note}
          onSaved={async () => {
            await reload();
            toast('Teammålet är uppdaterat.');
          }}
        />
      )}
    </div>
  );
}
