'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Progress, Skeleton } from '@/components/ui';
import { SalesTrendPro } from '@/components/charts-pro';
import { useQuickPlus } from '@/components/use-quick-plus';
import {
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  pct,
  previousMonthKey,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import type { Entry, Goals } from '@/lib/types';

export default function DashboardPage() {
  const { me, data, loading, openRegister } = useApp();
  const { plus, busy: plussing } = useQuickPlus();
  const isManager = me.role === 'manager';
  const today = data?.now?.slice(0, 10) || todayISO();
  const curMonth = currentMonthKey();
  const prevMonth = previousMonthKey(curMonth);
  const bounds = useMemo(() => monthBounds(curMonth), [curMonth]);
  const prevBounds = useMemo(() => monthBounds(prevMonth), [prevMonth]);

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
      (isManager
        ? allEntries.filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date === today)
        : (data?.myEntries || []).filter((e) => e.entry_date === today)),
    [isManager, allEntries, sellers, data?.myEntries, today],
  );
  const todaySales = todayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const todayTb = todayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const todayHours = todayEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
  const todayCalls = todayEntries.reduce((s, e) => s + Number(e.calls || 0), 0);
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

  // Personal month totals (for manager: primary seller)
  const mySubjectUsername = isManager ? (primarySeller?.username || 'stille') : me.username;
  const mySubjectName = isManager ? (primarySeller?.display_name || 'Stille') : me.display_name;
  const mySourceEntries = isManager ? primarySeller?.entries || [] : data?.myEntries || [];
  const myMonthEntries = mySourceEntries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
  const mySales = myMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const myTb = myMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const myHours = myMonthEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
  const mySalesPerHour = myHours > 0 ? mySales / myHours : null;

  const personalTarget = resolvedGoals.personal[mySubjectUsername] || {
    sales_target: primarySeller?.goals.monthly_sales || 140,
    tb_target: primarySeller?.goals.monthly_tb || 60000,
  };
  const mySalesPct = pct(mySales, personalTarget.sales_target);
  const myTbPct = pct(myTb, personalTarget.tb_target);

  // Clean month trajectory chart
  const workdays = Math.max(1, workdaysInMonth(curMonth));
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

  if (loading) {
    return (
      <div className="sa-page">
        <Skeleton height={80} />
        <div className="grid g-2">
          <Skeleton height={200} />
          <Skeleton height={200} />
        </div>
        <Skeleton height={260} />
      </div>
    );
  }

  return (
    <div className="sa-page">
      {/* Clean Hero Header */}
      <div className="sa-hero" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>
            <span className="live-dot" />
            {dateLabel(today).toUpperCase()}
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            Hej {me.display_name}
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
            {isManager
              ? `Snabb överblick över teamets dag och resultat i ${monthLabel(curMonth)}.`
              : myTodayRow
                ? `Idag har du loggat ${fmt(myTodayRow.sales)} sälj och ${fmtMoney(myTodayRow.tb_sek)}.`
                : `Du har inte registrerat dagens siffror ännu.`}
          </p>
        </div>

        <div className="cc-hero-actions">
          {!isManager && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openRegister({ date: today, entry: myTodayRow })}
              >
                <Icon name="plus" size={15} /> {myTodayRow ? 'Uppdatera idag' : 'Registrera idag'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => plus()}
                disabled={plussing}
              >
                <Icon name="zap" size={15} /> +1 sälj
              </button>
            </>
          )}
          <Link href="/month" className="btn btn-ghost">
            Månadsöversikt <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </div>

      {/* Today Strip (1 clean row) */}
      <section className="sa-card" aria-label="Dagens siffror">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div className="sa-label">IDAG · {today}</div>
          <span style={{ fontSize: 12, color: 'var(--sa-muted)' }}>
            {todayEntries.length > 0 ? 'Registrerat' : 'Ingen registrering idag'}
          </span>
        </div>
        <div className="grid g-4">
          <div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Sälj idag</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{fmt(todaySales)}</div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>TB idag</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{fmtMoney(todayTb)}</div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Arbetade timmar</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{todayHours > 0 ? `${f1(todayHours)} h` : '—'}</div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Samtal idag</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{todayCalls > 0 ? fmt(todayCalls) : '—'}</div>
          </div>
        </div>
      </section>

      {/* Two clean cards: TEAM & MIN PRESTATION this month */}
      <div className="grid g-2">
        <Link href="/month" className="sa-card sa-card-hover" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="row-between">
            <div>
              <div className="sa-label" style={{ color: 'var(--sa-accent)' }}>TEAM · {monthLabel(curMonth).toUpperCase()}</div>
              <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 3 }}>Lagets månad</h2>
            </div>
            <span style={{ fontSize: 13, fontWeight: 650, color: '#34d399' }}>{teamSalesPct}% av säljmål</span>
          </div>
          <div className="grid g-2">
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Försäljningar</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{fmt(teamSales)} <span style={{ fontSize: 13, color: 'var(--sa-muted)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)}</span></div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Total TB</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{fmtMoney(teamTb)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>{teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}</div>
            </div>
          </div>
          <Progress value={teamSalesPct} />
        </Link>

        <Link href="/month" className="sa-card sa-card-hover" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="row-between">
            <div>
              <div className="sa-label" style={{ color: '#38bdf8' }}>
                {isManager ? `${mySubjectName.toUpperCase()} · ${monthLabel(curMonth).toUpperCase()}` : `MIN PRESTATION · ${monthLabel(curMonth).toUpperCase()}`}
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 3 }}>Personligt mål &amp; takt</h2>
            </div>
            <span style={{ fontSize: 13, fontWeight: 650, color: '#38bdf8' }}>{mySalesPct}% av mål</span>
          </div>
          <div className="grid g-2">
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Försäljningar</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{fmt(mySales)} <span style={{ fontSize: 13, color: 'var(--sa-muted)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)}</span></div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Sälj / arbetad timme</div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>{mySalesPerHour != null ? f1(mySalesPerHour) : '—'}</div>
              <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>{fmtMoney(myTb)} ({myTbPct}% av TB-mål)</div>
            </div>
          </div>
          <Progress value={mySalesPct} />
        </Link>
      </div>

      {/* Single clean chart for the month */}
      <SalesTrendPro
        series={monthSeries}
        dailyGoalSales={resolvedGoals.team.sales_target / workdays}
        dailyGoalTb={resolvedGoals.team.tb_target / workdays}
        windowLabel={monthLabel(curMonth)}
      />
    </div>
  );
}
