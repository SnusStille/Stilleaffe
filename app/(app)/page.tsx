'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Tilt } from '@/components/tilt';
import { GoalTrack } from '@/components/goal-track';
import { AnimatedNumber } from '@/components/animated-number';
import { SalesTrendPro } from '@/components/charts-pro';
import { Avatar, Badge, Progress, Skeleton, Sparkline } from '@/components/ui';
import { DailyPulse } from '@/components/daily-pulse';
import { ServiceMixStrip, ServiceRecordsCard } from '@/components/service-mix';
import { ServiceIntelligenceCard } from '@/components/service-intelligence';
import { useQuickPlus } from '@/components/use-quick-plus';
import {
  currentMonthKey,
  dateLabelShort,
  f1,
  fmt,
  fmtMoney,
  formatPublicTeamActivity,
  isWorkday,
  monthBounds,
  monthLabel,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
  addDays,
} from '@/lib/calc';
import { buildNextBestMove, computeWeeklyTrend } from '@/lib/next-move';
import { computeMonthlyForecast } from '@/lib/analytics';
import { computeTeamRecords, detectComeback } from '@/lib/records';
import { buildManagerInsightFeed } from '@/lib/manager-insights';
import { ManagerInsightsPanel } from '@/components/manager-insights';
import { weekMonday, monthOf } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildTeamGoalStatus } from '@/lib/team-goal';
import { deriveTeamMomentum } from '@/lib/momentum-status';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import type { Entry, Goals, TeamGoalStatus } from '@/lib/types';

/** Stockholmtidens timme (decimal) för säljtakt-visning — display only. */
function stockholmDecimalHour(nowIso: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Stockholm',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(nowIso));
    const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    return (h === 24 ? 0 : h) + m / 60;
  } catch {
    return 12;
  }
}

