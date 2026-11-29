'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { AnimatedNumber } from '@/components/animated-number';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { MonthlyComparisonCard } from '@/components/monthly-comparison';
import { SalesTrendPro } from '@/components/charts-pro';
import {
  buildMonthCsv,
  currentMonthKey,
  dateLabel,
  downloadText,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  MOOD_EMOJI,
  pct,
  previousMonthKey,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';
import { buildMonthlyComparison } from '@/lib/analytics';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import type { Entry, Goals } from '@/lib/types';

export default function HistoryPage() {
  const { data, loading, me, openRegister, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const defaultPast = previousMonthKey(curMonth);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const [scope, setScope] = useState<string>(isManager ? 'team' : me.username);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultPast);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const pastMonths = useMemo(() => {
    const opts = new Set<string>(monthOptions(allEntries, curMonth));
    for (const mg of data?.monthlyGoals || []) opts.add(mg.month_key);
    opts.add(defaultPast);
    const list = [...opts].filter((m) => m <= curMonth).sort().reverse();
    return list.length ? list : [defaultPast];
  }, [allEntries, curMonth, defaultPast, data?.monthlyGoals]);

  const years = useMemo(() => [...new Set(pastMonths.map((m) => m.slice(0, 4)))].sort().reverse(), [pastMonths]);

  const effectiveScope = useMemo(() => {
    if (!isManager && scope !== 'team') return me.username;
    return scope;
  }, [isManager, scope, me.username]);

  const effectiveMonth = useMemo(() => {
    if (pastMonths.includes(selectedMonth)) return selectedMonth;
    return pastMonths[0] || defaultPast;
  }, [pastMonths, selectedMonth, defaultPast]);

  const bounds = useMemo(() => monthBounds(effectiveMonth), [effectiveMonth]);
  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], effectiveMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, effectiveMonth, data?.team, baselineByUser],
  );

  const scopedEntries = useMemo(() => {
    const base =
      effectiveScope === 'team'
        ? allEntries
        : (isManager
            ? allEntries.filter((e) => e.seller_username === effectiveScope)
            : ((data?.myEntries || []) as Entry[]));
    return base.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  }, [effectiveScope, allEntries, isManager, data?.myEntries, bounds]);

  const monthSales = scopedEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const monthTb = scopedEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const monthHours = scopedEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
  const goalForScope =
    effectiveScope === 'team'
      ? resolvedGoals.team
      : resolvedGoals.personal[effectiveScope] || { sales_target: 140, tb_target: 60000, goal_note: '' };

  const salesPct = pct(monthSales, goalForScope.sales_target);
  const tbPct = pct(monthTb, goalForScope.tb_target);

  const monthlyComparison = useMemo(
    () =>
      buildMonthlyComparison({
        entries: allEntries,
        monthlyGoals: data?.monthlyGoals || [],
        team: data?.team || [],
        baselineByUser,
        scope: effectiveScope,
        selectedMonth: effectiveMonth,
      }),
    [allEntries, data?.monthlyGoals, data?.team, baselineByUser, effectiveScope, effectiveMonth],
  );

  const today = data?.now?.slice(0, 10) || todayISO();
  const workdays = Math.max(1, workdaysInMonth(effectiveMonth));

  const trendSeries = useMemo(() => {
    const fakeGoals: Goals = {
      daily_sales: goalForScope.sales_target / workdays,
      daily_tb: goalForScope.tb_target / workdays,
      weekly_sales: (goalForScope.sales_target / workdays) * 5,
      weekly_tb: (goalForScope.tb_target / workdays) * 5,
      monthly_sales: goalForScope.sales_target,
      monthly_tb: goalForScope.tb_target,
    };
    const w = resolvePeriodWindow({ ...defaultPeriodSelection(today), mode: 'month', month: effectiveMonth }, fakeGoals, today);
    return buildPeriodSeries(scopedEntries.slice().reverse(), w, fakeGoals, today);
  }, [goalForScope, workdays, today, effectiveMonth, scopedEntries]);

  const dailyFocusHistory = useMemo(() => {
    return (data?.dailyFocusHistory || []).slice(0, 30);
  }, [data?.dailyFocusHistory]);

  function exportHistoryCsv() {
    if (!scopedEntries.length) {
      toast('Inga historiska dagar att exportera för den valda månaden.', 'info');
      return;
    }
    const members = (data?.team || [])
      .filter((t) => effectiveScope === 'team' || t.username === effectiveScope)
      .map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const csv = buildMonthCsv(effectiveMonth, members);
    downloadText(`label-lab-historik-${effectiveScope}-${effectiveMonth}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`Exporterade historik för ${monthLabel(effectiveMonth)}.`);
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={110} />
        <Skeleton height={260} />
      </div>
    );
  }

  if (!data) {
    return <div className="ll-page"><div className="card"><h3>Kunde inte ladda historiken</h3></div></div>;
  }

  const selectedYear = effectiveMonth.slice(0, 4);
  const monthsInYear = pastMonths.filter((m) => m.startsWith(selectedYear));

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">Historik &amp; Jämförelser</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Tidigare Månader &amp; Utfall</h1>
          <p className="ll-subtitle">
            All historik över tidigare månader, gamla mål, TB-utfall och sparade dagliga fokusmål — samlad på ett ställe.
          </p>
        </div>

        <div className="ll-actions">
          <div className="segmented">
            {!isManager && (
              <button type="button" className={effectiveScope === me.username ? 'on' : ''} onClick={() => setScope(me.username)}>
                Mina resultat
              </button>
            )}
            <button type="button" className={effectiveScope === 'team' ? 'on' : ''} onClick={() => setScope('team')}>
              Hela teamet
            </button>
            {isManager &&
              sellers.map((s) => (
                <button key={s.username} type="button" className={effectiveScope === s.username ? 'on' : ''} onClick={() => setScope(s.username)}>
                  {s.display_name}
                </button>
              ))}
          </div>

          <select
            className="select"
            value={selectedYear}
            onChange={(e) => {
              const yr = e.target.value;
              const match = pastMonths.find((m) => m.startsWith(yr));
              if (match) setSelectedMonth(match);
            }}
            aria-label="Välj historiskt år"
          >
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>

          <select
            className="select"
            value={effectiveMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Välj historisk månad"
          >
            {monthsInYear.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>

          <button type="button" className="btn btn-sm btn-ghost" onClick={exportHistoryCsv}>
            <Icon name="download" size={14} /> CSV
          </button>
        </div>
      </header>

      {/* Historisk KPI Strip */}
      <section className="ll-strip" aria-label="Historiska nyckeltal">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Försäljningar ({monthLabel(effectiveMonth, 'short')})</span>
          <span className="ll-strip-val">
            <AnimatedNumber value={monthSales} />{' '}
            <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(goalForScope.sales_target)}</small>
          </span>
          <span className="ll-strip-sub">{salesPct}% av dåvarande mål</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Historisk TB</span>
          <span className="ll-strip-val" style={{ color: 'var(--mint)' }}>
            <AnimatedNumber value={monthTb} format={(n) => fmtMoney(n)} />
          </span>
          <span className="ll-strip-sub">{tbPct}% av {fmtMoney(goalForScope.tb_target)}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Snitt-TB / affär</span>
          <span className="ll-strip-val">{monthSales > 0 ? fmtMoney(monthTb / monthSales) : '—'}</span>
          <span className="ll-strip-sub">{scopedEntries.length} loggade dagar</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj / timme</span>
          <span className="ll-strip-val">{monthHours > 0 ? f1(monthSales / monthHours) : '—'}</span>
          <span className="ll-strip-sub">{monthHours > 0 ? `${f1(monthHours)} h arbetade` : 'Ingen tid loggad'}</span>
        </div>
      </section>

      {/* Dåvarande målsättning vs Utfall */}
      <section className="card" aria-label="Historiska mål vs resultat">
        <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="ll-kicker mint">Måluppfyllelse · {monthLabel(effectiveMonth)}</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>Målsättning vs utfall</h2>
          </div>
          <Link href="/month" className="btn btn-sm btn-ghost">
            Till aktuell månad →
          </Link>
        </div>

        <div className="grid g-2" style={{ gap: 18 }}>
          <div>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>Säljmål</span>
              <span className="num" style={{ fontSize: 12.5, fontWeight: 650 }}>
                {fmt(monthSales)} / {fmt(goalForScope.sales_target)} ({salesPct}%)
              </span>
            </div>
            <Progress value={salesPct} tone="ice" />
          </div>
          <div>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>TB-mål</span>
              <span className="num" style={{ fontSize: 12.5, fontWeight: 650 }}>
                {fmtMoney(monthTb)} / {fmtMoney(goalForScope.tb_target)} ({tbPct}%)
              </span>
            </div>
            <Progress value={tbPct} />
          </div>
        </div>
        {goalForScope.goal_note && (
          <p className="muted" style={{ fontSize: 12.5, marginTop: 12, marginBottom: 0 }}>
            <strong>Sparad målnotis:</strong> {goalForScope.goal_note}
          </p>
        )}
      </section>

      {/* Månadsjämförelse över tid */}
      <MonthlyComparisonCard
        comparison={monthlyComparison}
        selectedMonth={effectiveMonth}
        onSelectMonth={(mk) => setSelectedMonth(mk)}
      />

      {/* Trend över vald historisk månad */}
      <SalesTrendPro
        series={trendSeries}
        dailyGoalSales={goalForScope.sales_target / workdays}
        dailyGoalTb={goalForScope.tb_target / workdays}
        windowLabel={monthLabel(effectiveMonth)}
      />

      {/* Arkiv över dagliga fokus-mål */}
      <section className="card" aria-label="Historik för dagliga fokusmål">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <span className="ll-kicker">Daily Focus-arkiv</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Mina tidigare dagliga mål &amp; fokusområden</h2>
          </div>
          <Badge>{dailyFocusHistory.length} dagar sparade</Badge>
        </div>
        {dailyFocusHistory.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>
            Inga sparade Daily Focus-loggar ännu. När du fyller i morgonens mål på Dashboard sparas de automatiskt här.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th className="r">Säljmål</th>
                  <th className="r">TB-mål</th>
                  <th>Målsättning</th>
                  <th>Fokusområde</th>
                </tr>
              </thead>
              <tbody>
                {dailyFocusHistory.map((f) => (
                  <tr key={f.focus_date}>
                    <td className="nowrap">{dateLabel(f.focus_date)}</td>
                    <td className="r num"><b>{fmt(f.sales_target)}</b></td>
                    <td className="r num">{fmtMoney(f.tb_target)}</td>
                    <td>{f.goal_text || '—'}</td>
                    <td>{f.focus_area ? <span className="tag tag-accent">{f.focus_area}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Historisk dagstabell */}
      <section className="card" aria-label="Historisk dagstabell">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <span className="ll-kicker">Detaljerat arkiv</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
              Registrerade dagar i {monthLabel(effectiveMonth)}
            </h2>
          </div>
          <Badge>{scopedEntries.length} dagar</Badge>
        </div>

        {scopedEntries.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>Inga registrerade dagar under denna period.</p>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  {effectiveScope === 'team' && <th>Säljare</th>}
                  <th className="r">Sälj</th>
                  <th className="r">TB</th>
                  <th className="r">Timmar</th>
                  <th className="r">Samtal</th>
                  {!isManager && <th className="r">Åtgärd</th>}
                </tr>
              </thead>
              <tbody>
                {scopedEntries.map((e) => {
                  const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
                  const moodIcon = e.mood ? MOOD_EMOJI[e.mood] : '';
                  return (
                    <tr key={e.id}>
                      <td>
                        <div className="nowrap" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {moodIcon && <span>{moodIcon}</span>}
                          <span>{dateLabel(e.entry_date)}</span>
                        </div>
                        {e.note && <div style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 2 }}>{e.note}</div>}
                      </td>
                      {effectiveScope === 'team' && <td>{sellerName}</td>}
                      <td className="r num"><b>{fmt(e.sales)}</b></td>
                      <td className="r num">{fmtMoney(e.tb_sek)}</td>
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
        )}
      </section>
    </div>
  );
}
