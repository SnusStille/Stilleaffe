'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { DailyFocusSection } from '@/components/daily-focus';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { TiltCard } from '@/components/tilt-card';
import { SprintCompassCard } from '@/components/sprint-compass';
import { DailySalesRhythmCard } from '@/components/daily-rhythm';
import { useQuickPlus } from '@/components/use-quick-plus';
import { computeSalesPerHourSummary, computeTeamVsMe } from '@/lib/analytics';
import { openWorkdays } from '@/lib/analysis';
import {
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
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

  // Dagens siffror (Dashboard = dagens nuläge & fokus, detaljerad TB-ekonomi bor på Min Månad)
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

  const fallbackDailySales = Math.max(1, Math.round((isManager ? resolvedGoals.team.sales_target : personalTarget.sales_target) / workdays));
  const fallbackDailyTb = Math.max(500, Math.round((isManager ? resolvedGoals.team.tb_target : personalTarget.tb_target) / workdays));
  const dailyTarget = data?.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
    ? data.dailyFocusToday.sales_target
    : fallbackDailySales;

  const todayRingPct = Math.min(100, pct(todaySales, dailyTarget));
  const ringCircumference = 2 * Math.PI * 18;
  const ringDashOffset = ringCircumference * (1 - todayRingPct / 100);

  const recentEntries = useMemo(() => {
    const src = isManager ? teamMonthEntries : data?.myEntries || [];
    return src.slice().sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 5);
  }, [isManager, teamMonthEntries, data?.myEntries]);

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
        <Skeleton height={116} />
        <Skeleton height={100} />
        <div className="grid g-2">
          <Skeleton height={180} />
          <Skeleton height={180} />
        </div>
      </div>
    );
  }

  return (
    <div className="ll-page">
      {/* Open Header */}
      <header className="ll-header">
        <div>
          <div className="ll-kicker aqua">
            <span className="live-dot aqua" />
            {dateLabel(today)}
          </div>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Hej {me.display_name}</h1>
          <p className="ll-subtitle">
            {isManager
              ? `Live-puls för ${monthLabel(curMonth)} — dag ${elapsed} av ${workdays} arbetsdagar (${expectedPacePct}% av månaden).`
              : myTodayRow
                ? `Idag har du loggat ${fmt(myTodayRow.sales)} sälj och ${todayCalls > 0 ? `${fmt(todayCalls)} samtal` : 'dagens pass är aktivt'}.`
                : 'Dagens registrering väntar — sätt ditt fokus och håll takten.'}
          </p>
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
                  <stop offset="0%" stopColor="#a5f3fc" />
                  <stop offset="100%" stopColor="#0891b2" />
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
            Min Månad &amp; TB <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </header>

      {/* Daily Focus Routine (Morgon-check-in, sparat fokus & smart påminnelse) */}
      <DailyFocusSection
        todaySales={todaySales}
        todayTb={todayTb}
        defaultSalesTarget={fallbackDailySales}
        defaultTbTarget={fallbackDailyTb}
      />

      {/* Dagens Live-Puls (renodlad från detaljerade TB-dubletter som nu bor i Min Månad) */}
      <section className="ll-strip" aria-label="Dagens live-puls">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj idag</span>
          <span className="ll-strip-val">
            <AnimatedNumber value={todaySales} />
          </span>
          <span className="ll-strip-sub">{todayEntries.length > 0 ? `Mål ${fmt(dailyTarget)} st` : 'Ej registrerat ännu'}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Samtal idag</span>
          <span className="ll-strip-val">
            {todayCalls > 0 ? <AnimatedNumber value={todayCalls} /> : '—'}
          </span>
          <span className="ll-strip-sub">
            {todayCalls > 0 && todayHours > 0 ? `${f1(todayCalls / todayHours)} samtal/h` : 'Via logg eller HeroBase'}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj / timme</span>
          <span className="ll-strip-val">
            {todayHours > 0 ? f1(todaySales / todayHours) : monthHourSummary.salesPerHour != null ? f1(monthHourSummary.salesPerHour) : '—'}
          </span>
          <span className="ll-strip-sub">
            {todayHours > 0 ? `Idag (${f1(todayHours)} h)` : `Månadssnitt (${monthLabel(curMonth, 'short')})`}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Veckosprint</span>
          <span className="ll-strip-val">
            <AnimatedNumber value={weeklySprint.weekSales} />{' '}
            <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(weeklySprint.target)}</small>
          </span>
          <span className="ll-strip-sub">{pct(weeklySprint.weekSales, weeklySprint.target)}% av veckomålet</span>
        </div>
      </section>

      {/* Två snabba översiktskort (fokus på måltakt & väg vidare — full TB-kalkyl bor på /month) */}
      <div className="grid g-2">
        <TiltCard>
          <Link href="/month" className="card hover" style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>
            <div className="row-between">
              <div>
                <span className="ll-kicker ice">{isManager ? `${mySubjectName} · ${monthLabel(curMonth)}` : `Min månadstakt · ${monthLabel(curMonth)}`}</span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>Personligt säljmål</h2>
              </div>
              <Badge tone="ice">{mySalesPct}% av mål</Badge>
            </div>

            <div>
              <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
                <AnimatedNumber value={mySales} />{' '}
                <span style={{ fontSize: 15, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)} sälj</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <Progress value={mySalesPct} tone="ice" />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Behov / arbetsdag</div>
                <div className="ll-card-foot-val" style={{ color: myNeed.done ? 'var(--mint)' : undefined }}>
                  {myNeed.done ? 'Mål nått!' : myNeed.perDay != null ? `${f1(myNeed.perDay)} st/dag` : `${fmt(myNeed.remaining)} kvar`}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Återstående dagar</div>
                <div className="ll-card-foot-val">{fmt(remainingDays)} dgr</div>
              </div>
              <div>
                <div className="ll-card-foot-label">TB &amp; prognos</div>
                <div className="ll-card-foot-val accent">Se Min Månad →</div>
              </div>
            </div>
          </Link>
        </TiltCard>

        <TiltCard>
          <Link href="/team" className="card hover" style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>
            <div className="row-between">
              <div>
                <span className="ll-kicker mint">Team · {monthLabel(curMonth)}</span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>Lagets takt &amp; ranking</h2>
              </div>
              <Badge tone={teamSalesPct >= expectedPacePct ? 'mint' : 'default'}>{teamSalesPct}% av teammål</Badge>
            </div>

            <div>
              <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
                <AnimatedNumber value={teamSales} />{' '}
                <span style={{ fontSize: 15, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)} sälj</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <Progress value={teamSalesPct} />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Mot teamsnitt</div>
                <div className="ll-card-foot-val">
                  {teamVsMe.multiSeller && teamVsMe.salesDeltaPct != null
                    ? `${teamVsMe.salesDeltaPct >= 0 ? '+' : ''}${teamVsMe.salesDeltaPct}%`
                    : `${teamSalesPct}%`}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Teambehov / dag</div>
                <div className="ll-card-foot-val">
                  {teamNeed.done ? 'Uppnått' : teamNeed.perDay != null ? `${f1(teamNeed.perDay)} st/dag` : `${fmt(teamNeed.remaining)} kvar`}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Ranking &amp; Chat</div>
                <div className="ll-card-foot-val accent">Se Team →</div>
              </div>
            </div>
          </Link>
        </TiltCard>
      </div>

      {/* Live Daily Sales Rhythm + Weekly Sprint & Shift Compass */}
      <DailySalesRhythmCard
        todayEntries={myTodayEntries}
        periodEntries={isManager ? teamMonthEntries : myMonthEntries}
        teamTodayEntries={teamTodayEntries}
        teamPeriodEntries={teamMonthEntries}
        periodLabel={monthLabel(curMonth, 'short')}
        subjectLabel={isManager ? mySubjectName : 'Jag'}
        isManager={isManager}
      />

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

      {recentEntries.length > 0 && (
        <section className="card" aria-label="Senaste registreringar">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div>
              <span className="ll-kicker">Senaste puls</span>
              <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Senaste registrerade dagarna</h2>
            </div>
            <Link href="/month" className="btn btn-sm btn-ghost">
              Hela månaden <Icon name="arrow-right" size={13} />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  {isManager && <th>Säljare</th>}
                  <th className="r">Sälj</th>
                  <th className="r">Timmar</th>
                  <th className="r">Samtal</th>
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
                      <td className="r num">{e.hours != null ? `${f1(e.hours)} h` : '—'}</td>
                      <td className="r num">{e.calls != null ? fmt(e.calls) : '—'}</td>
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
