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
  MOOD_LABEL,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithNotes, setOnlyWithNotes] = useState(false);
  const [sortBy, setSortBy] = useState<'date_desc' | 'sales_desc'>('date_desc');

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

  const monthIdx = pastMonths.indexOf(effectiveMonth);
  const olderMonth = monthIdx >= 0 && monthIdx < pastMonths.length - 1 ? pastMonths[monthIdx + 1] : null;
  const newerMonth = monthIdx > 0 ? pastMonths[monthIdx - 1] : null;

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
    return base
      .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
      .sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  }, [effectiveScope, allEntries, isManager, data?.myEntries, bounds]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopedEntries.filter((e) => {
      if (onlyWithNotes && !(e.note && e.note.trim())) return false;
      if (!q) return true;
      const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
      const tagStr = Array.isArray(e.tags) ? e.tags.join(' ') : '';
      const moodStr = e.mood ? MOOD_LABEL[e.mood] || '' : '';
      return [dateLabel(e.entry_date), e.entry_date, e.note || '', tagStr, moodStr, sellerName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    if (sortBy === 'sales_desc') {
      return list.slice().sort((a, b) => Number(b.sales || 0) - Number(a.sales || 0) || b.entry_date.localeCompare(a.entry_date));
    }
    return list;
  }, [scopedEntries, searchQuery, onlyWithNotes, sortBy, sellers]);

  const monthSales = scopedEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const monthTb = scopedEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const hourRows = scopedEntries.filter((e) => e.hours != null && Number(e.hours) > 0);
  const monthHours = hourRows.reduce((s, e) => s + Number(e.hours || 0), 0);
  const matchedHourSales = hourRows.reduce((s, e) => s + Number(e.sales || 0), 0);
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
        <Skeleton height={130} />
        <Skeleton height={280} />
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
            Registrerade dagar, anteckningar, målsättningar och historiska trender samlade i en sammanhållen översikt.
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

          <div className="history-month-nav" role="group" aria-label="Bläddra månad">
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={!olderMonth}
              onClick={() => olderMonth && setSelectedMonth(olderMonth)}
              title="Föregående månad"
              aria-label="Föregående månad"
            >
              <Icon name="chevron-left" size={14} />
            </button>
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
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={!newerMonth}
              onClick={() => newerMonth && setSelectedMonth(newerMonth)}
              title="Nästa månad"
              aria-label="Nästa månad"
            >
              <Icon name="chevron-right" size={14} />
            </button>
          </div>

          <button type="button" className="btn btn-sm btn-ghost" onClick={exportHistoryCsv}>
            <Icon name="download" size={14} /> CSV
          </button>
        </div>
      </header>

      {/* Enhetlig Månadssammanfattning (KPI + måluppfyllelse i ett kort utan dubletter) */}
      <section className="card history-summary-card" aria-label="Månadssammanfattning och mål">
        <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="ll-kicker mint">Månadssammanfattning · {monthLabel(effectiveMonth)}</span>
            <h2 style={{ fontSize: 17.5, fontWeight: 650, marginTop: 4 }}>Utfall mot uppsatta mål</h2>
          </div>
          <Link href="/month" className="btn btn-sm btn-ghost">
            Till aktuell månad <Icon name="arrow-right" size={13} />
          </Link>
        </div>

        <div className="history-summary-grid">
          <div className="history-kpi-block">
            <div className="row-between" style={{ marginBottom: 4 }}>
              <span className="ll-strip-label">Försäljningar</span>
              <span className="num" style={{ fontSize: 12, fontWeight: 650, color: salesPct >= 100 ? 'var(--mint)' : 'var(--ice)' }}>
                {salesPct}%
              </span>
            </div>
            <div className="ll-strip-val" style={{ marginBottom: 8 }}>
              <AnimatedNumber value={monthSales} />{' '}
              <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(goalForScope.sales_target)} st</small>
            </div>
            <Progress value={salesPct} tone="ice" />
          </div>

          <div className="history-kpi-block">
            <div className="row-between" style={{ marginBottom: 4 }}>
              <span className="ll-strip-label">Total TB</span>
              <span className="num" style={{ fontSize: 12, fontWeight: 650, color: tbPct >= 100 ? 'var(--mint)' : 'var(--tx-2)' }}>
                {tbPct}%
              </span>
            </div>
            <div className="ll-strip-val" style={{ color: 'var(--mint)', marginBottom: 8 }}>
              <AnimatedNumber value={monthTb} format={(n) => fmtMoney(n)} />{' '}
              <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmtMoney(goalForScope.tb_target)}</small>
            </div>
            <Progress value={tbPct} />
          </div>

          <div className="history-kpi-block compact">
            <span className="ll-strip-label">Snitt-TB / affär</span>
            <div className="ll-strip-val">{monthSales > 0 ? fmtMoney(monthTb / monthSales) : '—'}</div>
            <span className="ll-strip-sub">{scopedEntries.length} loggade dagar</span>
          </div>

          <div className="history-kpi-block compact">
            <span className="ll-strip-label">Sälj / timme</span>
            <div className="ll-strip-val">{monthHours > 0 ? f1(matchedHourSales / monthHours) : '—'}</div>
            <span className="ll-strip-sub">
              {monthHours > 0 ? `${f1(monthHours)} h (${hourRows.length}/${scopedEntries.length} dgr)` : 'Ingen tid loggad'}
            </span>
          </div>
        </div>

        {goalForScope.goal_note && (
          <div className="history-goal-note">
            <span style={{ color: 'var(--aqua)', fontWeight: 650 }}>Sparad målnotis:</span> {goalForScope.goal_note}
          </div>
        )}
      </section>

      {/* Historisk dagstabell (ren typografi, statusfärger utan emojis, generös anteckningskolumn + mobilanpassade kort) */}
      <section className="card" aria-label="Historisk dagstabell">
        <div className="history-table-head">
          <div>
            <span className="ll-kicker">Detaljerat arkiv</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
              Registrerade dagar i {monthLabel(effectiveMonth)}
            </h2>
          </div>

          <div className="history-toolbar">
            {scopedEntries.length > 0 && (
              <>
                <div className="history-search-wrap">
                  <Icon name="search" size={13} />
                  <input
                    type="search"
                    className="input history-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isManager ? 'Sök datum eller säljare…' : 'Sök anteckning eller tagg…'}
                    aria-label="Sök i registrerade dagar"
                  />
                </div>
                {!isManager && (
                  <button
                    type="button"
                    className={`cc-preset-btn ${onlyWithNotes ? 'on' : ''}`}
                    onClick={() => setOnlyWithNotes((v) => !v)}
                  >
                    Med anteckning
                  </button>
                )}
                <div className="segmented" aria-label="Sortera dagar">
                  <button type="button" className={sortBy === 'date_desc' ? 'on' : ''} onClick={() => setSortBy('date_desc')}>
                    Nyast
                  </button>
                  <button type="button" className={sortBy === 'sales_desc' ? 'on' : ''} onClick={() => setSortBy('sales_desc')}>
                    Högst sälj
                  </button>
                </div>
              </>
            )}
            <Badge>{filteredEntries.length} dagar</Badge>
          </div>
        </div>

        {scopedEntries.length === 0 ? (
          <div className="ll-discreet-empty" style={{ marginTop: 6 }}>
            <span>Inga registrerade dagar under {monthLabel(effectiveMonth)}.</span>
            {olderMonth && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelectedMonth(olderMonth)}>
                Visa {monthLabel(olderMonth, 'short')} →
              </button>
            )}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="ll-discreet-empty" style={{ marginTop: 6 }}>
            <span>Inga dagar matchar ditt filter.</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setSearchQuery('');
                setOnlyWithNotes(false);
              }}
            >
              Rensa filter
            </button>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="table-wrap history-table-desktop">
              <table className="tbl tbl-history">
                <thead>
                  <tr>
                    <th>Datum</th>
                    {effectiveScope === 'team' && <th>Säljare</th>}
                    <th className="r">Sälj</th>
                    <th className="r">TB</th>
                    <th className="r">Timmar</th>
                    <th className="r">Samtal</th>
                    {isManager ? <th className="r">Snitt-TB/sälj</th> : <th>Anteckning</th>}
                    {!isManager && <th className="r">Åtgärder</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((e) => {
                    const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
                    const moodLabel = e.mood ? MOOD_LABEL[e.mood] : '';
                    const tagList = Array.isArray(e.tags) ? e.tags.slice(0, 2) : [];
                    return (
                      <tr key={e.id} className="history-row">
                        <td className="history-col-date">
                          <div className="nowrap" style={{ fontWeight: 600, color: 'var(--tx)' }}>
                            {dateLabel(e.entry_date)}
                          </div>
                          {!isManager && (moodLabel || tagList.length > 0) && (
                            <div className="history-sub-meta">
                              {moodLabel && (
                                <span className="history-mood-pill" title={`Status: ${moodLabel}`}>
                                  <span className={`mood-dot mood-${e.mood}`} aria-hidden="true" />
                                  {moodLabel}
                                </span>
                              )}
                              {tagList.map((t) => (
                                <span key={t} className="ll-tag-chip">#{t}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        {effectiveScope === 'team' && <td className="nowrap">{sellerName}</td>}
                        <td className="r num"><b>{fmt(e.sales)}</b></td>
                        <td className="r num" style={{ color: 'var(--mint)' }}>{fmtMoney(e.tb_sek)}</td>
                        <td className="r num">{e.hours != null ? `${f1(e.hours)} h` : '—'}</td>
                        <td className="r num">{e.calls != null ? fmt(e.calls) : '—'}</td>
                        {isManager ? (
                          <td className="r num" style={{ color: 'var(--tx-2)' }}>
                            {Number(e.sales || 0) > 0 ? fmtMoney(Number(e.tb_sek || 0) / Number(e.sales)) : '—'}
                          </td>
                        ) : (
                          <td className="history-col-note">
                            {e.note ? (
                              <span className="history-note-text">{e.note}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        )}
                        {!isManager && (
                          <td className="r nowrap">
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost history-edit-btn"
                              onClick={() => openRegister({ date: e.entry_date, entry: e })}
                            >
                              <Icon name="edit" size={13} /> Redigera
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Responsive Mobile Card List */}
            <div className="history-cards-mobile" aria-label="Registrerade dagar mobilvy">
              {filteredEntries.map((e) => {
                const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
                const moodLabel = e.mood ? MOOD_LABEL[e.mood] : '';
                const tagList = Array.isArray(e.tags) ? e.tags.slice(0, 2) : [];
                return (
                  <article key={e.id} className="history-mobile-card">
                    <div className="row-between" style={{ gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 650, fontSize: 14, color: 'var(--tx)' }}>
                          {dateLabel(e.entry_date)}
                          {effectiveScope === 'team' && (
                            <span style={{ fontWeight: 500, color: 'var(--mu)', marginLeft: 8 }}>{sellerName}</span>
                          )}
                        </div>
                        {(moodLabel || tagList.length > 0) && (
                          <div className="history-sub-meta">
                            {moodLabel && (
                              <span className="history-mood-pill">
                                <span className={`mood-dot mood-${e.mood}`} aria-hidden="true" />
                                {moodLabel}
                              </span>
                            )}
                            {tagList.map((t) => (
                              <span key={t} className="ll-tag-chip">#{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="num" style={{ fontSize: 16, fontWeight: 700 }}>{fmt(e.sales)} sälj</div>
                        <div className="num" style={{ fontSize: 12.5, color: 'var(--mint)' }}>{fmtMoney(e.tb_sek)}</div>
                      </div>
                    </div>

                    <div className="history-mobile-metrics">
                      <span>Timmar: <b>{e.hours != null ? `${f1(e.hours)} h` : '—'}</b></span>
                      <span>Samtal: <b>{e.calls != null ? fmt(e.calls) : '—'}</b></span>
                    </div>

                    {e.note && <p className="history-mobile-note">{e.note}</p>}

                    {!isManager && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => openRegister({ date: e.entry_date, entry: e })}
                        >
                          <Icon name="edit" size={13} /> Redigera
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Historisk resultatutveckling (endast när data finns i månaden, med ärliga luckor) */}
      {scopedEntries.length > 0 && (
        <SalesTrendPro
          series={trendSeries}
          dailyGoalSales={goalForScope.sales_target / workdays}
          dailyGoalTb={goalForScope.tb_target / workdays}
          windowLabel={monthLabel(effectiveMonth)}
          title="Historisk resultatutveckling"
          defaultMetric="tb"
          allowedMetrics={['tb', 'sales', 'conv']}
        />
      )}

      {/* Månadsjämförelse över tid (utan upprepad månadssummering) */}
      <MonthlyComparisonCard
        comparison={monthlyComparison}
        selectedMonth={effectiveMonth}
        onSelectMonth={(mk) => setSelectedMonth(mk)}
        showSelectedSummary={false}
      />

      {/* Streamlined Daily Focus-arkiv (endast för säljare — chefer har inga personliga fokusloggar) */}
      {!isManager && (dailyFocusHistory.length === 0 ? (
        <section className="ll-discreet-empty" aria-label="Historik för dagliga fokusmål">
          <div className="row" style={{ gap: 8 }}>
            <span className="ll-kicker">Daily Focus-arkiv</span>
            <span className="muted" style={{ fontSize: 12.5 }}>
              0 sparade dagar — morgonens fokusmål från Dashboard sparas automatiskt här.
            </span>
          </div>
          <Badge>0 sparade</Badge>
        </section>
      ) : (
        <section className="card" aria-label="Historik för dagliga fokusmål">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div>
              <span className="ll-kicker">Daily Focus-arkiv</span>
              <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Mina tidigare dagliga mål &amp; fokusområden</h2>
            </div>
            <Badge>{dailyFocusHistory.length} dagar sparade</Badge>
          </div>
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
        </section>
      ))}
    </div>
  );
}
