'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { FocusModeView } from '@/components/focus-mode';
import { DailyBrainCard } from '@/components/daily-brain-card';
import { SpotlightSurface } from '@/components/experience-primitives';
import { TelemetryCore3D } from '@/components/three/telemetry-core-3d';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import { useQuickPlus } from '@/components/use-quick-plus';
import { buildDailyBrain } from '@/lib/ascension';
import {
  buildBenchmarks,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
} from '@/lib/analytics';
import {
  addDays,
  currentMonthKey,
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
import { buildWeeklySprint } from '@/lib/compass';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildSalesRadarData, computeHoursIntegrityLedger } from '@/lib/evolution-engine';
import { requiredDailyRate } from '@/lib/simulator';
import type { Entry, Goals } from '@/lib/types';

type DashTabId = 'overview' | 'team' | 'priorities';

const DASH_TABS: { id: DashTabId; label: string; sub: string; icon: 'zap' | 'team' | 'sparkles' }[] = [
  { id: 'overview', label: 'Översikt', sub: 'Idag, denna vecka, månad och teamets nyckeltal', icon: 'zap' },
  { id: 'team', label: 'Säljare & Händelser', sub: 'Individuell månadsstatus och senaste aktivitet i teamet', icon: 'team' },
  { id: 'priorities', label: 'Dagens prioriteringar', sub: 'Konkreta nästa steg baserade på dagens siffror', icon: 'sparkles' },
];

