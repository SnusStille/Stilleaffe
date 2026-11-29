'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Progress, Skeleton } from '@/components/ui';
import { TiltCard } from '@/components/tilt-card';
import { SalesTrendPro } from '@/components/charts-pro';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import { MonthlyComparisonCard } from '@/components/monthly-comparison';
import { MonthlyForecastCard } from '@/components/monthly-forecast';
import {
  addDays,
  buildMonthCsv,
  currentMonthKey,
  dateLabel,
  downloadText,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOptions,
  MOOD_EMOJI,
  pct,
  previousMonthKey,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import { buildMonthlyComparison, computeMonthlyForecast } from '@/lib/analytics';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
import { buildShareText, buildWeeklyDigest } from '@/lib/report';
import type { Entry, Goals } from '@/lib/types';

function nextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
}

function deltaPct(curr: number, prev: number): number | null {
  if (prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

export default function MonthPage() {
  const { data, loading, me, openRegister, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const upcomingMonth = nextMonthKey(curMonth);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [selectedSeller, setSelectedSeller] = useState<string>('stille');
  const [comparisonScope, setComparisonScope] = useState<string>('team');
  const [goalModal, setGoalModal] = useState<{ scope: 'team' | 'personal'; username?: string } | null>(null);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);

  const activeSellerUsername = useMemo(() => {
    if (!isManager) return me.username;
    if (sellers.some((s) => s.username === selectedSeller)) return selectedSeller;
    return sellers[0]?.username || me.username;
  }, [isManager, me.username, sellers, selectedSeller]);

  const activeSeller = useMemo(
    () => (data?.team || []).find((t) => t.username === activeSellerUsername) || sellers[0],
    [data?.team, activeSellerUsername, sellers],
  );

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const availableMonths = useMemo(() => {
    const opts = new Set<string>(monthOptions(allEntries, curMonth));
    opts.add(curMonth);
    opts.add(upcomingMonth);
    for (const mg of data?.monthlyGoals || []) opts.add(mg.month_key);
    return [...opts].sort().reverse();
  }, [allEntries, curMonth, upcomingMonth, data?.monthlyGoals]);

  const availableYears = useMemo(() => {
    const ys = new Set<string>(availableMonths.map((m) => m.slice(0, 4)));
    return [...ys].sort().reverse();
  }, [availableMonths]);

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], selectedMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, selectedMonth, data?.team, baselineByUser],
  );

  const bounds = useMemo(() => monthBounds(selectedMonth), [selectedMonth]);
  const prevMonth = useMemo(() => previousMonthKey(selectedMonth), [selectedMonth]);
  const prevBounds = useMemo(() => monthBounds(prevMonth), [prevMonth]);

  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date >= bounds.start && e.entry_date <= bounds.end)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, sellers, bounds],
  );

  const teamSales = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [teamMonthEntries]);
  const teamTb = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [teamMonthEntries]);
  const teamSalesTarget = resolvedGoals.team.sales_target;
  const teamTbTarget = resolvedGoals.team.tb_target;
  const teamSalesPct = pct(teamSales, teamSalesTarget);
  const teamTbPct = pct(teamTb, teamTbTarget);

  const personalEntries = useMemo(() => {
    const src = isManager ? activeSeller?.entries || [] : data?.myEntries || [];
    return src
      .filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end)
      .sort((a, b) => b.entry_date.localeCompare(a.entry_date)) as Entry[];
  }, [isManager, activeSeller?.entries, data?.myEntries, bounds]);

  const personalPrevEntries = useMemo(() => {
    const src = isManager ? activeSeller?.entries || [] : data?.myEntries || [];
    return src.filter((e) => e.entry_date >= prevBounds.start && e.entry_date <= prevBounds.end);
  }, [isManager, activeSeller?.entries, data?.myEntries, prevBounds]);

  const mySales = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [personalEntries]);
  const myTb = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [personalEntries]);
  const myHours = useMemo(() => personalEntries.reduce((s, e) => s + Number(e.hours || 0), 0), [personalEntries]);
  const mySalesPerHour = myHours > 0 ? mySales / myHours : null;

  const prevSales = useMemo(() => personalPrevEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [personalPrevEntries]);
  const vsPrevSales = deltaPct(mySales, prevSales);

  const personalTarget = resolvedGoals.personal[activeSellerUsername] || {
    sales_target: activeSeller?.goals.monthly_sales || 140,
    tb_target: activeSeller?.goals.monthly_tb || 60000,
    goal_note: '',
    isExplicit: false,
    updated_by: null,
    updated_at: null,
  };
  const mySalesPct = pct(mySales, personalTarget.sales_target);
  const myTbPct = pct(myTb, personalTarget.tb_target);

  const today = data?.now?.slice(0, 10) || todayISO();
  const workdays = useMemo(() => Math.max(1, workdaysInMonth(selectedMonth)), [selectedMonth]);
  const elapsed = useMemo(
    () => (today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today)),
    [today, bounds],
  );
  const teamDailyGoalSales = teamSalesTarget / workdays;
  const teamDailyGoalTb = teamTbTarget / workdays;
  const personalDailyGoalSales = personalTarget.sales_target / workdays;
  const teamProjection = useMemo(() => {
    if (selectedMonth !== curMonth) return null;
    const remaining = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
    return computeMonthlyForecast({
      entries: teamMonthEntries,
      currentSales: teamSales,
      currentTb: teamTb,
      targetSales: teamSalesTarget,
      targetTb: teamTbTarget,
      elapsedWorkdays: elapsed,
      totalWorkdays: workdays,
      remainingWorkdays: remaining,
    });
  }, [selectedMonth, curMonth, teamMonthEntries, teamSales, teamTb, teamSalesTarget, teamTbTarget, elapsed, workdays, today, bounds.end]);

  const personalProjection = useMemo(() => {
    if (selectedMonth !== curMonth) return null;
    const remaining = Math.max(0, workdays - elapsed + (isWorkday(today) && today <= bounds.end ? 1 : 0));
    return computeMonthlyForecast({
      entries: personalEntries,
      currentSales: mySales,
      currentTb: myTb,
      targetSales: personalTarget.sales_target,
      targetTb: personalTarget.tb_target,
      elapsedWorkdays: elapsed,
      totalWorkdays: workdays,
      remainingWorkdays: remaining,
    });
  }, [selectedMonth, curMonth, personalEntries, mySales, myTb, personalTarget, elapsed, workdays, today, bounds.end]);

  const monthlyComparison = useMemo(
    () =>
      buildMonthlyComparison({
        entries: allEntries,
        monthlyGoals: data?.monthlyGoals || [],
        team: data?.team || [],
        baselineByUser,
        scope: isManager ? comparisonScope : activeSellerUsername,
        selectedMonth,
      }),
    [allEntries, data?.monthlyGoals, data?.team, baselineByUser, isManager, comparisonScope, activeSellerUsername, selectedMonth],
  );

  const comparisonScopeOptions = useMemo(() => {
    if (!isManager) return undefined;
    return [
      { value: 'team', label: 'Hela laget' },
      ...sellers.map((s) => ({ value: s.username, label: s.display_name })),
    ];
  }, [isManager, sellers]);

  const rhythmDays = useMemo(() => {
    const byDate = new Map<string, { sales: number; tb: number; entry?: Entry }>();
    const source = isManager ? teamMonthEntries : personalEntries;
    for (const e of source) {
      const prev = byDate.get(e.entry_date);
      if (prev) {
        prev.sales += Number(e.sales || 0);
        prev.tb += Number(e.tb_sek || 0);
      } else {
        byDate.set(e.entry_date, {
          sales: Number(e.sales || 0),
          tb: Number(e.tb_sek || 0),
          entry: !isManager ? e : undefined,
        });
      }
    }
    const targetForDay = isManager ? teamDailyGoalSales : personalDailyGoalSales;
    const out: {
      iso: string;
      dayNum: number;
      workday: boolean;
      isToday: boolean;
      isFuture: boolean;
      sales: number | null;
      tb: number;
      entry?: Entry;
      cls: string;
    }[] = [];
    for (let d = bounds.start; d <= bounds.end; d = addDays(d, 1)) {
      const dayNum = Number(d.slice(8, 10));
      const workday = isWorkday(d);
      const isToday = d === today;
      const isFuture = d > today;
      const agg = byDate.get(d);
      const sales = agg ? agg.sales : null;
      let cls = '';
      if (!workday && sales == null) cls = 'weekend';
      else if (sales != null) {
        if (sales === 0) cls = 'zero';
        else if (sales >= targetForDay) cls = 'hit';
        else cls = 'reg';
      } else if (isFuture) {
        cls = 'future';
      }
      if (isToday) cls = `${cls} today`.trim();
      out.push({ iso: d, dayNum, workday, isToday, isFuture, sales, tb: agg?.tb || 0, entry: agg?.entry, cls });
    }
    return out;
  }, [bounds.start, bounds.end, today, isManager, teamMonthEntries, personalEntries, teamDailyGoalSales, personalDailyGoalSales]);

  const monthSeries = useMemo(() => {
    const fakeGoals: Goals = {
      daily_sales: teamDailyGoalSales,
      daily_tb: teamDailyGoalTb,
      weekly_sales: teamDailyGoalSales * 5,
      weekly_tb: teamDailyGoalTb * 5,
      monthly_sales: teamSalesTarget,
      monthly_tb: teamTbTarget,
    };
    const w = resolvePeriodWindow({ ...defaultPeriodSelection(today), mode: 'month', month: selectedMonth }, fakeGoals, today);
    return buildPeriodSeries(teamMonthEntries, w, fakeGoals, today);
  }, [today, selectedMonth, teamDailyGoalSales, teamDailyGoalTb, teamSalesTarget, teamTbTarget, teamMonthEntries]);

  function exportCsv() {
    const rows = isManager ? teamMonthEntries : personalEntries;
    if (!rows.length) {
      toast('Inga registreringar att exportera för den här månaden.', 'info');
      return;
    }
    const membersForCsv = (data?.team || [])
      .filter((t) => isManager || t.username === me.username)
      .map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const csv = buildMonthCsv(selectedMonth, membersForCsv);
    downloadText(`label-lab-${selectedMonth}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`Exporterade ${monthLabel(selectedMonth)} som CSV.`);
  }

  async function copyShareReport() {
    if (!data) return;
    const membersForReport = data.team.map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const text = buildShareText(selectedMonth, membersForReport, me, today);
    try {
      await navigator.clipboard.writeText(text);
      toast(`Kopierade månadsrapport för ${monthLabel(selectedMonth)} till urklipp.`);
    } catch {
      downloadText(`label-lab-${selectedMonth}-rapport.txt`, text, 'text/plain;charset=utf-8');
      toast('Sparade månadsrapporten som textfil.');
    }
  }

  async function copyWeeklyDigest() {
    if (!data) return;
    const membersForReport = data.team.map((t) => ({ ...t, entries: t.entries as Entry[] }));
    const text = buildWeeklyDigest(membersForReport, me, today);
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopierade veckobrevet till urklipp.');
    } catch {
      downloadText(`label-lab-veckobrev-${today}.txt`, text, 'text/plain;charset=utf-8');
      toast('Sparade veckobrevet som textfil.');
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <div className="grid g-2">
          <Skeleton height={240} />
          <Skeleton height={240} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data) {
    return <div className="ll-page"><div className="card"><h3>Kunde inte ladda månadsöversikten</h3></div></div>;
  }

  const selectedYear = selectedMonth.slice(0, 4);
  const monthsInYear = availableMonths.filter((m) => m.startsWith(selectedYear));
  const tableRows = isManager ? teamMonthEntries.slice().reverse() : personalEntries;

  return (
    <div className="ll-page">
      {/* Open Header */}
      <header className="ll-header">
        <div>
          <span className="ll-kicker mint">Månadsöversikt · {workdays} arbetsdagar</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>{monthLabel(selectedMonth)}</h1>
          <p className="ll-subtitle">
            Mål och resultat sparas separat per månad — redigera utan att påverka andra månader.
          </p>
        </div>

        <div className="ll-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelectedMonth(prevMonth)} aria-label="Föregående månad">
            <Icon name="chevron-left" size={14} /> {monthLabel(prevMonth, 'short')}
          </button>
          <select
            className="select"
            value={selectedYear}
            onChange={(e) => {
              const yr = e.target.value;
              const match = availableMonths.find((m) => m.startsWith(yr));
              setSelectedMonth(match || `${yr}-${selectedMonth.slice(5, 7)}`);
            }}
            aria-label="Välj år"
          >
            {availableYears.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select
            className="select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Välj månad"
          >
            {monthsInYear.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSelectedMonth(nextMonthKey(selectedMonth))}
            disabled={selectedMonth >= upcomingMonth}
            aria-label="Nästa månad"
          >
            {monthLabel(nextMonthKey(selectedMonth), 'short')} <Icon name="chevron-right" size={14} />
          </button>
        </div>
      </header>

      {/* Quick Month Chips + Actions */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="cc-preset-row">
          {availableMonths.slice(0, 6).map((m) => (
            <button
              key={m}
              type="button"
              className={`cc-preset-btn ${selectedMonth === m ? 'on' : ''}`}
              onClick={() => setSelectedMonth(m)}
            >
              {monthLabel(m, 'short')}
              {m === upcomingMonth ? ' (Nästa)' : m === curMonth ? ' · Nu' : ''}
            </button>
          ))}
        </div>
        <div className="ll-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={copyWeeklyDigest} title="Kopiera veckobrev med veckans fokus">
            <Icon name="mail" size={14} /> Veckobrev
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={copyShareReport} title="Kopiera månadsrapport till urklipp (Slack/WhatsApp)">
            <Icon name="share" size={14} /> Dela rapport
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            <Icon name="download" size={14} /> CSV
          </button>
          {!isManager && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => openRegister({ date: selectedMonth === curMonth ? todayISO() : `${selectedMonth}-01` })}
              disabled={selectedMonth > curMonth}
            >
              <Icon name="plus" size={14} /> Registrera dag
            </button>
          )}
        </div>
      </div>

      {/* Main Two Blocks: TEAM & MIN PRESTATION (No nested boxes, subtle 3D tilt) */}
      <div className="grid g-2">
        <TiltCard>
          <section className="card" aria-label="Teamets månadsöversikt" style={{ display: 'flex', flexDirection: 'column', gap: 20, height: '100%' }}>
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div>
                <span className="ll-kicker mint">Team</span>
                <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
                  Lagets resultat · {monthLabel(selectedMonth)}
                </h2>
              </div>
              {isManager && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setGoalModal({ scope: 'team' })}>
                  <Icon name="target" size={14} /> Sätt teammål
                </button>
              )}
            </div>

            <div className="stack" style={{ gap: 16 }}>
              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Försäljningar</span>
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: teamSalesPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{teamSalesPct}%</span>
                </div>
                <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  {fmt(teamSales)} <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(teamSalesTarget)}</span>
                </div>
                <Progress value={teamSalesPct} />
              </div>

              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Total TB</span>
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: teamTbPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{teamTbPct}%</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  {fmtMoney(teamTb)} <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>/ {fmtMoney(teamTbTarget)}</span>
                </div>
                <Progress value={teamTbPct} />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Dagsmål (takt)</div>
                <div className="ll-card-foot-val">{f1(teamDailyGoalSales)} sälj/dag</div>
              </div>
              <div>
                <div className="ll-card-foot-label">Arbetsdagar</div>
                <div className="ll-card-foot-val">{elapsed} / {workdays}</div>
              </div>
              <div>
                <div className="ll-card-foot-label">{teamProjection ? 'Månadsprognos' : 'Återstår'}</div>
                <div
                  className="ll-card-foot-val"
                  style={
                    teamProjection?.reliable && teamProjection.projectedSales != null
                      ? { color: teamProjection.projectedSales >= teamSalesTarget ? 'var(--mint)' : 'var(--amber)' }
                      : undefined
                  }
                >
                  {teamProjection
                    ? teamProjection.reliable && teamProjection.projectedSales != null
                      ? `~${fmt(teamProjection.projectedSales)} st · ~${fmtMoney(teamProjection.projectedTb || 0)}`
                      : 'Behöver ≥ 2 dgr'
                    : teamSales >= teamSalesTarget
                      ? 'Uppnått'
                      : `${fmt(teamSalesTarget - teamSales)} st`}
                </div>
              </div>
            </div>

            {resolvedGoals.team.goal_note && (
              <div style={{ fontSize: 12.5, color: 'var(--tx-2)', paddingTop: 4 }}>
                <span style={{ color: 'var(--mint)', fontWeight: 600, marginRight: 6 }}>Fokus:</span>
                {resolvedGoals.team.goal_note}
              </div>
            )}
          </section>
        </TiltCard>

        <TiltCard>
          <section className="card" aria-label="Personlig prestation" style={{ display: 'flex', flexDirection: 'column', gap: 20, height: '100%' }}>
            <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div>
                <span className="ll-kicker ice">{isManager ? 'Säljarprestation' : 'Min prestation'}</span>
                <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
                  {activeSeller?.display_name || me.display_name} · {monthLabel(selectedMonth)}
                </h2>
              </div>

              <div className="row" style={{ gap: 8 }}>
                {isManager && sellers.length > 1 && (
                  <select className="select" value={activeSellerUsername} onChange={(e) => setSelectedSeller(e.target.value)} aria-label="Välj säljare">
                    {sellers.map((s) => <option key={s.username} value={s.username}>{s.display_name}</option>)}
                  </select>
                )}
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setGoalModal({ scope: 'personal', username: activeSellerUsername })}>
                  <Icon name="edit" size={14} /> {isManager ? 'Ändra mål' : 'Mitt mål'}
                </button>
              </div>
            </div>

            <div className="stack" style={{ gap: 16 }}>
              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Mina försäljningar</span>
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: mySalesPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{mySalesPct}%</span>
                </div>
                <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  {fmt(mySales)} <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)}</span>
                </div>
                <Progress value={mySalesPct} tone="ice" />
              </div>

              <div>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--mu)' }}>Mitt TB</span>
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: myTbPct >= 100 ? 'var(--mint)' : 'var(--tx)' }}>{myTbPct}%</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 8 }}>
                  {fmtMoney(myTb)} <span style={{ fontSize: 14, color: 'var(--mu)', fontWeight: 500 }}>/ {fmtMoney(personalTarget.tb_target)}</span>
                </div>
                <Progress value={myTbPct} tone="ice" />
              </div>
            </div>

            <div className="ll-card-foot">
              <div>
                <div className="ll-card-foot-label">Sälj / timme</div>
                <div className="ll-card-foot-val">{mySalesPerHour != null ? f1(mySalesPerHour) : '—'}</div>
              </div>
              <div>
                <div className="ll-card-foot-label">{personalProjection ? 'Prognos (takt)' : 'Arbetad tid'}</div>
                <div
                  className="ll-card-foot-val"
                  style={
                    personalProjection?.reliable && personalProjection.projectedSales != null
                      ? { color: personalProjection.projectedSales >= personalTarget.sales_target ? 'var(--ice)' : 'var(--amber)' }
                      : undefined
                  }
                >
                  {personalProjection
                    ? personalProjection.reliable && personalProjection.projectedSales != null
                      ? `~${fmt(personalProjection.projectedSales)} st · ~${fmtMoney(personalProjection.projectedTb || 0)}`
                      : 'Behöver ≥ 2 dgr'
                    : myHours > 0
                      ? `${f1(myHours)} h`
                      : '—'}
                </div>
              </div>
              <div>
                <div className="ll-card-foot-label">Vs {monthLabel(prevMonth, 'short')}</div>
                <div className="ll-card-foot-val" style={{ color: vsPrevSales == null ? 'var(--mu)' : vsPrevSales >= 0 ? 'var(--mint)' : 'var(--red)' }}>
                  {vsPrevSales == null ? '—' : `${vsPrevSales >= 0 ? '+' : ''}${vsPrevSales}% sälj`}
                </div>
              </div>
            </div>

            {personalTarget.goal_note && (
              <div style={{ fontSize: 12.5, color: 'var(--tx-2)', paddingTop: 4 }}>
                <span style={{ color: 'var(--ice)', fontWeight: 600, marginRight: 6 }}>Målnotis:</span>
                {personalTarget.goal_note}
              </div>
            )}
          </section>
        </TiltCard>
      </div>

      {/* Month Rhythm Strip (1–31) */}
      <section className="card" aria-label="Månadsrytm dag för dag">
        <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="ll-kicker">Månadsrytm</span>
            <h3 style={{ fontSize: 15, fontWeight: 650, marginTop: 2 }}>
              Dag för dag · {isManager ? 'Teamets loggar' : activeSeller?.display_name || me.display_name}
            </h3>
          </div>
          <div className="row" style={{ gap: 12, fontSize: 11.5, color: 'var(--mu)' }}>
            <span className="row" style={{ gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: 'var(--mint)' }} /> Dagsmål ({Math.round(isManager ? teamDailyGoalSales : personalDailyGoalSales)}+)</span>
            <span className="row" style={{ gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: 'var(--ice)' }} /> Loggad</span>
            {!isManager && <span style={{ color: 'var(--tx-2)' }}>Klicka på en dag för att logga</span>}
          </div>
        </div>
        <div className="ll-rhythm">
          {rhythmDays.map((d) => {
            const titleText = d.sales != null
              ? `${dateLabel(d.iso)} · ${fmt(d.sales)} sälj · ${fmtMoney(d.tb)}`
              : `${dateLabel(d.iso)} · ${d.workday ? 'Ej loggad' : 'Helg/röd dag'}`;
            return (
              <button
                key={d.iso}
                type="button"
                className={`ll-rhythm-day ${d.cls}`}
                title={titleText}
                disabled={isManager || d.isFuture}
                onClick={() => !isManager && !d.isFuture && openRegister({ date: d.iso, entry: d.entry || null })}
              >
                <span>{d.dayNum}</span>
                <b>{d.sales != null ? fmt(d.sales) : d.workday && !d.isFuture ? '·' : ''}</b>
              </button>
            );
          })}
        </div>
      </section>

      {/* Monthly Forecast (active month only — honest pace projection) */}
      {selectedMonth === curMonth && teamProjection && (
        <MonthlyForecastCard
          teamForecast={teamProjection}
          personalForecast={personalProjection}
          personalLabel={isManager ? (activeSeller?.display_name || 'Säljare') : 'Min'}
          monthLabelText={monthLabel(selectedMonth)}
          defaultScope={isManager ? 'team' : 'personal'}
        />
      )}

      {/* Team Trajectory Chart */}
      <SalesTrendPro
        series={monthSeries}
        dailyGoalSales={teamDailyGoalSales}
        dailyGoalTb={teamDailyGoalTb}
        windowLabel={monthLabel(selectedMonth)}
      />

      {/* Monthly Comparison across all historical months */}
      <MonthlyComparisonCard
        comparison={monthlyComparison}
        selectedMonth={selectedMonth}
        onSelectMonth={(mk) => setSelectedMonth(mk)}
        scopeOptions={comparisonScopeOptions}
        scopeValue={comparisonScope}
        onScopeChange={setComparisonScope}
      />

      {/* Registered Days Table */}
      <section className="card" aria-label="Månadens registrerade dagar">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <span className="ll-kicker">Historik</span>
            <h3 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
              Registrerade dagar i {monthLabel(selectedMonth)}
            </h3>
          </div>
          <Badge>{tableRows.length} dagar</Badge>
        </div>

        {tableRows.length === 0 ? (
          <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--mu)', fontSize: 13.5 }}>
            Inga registrerade dagar i {monthLabel(selectedMonth)} ännu.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  {isManager && <th>Säljare</th>}
                  <th className="r">Sälj</th>
                  <th className="r">TB</th>
                  <th className="r">Timmar</th>
                  <th className="r">Sälj/h</th>
                  <th className="r">Samtal</th>
                  <th className="r">Kontakter</th>
                  {!isManager && <th className="r">Åtgärd</th>}
                </tr>
              </thead>
              <tbody>
                {tableRows.map((e) => {
                  const sph = e.hours && Number(e.hours) > 0 ? f1(Number(e.sales) / Number(e.hours)) : '—';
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
                          <div style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 2, maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.note}>
                            {e.note}
                          </div>
                        )}
                      </td>
                      {isManager && <td>{sellerName}</td>}
                      <td className="r num"><b>{fmt(e.sales)}</b></td>
                      <td className="r num">{fmtMoney(e.tb_sek)}</td>
                      <td className="r num">{e.hours != null ? `${f1(e.hours)} h` : '—'}</td>
                      <td className="r num">{sph}</td>
                      <td className="r num">{e.calls != null ? fmt(e.calls) : '—'}</td>
                      <td className="r num">{e.contacts != null ? fmt(e.contacts) : '—'}</td>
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

      {goalModal && (
        <MonthlyGoalModal
          open
          onClose={() => setGoalModal(null)}
          monthKey={selectedMonth}
          scope={goalModal.scope}
          username={goalModal.username}
          displayName={goalModal.scope === 'personal' ? activeSeller?.display_name || me.display_name : undefined}
          initialSales={goalModal.scope === 'team' ? resolvedGoals.team.sales_target : personalTarget.sales_target}
          initialTb={goalModal.scope === 'team' ? resolvedGoals.team.tb_target : personalTarget.tb_target}
          initialNote={goalModal.scope === 'team' ? resolvedGoals.team.goal_note : personalTarget.goal_note}
          onSaved={async () => {
            await reload();
            toast('Månadsmålet är sparat.');
          }}
        />
      )}
    </div>
  );
}
