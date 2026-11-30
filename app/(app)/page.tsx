'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { SpotlightSurface } from '@/components/experience-primitives';
import { SalesTrendPro } from '@/components/charts-pro';
import { Avatar, Badge, Progress, Skeleton, Sparkline } from '@/components/ui';
import { useQuickPlus } from '@/components/use-quick-plus';
import { computeMonthlyForecast } from '@/lib/analytics';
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
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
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

  // Dagens siffror (personligt för säljare, team för chef)
  const todayEntries = useMemo(
    () =>
      isManager
        ? allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today)
        : (data?.myEntries || []).filter((e) => e.entry_date === today),
    [isManager, allEntries, sellers, data?.myEntries, today],
  );
  const todaySales = todayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const todayTb = todayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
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

  // Dag & vecka
  const subjectUserGoals = isManager ? primarySeller?.goals : (data?.team || []).find((m) => m.username === me.username)?.goals;
  const sellerDailySum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_sales || 0), 0);
  const sellerWeeklySum = sellers.reduce((sum, s) => sum + Number(s.goals?.weekly_sales || 0), 0);
  const sellerDailyTbSum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_tb || 0), 0);

  const fallbackDailySales = isManager
    ? sellerDailySum > 0
      ? sellerDailySum
      : Math.max(1, Math.round(resolvedGoals.team.sales_target / workdays))
    : subjectUserGoals?.daily_sales && subjectUserGoals.daily_sales > 0
      ? subjectUserGoals.daily_sales
      : Math.max(1, Math.round(personalTarget.sales_target / workdays));

  const dailyTarget = data?.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
    ? data.dailyFocusToday.sales_target
    : fallbackDailySales;

  const weeklyTarget = isManager
    ? sellerWeeklySum > 0
      ? sellerWeeklySum
      : Math.max(1, Math.round((resolvedGoals.team.sales_target / workdays) * 5))
    : subjectUserGoals?.weekly_sales && subjectUserGoals.weekly_sales > 0
      ? subjectUserGoals.weekly_sales
      : Math.max(1, Math.round((personalTarget.sales_target / workdays) * 5));

  const remainingToday = Math.max(0, dailyTarget - todaySales);
  const remainingMonthSales = Math.max(0, heroSalesTarget - heroSales);
  const remainingMonthTb = Math.max(0, heroTbTarget - heroTb);

  // Teamets enkla sammanslagna dagsmål (uppdateras live vid varje nytt sälj)
  const teamDailySalesGoal = sellerDailySum > 0 ? sellerDailySum : Math.max(1, Math.round(resolvedGoals.team.sales_target / workdays));
  const teamDailyTbGoal = sellerDailyTbSum > 0 ? sellerDailyTbSum : Math.max(500, Math.round(resolvedGoals.team.tb_target / workdays));
  const teamTodayEntries = useMemo(
    () => allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today),
    [allEntries, sellers, today],
  );
  const teamTodaySales = teamTodayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const teamTodayTb = teamTodayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const teamTodayPct = pct(teamTodaySales, teamDailySalesGoal);

  const teamTotalPct = pct(teamSales, resolvedGoals.team.sales_target);
  const teamPaceDiffPct = teamTotalPct - expectedPacePct;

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

  const recentTeamActivity = useMemo(
    () =>
      (data?.activity || [])
        .map((a) => formatPublicTeamActivity(a))
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 4),
    [data?.activity],
  );
  const unreadChatCount = data?.chatUnreadCount || 0;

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
        const sTarget =
          resolvedGoals.personal[s.username]?.sales_target ??
          s.goals.monthly_sales ??
          140;
        const sPct = pct(sSales, sTarget);
        const avgTb = sSales > 0 ? Math.round(sTb / sSales) : null;
        return {
          username: s.username,
          displayName: s.display_name,
          sales: sSales,
          tb: sTb,
          todaySales: sTodaySales,
          target: sTarget,
          pct: sPct,
          avgTb,
        };
      })
      .sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  }, [sellers, bounds, today, resolvedGoals.personal]);

  const leader = leaderboard[0] || null;

  // Sparkline senaste 7 registrerade värden
  const sparkValues = useMemo(() => {
    const sorted = [...heroEntries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    return sorted.slice(-7).map((e) => Number(e.sales || 0));
  }, [heroEntries]);

  // Månadens trendserie för charten
  const monthChartSeries = useMemo(() => {
    const fakeGoals: Goals = {
      daily_sales: heroSalesTarget / workdays,
      daily_tb: heroTbTarget / workdays,
      weekly_sales: (heroSalesTarget / workdays) * 5,
      weekly_tb: (heroTbTarget / workdays) * 5,
      monthly_sales: heroSalesTarget,
      monthly_tb: heroTbTarget,
    };
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: curMonth };
    const win = resolvePeriodWindow(sel, fakeGoals, today);
    return buildPeriodSeries(heroEntries, win, fakeGoals, today);
  }, [heroEntries, heroSalesTarget, heroTbTarget, workdays, today, curMonth]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={86} />
        <div className="dash-kpi-grid">
          <Skeleton height={130} />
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

  const paceHeadline =
    heroSales >= heroSalesTarget
      ? `Månadsmålet för ${monthLabel(curMonth, 'short')} är uppnått (${fmt(heroSales)} av ${fmt(heroSalesTarget)} sälj).`
      : paceDiffPct >= 4
        ? `${paceDiffPct}% före planerad månadstakt (dag ${elapsed} av ${workdays}).`
        : paceDiffPct >= -5
          ? `Rakt i fas med månadstakten i ${monthLabel(curMonth, 'short')} (dag ${elapsed} av ${workdays}).`
          : `Behöver ${heroNeed.perDay != null ? `${f1(heroNeed.perDay)} sälj/dag` : `${fmt(heroNeed.remaining)} sälj`} för att nå månadsmålet.`;

  return (
    <div className="ll-page">
      {/* 1. REN KONTROLLCENTRAL-HEADER + ENKELT TEAMETS DAGSMÅL */}
      <SpotlightSurface className="card dash-hero-bar" ariaLabel="Kontrollcentral huvud" beam>
        <div className="dash-hero-top">
          <div>
            <div className="ll-kicker aqua num">
              <span className="live-dot aqua" />
              KONTROLLCENTRAL · {today}
            </div>
            <h1 className="ll-title" style={{ marginTop: 4 }}>Hej {me.display_name}</h1>
            <p className="ll-subtitle" style={{ marginTop: 3 }}>{paceHeadline}</p>
          </div>

          <div className="dash-hero-right">
            {/* Enkelt, sammanslaget Teamets dagsmål (uppdateras direkt efter varje sälj) */}
            <div className="dash-team-goal-pill" aria-label="Teamets sammanslagna dagsmål">
              <div className="dash-team-goal-row">
                <span className="dash-team-goal-kicker">TEAMETS DAGSMÅL</span>
                <span className="dash-team-goal-pct num">
                  <strong>{fmt(teamTodaySales)}/{fmt(teamDailySalesGoal)}</strong>
                  <span>{teamTodayPct}%</span>
                </span>
              </div>
              <div className="dash-team-goal-track">
                <span style={{ width: `${Math.min(100, teamTodayPct)}%` }} />
              </div>
              <div className="dash-team-goal-sub num">
                <span>{fmtMoney(teamTodayTb)} / {fmtMoney(teamDailyTbGoal)} TB idag</span>
                <span>
                  {teamTodaySales >= teamDailySalesGoal
                    ? 'Dagsmål nått'
                    : `${fmt(Math.max(0, teamDailySalesGoal - teamTodaySales))} kvar`}
                </span>
              </div>
            </div>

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
      </SpotlightSurface>

      {/* 2. 4 KRISPIGA KPI-KORT (Svarar på 1. Jag, 2. Team, 3. Krav/dag, 4. Återstår/Prognos) */}
      <section className="dash-kpi-grid" aria-label="Nyckeltal i korthet">
        <article className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">{isManager ? 'TEAMETS DAG' : 'HUR LIGGER JAG TILL'}</span>
            <Badge tone={paceDiffPct >= 0 ? 'mint' : 'gold'}>
              {paceDiffPct >= 0 ? `+${paceDiffPct}%` : `${paceDiffPct}%`} vs takt
            </Badge>
          </div>
          <div className="dash-kpi-value num">
            <strong>{fmt(heroSales)}</strong>
            <span>/ {fmt(heroSalesTarget)} sälj</span>
          </div>
          <div className="dash-kpi-meta num">
            <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>{fmtMoney(heroTb)} TB</span>
            <span>·</span>
            <span>{heroSalesPct}% av mål ({heroTbPct}% TB)</span>
          </div>
          <div className="dash-kpi-foot">
            <span className="muted num" style={{ fontSize: 11.5 }}>
              Idag: {fmt(todaySales)} / {fmt(dailyTarget)} sälj · {fmtMoney(todayTb)}
            </span>
            {sparkValues.length >= 2 && (
              <div style={{ width: 64 }}>
                <Sparkline values={sparkValues} height={22} />
              </div>
            )}
          </div>
        </article>

        <article className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">HUR LIGGER TEAMET TILL</span>
            <Badge tone={teamPaceDiffPct >= 0 ? 'mint' : 'aqua'}>
              {teamTotalPct}% · takt {expectedPacePct}%
            </Badge>
          </div>
          <div className="dash-kpi-value num">
            <strong>{fmt(teamSales)}</strong>
            <span>/ {fmt(resolvedGoals.team.sales_target)} sälj</span>
          </div>
          <div className="dash-kpi-meta num">
            <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>{fmtMoney(teamTb)} TB</span>
            <span>·</span>
            <span>Mål {fmtMoney(resolvedGoals.team.tb_target)}</span>
          </div>
          <div className="dash-kpi-bar">
            <Progress value={teamTotalPct} tone="aqua" />
          </div>
        </article>

        <article className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">VAD BEHÖVS PER DAG</span>
            <Badge tone={heroNeed.done ? 'mint' : 'default'}>
              {fmt(remainingDays)} arb.dgr kvar
            </Badge>
          </div>
          <div className="dash-kpi-value num">
            <strong>{heroNeed.done ? 'Klart' : heroNeed.perDay != null ? f1(heroNeed.perDay) : fmt(heroNeed.remaining)}</strong>
            {!heroNeed.done && heroNeed.perDay != null && <span>sälj / dag</span>}
          </div>
          <div className="dash-kpi-meta num">
            <span>
              {remainingToday > 0
                ? `${fmt(remainingToday)} kvar till dagens mål (${fmt(dailyTarget)})`
                : `Dagens mål nått (${fmt(todaySales)}/${fmt(dailyTarget)})`}
            </span>
          </div>
          <div className="dash-kpi-foot">
            <Link href="/tools?tool=planner" className="ll-quick-cta">
              Dagsplanerare <Icon name="arrow-right" size={12} />
            </Link>
            <Link href="/goals" className="ll-quick-cta">
              Justera mål <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </article>

        <article className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">ÅTERSTÅR &amp; PROGNOS</span>
            <Badge tone={heroForecast.projectedSales != null && heroForecast.projectedSales >= heroSalesTarget ? 'mint' : 'aqua'}>
              {heroForecast.projectedSales != null ? `Prognos ~${fmt(heroForecast.projectedSales)}` : `Dag ${elapsed}/${workdays}`}
            </Badge>
          </div>
          <div className="dash-kpi-value num">
            <strong>{fmt(remainingMonthSales)}</strong>
            <span>sälj kvar till mål</span>
          </div>
          <div className="dash-kpi-meta num">
            <span style={{ color: 'var(--aqua-2)', fontWeight: 650 }}>
              {remainingMonthTb > 0 ? `${fmtMoney(remainingMonthTb)} TB kvar` : 'TB-målet uppnått'}
            </span>
          </div>
          <div className="dash-kpi-foot">
            <span className="muted num" style={{ fontSize: 11.5 }}>
              {leader ? `Leder nu: ${leader.displayName} (${fmt(leader.sales)} st)` : `Snitt-TB: ${teamSales > 0 ? fmtMoney(Math.round(teamTb / teamSales)) : '—'}`}
            </span>
            <Link href="/month" className="ll-quick-cta">
              Månad <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </article>
      </section>

      {/* 3. KONTROLLGRID: MÅNADENS UTVECKLING (2/3) + LEADERBOARD & AKTIVITET (1/3) */}
      <section className="dash-main-grid" aria-label="Utveckling, leaderboard och aktivitet">
        <div className="stack" style={{ gap: 14 }}>
          <SalesTrendPro
            series={monthChartSeries}
            dailyGoalSales={heroSalesTarget / workdays}
            dailyGoalTb={heroTbTarget / workdays}
            windowLabel={`${isManager ? 'Hela teamet' : me.display_name} · ${monthLabel(curMonth)}`}
            title="Månadens utveckling"
            defaultMetric="sales"
            allowedMetrics={['sales', 'tb', 'cum']}
          />

          <div className="card dash-week-card" aria-label="Veckans arbetsdagar">
            <div className="row-between" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
              <div>
                <span className="ll-kicker ice">DENNA VECKA (MÅN–FRE)</span>
                <div className="num" style={{ fontSize: 15.5, fontWeight: 700, marginTop: 2 }}>
                  {fmt(weeklySprint.weekSales)} / {fmt(weeklyTarget)} sälj ·{' '}
                  <span style={{ color: 'var(--aqua-2)' }}>{fmtMoney(weekTbActual)}</span>
                </div>
              </div>
              <Badge tone={weekPct >= 100 ? 'mint' : 'aqua'}>{weekPct}% av veckomål</Badge>
            </div>
            <div className="ll-week-dots">
              {weeklySprint.days.slice(0, 5).map((d) => (
                <div key={d.iso} className={`ll-week-dot ${d.isToday ? 'today' : ''} ${(d.sales ?? 0) > 0 ? 'hit' : ''}`}>
                  <span className="ll-week-dot-lbl">{d.label}</span>
                  <span className="ll-week-dot-val">{(d.sales ?? 0) > 0 ? d.sales : '–'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className="stack" style={{ gap: 14 }}>
          {/* VEM LEDER? — Kompakt Leaderboard */}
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
                      </div>
                      <div className="dash-leader-nums num">
                        <strong>{fmt(row.sales)} / {fmt(row.target)}</strong>
                        <span style={{ color: 'var(--aqua-2)' }}>{fmtMoney(row.tb)}</span>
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

          {/* SENASTE AKTIVITET + CHATT */}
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
        </aside>
      </section>
    </div>
  );
}
