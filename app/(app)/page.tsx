'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { DailyFocusSection } from '@/components/daily-focus';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { KpiSparkCard } from '@/components/kpi-spark-card';
import { SprintCompassCard } from '@/components/sprint-compass';
import { DailySalesRhythmCard } from '@/components/daily-rhythm';
import { useQuickPlus } from '@/components/use-quick-plus';
import {
  buildBenchmarks,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
  computeTeamVsMe,
} from '@/lib/analytics';
import { openWorkdays } from '@/lib/analysis';
import {
  addDays,
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  formatPublicTeamActivity,
  isWorkday,
  monthBounds,
  monthLabel,
  pct,
  todayISO,
  weekMonday,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import { buildShiftCompass, buildWeeklySprint } from '@/lib/compass';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildDayStandupText } from '@/lib/report';
import { requiredDailyRate } from '@/lib/simulator';
import type { Entry, Goals } from '@/lib/types';

export default function DashboardPage() {
  const { me, data, loading, openRegister, toast } = useApp();
  const { plus, busy: plussing } = useQuickPlus();
  const isManager = me.role === 'manager';
  const today = data?.now?.slice(0, 10) || todayISO();
  const curMonth = currentMonthKey();
  const bounds = useMemo(() => monthBounds(curMonth), [curMonth]);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const primarySeller = sellers[0] || data?.team[0];

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], curMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, curMonth, data?.team, baselineByUser],
  );

  // Dagens siffror
  const todayEntries = useMemo(
    () =>
      isManager
        ? allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today)
        : (data?.myEntries || []).filter((e) => e.entry_date === today),
    [isManager, allEntries, sellers, data?.myEntries, today],
  );
  const todaySales = todayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const todayTb = todayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const todayHours = todayEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
  const todayCalls = todayEntries.reduce((s, e) => s + Number(e.calls || 0), 0);
  const teamTodayEntries = useMemo(
    () => allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today),
    [allEntries, sellers, today],
  );
  const myTodayRow = !isManager ? data?.myEntries.find((e) => e.entry_date === today) || null : null;

  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, sellers, bounds],
  );
  const teamSales = teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTb = teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const teamSalesPct = pct(teamSales, resolvedGoals.team.sales_target);
  const teamTbPct = pct(teamTb, resolvedGoals.team.tb_target);

  const mySubjectUsername = isManager ? primarySeller?.username || 'stille' : me.username;
  const mySubjectName = isManager ? primarySeller?.display_name || 'Stille' : me.display_name;
  const mySourceEntries = (isManager ? primarySeller?.entries || [] : data?.myEntries || []) as Entry[];
  const myTodayEntries = useMemo(
    () => mySourceEntries.filter((e) => e.entry_date === today),
    [mySourceEntries, today],
  );
  const myMonthEntries = useMemo(
    () => mySourceEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end),
    [mySourceEntries, bounds],
  );
  const mySales = myMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const myTb = myMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const personalTarget = resolvedGoals.personal[mySubjectUsername] || {
    sales_target: primarySeller?.goals.monthly_sales || 140,
    tb_target: primarySeller?.goals.monthly_tb || 60000,
  };
  const mySalesPct = pct(mySales, personalTarget.sales_target);

  const workdays = Math.max(1, workdaysInMonth(curMonth));
  const elapsed = Math.max(1, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today));
  const remainingDays = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
  const expectedPacePct = pct(elapsed, workdays);

  // Huvudmål i månadsöverblicken (Team för chefer, Personligt för säljare)
  const heroSales = isManager ? teamSales : mySales;
  const heroTb = isManager ? teamTb : myTb;
  const heroSalesTarget = isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target;
  const heroTbTarget = isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target;
  const heroSalesPct = pct(heroSales, heroSalesTarget);
  const heroTbPct = pct(heroTb, heroTbTarget);
  const heroEntries = isManager ? teamMonthEntries : myMonthEntries;

  const heroForecast = useMemo(
    () =>
      computeMonthlyForecast({
        entries: heroEntries,
        currentSales: heroSales,
        currentTb: heroTb,
        targetSales: heroSalesTarget,
        targetTb: heroTbTarget,
        elapsedWorkdays: elapsed,
        totalWorkdays: workdays,
        remainingWorkdays: remainingDays,
      }),
    [heroEntries, heroSales, heroTb, heroSalesTarget, heroTbTarget, elapsed, workdays, remainingDays],
  );

  const heroNeed = requiredDailyRate({ current: heroSales, target: heroSalesTarget, remainingWorkdays: remainingDays });
  const heroAvgTb = heroSales > 0 ? Math.round(heroTb / heroSales) : null;
  const paceDiffPct = heroSalesPct - expectedPacePct;

  const teamVsMe = useMemo(
    () =>
      computeTeamVsMe({
        subjectUsername: mySubjectUsername,
        members: data?.team || [],
        start: bounds.start,
        end: bounds.end,
      }),
    [mySubjectUsername, data?.team, bounds],
  );

  const monthHourSummary = useMemo(
    () =>
      computeSalesPerHourSummary({
        entries: isManager ? teamMonthEntries : myMonthEntries,
        heroBaseStatus: data?.heroBaseStatus,
      }),
    [isManager, teamMonthEntries, myMonthEntries, data?.heroBaseStatus],
  );

  const teamNeed = requiredDailyRate({ current: teamSales, target: resolvedGoals.team.sales_target, remainingWorkdays: remainingDays });
  const myNeed = requiredDailyRate({ current: mySales, target: personalTarget.sales_target, remainingWorkdays: remainingDays });

  // Respektera explicita dag- & veckomål från /goals (user_goals) när de finns satta
  const subjectUserGoals = isManager ? primarySeller?.goals : (data?.team || []).find((m) => m.username === me.username)?.goals;
  const sellerWeeklySum = sellers.reduce((sum, s) => sum + Number(s.goals?.weekly_sales || 0), 0);
  const sellerWeeklyTbSum = sellers.reduce((sum, s) => sum + Number(s.goals?.weekly_tb || 0), 0);
  const sellerDailySum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_sales || 0), 0);
  const sellerDailyTbSum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_tb || 0), 0);

  const fallbackDailySales = isManager
    ? sellerDailySum > 0
      ? sellerDailySum
      : Math.max(1, Math.round(resolvedGoals.team.sales_target / workdays))
    : subjectUserGoals?.daily_sales && subjectUserGoals.daily_sales > 0
      ? subjectUserGoals.daily_sales
      : Math.max(1, Math.round(personalTarget.sales_target / workdays));

  const fallbackDailyTb = isManager
    ? sellerDailyTbSum > 0
      ? sellerDailyTbSum
      : Math.max(500, Math.round(resolvedGoals.team.tb_target / workdays))
    : subjectUserGoals?.daily_tb && subjectUserGoals.daily_tb > 0
      ? subjectUserGoals.daily_tb
      : Math.max(500, Math.round(personalTarget.tb_target / workdays));

  const dailyTarget = data?.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
    ? data.dailyFocusToday.sales_target
    : fallbackDailySales;
  const dailyTbTarget = data?.dailyFocusToday?.tb_target && data.dailyFocusToday.tb_target > 0
    ? data.dailyFocusToday.tb_target
    : fallbackDailyTb;

  const weeklyTarget = isManager
    ? sellerWeeklySum > 0
      ? sellerWeeklySum
      : Math.max(1, Math.round((resolvedGoals.team.sales_target / workdays) * 5))
    : subjectUserGoals?.weekly_sales && subjectUserGoals.weekly_sales > 0
      ? subjectUserGoals.weekly_sales
      : Math.max(1, Math.round((personalTarget.sales_target / workdays) * 5));

  const weeklyTbTarget = isManager
    ? sellerWeeklyTbSum > 0
      ? sellerWeeklyTbSum
      : Math.max(1000, Math.round((resolvedGoals.team.tb_target / workdays) * 5))
    : subjectUserGoals?.weekly_tb && subjectUserGoals.weekly_tb > 0
      ? subjectUserGoals.weekly_tb
      : Math.max(1000, Math.round((personalTarget.tb_target / workdays) * 5));

  const todayRingPct = Math.min(100, pct(todaySales, dailyTarget));
  const ringCircumference = 2 * Math.PI * 18;
  const ringDashOffset = ringCircumference * (1 - todayRingPct / 100);

  const missingDays = useMemo(
    () => (isManager ? [] : openWorkdays((data?.myEntries || []) as Entry[], today, 5)),
    [isManager, data?.myEntries, today],
  );

  const sprintEntries = useMemo(
    () =>
      isManager
        ? allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username))
        : ((data?.myEntries || []) as Entry[]),
    [isManager, allEntries, sellers, data?.myEntries],
  );

  const mon = weekMonday(today);
  const sun = addDays(mon, 6);
  const weekTbActual = useMemo(
    () => sprintEntries.filter((e) => e.entry_date >= mon && e.entry_date <= sun).reduce((s, e) => s + Number(e.tb_sek || 0), 0),
    [sprintEntries, mon, sun],
  );

  const weeklySprint = useMemo(
    () => buildWeeklySprint(sprintEntries, weeklyTarget, today),
    [sprintEntries, weeklyTarget, today],
  );
  const weekPct = pct(weeklySprint.weekSales, weeklyTarget);

  const shiftCompass = useMemo(
    () =>
      buildShiftCompass(sprintEntries, {
        currentMonthSales: isManager ? teamSales : mySales,
        currentMonthTb: isManager ? teamTb : myTb,
        salesTarget: isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target,
        tbTarget: isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target,
        remainingWorkdays: remainingDays,
        today,
      }),
    [sprintEntries, isManager, teamSales, mySales, teamTb, myTb, resolvedGoals.team, personalTarget, remainingDays, today],
  );

  const benchmarks = useMemo(
    () => buildBenchmarks(sprintEntries, today),
    [sprintEntries, today],
  );

  const remainingToday = Math.max(0, dailyTarget - todaySales);
  const hasTodayActivity = todayEntries.length > 0 || todaySales > 0;
  const vsDailyAvgPct =
    hasTodayActivity && benchmarks.salesPerDay != null && benchmarks.salesPerDay > 0
      ? Math.round(((todaySales - benchmarks.salesPerDay) / benchmarks.salesPerDay) * 100)
      : null;

  const recentTeamActivity = useMemo(
    () =>
      (data?.activity || [])
        .map((a) => formatPublicTeamActivity(a))
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 3),
    [data?.activity],
  );
  const unreadChatCount = data?.chatUnreadCount || 0;

  const sparkSales = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of sprintEntries) map.set(e.entry_date, (map.get(e.entry_date) || 0) + Number(e.sales || 0));
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12).map((x) => x[1]);
  }, [sprintEntries]);

  const sparkCalls = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of sprintEntries) {
      if (e.calls != null) map.set(e.entry_date, (map.get(e.entry_date) || 0) + Number(e.calls));
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12).map((x) => x[1]);
  }, [sprintEntries]);

  const sparkSph = useMemo(() => {
    const map = new Map<string, { sales: number; hours: number }>();
    for (const e of sprintEntries) {
      if (e.hours != null && Number(e.hours) > 0) {
        const cur = map.get(e.entry_date) || { sales: 0, hours: 0 };
        cur.sales += Number(e.sales || 0);
        cur.hours += Number(e.hours);
        map.set(e.entry_date, cur);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([, v]) => Number((v.sales / v.hours).toFixed(2)));
  }, [sprintEntries]);

  async function copyStandup() {
    const text = buildDayStandupText({
      displayName: isManager ? 'Teamet' : me.display_name,
      today,
      todaySales,
      todayTb,
      todayCalls,
      todayHours,
      dailyTarget,
      weekSales: weeklySprint.weekSales,
      weekTarget: weeklySprint.target,
      monthSales: isManager ? teamSales : mySales,
      monthTarget: isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target,
      note: myTodayRow?.note || null,
    });
    try {
      await navigator.clipboard.writeText(text);
      toast('Dagens avstämning är kopierad.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={56} />
        <Skeleton height={168} />
        <div className="grid g-2">
          <Skeleton height={140} />
          <Skeleton height={140} />
        </div>
        <Skeleton height={110} />
      </div>
    );
  }

  const paceHeadline =
    heroSales >= heroSalesTarget
      ? `Månadsmålet för ${monthLabel(curMonth, 'short')} är redan nått (${fmt(heroSales)} av ${fmt(heroSalesTarget)} sälj)!`
      : paceDiffPct >= 4
        ? `Ni ligger ${paceDiffPct}% före planerad takt i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
        : paceDiffPct >= -6
          ? `Rakt i fas med månadstakten i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
          : `Behöver växla upp i ${monthLabel(curMonth, 'short')}: ${heroNeed.perDay != null ? `${f1(heroNeed.perDay)} sälj/dag krävs` : `${fmt(heroNeed.remaining)} sälj kvar`}.`;

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <div className="ll-kicker aqua">
            <span className="live-dot aqua" />
            ÖVERSIKT · {dateLabel(today)}
          </div>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Hej {me.display_name}</h1>
          <p className="ll-subtitle">{paceHeadline}</p>
        </div>

        <div className="ll-actions">
          <div className="ll-ring-wrap" title={`Dagsmål: ${fmt(todaySales)} / ${fmt(dailyTarget)} sälj`}>
            <svg className="ll-ring" viewBox="0 0 44 44" aria-hidden="true">
              <defs>
                <linearGradient id="llDailyRingMint" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <linearGradient id="llDailyRingIce" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#78F0ED" />
                  <stop offset="100%" stopColor="#55DDE0" />
                </linearGradient>
              </defs>
              <circle cx="22" cy="22" r="18" stroke="rgba(255,255,255,0.085)" />
              <circle
                cx="22"
                cy="22"
                r="18"
                stroke={todayRingPct >= 100 ? 'url(#llDailyRingMint)' : 'url(#llDailyRingIce)'}
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            </svg>
            <div style={{ lineHeight: 1.2 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {fmt(todaySales)} / {fmt(dailyTarget)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--mu)' }}>Dagsmål ({todayRingPct}%)</div>
            </div>
          </div>

          <Link href="/goals" className="btn btn-ghost">
            <Icon name="goals" size={15} /> Mål
          </Link>

          {!isManager && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openRegister({ date: today, entry: myTodayRow })}
              >
                <Icon name="plus" size={15} /> {myTodayRow ? 'Uppdatera idag' : 'Registrera idag'}
              </button>
              <button type="button" className="btn" onClick={() => plus()} disabled={plussing}>
                <Icon name="zap" size={14} /> +1 sälj
              </button>
            </>
          )}
        </div>
      </header>

      {/* 1. HUR GÅR MÅNADEN? — Tydlig överblick direkt från start */}
      <section className="card ll-month-hero" aria-label={`Hur går ${monthLabel(curMonth)}?`}>
        <div className="ll-month-hero-head">
          <div>
            <span className="ll-kicker aqua">SÅ GÅR MÅNADEN · {monthLabel(curMonth).toUpperCase()}</span>
            <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
              {isManager ? 'Teamets månadstakt (Sälj & TB)' : 'Din månadstakt (Sälj & TB)'}
            </h2>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Badge tone={heroSalesPct >= expectedPacePct ? 'mint' : paceDiffPct >= -6 ? 'ice' : 'gold'}>
              {heroSales >= heroSalesTarget
                ? 'Månadsmål nått ✓'
                : `${paceDiffPct >= 0 ? '+' : ''}${paceDiffPct}% mot tid i månaden`}
            </Badge>
            <Link href="/goals" className="btn btn-xs btn-ghost">
              <Icon name="edit" size={12} /> Ändra månadsmål
            </Link>
            <Link href="/month" className="btn btn-xs btn-ghost">
              Öppna Månad <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </div>

        <div className="grid g-2" style={{ gap: 16 }}>
          {/* Antal sälj i månaden */}
          <div className="ll-month-hero-card">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="ll-kicker">Antal sälj</span>
              <Badge tone={heroSalesPct >= expectedPacePct ? 'mint' : 'ice'}>{heroSalesPct}%</Badge>
            </div>
            <div className="ll-month-hero-val">
              {fmt(heroSales)} <span className="ll-month-hero-denom">av {fmt(heroSalesTarget)} st</span>
            </div>
            <div className="ll-pace-bar-wrap" title={`Tid passerad i månaden: ${expectedPacePct}%`}>
              <Progress value={heroSalesPct} tone={heroSalesPct >= expectedPacePct ? 'aqua' : 'ice'} />
              <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPacePct)}%` }} />
            </div>
            <div className="row-between" style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
              <span>
                {heroNeed.done
                  ? 'Målet är redan nått!'
                  : heroNeed.perDay != null
                    ? <>Behov: <b style={{ color: 'var(--tx)' }}>{f1(heroNeed.perDay)} sälj/dag</b> ({fmt(remainingDays)} dgr kvar)</>
                    : `${fmt(heroNeed.remaining)} sälj kvar`}
              </span>
              {heroForecast?.projectedSales != null && (
                <span>
                  Prognos: <b style={{ color: 'var(--aqua)' }}>~{fmt(heroForecast.projectedSales)} st</b>
                </span>
              )}
            </div>
          </div>

          {/* TB i månaden */}
          <div className="ll-month-hero-card">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="ll-kicker mint">TB denna månad</span>
              <Badge tone={heroTbPct >= expectedPacePct ? 'mint' : 'default'}>{heroTbPct}%</Badge>
            </div>
            <div className="ll-month-hero-val" style={{ color: 'var(--mint)' }}>
              {fmtMoney(heroTb)} <span className="ll-month-hero-denom">av {fmtMoney(heroTbTarget)}</span>
            </div>
            <div className="ll-pace-bar-wrap" title={`Tid passerad i månaden: ${expectedPacePct}%`}>
              <Progress value={heroTbPct} tone="aqua" />
              <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPacePct)}%` }} />
            </div>
            <div className="row-between" style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
              <span>
                {heroAvgTb != null
                  ? <>Snitt/sälj: <b style={{ color: 'var(--tx)' }}>{fmtMoney(heroAvgTb)}</b></>
                  : `Dag ${elapsed} av ${workdays} arbetsdagar (${expectedPacePct}%)`}
              </span>
              {heroForecast?.projectedTb != null && (
                <span>
                  Prognos: <b style={{ color: 'var(--mint)' }}>~{fmtMoney(heroForecast.projectedTb)}</b>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. VECKA & IDAG — Snabb överblick över kortsiktiga mål */}
      <section className="grid g-2" aria-label="Vecka och idag">
        <div className="card ll-quick-period-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="ll-kicker ice">Denna vecka (Mån–Fre)</span>
            <Badge tone={weekPct >= 100 ? 'mint' : 'ice'}>{weekPct}%</Badge>
          </div>
          <div className="row-between" style={{ alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <div style={{ fontSize: 22, fontWeight: 720, letterSpacing: '-0.02em' }}>
              {fmt(weeklySprint.weekSales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(weeklyTarget)} sälj</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--mint)' }}>
              {fmtMoney(weekTbActual)} <span style={{ color: 'var(--mu)', fontWeight: 400 }}>/ {fmtMoney(weeklyTbTarget)}</span>
            </span>
          </div>
          <Progress value={weekPct} tone={weekPct >= 100 ? 'aqua' : 'ice'} />
          <div className="ll-week-dots" style={{ marginTop: 12 }}>
            {weeklySprint.days.slice(0, 5).map((d) => (
              <div key={d.iso} className={`ll-week-dot ${d.isToday ? 'today' : ''} ${(d.sales ?? 0) > 0 ? 'hit' : ''}`}>
                <span className="ll-week-dot-lbl">{d.label}</span>
                <span className="ll-week-dot-val">{(d.sales ?? 0) > 0 ? d.sales : '–'}</span>
              </div>
            ))}
          </div>
          <div className="row-between" style={{ marginTop: 10 }}>
            <span className="muted" style={{ fontSize: 12 }}>
              {weeklySprint.weekSales >= weeklyTarget
                ? 'Veckomålet är nått!'
                : `${fmt(Math.max(0, weeklyTarget - weeklySprint.weekSales))} sälj kvar i veckan`}
            </span>
            <Link href="/goals" className="ll-quick-cta">
              Ändra veckomål <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </div>

        <div className="card ll-quick-period-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="ll-kicker mint">Idag · {dateLabel(today)}</span>
            <Badge tone={todayRingPct >= 100 ? 'mint' : 'default'}>{todayRingPct}%</Badge>
          </div>
          <div className="row-between" style={{ alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <div style={{ fontSize: 22, fontWeight: 720, letterSpacing: '-0.02em' }}>
              {fmt(todaySales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(dailyTarget)} sälj</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--mint)' }}>
              {fmtMoney(todayTb)} <span style={{ color: 'var(--mu)', fontWeight: 400 }}>/ {fmtMoney(dailyTbTarget)}</span>
            </span>
          </div>
          <Progress value={todayRingPct} tone="aqua" />
          <div className="ll-kv-list" style={{ marginTop: 10 }}>
            <div className="ll-kv">
              <span>Status idag</span>
              <b>
                {hasTodayActivity
                  ? remainingToday > 0
                    ? `${fmt(remainingToday)} kvar till dagsmål`
                    : `Dagsmål nått${todaySales > dailyTarget ? ` (+${fmt(todaySales - dailyTarget)})` : ''}`
                  : 'Ej loggad ännu'}
              </b>
            </div>
            <div className="ll-kv">
              <span>Samtal &amp; tempo idag</span>
              <b>
                {todayCalls > 0 ? `${fmt(todayCalls)} samtal` : '— samtal'}
                {todayHours > 0 ? ` · ${f1(todaySales / todayHours)} sälj/h` : ''}
              </b>
            </div>
          </div>
          <div className="row-between" style={{ marginTop: 10 }}>
            {!isManager ? (
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => openRegister({ date: today, entry: myTodayRow })}
              >
                <Icon name="edit" size={12} /> {myTodayRow ? 'Redigera idag' : 'Logga idag'}
              </button>
            ) : (
              <span className="muted" style={{ fontSize: 12 }}>Standardmål per arbetsdag</span>
            )}
            <Link href="/goals" className="ll-quick-cta">
              Ändra dagsmål <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. DAGENS FOKUS & JULKALENDERN */}
      <DailyFocusSection
        todaySales={todaySales}
        todayTb={todayTb}
        defaultSalesTarget={fallbackDailySales}
        defaultTbTarget={fallbackDailyTb}
      />

      {data?.dailyMissionBridge && (
        <section className="card ll-mission-bridge" aria-label="Julkalendern snabblänk">
          <div className="ll-mission-bridge-inner">
            <div style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span className="ll-kicker aqua">JULKALENDERN</span>
              </div>
              {data.dailyMissionBridge.viewerRole === 'seller' && data.dailyMissionBridge.revealed ? (
                <div style={{ fontSize: 14, color: 'var(--tx)' }}>
                  <strong>Morgondagens arbetspass ({dateLabel(data.dailyMissionBridge.missionDate)}):</strong>{' '}
                  {data.dailyMissionBridge.shiftLabel} ({data.dailyMissionBridge.workHours} h) ·{' '}
                  <span style={{ color: 'var(--aqua)', fontWeight: 600 }}>
                    {data.dailyMissionBridge.salesTarget} avtal
                  </span>{' '}
                  · Fokus: {data.dailyMissionBridge.focusTitle}
                </div>
              ) : data.dailyMissionBridge.revealed ? (
                <div style={{ fontSize: 14, color: 'var(--tx)' }}>
                  <strong>Dagens lucka ({dateLabel(data.dailyMissionBridge.missionDate)}):</strong>{' '}
                  {data.dailyMissionBridge.shiftLabel} ({data.dailyMissionBridge.workHours} h) ·{' '}
                  <span style={{ color: 'var(--aqua)', fontWeight: 600 }}>
                    {data.dailyMissionBridge.salesTarget} avtal
                  </span>{' '}
                  · Fokus: {data.dailyMissionBridge.focusTitle}
                </div>
              ) : (
                <div style={{ fontSize: 14, color: 'var(--tx-2)' }}>
                  Dagens lucka i Julkalendern låses upp kl <strong>10:00 svensk tid</strong>.
                </div>
              )}
            </div>
            <Link href="/advent" className="btn btn-sm btn-primary" style={{ flexShrink: 0 }}>
              Öppna Julkalendern <Icon name="arrow-right" size={13} />
            </Link>
          </div>
        </section>
      )}

      {/* 4. DAGENS DETALJ-PULS & JÄMFÖRELSE */}
      <section className="kpi-spark-grid" aria-label="Dagens live-puls">
        <KpiSparkCard
          label="Sälj idag"
          value={todaySales}
          tone={remainingToday === 0 && hasTodayActivity ? 'mint' : 'aqua'}
          highlight={remainingToday === 0 && hasTodayActivity}
          delta={vsDailyAvgPct != null ? `${vsDailyAvgPct >= 0 ? '+' : ''}${vsDailyAvgPct}% vs snitt` : undefined}
          deltaTone={vsDailyAvgPct != null ? (vsDailyAvgPct >= 0 ? 'up' : 'down') : undefined}
          series={sparkSales}
          sub={
            <>
              <span className="num">/ {fmt(dailyTarget)} mål · </span>
              <span style={remainingToday === 0 && hasTodayActivity ? { color: 'var(--mint)' } : undefined}>
                {hasTodayActivity
                  ? remainingToday > 0
                    ? `${fmt(remainingToday)} kvar till dagsmål`
                    : `Dagsmål nått${todaySales > dailyTarget ? ` (+${fmt(todaySales - dailyTarget)})` : ''}`
                  : `Ej loggad ännu`}
              </span>
            </>
          }
        />

        <KpiSparkCard
          label="Samtal idag"
          value={todayCalls}
          format={(n) => (todayCalls > 0 ? fmt(n) : '—')}
          tone="violet"
          series={sparkCalls}
          sub={
            todayCalls > 0 && todayHours > 0
              ? `${f1(todayCalls / todayHours)} samtal/h idag`
              : 'Via logg eller HeroBase'
          }
        />

        <KpiSparkCard
          label="Sälj / timme"
          value={todayHours > 0 ? todaySales / todayHours : (monthHourSummary.salesPerHour ?? 0)}
          format={(n) => (todayHours > 0 || monthHourSummary.salesPerHour != null ? f1(n) : '—')}
          tone="aqua"
          series={sparkSph}
          sub={
            todayHours > 0
              ? `Idag (${f1(todayHours)} h)`
              : `Månadssnitt (${monthLabel(curMonth, 'short')})`
          }
        />

        <KpiSparkCard
          label="Idag vs dagssnitt"
          value={vsDailyAvgPct != null ? vsDailyAvgPct : (benchmarks.salesPerDay ?? 0)}
          format={(n) =>
            vsDailyAvgPct != null
              ? `${n >= 0 ? '+' : ''}${Math.round(n)}%`
              : benchmarks.salesPerDay != null
                ? f1(n)
                : '—'
          }
          tone={vsDailyAvgPct != null ? (vsDailyAvgPct >= 0 ? 'mint' : 'amber') : 'neutral'}
          delta={benchmarks.recentDays > 0 ? `${benchmarks.recentDays} dgr` : undefined}
          deltaTone="neutral"
          series={sparkSales}
          sub={
            benchmarks.salesPerDay != null
              ? `30d-snitt: ${f1(benchmarks.salesPerDay)} sälj/dag (${benchmarks.recentDays} dgr)`
              : 'Behöver minst 1 tidigare dag'
          }
        />
      </section>

      {/* 5. SNABBGENVÄGAR TILL FÖRDJUPNING */}
      <section className="grid g-2" aria-label="Snabbstatus för månad och team">
        <Link href="/month" className="card hover ll-quick-link-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="ll-kicker ice">{isManager ? `${mySubjectName} · ${monthLabel(curMonth, 'short')}` : `Månadsanalys · ${monthLabel(curMonth, 'short')}`}</span>
            <Badge tone={mySalesPct >= expectedPacePct ? 'mint' : 'ice'}>{mySalesPct}%</Badge>
          </div>
          <div className="row-between" style={{ marginBottom: 8, alignItems: 'baseline' }}>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {fmt(mySales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)} sälj</span>
            </div>
            <span className="ll-quick-cta">
              Öppna Månad <Icon name="arrow-right" size={13} />
            </span>
          </div>
          <Progress value={mySalesPct} tone="ice" />
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            {myNeed.done
              ? 'Månadsmålet är nått!'
              : myNeed.perDay != null
                ? `Behov: ${f1(myNeed.perDay)} sälj/dag (${fmt(remainingDays)} arbetsdagar kvar)`
                : `${fmt(myNeed.remaining)} sälj kvar till mål`}
          </div>
        </Link>

        <Link href="/team" className="card hover ll-quick-link-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="ll-kicker mint">Teamöversikt · {monthLabel(curMonth, 'short')}</span>
            <Badge tone={teamSalesPct >= expectedPacePct ? 'mint' : 'default'}>{teamSalesPct}%</Badge>
          </div>
          <div className="row-between" style={{ marginBottom: 8, alignItems: 'baseline' }}>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {fmt(teamSales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)} sälj</span>
            </div>
            <span className="ll-quick-cta">
              Öppna Team <Icon name="arrow-right" size={13} />
            </span>
          </div>
          <Progress value={teamSalesPct} />
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            {teamVsMe.multiSeller && teamVsMe.salesDeltaPct != null
              ? `${teamVsMe.salesDeltaPct >= 0 ? '+' : ''}${teamVsMe.salesDeltaPct}% jämfört med teamsnitt`
              : teamNeed.done
                ? 'Teammålet är nått!'
                : teamNeed.perDay != null
                  ? `Teambehov: ${f1(teamNeed.perDay)} sälj/dag (${fmt(teamTbPct)}% av TB-mål)`
                  : `${fmt(teamNeed.remaining)} sälj kvar i teamet`}
          </div>
        </Link>
      </section>

      <SprintCompassCard
        sprint={weeklySprint}
        compass={shiftCompass}
        canEdit={!isManager}
        onSelectDay={(iso) => {
          const existing = (data?.myEntries || []).find((e) => e.entry_date === iso) || null;
          openRegister({ date: iso, entry: existing });
        }}
        onCopyStandup={() => void copyStandup()}
      />

      <DailySalesRhythmCard
        todayEntries={myTodayEntries}
        periodEntries={isManager ? teamMonthEntries : myMonthEntries}
        teamTodayEntries={teamTodayEntries}
        teamPeriodEntries={teamMonthEntries}
        periodLabel={monthLabel(curMonth, 'short')}
        subjectLabel={isManager ? mySubjectName : 'Jag'}
        isManager={isManager}
      />

      {!isManager && missingDays.length > 0 && (
        <div className="ll-missing-inline" aria-label="Ologgade arbetsdagar">
          <span style={{ fontSize: 12, color: 'var(--mu)' }}>Ologgade arbetsdagar:</span>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {missingDays.map((iso) => (
              <button key={iso} type="button" className="cc-preset-btn" onClick={() => openRegister({ date: iso })}>
                + {dateLabel(iso)}
              </button>
            ))}
          </div>
        </div>
      )}

      {(recentTeamActivity.length > 0 || unreadChatCount > 0) && (
        <section className="ll-activity-strip" aria-label="Teamets aktivitet">
          <div className="ll-activity-head">
            <span className="ll-kicker">Teamets aktivitet</span>
            <div className="row" style={{ gap: 8 }}>
              <Link href="/team/chat" className="btn btn-xs btn-ghost">
                <Icon name="comments" size={12} />
                {unreadChatCount > 0 ? `Gruppchatt (${unreadChatCount} olästa)` : 'Gruppchatt'}
              </Link>
              <Link href="/team" className="btn btn-xs btn-ghost">
                Teamöversikt →
              </Link>
            </div>
          </div>
          {recentTeamActivity.length > 0 && (
            <div className="ll-activity-list">
              {recentTeamActivity.map((act) => (
                <div key={act.id} className="ll-activity-item">
                  <span className="ll-activity-dot" aria-hidden="true" />
                  <span className="ll-activity-text">
                    <b>{act.actorName}</b> {act.summary}
                  </span>
                  {act.when && <span className="ll-activity-when">{act.when}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
