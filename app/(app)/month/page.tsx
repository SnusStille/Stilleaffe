'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Progress, Skeleton } from '@/components/ui';
import { SalesTrendPro } from '@/components/charts-pro';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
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
  pct,
  previousMonthKey,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildPeriodSeries, defaultPeriodSelection, resolvePeriodWindow } from '@/lib/period';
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

  // Team metrics for selectedMonth (sellers only)
  const teamMonthEntries = useMemo(
    () =>
      allEntries
        .filter((e) => {
          const isSellerRow = sellers.some((s) => s.username === e.seller_username);
          return isSellerRow && e.entry_date >= bounds.start && e.entry_date <= bounds.end;
        })
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [allEntries, sellers, bounds],
  );

  const teamSales = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.sales || 0), 0), [teamMonthEntries]);
  const teamTb = useMemo(() => teamMonthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [teamMonthEntries]);
  const teamSalesTarget = resolvedGoals.team.sales_target;
  const teamTbTarget = resolvedGoals.team.tb_target;
  const teamSalesPct = pct(teamSales, teamSalesTarget);
  const teamTbPct = pct(teamTb, teamTbTarget);
  const teamSalesLeft = Math.max(0, teamSalesTarget - teamSales);
  const teamTbLeft = Math.max(0, teamTbTarget - teamTb);

  // Personal metrics for selectedMonth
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
  const prevTb = useMemo(() => personalPrevEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0), [personalPrevEntries]);
  const vsPrevSales = deltaPct(mySales, prevSales);
  const vsPrevTb = deltaPct(myTb, prevTb);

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
  const mySalesLeft = Math.max(0, personalTarget.sales_target - mySales);

  // Team trajectory series for the selected month
  const workdays = useMemo(() => Math.max(1, workdaysInMonth(selectedMonth)), [selectedMonth]);
  const teamDailyGoalSales = teamSalesTarget / workdays;
  const teamDailyGoalTb = teamTbTarget / workdays;
  const monthSeries = useMemo(() => {
    const today = data?.now?.slice(0, 10) || todayISO();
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
  }, [data?.now, selectedMonth, teamDailyGoalSales, teamDailyGoalTb, teamSalesTarget, teamTbTarget, teamMonthEntries]);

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

  if (loading) {
    return (
      <div className="sa-page">
        <Skeleton height={68} />
        <div className="grid g-2">
          <Skeleton height={240} />
          <Skeleton height={240} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card">
        <h3>Kunde inte ladda månadsöversikten</h3>
      </div>
    );
  }

  const selectedYear = selectedMonth.slice(0, 4);
  const monthsInYear = availableMonths.filter((m) => m.startsWith(selectedYear));

  return (
    <div className="sa-page">
      {/* Header & Month / Year Selector */}
      <div className="sa-hero" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div>
            <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>
              MÅNADSÖVERSIKT · {monthLabel(selectedMonth).toUpperCase()}
            </div>
            <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.03em' }}>
              {monthLabel(selectedMonth)}
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
              Samlad överblick för teamet och din personliga prestation. Varje månads mål och resultat sparas permanent.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setSelectedMonth(prevMonth)}
              aria-label="Föregående månad"
            >
              <Icon name="chevron-left" size={15} /> {monthLabel(prevMonth, 'short')}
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
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad"
            >
              {monthsInYear.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setSelectedMonth(nextMonthKey(selectedMonth))}
              disabled={selectedMonth >= upcomingMonth}
              aria-label="Nästa månad"
            >
              {monthLabel(nextMonthKey(selectedMonth), 'short')} <Icon name="chevron-right" size={15} />
            </button>
          </div>
        </div>

        {/* Quick month pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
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
          <div style={{ display: 'flex', gap: 8 }}>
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
      </div>

      {/* Main Two Blocks: TEAM & MIN PRESTATION */}
      <div className="grid g-2">
        {/* BLOCK 1: TEAM */}
        <section className="sa-card" aria-label="Teamets månadsöversikt" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div className="sa-label" style={{ color: 'var(--sa-accent)' }}>TEAM</div>
              <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 3, letterSpacing: '-0.02em' }}>
                Lagets resultat · {monthLabel(selectedMonth)}
              </h2>
            </div>
            {isManager && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setGoalModal({ scope: 'team' })}
              >
                <Icon name="target" size={14} /> Sätt teammål
              </button>
            )}
          </div>

          <div className="grid g-2" style={{ gap: 14 }}>
            <div style={{ padding: '14px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="sa-label">Försäljningar</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
                {fmt(teamSales)} <span style={{ fontSize: 14, color: 'var(--sa-muted)', fontWeight: 500 }}>/ {fmt(teamSalesTarget)}</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="row-between" style={{ fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--sa-text-2)' }}>Uppnått</span>
                  <b style={{ color: teamSalesPct >= 100 ? '#34d399' : '#fafafa' }}>{teamSalesPct}%</b>
                </div>
                <Progress value={teamSalesPct} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 8 }}>
                {teamSalesLeft === 0 ? 'Säljmålet är uppnått' : `${fmt(teamSalesLeft)} sälj återstår`}
              </div>
            </div>

            <div style={{ padding: '14px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="sa-label">Total TB</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
                {fmtMoney(teamTb)}
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="row-between" style={{ fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--sa-text-2)' }}>Mål {fmtMoney(teamTbTarget)}</span>
                  <b style={{ color: teamTbPct >= 100 ? '#34d399' : '#fafafa' }}>{teamTbPct}%</b>
                </div>
                <Progress value={teamTbPct} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 8 }}>
                {teamTbLeft === 0 ? 'TB-målet är uppnått' : `${fmtMoney(teamTbLeft)} kvar till mål`}
              </div>
            </div>
          </div>

          {resolvedGoals.team.goal_note ? (
            <div style={{ fontSize: 13, color: 'var(--sa-text-2)', padding: '10px 12px', borderRadius: 10, background: 'rgba(52, 211, 153, 0.06)', border: '1px solid rgba(52, 211, 153, 0.16)' }}>
              <span style={{ color: '#34d399', fontWeight: 600, marginRight: 6 }}>Månadens fokus:</span>
              {resolvedGoals.team.goal_note}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--sa-muted)' }}>
              {resolvedGoals.team.isExplicit
                ? 'Teammålet är sparat specifikt för denna månad.'
                : 'Visar summan av säljarmål (inget separat teammål sparat för denna månad ännu).'}
            </div>
          )}
        </section>

        {/* BLOCK 2: MIN PRESTATION */}
        <section className="sa-card" aria-label="Personlig prestation" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="sa-label" style={{ color: '#38bdf8' }}>
                {isManager ? 'SÄLJARPRESTATION' : 'MIN PRESTATION'}
              </div>
              <h2 style={{ fontSize: 19, fontWeight: 650, marginTop: 3, letterSpacing: '-0.02em' }}>
                {activeSeller?.display_name || me.display_name} · {monthLabel(selectedMonth)}
              </h2>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {isManager && sellers.length > 1 && (
                <select
                  className="select"
                  value={activeSellerUsername}
                  onChange={(e) => setSelectedSeller(e.target.value)}
                  aria-label="Välj säljare"
                >
                  {sellers.map((s) => (
                    <option key={s.username} value={s.username}>{s.display_name}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setGoalModal({ scope: 'personal', username: activeSellerUsername })}
              >
                <Icon name="edit" size={14} /> {isManager ? 'Ändra mål' : 'Mitt mål'}
              </button>
            </div>
          </div>

          <div className="grid g-2" style={{ gap: 14 }}>
            <div style={{ padding: '14px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="sa-label">Mina försäljningar</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
                {fmt(mySales)} <span style={{ fontSize: 14, color: 'var(--sa-muted)', fontWeight: 500 }}>/ {fmt(personalTarget.sales_target)}</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="row-between" style={{ fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--sa-text-2)' }}>Måluppfyllelse</span>
                  <b style={{ color: mySalesPct >= 100 ? '#34d399' : '#fafafa' }}>{mySalesPct}%</b>
                </div>
                <Progress value={mySalesPct} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 8 }}>
                {mySalesLeft === 0 ? 'Personligt säljmål uppnått' : `${fmt(mySalesLeft)} sälj kvar`}
              </div>
            </div>

            <div style={{ padding: '14px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="sa-label">Mitt TB</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
                {fmtMoney(myTb)}
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="row-between" style={{ fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--sa-text-2)' }}>Mål {fmtMoney(personalTarget.tb_target)}</span>
                  <b style={{ color: myTbPct >= 100 ? '#34d399' : '#fafafa' }}>{myTbPct}%</b>
                </div>
                <Progress value={myTbPct} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 8 }}>
                {personalTarget.tb_target > myTb ? `${fmtMoney(personalTarget.tb_target - myTb)} kvar` : 'TB-mål uppnått'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, paddingTop: 4 }}>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: 11, color: 'var(--sa-muted)' }}>Sälj / arbetad timme</div>
              <div style={{ fontSize: 16, fontWeight: 650, marginTop: 2 }}>
                {mySalesPerHour != null ? f1(mySalesPerHour) : '—'}
              </div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: 11, color: 'var(--sa-muted)' }}>Arbetade timmar</div>
              <div style={{ fontSize: 16, fontWeight: 650, marginTop: 2 }}>
                {myHours > 0 ? `${f1(myHours)} h` : '—'}
              </div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ fontSize: 11, color: 'var(--sa-muted)' }}>Vs {monthLabel(prevMonth, 'short')}</div>
              <div style={{ fontSize: 15, fontWeight: 650, marginTop: 2, color: vsPrevSales == null ? 'var(--sa-muted)' : vsPrevSales >= 0 ? '#34d399' : '#f87171' }}>
                {vsPrevSales == null ? 'Ingen jämf.' : `${vsPrevSales >= 0 ? '+' : ''}${vsPrevSales}% sälj`}
                {vsPrevTb != null && <span style={{ fontSize: 11, color: 'var(--sa-muted)', fontWeight: 500 }}> ({vsPrevTb >= 0 ? '+' : ''}{vsPrevTb}% TB)</span>}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Team Development Chart */}
      <SalesTrendPro
        series={monthSeries}
        dailyGoalSales={teamDailyGoalSales}
        dailyGoalTb={teamDailyGoalTb}
        windowLabel={monthLabel(selectedMonth)}
      />

      {/* Registered Days History Table */}
      <section className="sa-card" aria-label="Månadens registrerade dagar">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <div>
            <div className="sa-label">HISTORIK &amp; DAGAR</div>
            <h3 style={{ fontSize: 16, fontWeight: 650, marginTop: 2 }}>
              Registreringar i {monthLabel(selectedMonth)} ({(isManager ? teamMonthEntries : personalEntries).length})
            </h3>
          </div>
        </div>

        {(isManager ? teamMonthEntries : personalEntries).length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--sa-muted)', fontSize: 13.5 }}>
            Inga registrerade dagar i {monthLabel(selectedMonth)} ännu.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Datum</th>
                  {isManager && <th>Säljare</th>}
                  <th className="text-right">Sälj</th>
                  <th className="text-right">TB</th>
                  <th className="text-right">Timmar</th>
                  <th className="text-right">Sälj/h</th>
                  <th className="text-right">Samtal</th>
                  <th className="text-right">Kontakter</th>
                  {!isManager && <th className="text-right">Åtgärd</th>}
                </tr>
              </thead>
              <tbody>
                {(isManager ? teamMonthEntries.slice().reverse() : personalEntries).map((e) => {
                  const sph = e.hours && Number(e.hours) > 0 ? f1(Number(e.sales) / Number(e.hours)) : '—';
                  const sellerName = sellers.find((s) => s.username === e.seller_username)?.display_name || e.seller_username;
                  return (
                    <tr key={e.id}>
                      <td className="nowrap">{dateLabel(e.entry_date)}</td>
                      {isManager && <td>{sellerName}</td>}
                      <td className="text-right num"><b>{fmt(e.sales)}</b></td>
                      <td className="text-right num">{fmtMoney(e.tb_sek)}</td>
                      <td className="text-right num">{e.hours != null ? `${f1(e.hours)} h` : '—'}</td>
                      <td className="text-right num">{sph}</td>
                      <td className="text-right num">{e.calls != null ? fmt(e.calls) : '—'}</td>
                      <td className="text-right num">{e.contacts != null ? fmt(e.contacts) : '—'}</td>
                      {!isManager && (
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => openRegister({ date: e.entry_date, entry: e })}
                          >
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
          initialSales={
            goalModal.scope === 'team' ? resolvedGoals.team.sales_target : personalTarget.sales_target
          }
          initialTb={
            goalModal.scope === 'team' ? resolvedGoals.team.tb_target : personalTarget.tb_target
          }
          initialNote={
            goalModal.scope === 'team' ? resolvedGoals.team.goal_note : personalTarget.goal_note
          }
          onSaved={async () => {
            await reload();
            toast('Månadsmålet är sparat.');
          }}
        />
      )}
    </div>
  );
}
