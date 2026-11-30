'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon, type IconName } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import {
  PredictivePerformanceCard,
  TeamConnectionsCard,
} from '@/components/ascension-panels';
import {
  analyzeTeamConnections,
  buildPredictivePerformance,
} from '@/lib/ascension';
import {
  computeAdaptiveFunnel,
  computeManagerCoverage,
} from '@/lib/analytics';
import {
  addDays,
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isoWeekKey,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOptions,
  pct,
  todayISO,
  weekMonday,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import { buildWeeklyDigest } from '@/lib/report';
import type { Entry, Goals } from '@/lib/types';

export type TeamViewTab = 'overview' | 'analys' | 'activity' | 'forecast';

const TEAM_TABS: { id: TeamViewTab; label: string; sub: string; icon: IconName }[] = [
  { id: 'overview', label: 'Lagets översikt', sub: 'Lagets totalsummering, måltakt och gemensam arbetsvecka', icon: 'team' },
  { id: 'analys', label: 'Teamets analys', sub: 'Historiska toppnoteringar och samlad resultatutveckling', icon: 'trend' },
  { id: 'activity', label: 'Timmar & Produktmix', sub: 'Timmönster, samtalstratt och fördelning mellan produkter', icon: 'clock' },
  { id: 'forecast', label: 'Samband & Prognos', sub: 'Teamets gemensamma samband och månadsprognos', icon: 'sparkles' },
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    const monthParam = params.get('month');
    if (v === 'analys' || v === 'activity' || v === 'forecast') setView(v);
    else if (v === 'overview') setView('overview');
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) setSelectedMonth(monthParam);
  }, []);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);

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
  const teamTbNeed = requiredDailyRate({
    current: teamTb,
    target: resolvedGoals.team.tb_target,
    remainingWorkdays: teamRemainingWorkdays,
  });

  // Aggregated best day for the ENTIRE team in selected month (summed by date)
  const bestTeamMonthDay = useMemo(() => {
    const byDate = new Map<string, { sales: number; tb: number }>();
    for (const e of monthTeamEntries) {
      const prev = byDate.get(e.entry_date) || { sales: 0, tb: 0 };
      prev.sales += Number(e.sales || 0);
      prev.tb += Number(e.tb_sek || 0);
      byDate.set(e.entry_date, prev);
    }
    let best: { date: string; sales: number; tb: number } | null = null;
    for (const [date, agg] of byDate.entries()) {
      if (!best || agg.sales > best.sales) {
        best = { date, sales: agg.sales, tb: agg.tb };
      }
    }
    return best;
  }, [monthTeamEntries]);

  // All-time team-level records (strictly aggregated, no individual seller names)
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

  // Team-only weekly summary (Mon-Fri aggregated for the whole team, zero per-seller rows)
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
  }

  const managerCoverage = useMemo(() => {
    if (!isManager) return null;
    return computeManagerCoverage({
      sellers,
      monthKey: selectedMonth,
      today,
    });
  }, [isManager, sellers, selectedMonth, today]);

  const analysisEntries = useMemo(() => {
    if (analysisPeriod === 'all') return allEntries;
    return monthTeamEntries;
  }, [allEntries, analysisPeriod, monthTeamEntries]);

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));

  const teamSeries = useMemo(() => {
    const earliest = allEntries.reduce((min, e) => (e.entry_date < min ? e.entry_date : min), today);
    const fakeGoals: Goals = {
      daily_sales: resolvedGoals.team.sales_target / workdays,
      daily_tb: resolvedGoals.team.tb_target / workdays,
      weekly_sales: (resolvedGoals.team.sales_target / workdays) * 5,
      weekly_tb: (resolvedGoals.team.tb_target / workdays) * 5,
      monthly_sales: resolvedGoals.team.sales_target,
      monthly_tb: resolvedGoals.team.tb_target,
    };
    const sel =
      analysisPeriod === 'all'
        ? { ...defaultPeriodSelection(today), mode: 'custom' as const, customStart: earliest, customEnd: today }
        : { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, fakeGoals, today);
    return buildPeriodSeries(allEntries, win, fakeGoals, today);
  }, [allEntries, today, resolvedGoals.team, workdays, analysisPeriod, selectedMonth]);

  const funnel = useMemo(() => computeAdaptiveFunnel(analysisEntries), [analysisEntries]);
  const totalSalesAnalysis = analysisEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const brandSales = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_sales || 0), 0);
  const konsSales = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_sales || 0), 0);
  const unsplitSales = Math.max(0, totalSalesAnalysis - brandSales - konsSales);
  const brandTb = analysisEntries.reduce((s, e) => s + Number(e.brandkollen_tb || 0), 0);
  const konsTb = analysisEntries.reduce((s, e) => s + Number(e.konsumentkollen_tb || 0), 0);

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
        <Skeleton height={200} />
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

  return (
    <div className="ll-page">
      <SpotlightSurface className="card" ariaLabel="Teamöversiktshuvud" beam>
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">TEAM · {monthLabel(selectedMonth).toUpperCase()}</span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Teamöversikt</h1>
            <p className="ll-subtitle" style={{ marginTop: 4, maxWidth: 640 }}>
              Strikt teamgemensam vy med lagets mål, gemensam arbetsvecka, utveckling och prognos i tydliga flikar.
            </p>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {(view === 'overview' || analysisPeriod === 'month') && (
              <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
                {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
              </select>
            )}

            <Link href="/team/chat" className="btn btn-sm btn-ghost">
              <Icon name="comments" size={14} /> Gruppchatt
            </Link>

            {isManager && (
              <>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void copyWeeklyDigest()}>
                  <Icon name="copy" size={14} /> Veckobrev
                </button>
                {view === 'analys' && (
                  <Link href="/tools?tool=twin" className="btn btn-sm btn-ghost">
                    <Icon name="wrench" size={14} /> Digital Twin
                  </Link>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModalOpen(true)}>
                  <Icon name="target" size={14} /> Teammål
                </button>
              </>
            )}
          </div>
        </div>
      </SpotlightSurface>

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
          <Badge tone="aqua">Hela teamet · {monthLabel(selectedMonth, 'short')}</Badge>
        </div>
      </div>

      {view === 'overview' && (
        <>
          {/* Team Strip — 100% aggregated team figures */}
          <section className="ll-strip" aria-label="Lagets totalsummering">
            <div className="ll-strip-item">
              <span className="ll-strip-label">Teamets sälj</span>
              <span className="ll-strip-val">
                <AnimatedNumber value={teamSales} />{' '}
                <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)}</small>
              </span>
              <span className="ll-strip-sub" style={{ color: 'var(--aqua-2)' }}>{teamSalesPct}% uppfyllt</span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Teamets TB</span>
              <span className="ll-strip-val"><AnimatedNumber value={teamTb} format={(n) => fmtMoney(n)} /></span>
              <span className="ll-strip-sub">{teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}</span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Bästa teamdag i månaden</span>
              <span className="ll-strip-val">{bestTeamMonthDay ? `${fmt(bestTeamMonthDay.sales)} st` : '—'}</span>
              <span className="ll-strip-sub">
                {bestTeamMonthDay ? `${dateLabel(bestTeamMonthDay.date)} · ${fmtMoney(bestTeamMonthDay.tb)}` : `${workdaysInMonth(selectedMonth)} arbetsdagar`}
              </span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Loggade säljdagar</span>
              <span className="ll-strip-val">{fmt(teamLoggedDaysCount)}</span>
              <span className="ll-strip-sub">
                {teamHours > 0 ? `${f1(teamHours)} loggade timmar` : `${fmt(teamCalls)} samtal totalt`}
              </span>
            </div>
          </section>

          {/* Team Goal Progress & Pace */}
          <section className="card ll-team-pulse-card" aria-label="Teamets måltakt och prognos">
            <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="ll-kicker aqua">Lagets måltakt · {monthLabel(selectedMonth)}</span>
                <h2 style={{ fontSize: 17.5, fontWeight: 680, marginTop: 4 }}>
                  {teamNeed.done
                    ? 'Teammålet är uppnått!'
                    : teamNeed.perDay != null
                      ? `Teamet behöver ${f1(teamNeed.perDay)} sälj/arbetsdag för att nå målet`
                      : `${fmt(teamNeed.remaining)} sälj kvar till teammålet`}
                </h2>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Badge tone={teamSalesPct >= teamExpectedPct ? 'mint' : 'aqua'}>
                  {teamSalesPct}% sälj · idealtakt {teamExpectedPct}%
                </Badge>
                {teamElapsedWorkdays > 0 && (
                  <Badge tone="default">
                    Prognos ~{fmt(Math.round((teamSales / teamElapsedWorkdays) * teamWorkdays))} sälj
                  </Badge>
                )}
              </div>
            </div>

            <div className="stack" style={{ gap: 12 }}>
              <div>
                <div className="row-between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <span>Teamets säljmål</span>
                  <span className="num">
                    <b>{fmt(teamSales)}</b> / {fmt(resolvedGoals.team.sales_target)} sälj ({teamSalesPct}%)
                  </span>
                </div>
                <div className="ll-pace-bar-wrap">
                  <Progress value={teamSalesPct} tone="aqua" />
                  <span className="ll-pace-marker" style={{ left: `${Math.min(100, teamExpectedPct)}%` }} />
                </div>
              </div>

              <div>
                <div className="row-between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <span>Teamets TB-mål</span>
                  <span className="num">
                    <b style={{ color: 'var(--aqua-2)' }}>{fmtMoney(teamTb)}</b> / {fmtMoney(resolvedGoals.team.tb_target)} ({teamTbPct}%)
                  </span>
                </div>
                <div className="ll-pace-bar-wrap">
                  <Progress value={teamTbPct} tone="aqua" />
                  <span className="ll-pace-marker" style={{ left: `${Math.min(100, teamExpectedPct)}%` }} />
                </div>
              </div>
            </div>

            <div className="ll-card-foot cols-3" style={{ marginTop: 14 }}>
              <div>
                <div className="ll-card-foot-label">Återstår sälj</div>
                <div className="ll-card-foot-val num">{teamNeed.done ? 'Klart!' : `${fmt(teamNeed.remaining)} st`}</div>
              </div>
              <div>
                <div className="ll-card-foot-label">Krav sälj / dag</div>
                <div className="ll-card-foot-val num">
                  {teamNeed.done ? 'Klart!' : teamNeed.perDay != null ? `${f1(teamNeed.perDay)} st/dag` : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Krav TB / arbetsdag</div>
                <div className="ll-card-foot-val num" style={{ color: 'var(--aqua-2)' }}>
                  {teamTbNeed.done ? 'Klart!' : teamTbNeed.perDay != null ? fmtMoney(Math.round(teamTbNeed.perDay)) : '—'}
                </div>
              </div>
            </div>

            <div className="ll-card-foot cols-3" style={{ marginTop: 10 }}>
              <div>
                <div className="ll-card-foot-label">Snitt i teamet / dag</div>
                <div className="ll-card-foot-val num">
                  {teamElapsedWorkdays > 0 ? `${f1(teamSales / teamElapsedWorkdays)} sälj` : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Snitt-TB / sälj</div>
                <div className="ll-card-foot-val num" style={{ color: 'var(--aqua-2)' }}>
                  {teamSales > 0 ? fmtMoney(Math.round(teamTb / teamSales)) : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Arbetsdagar kvar</div>
                <div className="ll-card-foot-val num">{fmt(teamRemainingWorkdays)} av {fmt(teamWorkdays)}</div>
              </div>
            </div>
          </section>

          {/* Manager-only team coverage summary (no per-person rows) */}
          {isManager && managerCoverage && (
            <section className="card" aria-label="Lagets täckningskontroll">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <span className="ll-kicker gold">Chefsöversikt · Lagets täckning</span>
                  <h2 style={{ fontSize: 16.5, fontWeight: 650, marginTop: 3 }}>
                    Inrapporterad arbetsvecka &amp; aktivitet i {monthLabel(selectedMonth)}
                  </h2>
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                    Samlad datatäckning för hela teamets arbetsdagar utan personuppdelning.
                  </p>
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Badge tone={managerCoverage.totalMissingWorkdays === 0 ? 'mint' : 'gold'}>
                    {managerCoverage.overallCoveragePct != null
                      ? `${managerCoverage.overallCoveragePct}% arbetsdagar loggade`
                      : 'Månaden har inte börjat'}
                  </Badge>
                  {managerCoverage.totalMissingWorkdays > 0 && (
                    <Badge tone="default">{managerCoverage.totalMissingWorkdays} saknade rapportdagar i laget</Badge>
                  )}
                  {managerCoverage.totalZeroSalesDays > 0 && (
                    <Badge tone="default">{managerCoverage.totalZeroSalesDays} dagar med 0 sälj</Badge>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Team-only Weekly Aggregated Table */}
          <section className="card" aria-label="Teamets arbetsvecka">
            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <span className="ll-kicker aqua">Teamets arbetsvecka · {teamWeek.rangeLabel}</span>
                <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Samlad dagsutveckling för hela laget</h2>
              </div>
              <Badge tone="aqua">{teamWeek.weekKey}</Badge>
            </div>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Nyckeltal (Hela teamet)</th>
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
                    <td><b>Sälj (st)</b></td>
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
        </>
      )}

      {view === 'analys' && (
        <div className="stack" style={{ gap: 14 }}>
          <section aria-label="Lagets historiska toppnoteringar">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 16, fontWeight: 650 }}>Lagets historiska toppnoteringar</h2>
              <Badge>Hela historiken</Badge>
            </div>
            <div className="ll-strip">
              <div className="ll-strip-item">
                <span className="ll-strip-label">Bästa samlade teamdag</span>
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
                <span className="ll-strip-label">Total laghistorik</span>
                <span className="ll-strip-val">{fmt(teamRecords.lifetimeSales)} st</span>
                <span className="ll-strip-sub">{fmtMoney(teamRecords.lifetimeTb)}</span>
              </div>
              <div className="ll-strip-item">
                <span className="ll-strip-label">Aktiva säljdagar i laget</span>
                <span className="ll-strip-val">{fmt(teamRecords.activeDates)}</span>
                <span className="ll-strip-sub">Unika datum i databasen</span>
              </div>
            </div>
          </section>

          <SalesTrendPro
            series={teamSeries}
            dailyGoalSales={resolvedGoals.team.sales_target / workdays}
            dailyGoalTb={resolvedGoals.team.tb_target / workdays}
            windowLabel={analysisPeriod === 'all' ? 'Hela lagets historik' : `Team · ${monthLabel(selectedMonth)}`}
            title="Lagets resultatutveckling"
            defaultMetric="sales"
            allowedMetrics={['sales', 'tb', 'cum']}
          />
        </div>
      )}

      {view === 'activity' && (
        <div className="stack" style={{ gap: 14 }}>
          <HourlyPerformanceCard
            teamEntries={analysisEntries}
            sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
            today={today}
            dailyGoalSales={resolvedGoals.team.sales_target / workdays}
            canEdit={!isManager}
            defaultFilter="team"
            hideSellerFilter
            onSelectDate={(iso) => openRegister({ date: iso })}
          />

          <div className="grid g-2">
            <ConversionFunnelCard funnel={funnel} />
            <ProductMixPro
              brandSales={brandSales}
              konsSales={konsSales}
              unsplitSales={unsplitSales}
              brandTb={brandTb}
              konsTb={konsTb}
            />
          </div>
        </div>
      )}

      {view === 'forecast' && (
        <div className="grid g-2">
          <TeamConnectionsCard report={connectionsReport} />
          <PredictivePerformanceCard report={predictiveReport} />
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