export default function DashboardPage() {
  const { me, data, loading, openRegister, focusMode, setFocusMode, motionMode, reducedMotion, sound } = useApp();
  const { plus, busy: plussing } = useQuickPlus();
  const [activeTab, setActiveTab] = useState<DashTabId>('overview');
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
  const myTodayRow = !isManager ? data?.myEntries.find((e) => e.entry_date === today) || null : null;

  // Månadens siffror
  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, sellers, bounds],
  );
  const teamSales = teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTb = teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const mySubjectUsername = isManager ? primarySeller?.username || 'stille' : me.username;
  const mySourceEntries = (isManager ? primarySeller?.entries || [] : data?.myEntries || []) as Entry[];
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

  const workdays = Math.max(1, workdaysInMonth(curMonth));
  const elapsed = Math.max(1, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today));
  const remainingDays = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
  const expectedPacePct = pct(elapsed, workdays);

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
  const paceDiffPct = heroSalesPct - expectedPacePct;

  const monthHourSummary = useMemo(
    () =>
      computeSalesPerHourSummary({
        entries: isManager ? teamMonthEntries : myMonthEntries,
        heroBaseStatus: data?.heroBaseStatus,
      }),
    [isManager, teamMonthEntries, myMonthEntries, data?.heroBaseStatus],
  );

  // Explicita dag- & veckomål från /goals (user_goals)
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

  const todayPct = Math.min(100, pct(todaySales, dailyTarget));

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
        .slice(0, 4),
    [data?.activity],
  );
  const unreadChatCount = data?.chatUnreadCount || 0;

  const teamSellerStats = useMemo(() => {
    return sellers
      .map((s) => {
        const sEntries = (s.entries as Entry[]).filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
        const sSales = sEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const sTb = sEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
        const sTodaySales = sEntries
          .filter((e) => e.entry_date === today)
          .reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const sTarget =
          resolvedGoals.personal[s.username]?.sales_target ??
          s.goals.monthly_sales ??
          140;
        const sPct = pct(sSales, sTarget);
        const sNeed = requiredDailyRate({ current: sSales, target: sTarget, remainingWorkdays: remainingDays });
        return {
          username: s.username,
          displayName: s.display_name,
          sales: sSales,
          tb: sTb,
          todaySales: sTodaySales,
          loggedDays: sEntries.length,
          target: sTarget,
          pct: sPct,
          need: sNeed,
        };
      })
      .sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  }, [sellers, bounds, today, resolvedGoals.personal, remainingDays]);

  const teamTotalPct = pct(teamSales, resolvedGoals.team.sales_target);
  const teamTbTotalPct = pct(teamTb, resolvedGoals.team.tb_target);
  const teamTodaySales = useMemo(
    () => teamSellerStats.reduce((s, r) => s + r.todaySales, 0),
    [teamSellerStats],
  );
  const teamTodayTb = useMemo(
    () =>
      allEntries
        .filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today)
        .reduce((s, e) => s + Number(e.tb_sek || 0), 0),
    [allEntries, sellers, today],
  );
  const teamNeed = useMemo(
    () =>
      requiredDailyRate({
        current: teamSales,
        target: resolvedGoals.team.sales_target,
        remainingWorkdays: remainingDays,
      }),
    [teamSales, resolvedGoals.team.sales_target, remainingDays],
  );
  const teamAvgTbPerSale = teamSales > 0 ? Math.round(teamTb / teamSales) : null;
  const teamForecastSales = elapsed > 0 ? Math.round((teamSales / elapsed) * workdays) : null;
  const teamDailySalesGoal = sellerDailySum > 0 ? sellerDailySum : Math.max(1, Math.round(resolvedGoals.team.sales_target / workdays));
  const teamDailyTbGoal = sellerDailyTbSum > 0 ? sellerDailyTbSum : Math.max(500, Math.round(resolvedGoals.team.tb_target / workdays));
  const teamTodayPct = pct(teamTodaySales, teamDailySalesGoal);

  const liveMemberBoard = useMemo(() => {
    const teamList = data?.team || [];
    const sorted = [...teamList].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'seller' ? -1 : 1;
      return a.display_name.localeCompare(b.display_name, 'sv');
    });
    return sorted.map((m) => {
      const mTodayRows = (m.entries || []).filter((e) => e.entry_date === today);
      const mTodaySales = mTodayRows.reduce((s, e) => s + Number(e.sales || 0), 0);
      const mTodayTb = mTodayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
      const mTodayCalls = mTodayRows.reduce((s, e) => s + Number(e.calls || 0), 0);
      const pMonthTarget = resolvedGoals.personal[m.username]?.sales_target ?? m.goals?.monthly_sales ?? 140;
      const mDailyGoal =
        m.role === 'seller'
          ? m.goals?.daily_sales && m.goals.daily_sales > 0
            ? m.goals.daily_sales
            : Math.max(1, Math.round(pMonthTarget / workdays))
          : teamDailySalesGoal;
      return {
        username: m.username,
        displayName: m.username === 'affe' ? 'Andreen (Affe)' : m.display_name,
        role: m.role,
        todaySales: mTodaySales,
        todayTb: mTodayTb,
        todayCalls: mTodayCalls,
        dailyGoal: mDailyGoal,
        dayPct: m.role === 'seller' ? Math.min(100, pct(mTodaySales, mDailyGoal)) : Math.min(100, pct(teamTodaySales, teamDailySalesGoal)),
      };
    });
  }, [data?.team, today, resolvedGoals.personal, workdays, teamDailySalesGoal, teamTodaySales]);

  const dashRadar = useMemo(() => {
    const scope = isManager ? 'team' : 'personal';
    const targetSales = isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target;
    const targetTb = isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target;
    const plannedHours = isManager
      ? resolvedGoals.team.planned_hours
      : resolvedGoals.personal[mySubjectUsername]?.planned_hours ?? primarySeller?.goals.planned_hours ?? null;
    const allSellerEntries = allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username));
    return buildSalesRadarData({
      scope,
      username: isManager ? 'team' : me.username,
      displayName: isManager ? 'Hela teamet' : me.display_name,
      monthKey: curMonth,
      allSellerEntries,
      subjectEntries: isManager ? allSellerEntries : mySourceEntries,
      targetSales,
      targetTb,
      plannedHours,
      heroBaseStatus: data?.heroBaseStatus,
      today,
    });
  }, [
    isManager,
    resolvedGoals,
    personalTarget,
    mySubjectUsername,
    primarySeller?.goals.planned_hours,
    allEntries,
    sellers,
    me.username,
    me.display_name,
    curMonth,
    mySourceEntries,
    data?.heroBaseStatus,
    today,
  ]);

  const dailyBrain = useMemo(
    () =>
      buildDailyBrain({
        viewerRole: me.role,
        viewerUsername: me.username,
        sellers,
        myEntries: data?.myEntries as Entry[] | undefined,
        monthlyGoals: data?.monthlyGoals || [],
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [me.role, me.username, sellers, data?.myEntries, data?.monthlyGoals, data?.heroBaseStatus, today],
  );

  const personalHoursLedger = useMemo(
    () => computeHoursIntegrityLedger(mySourceEntries, data?.heroBaseStatus),
    [mySourceEntries, data?.heroBaseStatus],
  );
  const personalAvgTb = useMemo(() => {
    const totS = mySourceEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const totTb = mySourceEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    return totS > 0 ? Math.round(totTb / totS) : null;
  }, [mySourceEntries]);
  const personalCallsPerSale = useMemo(() => {
    const callEntries = mySourceEntries.filter((e) => Number(e.calls || 0) > 0 && Number(e.sales || 0) > 0);
    if (!callEntries.length) return null;
    const calls = callEntries.reduce((s, e) => s + Number(e.calls || 0), 0);
    const sales = callEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    return sales > 0 ? calls / sales : null;
  }, [mySourceEntries]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={56} />
        <Skeleton height={138} />
        <div className="grid g-2">
          <Skeleton height={160} />
          <Skeleton height={160} />
        </div>
        <Skeleton height={92} />
      </div>
    );
  }

  if (focusMode && !loading) {
    const focusTodayHours =
      todayHours > 0
        ? Math.round(todayHours * 10) / 10
        : Math.round(
            (todayEntries.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0) / 60) * 10,
          ) / 10;
    const plannedDayHours =
      data?.dailyMissionBridge?.workHours ??
      (dashRadar.smartGoal.plannedHours != null ? Math.round((dashRadar.smartGoal.plannedHours / workdays) * 10) / 10 : null);

    return (
      <div className="ll-page">
        <FocusModeView
          displayName={me.display_name}
          today={today}
          isSeller={!isManager}
          dailySalesTarget={dailyTarget}
          dailyTbTarget={dailyTbTarget}
          todaySales={todaySales}
          todayTb={todayTb}
          todayHours={focusTodayHours}
          plannedTodayHours={plannedDayHours}
          monthWorkedHours={dashRadar.smartGoal.workedHours}
          monthPlannedHours={dashRadar.smartGoal.plannedHours}
          monthRemainingPlannedHours={dashRadar.smartGoal.remainingPlannedHours}
          hoursSourceLabel={dashRadar.smartGoal.hoursLedger.sourceLabel}
          monthlyRemainingDays={remainingDays}
          monthlyNeedPerDay={heroNeed.perDay}
          historicalSalesPerHour={personalHoursLedger.salesPerHour}
          historicalCallsPerSale={personalCallsPerSale}
          historicalAvgTb={personalAvgTb}
          quietMotion={motionMode === 'quiet' || reducedMotion}
          soundEnabled={sound}
          plussing={plussing}
          onQuickPlus={!isManager ? () => void plus() : undefined}
          onOpenRegister={!isManager ? () => openRegister({ date: today, entry: myTodayRow }) : undefined}
          onExit={() => setFocusMode(false)}
        />
      </div>
    );
  }

  const paceHeadline =
    heroSales >= heroSalesTarget
      ? `Månadsmålet för ${monthLabel(curMonth, 'short')} är nått (${fmt(heroSales)} av ${fmt(heroSalesTarget)} sälj).`
      : paceDiffPct >= 4
        ? `Ni ligger ${paceDiffPct}% före planerad takt i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
        : paceDiffPct >= -6
          ? `Rakt i fas med månadstakten i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
          : `Behöver ${heroNeed.perDay != null ? `${f1(heroNeed.perDay)} sälj/dag` : `${fmt(heroNeed.remaining)} sälj`} för att nå månadsmålet.`;

  const activeDashMeta = DASH_TABS.find((t) => t.id === activeTab) || DASH_TABS[0];

  return (
    <div className="ll-page">
      {/* Header med live exakta siffror för dagen & teamets dagsmål */}
      <SpotlightSurface className="card ll-dash-hero" ariaLabel="Översiktshuvud" beam>
        <div className="row-between" style={{ gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div className="ll-kicker aqua num">
              <span className="live-dot aqua" />
              ÖVERSIKT · {today}
            </div>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Hej {me.display_name}</h1>
            <p className="ll-subtitle" style={{ marginTop: 4 }}>{paceHeadline}</p>
          </div>

          <div className="ll-live-day-headline">
            <TelemetryCore3D
              size={76}
              score={teamTodayPct}
              quiet={motionMode === 'quiet' || reducedMotion}
              className="ll-hero-core-3d"
            />
            <div className="ll-live-day-copy">
              <span className="ll-live-day-kicker">TEAMETS DAGSMÅL IDAG</span>
              <div className="ll-live-day-nums num">
                <strong>{fmt(teamTodaySales)}</strong>
                <span className="muted"> / {fmt(teamDailySalesGoal)} sälj</span>
                <span className="ll-live-day-sep">·</span>
                <span style={{ color: 'var(--aqua-2)', fontWeight: 700 }}>{fmtMoney(teamTodayTb)}</span>
                <span className="muted"> / {fmtMoney(teamDailyTbGoal)} TB</span>
              </div>
              <div className="ll-live-day-sub num">
                <span>{teamTodayPct}% av dagsmål</span>
                <span>·</span>
                <span>
                  {teamTodaySales >= teamDailySalesGoal
                    ? 'Dagsmål nått!'
                    : `${fmt(Math.max(0, teamDailySalesGoal - teamTodaySales))} kvar`}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="ll-live-board" aria-label="Live dagssiffror per person och totalt">
          {liveMemberBoard.map((member) => (
            <div key={member.username} className={`ll-live-member-pill ${member.role === 'manager' ? 'is-mgr' : ''}`}>
              <div className="row-between" style={{ gap: 6 }}>
                <span className="ll-live-member-name">{member.displayName}</span>
                <span className="ll-live-member-role">{member.role === 'seller' ? 'Säljare' : 'Chef'}</span>
              </div>
              {member.role === 'seller' ? (
                <>
                  <div className="ll-live-member-stat num">
                    <strong>{fmt(member.todaySales)}</strong>
                    <span>/{fmt(member.dailyGoal)} sälj</span>
                    <span className="ll-live-member-tb">{fmtMoney(member.todayTb)}</span>
                  </div>
                  <div className="ll-live-member-bar">
                    <span style={{ width: `${member.dayPct}%` }} />
                  </div>
                </>
              ) : (
                <div className="ll-live-member-stat num">
                  <strong>{fmt(teamTodaySales)}</strong>
                  <span>/{fmt(teamDailySalesGoal)} team</span>
                  <span className="ll-live-member-tb">{teamTodayPct}%</span>
                </div>
              )}
            </div>
          ))}

          <div className="ll-live-member-pill is-total">
            <div className="row-between" style={{ gap: 6 }}>
              <span className="ll-live-member-name">Totalt idag</span>
              <Badge tone="aqua">{teamTodayPct}%</Badge>
            </div>
            <div className="ll-live-member-stat num">
              <strong>{fmt(teamTodaySales)}</strong>
              <span>/{fmt(teamDailySalesGoal)} sälj</span>
              <span className="ll-live-member-tb">{fmtMoney(teamTodayTb)}</span>
            </div>
            <div className="ll-live-member-bar">
              <span style={{ width: `${Math.min(100, teamTodayPct)}%` }} />
            </div>
          </div>
        </div>
      </SpotlightSurface>

      {/* Klickbara flikar i Verktyg-stil så Dashboard slipper oändligt scrollande */}
      <nav className="ll-radar-tabs" role="tablist" aria-label="Välj översiktsvy">
        {DASH_TABS.map((tab) => {
          const isOn = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isOn}
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {isOn && !(motionMode === 'quiet' || reducedMotion) && (
                <motion.span
                  layoutId="dash-tab-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <Icon name={tab.icon} size={14} />
                <span>{tab.label}</span>
                {tab.id === 'priorities' && dailyBrain.topInsights.length > 0 && (
                  <span className="ll-radar-tab-badge">{dailyBrain.topInsights.length}</span>
                )}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="row-between" style={{ padding: '0 2px', gap: 10, flexWrap: 'wrap' }}>
        <div className="muted" style={{ fontSize: 12.5 }}>
          <strong style={{ color: 'var(--tx)' }}>{activeDashMeta.label}</strong> — {activeDashMeta.sub}
        </div>
        <Badge tone="aqua">{monthLabel(curMonth, 'short')}</Badge>
      </div>

      {activeTab === 'overview' && (
        <>
          {/* 1. DAGENS PRESTATION */}
          <SpotlightSurface className="card ll-today-hero" ariaLabel="Dagens prestation">
            <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="ll-kicker aqua">Idag · Dagens prestation</span>
                <div className="row" style={{ gap: 10, marginTop: 4, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 22, fontWeight: 750, letterSpacing: '-0.02em' }}>
                    {fmt(todaySales)} <span style={{ fontSize: 13.5, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(dailyTarget)} sälj</span>
                  </span>
                  <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--aqua-2)' }}>
                    {fmtMoney(todayTb)} <span style={{ color: 'var(--mu)', fontWeight: 400 }}>/ {fmtMoney(dailyTbTarget)} TB</span>
                  </span>
                </div>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Badge tone="aqua">
                  {hasTodayActivity
                    ? remainingToday > 0
                      ? `${fmt(remainingToday)} kvar till dagsmål`
                      : `Dagsmål nått${todaySales > dailyTarget ? ` (+${fmt(todaySales - dailyTarget)})` : ''}`
                    : `${fmt(remainingToday)} kvar till dagsmål`}
                </Badge>
                {!isManager && (
                  <Link href="/tools?tool=planner" className="btn btn-xs btn-ghost">
                    <Icon name="clock" size={12} /> Dagsplanerare
                  </Link>
                )}
                <Link href="/goals" className="btn btn-xs btn-ghost">
                  Ändra dagsmål <Icon name="arrow-right" size={12} />
                </Link>
              </div>
            </div>

            <Progress value={todayPct} tone="aqua" />

            <div className="ll-card-foot cols-4" style={{ marginTop: 14 }}>
              <div>
                <div className="ll-card-foot-label">Dagsmål</div>
                <div className="ll-card-foot-val">{todayPct}%</div>
              </div>
              <div>
                <div className="ll-card-foot-label">Samtal idag</div>
                <div className="ll-card-foot-val">
                  {todayCalls > 0 ? fmt(todayCalls) : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Sälj / timme</div>
                <div className="ll-card-foot-val">
                  {todayHours > 0
                    ? f1(todaySales / todayHours)
                    : monthHourSummary.salesPerHour != null
                      ? f1(monthHourSummary.salesPerHour)
                      : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Idag vs dagssnitt</div>
                <div className="ll-card-foot-val" style={vsDailyAvgPct != null && vsDailyAvgPct >= 0 ? { color: 'var(--aqua-2)' } : undefined}>
                  {vsDailyAvgPct != null
                    ? `${vsDailyAvgPct >= 0 ? '+' : ''}${vsDailyAvgPct}%`
                    : benchmarks.salesPerDay != null
                      ? `${f1(benchmarks.salesPerDay)}/dag`
                      : '—'}
                </div>
              </div>
            </div>
          </SpotlightSurface>

          {/* 2. VECKA & MÅNAD */}
          <section className="grid g-2" aria-label="Vecka och månad i korthet">
            <div className="card ll-quick-period-card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="ll-kicker ice">Denna vecka (Mån–Fre)</span>
                <Badge tone="aqua">{weekPct}%</Badge>
              </div>
              <div className="row-between" style={{ alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <div style={{ fontSize: 21, fontWeight: 720, letterSpacing: '-0.02em' }}>
                  {fmt(weeklySprint.weekSales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(weeklyTarget)} sälj</span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx-2)' }}>
                  {fmtMoney(weekTbActual)} <span style={{ color: 'var(--mu)' }}>/ {fmtMoney(weeklyTbTarget)}</span>
                </span>
              </div>
              <Progress value={weekPct} tone="aqua" />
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
                <span className="ll-kicker aqua">SÅ GÅR MÅNADEN · {monthLabel(curMonth, 'short').toUpperCase()}</span>
                <Badge tone="aqua">{heroSalesPct}%</Badge>
              </div>
              <div className="row-between" style={{ alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <div style={{ fontSize: 21, fontWeight: 720, letterSpacing: '-0.02em' }}>
                  {fmt(heroSales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(heroSalesTarget)} Antal sälj</span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--aqua-2)' }}>
                  {fmtMoney(heroTb)} <span style={{ color: 'var(--mu)', fontWeight: 400 }}>/ {fmtMoney(heroTbTarget)} TB denna månad</span>
                </span>
              </div>
              <div className="ll-pace-bar-wrap" title={`Tid passerad i månaden: ${expectedPacePct}%`}>
                <Progress value={heroSalesPct} tone="aqua" />
                <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPacePct)}%` }} />
              </div>
              <div className="row-between" style={{ fontSize: 12, color: 'var(--mu)', marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <span>
                  {heroNeed.done
                    ? 'Månadsmålet är nått!'
                    : heroNeed.perDay != null
                      ? `Behov: ${f1(heroNeed.perDay)}/dag (${fmt(remainingDays)} dgr kvar)`
                      : `${fmt(heroNeed.remaining)} kvar`}
                  {heroForecast?.projectedSales != null ? ` · Prognos ~${fmt(heroForecast.projectedSales)} st` : ''}
                </span>
              </div>
              <div className="row-between" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <Link href="/goals" className="ll-quick-cta">
                  Ändra månadsmål <Icon name="arrow-right" size={12} />
                </Link>
                <div className="row" style={{ gap: 10 }}>
                  <Link href="/month" className="ll-quick-cta">
                    Öppna Månad <Icon name="arrow-right" size={12} />
                  </Link>
                  <Link href="/team" className="ll-quick-cta">
                    Öppna Team <Icon name="arrow-right" size={12} />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* 3. COMPACT TEAMÖVERSIKT SUMMARY */}
          <section className="card ll-team-pulse-card" aria-label="Teamöversikt">
            <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
              <div>
                <span className="ll-kicker aqua">Teamöversikt · {monthLabel(curMonth, 'short')}</span>
                <div className="row" style={{ gap: 10, marginTop: 5, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 20, fontWeight: 740, letterSpacing: '-0.02em' }} className="num">
                    {fmt(teamSales)} <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)} sälj</span>
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--aqua-2)' }} className="num">
                    {fmtMoney(teamTb)} <span style={{ color: 'var(--mu)', fontWeight: 400 }}>/ {fmtMoney(resolvedGoals.team.tb_target)} TB</span>
                  </span>
                  <Badge tone={teamTotalPct >= expectedPacePct ? 'mint' : 'aqua'}>{teamTotalPct}% teammål</Badge>
                </div>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Link href="/team/chat" className={`btn btn-sm ${unreadChatCount > 0 ? 'btn-primary' : 'btn-ghost'}`}>
                  <Icon name="comments" size={13} />
                  {unreadChatCount > 0 ? `Gruppchatt (${unreadChatCount} olästa)` : 'Gruppchatt'}
                </Link>
                <Link href="/team" className="btn btn-sm btn-ghost">
                  Teamöversikt <Icon name="arrow-right" size={13} />
                </Link>
              </div>
            </div>

            <div className="ll-pace-bar-wrap" title={`Teamets säljmål ${teamTotalPct}% · TB ${teamTbTotalPct}% · Förväntad takt ${expectedPacePct}%`}>
              <Progress value={teamTotalPct} tone="aqua" />
              <span className="ll-pace-marker" style={{ left: `${Math.min(100, expectedPacePct)}%` }} />
            </div>

            <div className="ll-card-foot cols-4">
              <div>
                <div className="ll-card-foot-label">Idag i teamet</div>
                <div className="ll-card-foot-val num">
                  {fmt(teamTodaySales)} sälj
                  {teamTodayTb > 0 ? <span style={{ fontSize: 11.5, color: 'var(--mu)', fontWeight: 500 }}> · {fmtMoney(teamTodayTb)}</span> : null}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Krav sälj / dag</div>
                <div className="ll-card-foot-val num">
                  {teamNeed.done ? 'Klart!' : teamNeed.perDay != null ? `${f1(teamNeed.perDay)}/dag` : `${fmt(teamNeed.remaining)} kvar`}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Snitt-TB / sälj</div>
                <div className="ll-card-foot-val num" style={{ color: 'var(--aqua-2)' }}>
                  {teamAvgTbPerSale != null ? fmtMoney(teamAvgTbPerSale) : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Prognos månad</div>
                <div className="ll-card-foot-val num">
                  {teamForecastSales != null ? `~${fmt(teamForecastSales)} sälj` : `${fmt(remainingDays)} dgr kvar`}
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {activeTab === 'team' && (
        <section className="card ll-team-pulse-card" aria-label="Säljare och senaste händelser">
          <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            <div>
              <span className="ll-kicker aqua">Lagets puls · {monthLabel(curMonth, 'short')}</span>
              <h2 style={{ fontSize: 17.5, fontWeight: 680, marginTop: 4 }}>
                Säljarnas månadsstatus &amp; senaste händelser
              </h2>
            </div>
            <Link href="/team" className="btn btn-sm btn-ghost">
              Öppna Teamöversikt <Icon name="arrow-right" size={13} />
            </Link>
          </div>

          {teamSellerStats.length > 0 && (
            <div className="ll-team-dash-grid">
              {teamSellerStats.map((s) => (
                <div key={s.username} className={`ll-team-dash-seller ${s.username === me.username ? 'is-me' : ''}`}>
                  <div className="row-between" style={{ gap: 8 }}>
                    <div className="row" style={{ gap: 9, minWidth: 0 }}>
                      <Avatar name={s.displayName} role="seller" size="sm" />
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                          {s.displayName}
                        </strong>
                        <span className="muted num" style={{ fontSize: 11.5 }}>
                          {s.loggedDays} dgr · idag {fmt(s.todaySales)} st
                        </span>
                      </div>
                    </div>
                    <Badge tone={s.pct >= 100 ? 'mint' : 'aqua'}>{s.pct}%</Badge>
                  </div>

                  <Progress value={s.pct} tone="aqua" />

                  <div className="row-between num" style={{ fontSize: 12, color: 'var(--tx-2)' }}>
                    <span>
                      <b>{fmt(s.sales)}</b> / {fmt(s.target)} sälj
                    </span>
                    <span style={{ color: 'var(--aqua-2)', fontWeight: 600 }}>{fmtMoney(s.tb)}</span>
                  </div>
                  <div className="muted num" style={{ fontSize: 11 }}>
                    {s.need.done
                      ? 'Månadsmålet är nått!'
                      : s.need.perDay != null
                        ? `Behov: ${f1(s.need.perDay)}/dag (${fmt(remainingDays)} dgr kvar)`
                        : `${fmt(s.need.remaining)} sälj kvar`}
                  </div>
                </div>
              ))}
            </div>
          )}

          {recentTeamActivity.length > 0 ? (
            <div className="ll-team-pulse-feed">
              <span className="ll-kicker" style={{ marginBottom: 6 }}>Senaste händelser</span>
              <div className="ll-activity-list">
                {recentTeamActivity.map((act) => (
                  <div key={act.id} className="ll-activity-item">
                    <span className="ll-activity-dot" aria-hidden="true" />
                    <span className="ll-activity-text">
                      <b>{act.actorName}</b> {act.summary}
                    </span>
                    {act.when && <span className="ll-activity-when num">{act.when}</span>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              Inga registrerade händelser ännu i {monthLabel(curMonth, 'short')}.
            </p>
          )}
        </section>
      )}

      {activeTab === 'priorities' && (
        <DailyBrainCard report={dailyBrain} />
      )}
    </div>
  );
}
