'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { TiltCard } from '@/components/tilt-card';
import { SprintCompassCard } from '@/components/sprint-compass';
import { MonthlyForecastCard } from '@/components/monthly-forecast';
import { DailySalesRhythmCard } from '@/components/daily-rhythm';
import { SalesTrendPro } from '@/components/charts-pro';
import { useQuickPlus } from '@/components/use-quick-plus';
import { computeMonthlyForecast, computeSalesPerHourSummary, computeTeamVsMe } from '@/lib/analytics';
import { openWorkdays } from '@/lib/analysis';
import {
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  MOOD_EMOJI,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import { buildShiftCompass, buildWeeklySprint } from '@/lib/compass';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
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

  // Today's metrics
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

  // Team month totals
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

  // Personal month totals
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
  const myTbPct = pct(myTb, personalTarget.tb_target);

  // Pace, Forecast, Team vs Me & Sales per Hour
  const workdays = Math.max(1, workdaysInMonth(curMonth));
  const elapsed = Math.max(1, today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today));
  const remainingDays = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
  const expectedPacePct = pct(elapsed, workdays);

  const teamForecast = useMemo(
    () =>
      computeMonthlyForecast({
        entries: teamMonthEntries,
        currentSales: teamSales,
        currentTb: teamTb,
        targetSales: resolvedGoals.team.sales_target,
        targetTb: resolvedGoals.team.tb_target,
        elapsedWorkdays: elapsed,
        totalWorkdays: workdays,
        remainingWorkdays: remainingDays,
      }),
    [teamMonthEntries, teamSales, teamTb, resolvedGoals.team, elapsed, workdays, remainingDays],
  );

  const myForecast = useMemo(
    () =>
      computeMonthlyForecast({
        entries: myMonthEntries,
        currentSales: mySales,
        currentTb: myTb,
        targetSales: personalTarget.sales_target,
        targetTb: personalTarget.tb_target,
        elapsedWorkdays: elapsed,
        totalWorkdays: workdays,
        remainingWorkdays: remainingDays,
      }),
    [myMonthEntries, mySales, myTb, personalTarget, elapsed, workdays, remainingDays],
  );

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
  const dailyTarget = Math.max(1, Math.round((isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target) / workdays));
  const todayRingPct = Math.min(100, pct(todaySales, dailyTarget));
  const ringCircumference = 2 * Math.PI * 18;
  const ringDashOffset = ringCircumference * (1 - todayRingPct / 100);

  const recentEntries = useMemo(() => {
    const src = isManager ? teamMonthEntries : data?.myEntries || [];
    return src.slice().sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 5);
  }, [isManager, teamMonthEntries, data?.myEntries]);

  const monthSeries = useMemo(() => {
    const fakeGoals: Goals = {
      daily_sales: resolvedGoals.team.sales_target / workdays,
      daily_tb: resolvedGoals.team.tb_target / workdays,
      weekly_sales: (resolvedGoals.team.sales_target / workdays) * 5,
      weekly_tb: (resolvedGoals.team.tb_target / workdays) * 5,
      monthly_sales: resolvedGoals.team.sales_target,
      monthly_tb: resolvedGoals.team.tb_target,
    };
    const w = resolvePeriodWindow({ ...defaultPeriodSelection(today), mode: 'month', month: curMonth }, fakeGoals, today);
    return buildPeriodSeries(teamMonthEntries, w, fakeGoals, today);
  }, [curMonth, workdays, resolvedGoals.team, teamMonthEntries, today]);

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

  const weeklyTarget = isManager
    ? Math.max(1, Math.round((resolvedGoals.team.sales_target / workdays) * 5))
    : Math.max(1, Math.round((personalTarget.sales_target / workdays) * 5));

  const weeklySprint = useMemo(
    () => buildWeeklySprint(sprintEntries, weeklyTarget, today),
    [sprintEntries, weeklyTarget, today],
  );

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
        <Skeleton height={100} />
        <div className="grid g-2">
          <Skeleton height={180} />
          <Skeleton height={180} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      {/* Open Header */}
      <header className="ll-header">
        <div>
          <div className="ll-kicker mint">
            <span className="live-dot" />
            {dateLabel(today)}
          </div>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Hej {me.display_name}</h1>
          <p className="ll-subtitle">
            {isManager
              ? `Överblick för ${monthLabel(curMonth)} — ${elapsed} av ${workdays} arbetsdagar (${expectedPacePct}% av månaden).`
              : myTodayRow
                ? `Idag har du registrerat ${fmt(myTodayRow.sales)} sälj och ${fmtMoney(myTodayRow.tb_sek)}.`
                : 'Du har inte loggat dagens siffror ännu.'}
          </p>
        </div>

        <div className="ll-actions">
          <div className="ll-ring-wrap" title={`Dagens mål: ${fmt(todaySales)} / ${fmt(dailyTarget)} sälj`}>
            <svg className="ll-ring" viewBox="0 0 44 44" aria-hidden="true">
              <defs>
                <linearGradient id="llDailyRingMint" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a7f3d0" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <linearGradient id="llDailyRingIce" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#bae6fd" />
                  <stop offset="100%" stopColor="#0284c7" />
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
          <Link href="/month" className="btn btn-ghost">
            Månadsöversikt <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </header>

      {/* Today & Efficiency Strip */}
      <section className="ll-strip" aria-label="Dagens siffror">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj idag</span>
          <span className="ll-strip-val">{fmt(todaySales)}</span>
          <span className="ll-strip-sub">{todayEntries.length > 0 ? 'Registrerat' : 'Ej registrerat'}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">TB idag</span>
          <span className="ll-strip-val">{fmtMoney(todayTb)}</span>
          <span className="ll-strip-sub">{todaySales > 0 ? `${fmtMoney(todayTb / todaySales)} / affär` : '—'}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj / timme ({monthLabel(curMonth, 'short')})</span>
          <span className="ll-strip-val">
            {monthHourSummary.salesPerHour != null ? f1(monthHourSummary.salesPerHour) : '—'}
          </span>
          <span className="ll-strip-sub">
            {monthHourSummary.tbPerHour != null && monthHourSummary.workedHours != null
              ? `${fmtMoney(monthHourSummary.tbPerHour)}/h · ${f1(monthHourSummary.workedHours)} h (${monthHourSummary.sourceMode === 'herobase_verified' ? 'HeroBase' : 'Manuell'})`
              : 'Ingen arbetstid loggad'}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Samtal idag</span>
          <span className="ll-strip-val">{todayCalls > 0 ? fmt(todayCalls) : '—'}</span>
          <span className="ll-strip-sub">
            {todayCalls > 0 && todayHours > 0 ? `${f1(todayCalls / todayHours)} samtal/h` : 'Via logg eller HeroBase'}
          </span>
        </div>
      </section>

      {/* Two Balanced Monthly Cards with Monthly Forecast + Team vs Me */}
      <div className="grid g-2">
        <TiltCard>
          <Link href="/month" className="card hover" style={{ display: 'flex', flexDirection: 'column', gap: 18, height: '100%' }}>
            <div className="row-between">
              <div>
                <span className="ll-kicker mint">Team · {monthLabel(curMonth)}</span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>Lagets månad</h2>
              </div>
              <Badge tone={teamSalesPct >= expectedPacePct ? 'mint' : 'default'}>{teamSalesPct}% av mål</Badge>
            </div>

            <div>
              <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
                {fmt(teamSales)}{' '}
                <span style={{ fontSize: 15, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)} sälj</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <Progress value={teamSalesPct} />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Total TB</div>
                <div className="ll-card-foot-val">
                  {fmtMoney(teamTb)} <span style={{ fontSize: 11, color: 'var(--mu)', fontWeight: 500 }}>({teamTbPct}%)</span>
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Månadsprognos</div>
                <div
                  className="ll-card-foot-val"
                  style={{
                    color: !teamForecast.reliable
                      ? 'var(--mu)'
                      : (teamForecast.salesForecastPct || 0) >= 100
                        ? 'var(--mint)'
                        : 'var(--amber)',
                  }}
                >
                  {teamForecast.reliable && teamForecast.projectedSales != null
                    ? `~${fmt(teamForecast.projectedSales)} st · ~${fmtMoney(teamForecast.projectedTb || 0)}`
                    : 'Väntar på ≥ 2 dgr'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">{teamNeed.done ? 'Status' : 'Behov / dag'}</div>
                <div className="ll-card-foot-val" style={{ color: teamNeed.done ? 'var(--mint)' : undefined }}>
                  {teamNeed.done ? 'Uppnått' : teamNeed.perDay != null ? `${f1(teamNeed.perDay)} st/dag` : `${fmt(teamNeed.remaining)} kvar`}
                </div>
              </div>
            </div>
          </Link>
        </TiltCard>

        <TiltCard>
          <Link href="/team" className="card hover" style={{ display: 'flex', flexDirection: 'column', gap: 18, height: '100%' }}>
            <div className="row-between">
              <div>
                <span className="ll-kicker ice">{isManager ? `${mySubjectName} · ${monthLabel(curMonth)}` : `Min prestation · ${monthLabel(curMonth)}`}</span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>Personligt mål &amp; teamjämförelse</h2>
              </div>
              <Badge tone="ice">
                {teamVsMe.multiSeller && teamVsMe.salesDeltaPct != null
                  ? `${teamVsMe.salesDeltaPct >= 0 ? `+${teamVsMe.salesDeltaPct}%` : `${teamVsMe.salesDeltaPct}%`} mot teamsnitt`
                  : `${mySalesPct}% av mål`}
              </Badge>
            </div>

            <div>
              <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
                {fmt(mySales)}{' '}
                <span style={{ fontSize: 15, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)} sälj</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <Progress value={mySalesPct} tone="ice" />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Total TB</div>
                <div className="ll-card-foot-val">
                  {fmtMoney(myTb)} <span style={{ fontSize: 11, color: 'var(--mu)', fontWeight: 500 }}>({myTbPct}%)</span>
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Prognos</div>
                <div
                  className="ll-card-foot-val"
                  style={{
                    color: !myForecast.reliable
                      ? 'var(--mu)'
                      : (myForecast.salesForecastPct || 0) >= 100
                        ? 'var(--ice)'
                        : 'var(--amber)',
                  }}
                >
                  {myForecast.reliable && myForecast.projectedSales != null
                    ? `~${fmt(myForecast.projectedSales)} st · ~${fmtMoney(myForecast.projectedTb || 0)}`
                    : 'Väntar på ≥ 2 dgr'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">{myNeed.done ? 'Status' : 'Behov / dag'}</div>
                <div className="ll-card-foot-val" style={{ color: myNeed.done ? 'var(--mint)' : undefined }}>
                  {myNeed.done ? 'Uppnått' : myNeed.perDay != null ? `${f1(myNeed.perDay)} st/dag` : `${fmt(myNeed.remaining)} kvar`}
                </div>
              </div>
            </div>
          </Link>
        </TiltCard>
      </div>

      {/* Monthly Forecast (#7) & Daily Sales Rhythm (#8) */}
      <div className="grid g-2">
        <MonthlyForecastCard
          teamForecast={teamForecast}
          personalForecast={myForecast}
          personalLabel={isManager ? mySubjectName : 'Min'}
          monthLabelText={monthLabel(curMonth)}
          defaultScope={isManager ? 'team' : 'personal'}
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
      </div>

      {/* Weekly Sprint (Mon-Fri) & Actionable Shift Compass */}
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

      {/* Quiet inline missing workday quick-log strip (only if past workdays lack entries) */}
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

      {/* Month Trend Chart (with Månadsloppet S-curve + dashed forecast projection) */}
      <SalesTrendPro
        series={monthSeries}
        dailyGoalSales={resolvedGoals.team.sales_target / workdays}
        dailyGoalTb={resolvedGoals.team.tb_target / workdays}
        windowLabel={monthLabel(curMonth)}
      />

      {/* Recent Activity */}
      {recentEntries.length > 0 && (
        <section className="card" aria-label="Senaste registreringar">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div>
              <span className="ll-kicker">Aktivitet</span>
              <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Senaste dagarna</h2>
            </div>
            <Link href="/month" className="btn btn-sm btn-ghost">
              Se hela månaden <Icon name="arrow-right" size={13} />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  {isManager && <th>Säljare</th>}
                  <th className="r">Sälj</th>
                  <th className="r">TB</th>
                  <th className="r">Timmar</th>
                  {!isManager && <th className="r">Åtgärd</th>}
                </tr>
              </thead>
              <tbody>
                {recentEntries.map((e) => {
                  const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
                  const moodIcon = e.mood ? MOOD_EMOJI[e.mood] : '';
                  const tagText = Array.isArray(e.tags) && e.tags.length > 0 ? `#${e.tags[0]}` : '';
                  return (
                    <tr key={e.id}>
                      <td>
                        <div className="nowrap" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {moodIcon && <span title={`Humör: ${e.mood}`}>{moodIcon}</span>}
                          <span>{dateLabel(e.entry_date)}</span>
                          {tagText && <span className="ll-tag-chip">{tagText}</span>}
                        </div>
                        {e.note && (
                          <div style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 2, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.note}>
                            {e.note}
                          </div>
                        )}
                      </td>
                      {isManager && <td>{sellerName}</td>}
                      <td className="r num"><b>{fmt(e.sales)}</b></td>
                      <td className="r num">{fmtMoney(e.tb_sek)}</td>
                      <td className="r num">{e.hours != null ? `${f1(e.hours)} h` : '—'}</td>
                      {!isManager && (
                        <td className="r">
                          <button type="button" className="btn btn-sm btn-ghost" onClick={() => openRegister({ date: e.entry_date, entry: e })}>
                            Redigera
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
