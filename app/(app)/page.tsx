'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { DailyFocusSection } from '@/components/daily-focus';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { useQuickPlus } from '@/components/use-quick-plus';
import {
  buildBenchmarks,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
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
import { buildWeeklySprint } from '@/lib/compass';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import type { Entry, Goals } from '@/lib/types';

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

  const paceHeadline =
    heroSales >= heroSalesTarget
      ? `Månadsmålet för ${monthLabel(curMonth, 'short')} är nått (${fmt(heroSales)} av ${fmt(heroSalesTarget)} sälj).`
      : paceDiffPct >= 4
        ? `Ni ligger ${paceDiffPct}% före planerad takt i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
        : paceDiffPct >= -6
          ? `Rakt i fas med månadstakten i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
          : `Behöver ${heroNeed.perDay != null ? `${f1(heroNeed.perDay)} sälj/dag` : `${fmt(heroNeed.remaining)} sälj`} för att nå månadsmålet.`;

  return (
    <div className="ll-page">
      {/* Header */}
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

      {/* 1. DAGENS PRESTATION — Kompakt helhetsbild i ett enda block */}
      <section className="card ll-today-hero" aria-label="Dagens prestation">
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
            <Badge tone={remainingToday === 0 && hasTodayActivity ? 'mint' : 'aqua'}>
              {hasTodayActivity
                ? remainingToday > 0
                  ? `${fmt(remainingToday)} kvar till dagsmål`
                  : `Dagsmål nått${todaySales > dailyTarget ? ` (+${fmt(todaySales - dailyTarget)})` : ''}`
                : `${fmt(remainingToday)} kvar till dagsmål`}
            </Badge>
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
      </section>

      {/* 2. VECKA & MÅNAD — Snabb målstatus utan upprepning av detaljanalys */}
      <section className="grid g-2" aria-label="Vecka och månad i korthet">
        <div className="card ll-quick-period-card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="ll-kicker ice">Denna vecka (Mån–Fre)</span>
            <Badge tone={weekPct >= 100 ? 'mint' : 'aqua'}>{weekPct}%</Badge>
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
            <Badge tone={heroSalesPct >= expectedPacePct ? 'mint' : 'aqua'}>{heroSalesPct}%</Badge>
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

      {/* 3. DAGENS FOKUS */}
      <DailyFocusSection
        todaySales={todaySales}
        todayTb={todayTb}
        defaultSalesTarget={fallbackDailySales}
        defaultTbTarget={fallbackDailyTb}
      />

      {/* 4. JULKALENDERN SNABBLÄNK */}
      {data?.dailyMissionBridge && (
        <section className="card ll-mission-bridge" aria-label="Julkalendern snabblänk">
          <div className="ll-mission-bridge-inner">
            <div style={{ minWidth: 0 }}>
              <span className="ll-kicker aqua" style={{ marginBottom: 4 }}>JULKALENDERN</span>
              {data.dailyMissionBridge.viewerRole === 'seller' && data.dailyMissionBridge.revealed ? (
                <div style={{ fontSize: 13.5, color: 'var(--tx)' }}>
                  <strong>Morgondagens arbetspass ({dateLabel(data.dailyMissionBridge.missionDate)}):</strong>{' '}
                  {data.dailyMissionBridge.shiftLabel} ({data.dailyMissionBridge.workHours} h) ·{' '}
                  <span style={{ color: 'var(--aqua)', fontWeight: 600 }}>
                    {data.dailyMissionBridge.salesTarget} avtal
                  </span>{' '}
                  · Fokus: {data.dailyMissionBridge.focusTitle}
                </div>
              ) : data.dailyMissionBridge.revealed ? (
                <div style={{ fontSize: 13.5, color: 'var(--tx)' }}>
                  <strong>Dagens lucka ({dateLabel(data.dailyMissionBridge.missionDate)}):</strong>{' '}
                  {data.dailyMissionBridge.shiftLabel} ({data.dailyMissionBridge.workHours} h) ·{' '}
                  <span style={{ color: 'var(--aqua)', fontWeight: 600 }}>
                    {data.dailyMissionBridge.salesTarget} avtal
                  </span>{' '}
                  · Fokus: {data.dailyMissionBridge.focusTitle}
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: 'var(--tx-2)' }}>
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

      {/* 5. OLOGGADE DAGAR & TEAMETS AKTIVITET */}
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