export default function DashboardPage() {
  const { me, data, loading, openRegister } = useApp();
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

  // Teamets gemensamma 100-avtalsmål — serverberäknat, med identisk klientfallback
  // från samma delade funktion (aldrig separata hårdkodade dagsmål).
  const teamGoal: TeamGoalStatus = useMemo(() => {
    if (data?.teamGoalStatus) return data.teamGoalStatus;
    const sellerIds = new Set(sellers.map((s) => s.username));
    const sellerEntries = allEntries.filter((e) => sellerIds.has(e.seller_username));
    return buildTeamGoalStatus({
      monthKey: curMonth,
      target: resolvedGoals.team.sales_target,
      entries: sellerEntries,
      today,
    });
  }, [data?.teamGoalStatus, sellers, allEntries, curMonth, resolvedGoals.team.sales_target, today]);

  // Dagens lucka (Julkalendern) — Stilles individuella dagsmål & dialtimmar
  const missionToday = data?.dailyMissionBridge?.todayMission ?? null;
  const myEntries = (data?.myEntries || []) as Entry[];
  const myTodayRow = !isManager ? myEntries.find((e) => e.entry_date === today) || null : null;

  const myMonthEntries = useMemo(
    () =>
      (isManager ? ((primarySeller?.entries || []) as Entry[]) : myEntries).filter(
        (e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end,
      ),
    [isManager, primarySeller?.entries, myEntries, bounds],
  );
  const mySales = myMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const myTb = myMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const mySubjectUsername = isManager ? primarySeller?.username || 'stille' : me.username;
  const personalTarget = resolvedGoals.personal[mySubjectUsername] || {
    sales_target: primarySeller?.goals.monthly_sales || 140,
    tb_target: primarySeller?.goals.monthly_tb || 60000,
  };

  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, sellers, bounds],
  );
  const teamSales = teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTb = teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  // ---- DAGEN: mål & prestation (kalenderstyrt för säljare, teamfördelat för chef)
  const teamTodayEntries = useMemo(
    () => teamMonthEntries.filter((e) => e.entry_date === today),
    [teamMonthEntries, today],
  );
  const teamTodaySales = teamTodayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTodayTb = teamTodayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const myTodaySales = myTodayRow ? Number(myTodayRow.sales || 0) : 0;
  const myTodayTb = myTodayRow ? Number(myTodayRow.tb_sek || 0) : 0;
  const myTodayHours = myTodayRow?.hours != null ? Number(myTodayRow.hours) : null;

  const fallbackDailySales = Math.max(
    1,
    Math.round(personalTarget.sales_target / Math.max(1, workdaysInMonth(curMonth))),
  );
  // Dagens avtalsmål: Julkalendern är alltid primär källa för säljaren
  const daySalesTarget = isManager
    ? teamGoal.todayTarget
    : missionToday?.revealed && missionToday.salesTarget
      ? missionToday.salesTarget
      : data?.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
        ? data.dailyFocusToday.sales_target
        : fallbackDailySales;
  const dayWorkHours = !isManager && missionToday?.revealed ? missionToday.workHours : null;
  const dayShiftLabel = !isManager && missionToday?.revealed ? missionToday.shiftLabel : null;
  const dayFocusTitle = !isManager && missionToday?.revealed ? missionToday.focusTitle : null;

  const daySales = isManager ? teamTodaySales : myTodaySales;
  const dayTb = isManager ? teamTodayTb : myTodayTb;
  const dayPct = pct(daySales, daySalesTarget);
  const dayGoalHit = daySalesTarget > 0 && daySales >= daySalesTarget;

  // Säljtakt idag: förväntat vid nuvarande tidpunkt i planerat pass (17:00-slut) vs faktiskt
  const nowHour = useMemo(() => stockholmDecimalHour(data?.now || new Date().toISOString()), [data?.now]);
  const todayIsWorkday = isWorkday(today) && today >= bounds.start && today <= bounds.end;

  // Daily Pulse: timstämplad försäljning idag (egen, eller teamaggregerad för chef)
  const todayHourlySales = useMemo(() => {
    const src = isManager ? teamTodayEntries : myTodayRow ? [myTodayRow] : [];
    const map: Record<string, { sales: number }> = {};
    for (const e of src) {
      if (!e.hourly_sales) continue;
      for (const [h, b] of Object.entries(e.hourly_sales)) {
        const s = Number(b?.sales || 0);
        if (!s) continue;
        map[h] = { sales: (map[h]?.sales || 0) + s };
      }
    }
    return map;
  }, [isManager, teamTodayEntries, myTodayRow]);
  const paceWindowHours = dayWorkHours && dayWorkHours > 0 ? dayWorkHours : null;
  const paceStartHour = paceWindowHours != null ? 17 - paceWindowHours : null;
  const paceElapsedHours =
    paceWindowHours != null && paceStartHour != null
      ? Math.min(paceWindowHours, Math.max(0, nowHour - paceStartHour))
      : null;
  const paceRemainingHours =
    paceStartHour != null ? Math.max(0, 17 - nowHour) : null;
  const expectedByNow =
    paceWindowHours != null && paceElapsedHours != null
      ? Math.round(daySalesTarget * (paceElapsedHours / paceWindowHours) * 10) / 10
      : null;

  let dayPaceTone: 'mint' | 'aqua' | 'gold' | 'red' = 'aqua';
  let dayPaceLabel = 'I takt';
  let dayPaceNote = '';
  if (!isManager && !todayIsWorkday) {
    dayPaceTone = 'aqua';
    dayPaceLabel = 'Ledig dag';
    dayPaceNote = 'Ingen arbetsdag i kalendern idag.';
  } else if (dayGoalHit) {
    dayPaceTone = 'mint';
    dayPaceLabel = 'Mål nått';
    dayPaceNote = 'Dagens avtalsmål är uppnått.';
  } else if (expectedByNow == null || paceStartHour == null) {
    dayPaceTone = dayPct >= 100 ? 'mint' : 'aqua';
    dayPaceLabel = dayPct >= 100 ? 'Mål nått' : 'Pågår';
    dayPaceNote = `${fmt(Math.max(0, daySalesTarget - daySales))} avtal kvar idag.`;
  } else if (nowHour < paceStartHour) {
    dayPaceTone = 'aqua';
    dayPaceLabel = 'Passet startar snart';
    dayPaceNote = `Dailen börjar ${String(paceStartHour).padStart(2, '0')}:00 · mål ${fmt(daySalesTarget)} avtal.`;
  } else if (daySales >= expectedByNow + 0.5) {
    dayPaceTone = 'mint';
    dayPaceLabel = 'Ligger före';
    dayPaceNote = `${f1(daySales)} avtal mot förväntade ${f1(expectedByNow)} just nu.`;
  } else if (daySales >= expectedByNow - 0.5) {
    dayPaceTone = 'aqua';
    dayPaceLabel = 'I takt';
    dayPaceNote = `${f1(daySales)} avtal mot förväntade ${f1(expectedByNow)} just nu.`;
  } else {
    dayPaceTone = 'gold';
    dayPaceLabel = 'Öka tempot';
    const need = Math.max(0, daySalesTarget - daySales);
    dayPaceNote =
      paceRemainingHours != null && paceRemainingHours > 0
        ? `${fmt(need)} avtal kvar på ${f1(paceRemainingHours)} h · ${f1(need / paceRemainingHours)}/h krävs.`
        : `${fmt(need)} avtal kvar av dagens mål.`;
  }

  // Sparkline senaste 7 registrerade värden (egen/teamserie)
  const heroEntries = isManager ? teamMonthEntries : myMonthEntries;
  const sparkValues = useMemo(
    () => [...heroEntries].sort((a, b) => a.entry_date.localeCompare(b.entry_date)).slice(-7).map((e) => Number(e.sales || 0)),
    [heroEntries],
  );

  // ---- NEXT BEST MOVE — datadrivet råd, aldrig generiskt (lib/next-move.ts) ----
  const nextWorkdayLabel = useMemo(() => {
    if (todayIsWorkday) return null;
    for (let i = 1; i <= 10; i++) {
      const d = addDays(today, i);
      if (isWorkday(d)) return dateLabelShort(d);
    }
    return null;
  }, [todayIsWorkday, today]);

  const nextMove = useMemo(
    () =>
      buildNextBestMove({
        isManager,
        todayIsWorkday,
        daySales,
        daySalesTarget,
        workHours: dayWorkHours,
        nowHour,
        weekSales: teamGoal.weekSales,
        weekTarget: teamGoal.weekTarget,
        nextWorkday: null,
        nextWorkdayLabel,
      }),
    [isManager, todayIsWorkday, daySales, daySalesTarget, dayWorkHours, nowHour, teamGoal.weekSales, teamGoal.weekTarget, nextWorkdayLabel],
  );

  // ---- FUTURE PROJECTION — samma delade prognosfunktion som Månad-vyn (aldrig garanterad) ----
  const elapsedWd = useMemo(
    () => Math.max(0, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today)),
    [bounds, today],
  );
  const totalWd = Math.max(1, workdaysInMonth(curMonth));
  const remainingWd = Math.max(0, totalWd - elapsedWd + (todayIsWorkday ? 1 : 0));

  const teamForecast = useMemo(
    () =>
      computeMonthlyForecast({
        entries: teamMonthEntries,
        currentSales: teamSales,
        currentTb: teamTb,
        targetSales: teamGoal.target,
        targetTb: resolvedGoals.team.tb_target,
        elapsedWorkdays: elapsedWd,
        totalWorkdays: totalWd,
        remainingWorkdays: remainingWd,
      }),
    [teamMonthEntries, teamSales, teamTb, teamGoal.target, resolvedGoals.team.tb_target, elapsedWd, totalWd, remainingWd],
  );

  const myForecast = useMemo(
    () =>
      computeMonthlyForecast({
        entries: myMonthEntries,
        currentSales: mySales,
        currentTb: myTb,
        targetSales: personalTarget.sales_target,
        targetTb: personalTarget.tb_target,
        elapsedWorkdays: elapsedWd,
        totalWorkdays: totalWd,
        remainingWorkdays: remainingWd,
      }),
    [myMonthEntries, mySales, myTb, personalTarget.sales_target, personalTarget.tb_target, elapsedWd, totalWd, remainingWd],
  );

  // ---- TEAM MOMENTUM — veckotrend per säljare + teamet (denna vecka vs förra) ----
  const leaderTrends = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const s of sellers) {
      map.set(s.username, computeWeeklyTrend((s.entries as Entry[]) || [], today).deltaPct);
    }
    return map;
  }, [sellers, today]);

  const teamTrend = useMemo(() => computeWeeklyTrend(teamMonthEntries, today), [teamMonthEntries, today]);

  // ---- MORNING BRIEFING: gårdagens facit + veckoläge + månadsläge (endast verifierad data) ----
  const yesterday = addDays(today, -1);
  const briefYesterday = useMemo(() => {
    if (isManager) {
      const rows = allEntries.filter(
        (e) => e.entry_date === yesterday && sellers.some((s) => s.username === e.seller_username),
      );
      if (!rows.length) return null;
      return {
        sales: rows.reduce((s, e) => s + Number(e.sales || 0), 0),
        tb: rows.reduce((s, e) => s + Number(e.tb_sek || 0), 0),
      };
    }
    const row = myEntries.find((e) => e.entry_date === yesterday);
    if (!row) return null;
    return { sales: Number(row.sales || 0), tb: Number(row.tb_sek || 0) };
  }, [isManager, allEntries, sellers, myEntries, yesterday]);

  const myWeekSales = useMemo(
    () => myMonthEntries.filter((e) => e.entry_date >= weekMonday(today)).reduce((s, e) => s + Number(e.sales || 0), 0),
    [myMonthEntries, today],
  );
  const myWeekTrend = useMemo(() => computeWeeklyTrend(myEntries, today), [myEntries, today]);

  // ---- MANAGER INTELLIGENCE: topp 3 insikter på Dashboard (hela feeden på Team-sidan) ----
  const dashManagerFeed = useMemo(() => {
    if (!isManager) return [];
    return buildManagerInsightFeed({
      members: (data?.team || []).map((t) => ({
        username: t.username,
        display_name: t.display_name,
        role: t.role,
        goals: t.goals,
        entries: (t.entries as Entry[]) || [],
      })),
      sellers,
      monthlyGoals: data?.monthlyGoals || [],
      monthKey: monthOf(today),
      heroBaseStatus: data?.heroBaseStatus,
      today,
      maxItems: 3,
    });
  }, [isManager, data?.team, data?.monthlyGoals, data?.heroBaseStatus, sellers, curMonth, today]);

  // ---- REKORD & FORM (säljare): comeback-signal + personbästa — aldrig påhittat ----
  const myComeback = useMemo(
    () => (isManager ? null : detectComeback(myEntries, today)),
    [isManager, myEntries, today],
  );
  const myRecordBeforeToday = useMemo(() => {
    if (isManager) return null;
    const prior = myEntries.filter((e) => e.entry_date < today);
    if (!prior.length) return null;
    return computeTeamRecords(prior, { [me.username]: me.display_name });
  }, [isManager, myEntries, today, me.username, me.display_name]);
  const newBestToday =
    !isManager && myTodaySales > 0 && myRecordBeforeToday?.bestDay
      ? myTodaySales > myRecordBeforeToday.bestDay.sales
      : false;

  // Månadens trendserie för charten (egen för säljare, team för chef)
  const monthChartSeries = useMemo(() => {
    const chartSalesTarget = isManager ? teamGoal.target : personalTarget.sales_target;
    const chartTbTarget = isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target;
    const wd = Math.max(1, workdaysInMonth(curMonth));
    const fakeGoals: Goals = {
      daily_sales: chartSalesTarget / wd,
      daily_tb: chartTbTarget / wd,
      weekly_sales: (chartSalesTarget / wd) * 5,
      weekly_tb: (chartTbTarget / wd) * 5,
      monthly_sales: chartSalesTarget,
      monthly_tb: chartTbTarget,
    };
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: curMonth };
    const win = resolvePeriodWindow(sel, fakeGoals, today);
    return buildPeriodSeries(heroEntries, win, fakeGoals, today);
  }, [heroEntries, isManager, teamGoal.target, personalTarget, resolvedGoals.team.tb_target, today, curMonth]);

  // Leaderboard (Vem leder?)
  const leaderboard = useMemo(() => {
    return sellers
      .map((s) => {
        const sEntries = (s.entries as Entry[]).filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
        const sSales = sEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const sTb = sEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
        const sTodaySales = sEntries
          .filter((e) => e.entry_date === today)
          .reduce((sum, e) => sum + Number(e.sales || 0), 0);
        const sTarget = resolvedGoals.personal[s.username]?.sales_target ?? s.goals.monthly_sales ?? 140;
        return {
          username: s.username,
          displayName: s.display_name,
          sales: sSales,
          tb: sTb,
          todaySales: sTodaySales,
          target: sTarget,
          pct: pct(sSales, sTarget),
          avgTb: sSales > 0 ? Math.round(sTb / sSales) : null,
        };
      })
      .sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  }, [sellers, bounds, today, resolvedGoals.personal]);

  const recentTeamActivity = useMemo(
    () =>
      (data?.activity || [])
        .map((a) => formatPublicTeamActivity(a))
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 4),
    [data?.activity],
  );
  const unreadChatCount = data?.chatUnreadCount || 0;

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={86} />
        <div className="dash-kpi-grid">
          <Skeleton height={130} />
          <Skeleton height={130} />
          <Skeleton height={130} />
        </div>
        <div className="dash-main-grid">
          <Skeleton height={340} />
          <Skeleton height={340} />
        </div>
      </div>
    );
  }

  const teamHeadline = teamGoal.goalReached
    ? `Teamet har nått ${fmt(teamGoal.target)} avtal i ${monthLabel(curMonth, 'short')} — starkt jobbat.`
    : teamGoal.pace === 'ahead'
      ? `Teamet ligger ${f1(Math.abs(teamGoal.deltaDeals))} avtal före plan mot ${fmt(teamGoal.target)} avtal.`
      : teamGoal.pace === 'behind'
        ? `Teamet ligger ${f1(Math.abs(teamGoal.deltaDeals))} avtal efter plan — ${f1(teamGoal.requiredPerDay ?? 0)} avtal/dag krävs.`
        : `Teamet är i takt mot ${fmt(teamGoal.target)} avtal i ${monthLabel(curMonth, 'short')}.`;

  const teamMomentum = deriveTeamMomentum(teamGoal);

  const nextDoor = data?.dailyMissionBridge?.nextDoor ?? null;

  return (
    <div className="ll-page dash-page">
      {/* 1. KONTROLLCENTRAL-HEADER — hälsning, teamläge & morgonbriefing i ETT kort */}
      <Tilt>
      <SpotlightSurface className="card dash-hero-bar" ariaLabel="Kontrollcentral huvud" beam>
        <div className="dash-hero-top">
          <div>
            <div className="ll-kicker aqua num">
              <span className="live-dot aqua" />
              KONTROLLCENTRAL · {today}
            </div>
            <h1 className="ll-title" style={{ marginTop: 4 }}>Hej {me.display_name}</h1>
            <p className="ll-subtitle" style={{ marginTop: 3 }}>{teamHeadline}</p>
            <div className={`dash-momentum ${teamMomentum.tone}`} role="status" aria-label={`Team momentum: ${teamMomentum.label}. ${teamMomentum.detail}`} data-level={teamMomentum.level}>
              <span className="dash-momentum-dot" aria-hidden="true" />
              <strong>{teamMomentum.label}</strong>
              <span className="num">{teamMomentum.detail}</span>
            </div>
          </div>

          <div className="dash-hero-right">
            {!isManager && (
              <div className="dash-quick-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => void plus()}
                  disabled={plussing}
                  title="Logga +1 sälj direkt"
                >
                  <Icon name="zap" size={14} /> {plussing ? 'Sparar…' : '+1 sälj'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => openRegister({ date: today, entry: myTodayRow })}
                >
                  <Icon name="edit" size={14} /> Redigera dag
                </button>
              </div>
            )}
          </div>
        </div>

        {/* MORGONBRIEFING — integrerad som statistripp i hero-kortet */}
        <div className="dash-brief num" role="status" aria-label="Morgonbriefing">
          <span className="dash-brief-seg">
            <span className="dash-brief-label">I går</span>
            {briefYesterday ? (
              <strong>{fmt(briefYesterday.sales)} st · {fmtMoney(briefYesterday.tb)}</strong>
            ) : (
              <span className="muted">ingen registrering</span>
            )}
          </span>
          <span className="dash-brief-seg">
            <span className="dash-brief-label">Veckan</span>
            {isManager ? (
              <strong>{fmt(teamGoal.weekSales)}/{fmt(teamGoal.weekTarget)} st</strong>
            ) : (
              <strong>
                {fmt(myWeekSales)} st
                {myWeekTrend.deltaPct != null && (
                  <em className={`dash-brief-trend ${myWeekTrend.deltaPct > 0 ? 'up' : myWeekTrend.deltaPct < 0 ? 'down' : 'flat'}`}>
                    {myWeekTrend.deltaPct > 0 ? '▲' : myWeekTrend.deltaPct < 0 ? '▼' : '→'} {Math.abs(myWeekTrend.deltaPct)}%
                  </em>
                )}
              </strong>
            )}
          </span>
          <span className="dash-brief-seg">
            <span className="dash-brief-label">{isManager ? 'Månaden' : 'Min månad'}</span>
            <strong>
              {isManager
                ? `${fmt(teamSales)}/${fmt(teamGoal.target)} st · ${pct(teamSales, teamGoal.target)}%`
                : `${fmt(mySales)}/${fmt(personalTarget.sales_target)} st · ${pct(mySales, personalTarget.sales_target)}%`}
            </strong>
          </span>
        </div>
      </SpotlightSurface>
      </Tilt>

      {/* 1.6 FORM — comeback eller nytt personligt rekord (säljare; visas bara när det finns något att säga) */}
      {!isManager && (newBestToday || myComeback) && (
        <div className="dash-form-note" role="status">
          <Icon name="award" size={13} />
          <span>
            {newBestToday
              ? `Nytt personligt rekord idag — ${fmt(myTodaySales)} avtal (tidigare ${fmt(myRecordBeforeToday!.bestDay!.sales)}).`
              : `Comeback! ${fmt(myComeback!.sales)} avtal ${dateLabelShort(myComeback!.date)} efter ${myComeback!.weakDays} svaga dagar i rad (snitt ${f1(myComeback!.baseline)}).`}
          </span>
        </div>
      )}

      {/* 2. DAGEN — mål, prestation & säljtakt i tre rena kort */}
      <section aria-label="Dagens läge">
        <div className="dash-section-head">
          <span className="ll-kicker ice">DAGEN</span>
          <span className="muted num" style={{ fontSize: 11.5 }}>
            {todayIsWorkday ? 'Arbetsdag' : 'Ingen arbetsdag'}
            {dayShiftLabel ? ` · ${dayShiftLabel}` : ''}
          </span>
        </div>
        <div className={`dash-next-move tone-${nextMove.tone}`} role="status" aria-label="Rekommenderat nästa steg">
          <span className="dash-next-move-ic" aria-hidden="true">
            <Icon name={nextMove.icon} size={14} />
          </span>
          <div className="dash-next-move-body">
            <strong>{nextMove.title}</strong>
            <span>{nextMove.detail}</span>
          </div>
        </div>
        <div className="dash-kpi-grid three">
          <article className="dash-kpi-card">
            <div className="dash-kpi-head">
              <span className="dash-kpi-label">{isManager ? 'TEAMETS DAGSMÅL' : 'DAGENS MÅL'}</span>
              <Badge tone="aqua">{isManager ? '100-avtalsplanen' : 'Från dagens lucka'}</Badge>
            </div>
            <div className="dash-kpi-value num">
              <strong>{fmt(daySalesTarget)}</strong>
              <span>avtal</span>
            </div>
            <div className="dash-kpi-meta num">
              {dayWorkHours != null ? (
                <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>
                  {dayWorkHours}h dial{dayShiftLabel ? ` · ${dayShiftLabel}` : ''}
                </span>
              ) : (
                <span>{todayIsWorkday ? `${fmt(teamGoal.weekTarget)} avtal denna vecka` : 'Vila & återhämtning'}</span>
              )}
              {dayFocusTitle ? (
                <>
                  <span>·</span>
                  <span>{dayFocusTitle}</span>
                </>
              ) : null}
            </div>
            <div className="dash-kpi-foot">
              <Link href="/advent" className="ll-quick-cta">
                Kalender <Icon name="arrow-right" size={12} />
              </Link>
              {!isManager && nextDoor && !nextDoor.unlocked && (
                <span className="muted num" style={{ fontSize: 11.5 }}>
                  Nästa lucka 20:00
                </span>
              )}
            </div>
          </article>

          <article className={`dash-kpi-card${dayGoalHit ? ' goal-hit' : ''}`}>
            <div className="dash-kpi-head">
              <span className="dash-kpi-label">DAGENS PRESTATION</span>
              <Badge tone={dayGoalHit ? 'mint' : 'default'}>{dayPct}%</Badge>
            </div>
            <div className="dash-kpi-value num">
              <strong>{fmt(daySales)}</strong>
              <span>/ {fmt(daySalesTarget)} avtal</span>
            </div>
            <div className="dash-kpi-meta num">
              <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>{fmtMoney(dayTb)} TB</span>
              {myTodayHours != null && !isManager && (
                <>
                  <span>·</span>
                  <span>{f1(myTodayHours)}h loggade{dayWorkHours ? ` av ${dayWorkHours}h` : ''}</span>
                </>
              )}
            </div>
            <div className="dash-kpi-bar">
              <GoalTrack value={daySales} target={daySalesTarget} unit="avtal" tone={dayGoalHit ? 'aqua' : 'ice'} ariaLabel="Dagens prestation mot dagsmål" />
            </div>
          </article>

          <article className="dash-kpi-card">
            <div className="dash-kpi-head">
              <span className="dash-kpi-label">SÄLJTAKT</span>
              <Badge tone={dayPaceTone}>{dayPaceLabel}</Badge>
            </div>
            <div className="dash-kpi-value num">
              <strong>
                {expectedByNow != null && todayIsWorkday && !dayGoalHit
                  ? `${f1(Math.max(0, daySalesTarget - daySales))} kvar`
                  : dayGoalHit
                    ? 'Klart'
                    : `${fmt(Math.max(0, daySalesTarget - daySales))} kvar`}
              </strong>
              <span>{dayGoalHit ? 'för idag' : 'till dagens mål'}</span>
            </div>
            <div className="dash-kpi-meta num">
              <span>{dayPaceNote}</span>
            </div>
            {todayIsWorkday && daySalesTarget > 0 ? (
              <div className="dash-kpi-pulse" aria-hidden="false">
                <DailyPulse hourly={todayHourlySales} total={daySales} target={daySalesTarget} nowHour={nowHour} />
              </div>
            ) : null}
            {(!todayIsWorkday && sparkValues.length >= 2) || (!isManager && todayIsWorkday) ? (
              <div className="dash-kpi-foot">
                {!todayIsWorkday && sparkValues.length >= 2 && (
                  <div style={{ width: 64 }}>
                    <Sparkline values={sparkValues} height={22} />
                  </div>
                )}
                {!isManager && todayIsWorkday && (
                  <button
                    type="button"
                    className="ll-quick-cta as-btn"
                    onClick={() => openRegister({ date: today, entry: myTodayRow })}
                  >
                    Registrera <Icon name="arrow-right" size={12} />
                  </button>
                )}
              </div>
            ) : null}
          </article>
        </div>
      </section>

      {/* 3. MÅNADEN — teamets 100-avtalsuppdrag + personlig månad + utveckling */}
      <section aria-label="Månadens läge">
        <div className="dash-section-head">
          <span className="ll-kicker ice">MÅNADEN · {monthLabel(curMonth, 'short').toUpperCase()}</span>
          <span className="muted num" style={{ fontSize: 11.5 }}>
            {teamGoal.elapsedWorkdays} av {teamGoal.totalWorkdays} arbetsdagar
          </span>
        </div>

        <div className="dash-month-grid">
        <div className={`team-goal-card${teamGoal.goalReached ? ' goal-hit' : ''}`} aria-label="Teamets gemensamma månadsuppdrag">
          <div className="team-goal-main">
            <span className="ll-kicker aqua">TEAMETS UPPDRAG</span>
            <div className="team-goal-count num">
              <AnimatedNumber value={teamGoal.actualSales} />
              <span className="team-goal-target">
                / <span className="shiny-text">{fmt(teamGoal.target)} avtal</span>
              </span>
            </div>
            <GoalTrack value={teamGoal.actualSales} target={teamGoal.target} unit="avtal" tone="aqua" ariaLabel="Teamets avtal mot månadsmål" />
            <div className="team-goal-sub num">
              <Badge tone={teamGoal.pace === 'ahead' ? 'mint' : teamGoal.pace === 'behind' ? 'gold' : 'aqua'}>
                {teamGoal.pace === 'ahead' ? 'Före plan' : teamGoal.pace === 'behind' ? 'Efter plan' : 'I takt'}
              </Badge>
              <span>
                {teamGoal.goalReached
                  ? 'Målet nått — december är vår'
                  : `${fmt(teamGoal.remaining)} kvar · ${f1(teamGoal.requiredPerDay ?? 0)}/dag återstår`}
              </span>
            </div>
          </div>
          <div className="team-goal-meta num">
            <div className="team-goal-meta-item">
              <span>Veckomål</span>
              <strong>
                {fmt(teamGoal.weekSales)}/{fmt(teamGoal.weekTarget)}
              </strong>
            </div>
            <div className="team-goal-meta-item">
              <span>Idag</span>
              <strong>
                {fmt(teamGoal.todaySales)}/{fmt(teamGoal.todayTarget)}
              </strong>
            </div>
            <div className="team-goal-meta-item">
              <span>Täckningsbidrag</span>
              <strong style={{ color: 'var(--aqua-2)' }}>{fmtMoney(teamTb)}</strong>
            </div>
            <div
              className="team-goal-meta-item"
              title={teamForecast.reliable ? `${teamForecast.note} Prognosen är en uppskattning, inte ett garanterat resultat.` : teamForecast.note}
            >
              <span>Prognos dec{teamForecast.reliable && teamForecast.confidence === 'medium' ? ' · preliminär' : ''}</span>
              <strong className={teamForecast.reliable ? (teamForecast.status === 'ahead' || teamForecast.status === 'achieved' ? 'pos' : teamForecast.status === 'behind' ? 'neg' : '') : 'muted'}>
                {teamForecast.reliable && teamForecast.projectedSales != null ? `~${fmt(teamForecast.projectedSales)}` : '—'}
              </strong>
            </div>
          </div>
        </div>

          <SalesTrendPro
            series={monthChartSeries}
            dailyGoalSales={(isManager ? teamGoal.target : personalTarget.sales_target) / Math.max(1, workdaysInMonth(curMonth))}
            dailyGoalTb={(isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target) / Math.max(1, workdaysInMonth(curMonth))}
            windowLabel={`${isManager ? 'Hela teamet' : me.display_name} · ${monthLabel(curMonth)}`}
            title={isManager ? 'Teamets utveckling' : 'Min utveckling'}
            defaultMetric="sales"
            allowedMetrics={['sales', 'tb', 'cum']}
          />

          <article className="dash-kpi-card" aria-label="Min månad">
            <div className="dash-kpi-head">
              <span className="dash-kpi-label">{isManager ? `${(primarySeller?.display_name || 'Säljaren').toUpperCase()}S MÅNAD` : 'MIN MÅNAD'}</span>
              <Badge tone={pct(mySales, personalTarget.sales_target) >= 100 ? 'mint' : 'aqua'}>
                {pct(mySales, personalTarget.sales_target)}%
              </Badge>
            </div>
            <div className="dash-kpi-value num">
              <strong>{fmt(mySales)}</strong>
              <span>/ {fmt(personalTarget.sales_target)} avtal</span>
            </div>
            <div className="dash-kpi-meta num">
              <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>{fmtMoney(myTb)} TB</span>
              <span>·</span>
              <span>mål {fmtMoney(personalTarget.tb_target)}</span>
            </div>
            <div className="dash-kpi-bar">
              <GoalTrack value={mySales} target={personalTarget.sales_target} unit="avtal" tone="ice" ariaLabel="Månadens avtal mot personligt mål" />
            </div>
            <div
              className="dash-kpi-forecast num"
              title={myForecast.reliable ? `${myForecast.note} Prognosen är en uppskattning, inte ett garanterat resultat.` : myForecast.note}
            >
              <span className="muted">Prognos</span>
              {myForecast.reliable && myForecast.projectedSales != null ? (
                <>
                  <strong className={myForecast.status === 'ahead' || myForecast.status === 'achieved' ? 'pos' : myForecast.status === 'behind' ? 'neg' : ''}>
                    ~{fmt(myForecast.projectedSales)} avtal
                  </strong>
                  <span className="muted">
                    ({myForecast.salesForecastPct} %{myForecast.confidence === 'medium' ? ' · preliminär' : ''})
                  </span>
                </>
              ) : (
                <span className="muted">aktiveras efter 2 loggade dagar</span>
              )}
            </div>
            <div className="dash-kpi-foot">
              <span className="muted num" style={{ fontSize: 11.5 }}>
                {fmt(Math.max(0, personalTarget.sales_target - mySales))} avtal kvar till personliga målet
              </span>
              <Link href="/month" className="ll-quick-cta">
                Månad <Icon name="arrow-right" size={12} />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* 3b. PRODUKTFÖRDELNING — kompakt, en rad per tjänst */}
      <div className={isManager ? undefined : 'g-2'} style={{ marginBottom: 18 }}>
        <ServiceMixStrip
          entries={isManager ? teamMonthEntries : myMonthEntries}
          title={isManager ? 'Teamets produktfördelning' : 'Din produktfördelning'}
          caption={monthLabel(curMonth, 'short')}
        />
        {!isManager && <ServiceRecordsCard entries={myEntries} />}
      </div>

      {/* 3c. TJÄNSTEINTELLIGENS — chefer: jämförelse mot förra månaden, filter per säljare */}
      {isManager && (
        <div style={{ marginBottom: 18 }}>
          <ServiceIntelligenceCard entries={allEntries} sellers={sellers} monthKey={curMonth} />
        </div>
      )}

      {/* 4. TEAMET — leaderboard + aktivitet */}
      <section aria-label="Teamets läge">
        <div className="dash-section-head">
          <span className="ll-kicker ice">TEAMET</span>
          <span className="row" style={{ gap: 10, alignItems: 'center' }}>
            {teamTrend.deltaPct != null && (
              <span
                className={`dash-trend-chip ${teamTrend.deltaPct > 0 ? 'up' : teamTrend.deltaPct < 0 ? 'down' : 'flat'}`}
                title={`Teamets försäljning denna vecka (${teamTrend.current}) mot förra veckan (${teamTrend.previous})`}
              >
                {teamTrend.deltaPct > 0 ? '▲' : teamTrend.deltaPct < 0 ? '▼' : '→'} {Math.abs(teamTrend.deltaPct)}% vs förra veckan
              </span>
            )}
            <Link href="/team" className="ll-quick-cta">
              Öppna Team <Icon name="arrow-right" size={12} />
            </Link>
          </span>
        </div>
        {isManager && dashManagerFeed.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <ManagerInsightsPanel items={dashManagerFeed} subtitle={`${monthLabel(curMonth, 'short')} · topp ${dashManagerFeed.length}`} />
          </div>
        )}
        <div className="dash-main-grid">
          <section className="card dash-leaderboard-card" aria-label="Leaderboard — Vem leder">
            <div className="row-between" style={{ marginBottom: 12, gap: 8 }}>
              <div>
                <span className="ll-kicker aqua">VEM LEDER · {monthLabel(curMonth, 'short').toUpperCase()}</span>
                <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Leaderboard</h2>
              </div>
              <Link href="/team" className="btn btn-xs btn-ghost">
                Team <Icon name="arrow-right" size={12} />
              </Link>
            </div>

            {leaderboard.length > 0 ? (
              <div className="dash-leader-list">
                {leaderboard.map((row, idx) => (
                  <div key={row.username} className={`dash-leader-row${idx === 0 ? ' is-first' : ''}${row.username === me.username ? ' is-me' : ''}`}>
                    <div className="dash-leader-top">
                      <div className="row" style={{ gap: 8, minWidth: 0 }}>
                        <span className={`dash-rank-num${idx === 0 ? ' first' : ''}`}>{idx + 1}</span>
                        <Avatar name={row.displayName} role="seller" size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <strong className="dash-leader-name">{row.displayName}</strong>
                          <span className="muted num" style={{ fontSize: 11, display: 'block' }}>
                            Idag {fmt(row.todaySales)} st {row.avgTb ? `· ${fmtMoney(row.avgTb)}/st` : ''}
                          </span>
                        </div>
                        {(() => {
                          const trend = leaderTrends.get(row.username);
                          if (trend == null) return null;
                          const dir = trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat';
                          return (
                            <span
                              className={`dash-trend-chip ${dir}`}
                              title={`Denna vecka vs förra veckan: ${trend > 0 ? '+' : ''}${trend}%`}
                              aria-label={`Veckotrend ${trend > 0 ? 'upp' : trend < 0 ? 'ner' : 'oförändrad'} ${Math.abs(trend)} procent`}
                            >
                              {dir === 'up' ? '▲' : dir === 'down' ? '▼' : '→'} {Math.abs(trend)}%
                            </span>
                          );
                        })()}
                      </div>
                      <div className="dash-leader-nums num">
                        <strong>{fmt(row.sales)} / {fmt(row.target)}</strong>
                        <span style={{ color: 'var(--aqua-2)' }}>{fmtMoney(row.tb)}</span>
                        {row.pct >= 100 && (
                          <span className="dash-leader-hit" title="Månadsmål nått" aria-label="Månadsmål nått">
                            <Icon name="check" size={11} />
                          </span>
                        )}
                      </div>
                    </div>
                    <Progress value={row.pct} tone={idx === 0 ? 'aqua' : 'ice'} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ fontSize: 12.5 }}>Inga säljare hittades.</p>
            )}
          </section>

          <section className="card dash-activity-card" aria-label="Senaste aktivitet i teamet">
            <div className="row-between" style={{ marginBottom: 10, gap: 8 }}>
              <div>
                <span className="ll-kicker">AKTIVITET</span>
                <h2 style={{ fontSize: 15.5, fontWeight: 680, marginTop: 2 }}>Senaste händelser</h2>
              </div>
              <Link href="/team/chat" className={`btn btn-xs ${unreadChatCount > 0 ? 'btn-primary' : 'btn-ghost'}`}>
                <Icon name="comments" size={12} />
                {unreadChatCount > 0 ? `Chatt (${unreadChatCount})` : 'Chatt'}
              </Link>
            </div>

            {recentTeamActivity.length > 0 ? (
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
            ) : (
              <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                Inga registrerade händelser ännu i {monthLabel(curMonth, 'short')}.
              </p>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
