'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import { TeamVsMeCard } from '@/components/team-vs-me';
import { ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { SellerDnaPanel } from '@/components/seller-dna-panel';
import {
  MomentumCard,
  PredictivePerformanceCard,
  TeamConnectionsCard,
} from '@/components/ascension-panels';
import {
  analyzeTeamConnections,
  buildPredictivePerformance,
  computeMomentumProfile,
} from '@/lib/ascension';
import {
  computeAdaptiveFunnel,
  computeManagerCoverage,
  computeTeamVsMe,
} from '@/lib/analytics';
import { buildSellerDnaProfile } from '@/lib/evolution-engine';
import { weekDuel } from '@/lib/analysis';
import {
  currentMonthKey,
  dateLabel,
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
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import { computeTeamRecords } from '@/lib/records';
import { buildWeeklyDigest } from '@/lib/report';
import type { Entry, Goals } from '@/lib/types';

export type TeamViewTab = 'overview' | 'analys';

export function TeamWorkspace({ defaultView = 'overview' }: { defaultView?: TeamViewTab }) {
  const { data, loading, me, openRegister, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();

  const [view, setView] = useState<TeamViewTab>(defaultView);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [analysisPeriod, setAnalysisPeriod] = useState<'month' | 'all'>('month');
  const [compareSeller, setCompareSeller] = useState<string>('stille');
  const [dnaSellerUsername, setDnaSellerUsername] = useState<string>(isManager ? 'stille' : me.username);
  const [goalModal, setGoalModal] = useState<{ scope: 'team' | 'personal'; username?: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    const sellerParam = params.get('seller');
    const monthParam = params.get('month');
    if (v === 'analys') setView('analys');
    else if (v === 'overview') setView('overview');
    if (sellerParam) {
      setCompareSeller(sellerParam);
      setDnaSellerUsername(sellerParam);
    }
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

  const sellerRows = useMemo(() => {
    const rows = sellers.map((s) => {
      const monthEntries = s.entries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
      const sales = monthEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
      const tb = monthEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
      const hourRows = monthEntries.filter((e) => e.hours != null && Number(e.hours) > 0);
      const hours = hourRows.reduce((sum, e) => sum + Number(e.hours || 0), 0);
      const salesInHourRows = hourRows.reduce((sum, e) => sum + Number(e.sales || 0), 0);
      const target = resolvedGoals.personal[s.username] || {
        sales_target: s.goals.monthly_sales,
        tb_target: s.goals.monthly_tb,
        goal_note: '',
      };
      return {
        username: s.username,
        display_name: s.display_name,
        days: monthEntries.length,
        sales,
        tb,
        hours,
        salesPerDay: monthEntries.length > 0 ? sales / monthEntries.length : null,
        salesPerHour: hours > 0 ? salesInHourRows / hours : null,
        salesTarget: target.sales_target,
        tbTarget: target.tb_target,
        goalNote: target.goal_note,
        salesPct: pct(sales, target.sales_target),
        tbPct: pct(tb, target.tb_target),
      };
    });
    return rows.sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  }, [sellers, bounds, resolvedGoals.personal]);

  const teamSales = sellerRows.reduce((s, r) => s + r.sales, 0);
  const teamTb = sellerRows.reduce((s, r) => s + r.tb, 0);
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

  const compareSubject = useMemo(() => {
    if (!isManager) return me.username;
    return sellers.some((s) => s.username === compareSeller) ? compareSeller : sellers[0]?.username || me.username;
  }, [isManager, me.username, sellers, compareSeller]);

  const dnaSeller = useMemo(
    () => sellers.find((s) => s.username === dnaSellerUsername) || sellers[0] || null,
    [sellers, dnaSellerUsername],
  );

  const sellerDna = useMemo(() => {
    if (!dnaSeller) return null;
    const entries =
      !isManager && dnaSeller.username === me.username && data?.myEntries
        ? data.myEntries
        : (dnaSeller.entries as Entry[]);
    return buildSellerDnaProfile({
      username: dnaSeller.username,
      displayName: dnaSeller.display_name,
      monthKey: selectedMonth,
      entries,
      monthlyGoals: data?.monthlyGoals || [],
      baselineGoals: dnaSeller.goals,
      heroBaseStatus: data?.heroBaseStatus,
      today,
    });
  }, [dnaSeller, isManager, me.username, data?.myEntries, selectedMonth, data?.monthlyGoals, data?.heroBaseStatus, today]);

  const teamVsMe = useMemo(
    () =>
      computeTeamVsMe({
        subjectUsername: compareSubject,
        members: data?.team || [],
        start: bounds.start,
        end: bounds.end,
      }),
    [compareSubject, data?.team, bounds],
  );

  const bestMonthDay = useMemo(() => {
    const inMonth = allEntries.filter(
      (e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end,
    );
    return inMonth.reduce<{ entry_date: string; sales: number; tb_sek: number } | null>(
      (best, e) => (!best || Number(e.sales) > best.sales ? { entry_date: e.entry_date, sales: Number(e.sales), tb_sek: Number(e.tb_sek) } : best),
      null,
    );
  }, [allEntries, bounds]);

  const records = useMemo(() => {
    const nameByUser: Record<string, string> = {};
    for (const m of data?.team || []) nameByUser[m.username] = m.display_name;
    return computeTeamRecords(allEntries, nameByUser);
  }, [allEntries, data?.team]);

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

  const weeklyGrid = useMemo(() => {
    if (!data?.team) return null;
    return weekDuel(
      data.team.map((t) => ({ ...t, entries: t.entries as Entry[] })),
      today,
    );
  }, [data?.team, today]);

  const managerCoverage = useMemo(() => {
    if (!isManager) return null;
    return computeManagerCoverage({
      sellers,
      monthKey: selectedMonth,
      today,
    });
  }, [isManager, sellers, selectedMonth, today]);

  // Analysis-tab scoped calculations
  const analysisEntries = useMemo(() => {
    if (analysisPeriod === 'all') return allEntries;
    return allEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
  }, [allEntries, analysisPeriod, bounds]);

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

  const momentumProfiles = useMemo(
    () =>
      sellers.map((s) =>
        computeMomentumProfile({
          username: s.username,
          displayName: s.display_name,
          entries: (!isManager && s.username === me.username && data?.myEntries
            ? data.myEntries
            : s.entries) as Entry[],
          heroBaseStatus: data?.heroBaseStatus,
          today,
        }),
      ),
    [sellers, isManager, me.username, data?.myEntries, data?.heroBaseStatus, today],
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

  const editingTarget = goalModal
    ? goalModal.scope === 'team'
      ? resolvedGoals.team
      : resolvedGoals.personal[goalModal.username || ''] || { sales_target: 140, tb_target: 60000, goal_note: '' }
    : null;

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">TEAM · {monthLabel(selectedMonth)}</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Teamöversikt</h1>
          <p className="ll-subtitle">
            {view === 'overview'
              ? 'Hur går det för teamet? Ranking, veckosiffror, lagets mål och gemensamma rekord.'
              : 'Teamets gemensamma trend, konverteringstratt, timmönster och produktmix. Privata anteckningar delas aldrig.'}
          </p>
        </div>

        <div className="ll-actions">
          <div className="segmented" role="tablist" aria-label="Välj teamvy">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'overview'}
              className={view === 'overview' ? 'on' : ''}
              onClick={() => setView('overview')}
            >
              Översikt &amp; Ranking
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'analys'}
              className={view === 'analys' ? 'on' : ''}
              onClick={() => setView('analys')}
            >
              Teamets analys
            </button>
          </div>
          <Link href="/team/chat" className="btn btn-sm btn-ghost">
            <Icon name="comments" size={14} /> Gruppchatt
          </Link>
        </div>
      </header>

      {/* Filter & Actions bar */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {view === 'analys' && (
            <div className="segmented">
              <button type="button" className={analysisPeriod === 'month' ? 'on' : ''} onClick={() => setAnalysisPeriod('month')}>
                Månad
              </button>
              <button type="button" className={analysisPeriod === 'all' ? 'on' : ''} onClick={() => setAnalysisPeriod('all')}>
                Totalt
              </button>
            </div>
          )}
          {(view === 'overview' || analysisPeriod === 'month') && (
            <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
          )}
          {view === 'overview' && isManager && sellers.length > 1 && (
            <select
              className="select"
              value={compareSubject}
              onChange={(e) => setCompareSeller(e.target.value)}
              aria-label="Välj säljare att jämföra"
            >
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>Jämför: {s.display_name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="ll-actions">
          {isManager && view === 'analys' && (
            <Link href="/radar?view=twin" className="btn btn-sm btn-ghost">
              <Icon name="sliders" size={14} /> Digital Twin
            </Link>
          )}
          {isManager && (
            <>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => void copyWeeklyDigest()}>
                <Icon name="copy" size={14} /> Veckobrev
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModal({ scope: 'team' })}>
                <Icon name="target" size={14} /> Teammål
              </button>
            </>
          )}
        </div>
      </div>

      {view === 'overview' ? (
        <>
          {/* Team Strip */}
          <section className="ll-strip" aria-label="Lagets totalsummering">
            <div className="ll-strip-item">
              <span className="ll-strip-label">Teamets sälj</span>
              <span className="ll-strip-val">
                <AnimatedNumber value={teamSales} /> <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)}</small>
              </span>
              <span className="ll-strip-sub" style={{ color: 'var(--aqua-2)' }}>{teamSalesPct}% uppfyllt</span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Teamets TB</span>
              <span className="ll-strip-val"><AnimatedNumber value={teamTb} format={(n) => fmtMoney(n)} /></span>
              <span className="ll-strip-sub">{teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}</span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Bästa säljdag i månaden</span>
              <span className="ll-strip-val">{bestMonthDay ? `${fmt(bestMonthDay.sales)} st` : '—'}</span>
              <span className="ll-strip-sub">
                {bestMonthDay ? `${dateLabel(bestMonthDay.entry_date)} · ${fmtMoney(bestMonthDay.tb_sek)}` : `${workdaysInMonth(selectedMonth)} arbetsdagar`}
              </span>
            </div>
            <div className="ll-strip-item">
              <span className="ll-strip-label">Ledning</span>
              <span className="ll-strip-val" style={{ fontSize: 16, marginTop: 4 }}>{managers.map((m) => m.display_name).join(' · ')}</span>
              <span className="ll-strip-sub">Chefer</span>
            </div>
          </section>

          {teamVsMe.multiSeller && (
            <TeamVsMeCard
              summary={teamVsMe}
              monthLabelText={monthLabel(selectedMonth)}
              targetSales={resolvedGoals.team.sales_target}
            />
          )}

          {/* Utvecklad Teamöversikt-bubbla: måltakt, nyckeltal, prognos & lagets säljare */}
          <section className="card ll-team-pulse-card" aria-label="Teamöversikt och måltakt">
            <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="ll-kicker aqua">Teamöversikt · {monthLabel(selectedMonth)}</span>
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

            {sellerRows.length > 0 && (
              <div style={{ marginTop: 6, paddingTop: 14, borderTop: '1px solid rgba(255, 255, 255, 0.07)' }}>
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <span className="ll-kicker">Säljare i teamet ({sellerRows.length})</span>
                  <span className="muted num" style={{ fontSize: 12 }}>{monthLabel(selectedMonth)}</span>
                </div>
                <div className="ll-team-dash-grid">
                  {sellerRows.map((row) => {
                    const rowNeed = requiredDailyRate({
                      current: row.sales,
                      target: row.salesTarget,
                      remainingWorkdays: teamRemainingWorkdays,
                    });
                    return (
                      <div key={row.username} className={`ll-team-dash-seller ${row.username === me.username ? 'is-me' : ''}`}>
                        <div className="row-between" style={{ gap: 8 }}>
                          <div className="row" style={{ gap: 9, minWidth: 0 }}>
                            <Avatar name={row.display_name} role="seller" size="sm" />
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 13.5, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {row.display_name}{row.username === me.username ? ' (du)' : ''}
                              </strong>
                              <span className="muted num" style={{ fontSize: 11.5 }}>
                                {row.days} loggade dgr{row.salesPerDay != null ? ` · ${f1(row.salesPerDay)}/dag` : ''}
                              </span>
                            </div>
                          </div>
                          <Badge tone={row.salesPct >= 100 ? 'mint' : 'aqua'}>{row.salesPct}%</Badge>
                        </div>

                        <Progress value={row.salesPct} tone="aqua" />

                        <div className="row-between num" style={{ fontSize: 12, color: 'var(--tx-2)' }}>
                          <span><b>{fmt(row.sales)}</b> / {fmt(row.salesTarget)} sälj</span>
                          <span style={{ color: 'var(--aqua-2)', fontWeight: 600 }}>{fmtMoney(row.tb)}</span>
                        </div>

                        <div className="row-between" style={{ gap: 6, alignItems: 'center', marginTop: 2 }}>
                          <span className="muted num" style={{ fontSize: 11 }}>
                            {rowNeed.done
                              ? 'Målet nått!'
                              : rowNeed.perDay != null
                                ? `Behov ${f1(rowNeed.perDay)}/dag · ${row.salesPerHour != null ? `${f1(row.salesPerHour)}/h` : `${fmt(rowNeed.remaining)} kvar`}`
                                : `${fmt(rowNeed.remaining)} kvar`}
                          </span>
                          {(isManager || row.username === me.username) && (
                            <div className="row" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-xs btn-ghost"
                                onClick={() => setDnaSellerUsername(row.username)}
                              >
                                DNA
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs btn-ghost"
                                onClick={() => setGoalModal({ scope: 'personal', username: row.username })}
                              >
                                <Icon name="edit" size={12} /> Mål
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {sellerDna && (
            <SellerDnaPanel
              profile={sellerDna}
              sellerChoices={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
              onSelectSeller={(u) => setDnaSellerUsername(u)}
            />
          )}

          {/* Manager-only coverage check */}
          {isManager && managerCoverage && (
            <section className="card" aria-label="Chefens aktivitets- och täckningskontroll">
              <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <span className="ll-kicker gold">Chefsöversikt · Aktivitetskontroll</span>
                  <h2 style={{ fontSize: 16.5, fontWeight: 650, marginTop: 3 }}>
                    Täckning &amp; lågaktivitetsdagar i {monthLabel(selectedMonth)}
                  </h2>
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Badge tone={managerCoverage.totalMissingWorkdays === 0 ? 'mint' : 'gold'}>
                    {managerCoverage.overallCoveragePct != null
                      ? `${managerCoverage.overallCoveragePct}% arbetsdagar loggade`
                      : 'Månaden har inte börjat'}
                  </Badge>
                  {managerCoverage.totalZeroSalesDays > 0 && (
                    <Badge tone="default">{managerCoverage.totalZeroSalesDays} dagar med 0 sälj</Badge>
                  )}
                </div>
              </div>

              <div className="manager-coverage-grid">
                {managerCoverage.sellers.map((cov) => (
                  <div key={cov.username} className="manager-coverage-card">
                    <div className="row-between" style={{ gap: 8, marginBottom: 6 }}>
                      <strong style={{ fontSize: 14 }}>{cov.displayName}</strong>
                      <span
                        className="num"
                        style={{
                          fontSize: 12.5,
                          fontWeight: 650,
                          color:
                            cov.coveragePct == null
                              ? 'var(--mu)'
                              : cov.coveragePct >= 90
                                ? 'var(--mint)'
                                : 'var(--gold)',
                        }}
                      >
                        {cov.elapsedWorkdays > 0 ? `${cov.loggedWorkdays}/${cov.elapsedWorkdays} dgr` : 'Ej startad'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--tx-2)', lineHeight: 1.5 }}>
                      {cov.elapsedWorkdays === 0 ? (
                        'Inga passerade arbetsdagar ännu.'
                      ) : cov.missingDates.length === 0 ? (
                        <span style={{ color: 'var(--mint)' }}>100% inrapporterad t.o.m. senaste arbetsdag.</span>
                      ) : (
                        <span>
                          <b>{cov.missingDates.length} ologgade arbetsdagar:</b>{' '}
                          {cov.missingDates.slice(-4).map((d) => dateLabel(d)).join(', ')}
                          {cov.missingDates.length > 4 ? ` (+${cov.missingDates.length - 4} till)` : ''}
                        </span>
                      )}
                    </div>
                    <div className="row-between" style={{ marginTop: 8, fontSize: 11.5, color: 'var(--mu)' }}>
                      <span>
                        {cov.lastLoggedDate ? `Senaste logg: ${dateLabel(cov.lastLoggedDate)}` : 'Ingen logg i månaden'}
                      </span>
                      {cov.zeroSalesDates.length > 0 && (
                        <span style={{ color: 'var(--gold)' }}>{cov.zeroSalesDates.length} noll-dag</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Factual Weekly Table */}
          {weeklyGrid && (
            <section className="card" aria-label="Veckans tabell per säljare">
              <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span className="ll-kicker aqua">Arbetsvecka · {weeklyGrid.rangeLabel}</span>
                  <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Daglig översikt per säljare</h2>
                </div>
                <Badge tone="aqua">{weeklyGrid.weekKey}</Badge>
              </div>
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Säljare</th>
                      {weeklyGrid.days.map((d) => <th key={d.date} className="r">{d.label}</th>)}
                      <th className="r">Totalt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyGrid.sellers.map((s, si) => (
                      <tr key={s.username}>
                        <td><b>{s.display_name}</b></td>
                        {weeklyGrid.days.map((d) => (
                          <td key={d.date} className="r num">
                            {d.future ? '·' : d.values[si] == null ? '—' : fmt(d.values[si]!)}
                          </td>
                        ))}
                        <td className="r num"><b>{fmt(s.week)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {/* Historical Highs & Teamets analys — zero duplication with Översikt or Dashboard */}
          <section aria-label="Historiska toppnoteringar">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 16, fontWeight: 650 }}>Lagets historiska toppnoteringar</h2>
              <Badge>Hela historiken</Badge>
            </div>
            <div className="ll-strip">
              <div className="ll-strip-item">
                <span className="ll-strip-label">Bästa enskilda dag</span>
                <span className="ll-strip-val">{records.bestDay ? `${fmt(records.bestDay.sales)} st` : '—'}</span>
                <span className="ll-strip-sub">
                  {records.bestDay
                    ? `${records.bestDay.display_name} · ${dateLabel(records.bestDay.entry_date)}`
                    : 'Inga loggade dagar än'}
                </span>
              </div>
              <div className="ll-strip-item">
                <span className="ll-strip-label">Bästa månad</span>
                <span className="ll-strip-val">{records.bestMonth ? `${fmt(records.bestMonth.sales)} st` : '—'}</span>
                <span className="ll-strip-sub">
                  {records.bestMonth
                    ? `${monthLabel(records.bestMonth.month_key)} · ${fmtMoney(records.bestMonth.tb_sek)}`
                    : '—'}
                </span>
              </div>
              <div className="ll-strip-item">
                <span className="ll-strip-label">Total laghistorik</span>
                <span className="ll-strip-val">{fmt(records.lifetime.sales)} st</span>
                <span className="ll-strip-sub">{fmtMoney(records.lifetime.tb)}</span>
              </div>
              <div className="ll-strip-item">
                <span className="ll-strip-label">Aktiva loggade dagar</span>
                <span className="ll-strip-val">{fmt(records.lifetime.days)}</span>
                <span className="ll-strip-sub">Ackumulerat i databasen</span>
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

          <HourlyPerformanceCard
            teamEntries={analysisEntries}
            sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
            today={today}
            dailyGoalSales={resolvedGoals.team.sales_target / workdays}
            canEdit={!isManager}
            defaultFilter="team"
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

          <TeamConnectionsCard report={connectionsReport} />

          <div className="grid g-2">
            <PredictivePerformanceCard report={predictiveReport} />
            <MomentumCard profiles={momentumProfiles} />
          </div>
        </>
      )}

      {goalModal && editingTarget && (
        <MonthlyGoalModal
          open
          onClose={() => setGoalModal(null)}
          monthKey={selectedMonth}
          scope={goalModal.scope}
          username={goalModal.username}
          displayName={
            goalModal.scope === 'personal'
              ? sellers.find((s) => s.username === goalModal.username)?.display_name
              : undefined
          }
          initialSales={editingTarget.sales_target}
          initialTb={editingTarget.tb_target}
          initialNote={editingTarget.goal_note}
          onSaved={async () => {
            await reload();
            toast('Månadsmålet är uppdaterat.');
          }}
        />
      )}
    </div>
  );
}
