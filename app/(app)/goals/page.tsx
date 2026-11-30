'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Progress, Skeleton } from '@/components/ui';
import {
  addDays,
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  pct,
  todayISO,
  weekMonday,
  workdaysBetween,
  workdaysInMonth,
} from '@/lib/calc';
import { FOCUS_AREA_SUGGESTIONS } from '@/lib/daily-focus-helpers';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { requiredDailyRate } from '@/lib/simulator';
import type { Entry, Goals } from '@/lib/types';

function nextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
}

export default function GoalsPage() {
  const { me, data, loading, reload, toast } = useApp();
  const isManager = me.role === 'manager';

  const today = data?.now?.slice(0, 10) || todayISO();
  const curMonth = currentMonthKey();
  const upcomingMonth = nextMonthKey(curMonth);
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);

  const sellers = useMemo(() => (data?.team || []).filter((m) => m.role === 'seller'), [data?.team]);
  const [selectedSeller, setSelectedSeller] = useState<string>('stille');

  const activeSellerUsername = useMemo(() => {
    if (!isManager) return me.username;
    if (sellers.some((s) => s.username === selectedSeller)) return selectedSeller;
    return sellers[0]?.username || 'stille';
  }, [isManager, me.username, sellers, selectedSeller]);

  const activeSeller = useMemo(
    () => (data?.team || []).find((t) => t.username === activeSellerUsername) || sellers[0],
    [data?.team, activeSellerUsername, sellers],
  );

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], selectedMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, selectedMonth, data?.team, baselineByUser],
  );

  const curResolved = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], curMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, curMonth, data?.team, baselineByUser],
  );

  const personalMonthGoal = resolvedGoals.personal[activeSellerUsername] || {
    sales_target: activeSeller?.goals.monthly_sales || 140,
    tb_target: activeSeller?.goals.monthly_tb || 60000,
    goal_note: '',
  };

  // State för formulär: Månad, Vecka & Dag
  const [teamMonthSales, setTeamMonthSales] = useState('');
  const [teamMonthTb, setTeamMonthTb] = useState('');
  const [teamMonthNote, setTeamMonthNote] = useState('');

  const [monthSales, setMonthSales] = useState('');
  const [monthTb, setMonthTb] = useState('');
  const [monthNote, setMonthNote] = useState('');

  const [weekSales, setWeekSales] = useState('');
  const [weekTb, setWeekTb] = useState('');

  const [daySales, setDaySales] = useState('');
  const [dayTb, setDayTb] = useState('');
  const [dayGoalText, setDayGoalText] = useState('');
  const [dayFocusArea, setDayFocusArea] = useState('');

  const [savingAll, setSavingAll] = useState(false);
  const [savingSection, setSavingSection] = useState<'month' | 'team' | 'week-day' | null>(null);

  // Synka formulären när data / vald månad / vald säljare ändras
  useEffect(() => {
    setTeamMonthSales(String(resolvedGoals.team.sales_target ?? 140));
    setTeamMonthTb(String(resolvedGoals.team.tb_target ?? 60000));
    setTeamMonthNote(resolvedGoals.team.goal_note || '');

    setMonthSales(String(personalMonthGoal.sales_target ?? 140));
    setMonthTb(String(personalMonthGoal.tb_target ?? 60000));
    setMonthNote(personalMonthGoal.goal_note || '');
  }, [
    selectedMonth,
    activeSellerUsername,
    resolvedGoals.team.sales_target,
    resolvedGoals.team.tb_target,
    resolvedGoals.team.goal_note,
    personalMonthGoal.sales_target,
    personalMonthGoal.tb_target,
    personalMonthGoal.goal_note,
  ]);

  useEffect(() => {
    const g = activeSeller?.goals || {
      daily_sales: 7,
      daily_tb: 3000,
      weekly_sales: 35,
      weekly_tb: 15000,
      monthly_sales: 140,
      monthly_tb: 60000,
    };
    setWeekSales(String(g.weekly_sales || 35));
    setWeekTb(String(g.weekly_tb || 15000));
    setDaySales(String(g.daily_sales || 7));
    setDayTb(String(g.daily_tb || 3000));
  }, [activeSellerUsername, activeSeller?.goals]);

  useEffect(() => {
    if (isManager) return;
    setDayGoalText(data?.dailyFocusToday?.goal_text || '');
    setDayFocusArea(data?.dailyFocusToday?.focus_area || '');
    if (data?.dailyFocusToday?.sales_target) setDaySales(String(data.dailyFocusToday.sales_target));
    if (data?.dailyFocusToday?.tb_target) setDayTb(String(data.dailyFocusToday.tb_target));
  }, [isManager, data?.dailyFocusToday]);

  // Verkliga siffror för Månad, Vecka & Idag
  const subjectEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    if (!isManager) return (data.myEntries || []) as Entry[];
    return (activeSeller?.entries || []) as Entry[];
  }, [data, isManager, activeSeller?.entries]);

  const selBounds = useMemo(() => monthBounds(selectedMonth), [selectedMonth]);
  const monthEntriesList = useMemo(
    () => subjectEntries.filter((e) => e.entry_date >= selBounds.start && e.entry_date <= selBounds.end),
    [subjectEntries, selBounds],
  );
  const actualMonthSales = monthEntriesList.reduce((s, e) => s + Number(e.sales || 0), 0);
  const actualMonthTb = monthEntriesList.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const mon = weekMonday(today);
  const sun = addDays(mon, 6);
  const weekEntriesList = useMemo(
    () => subjectEntries.filter((e) => e.entry_date >= mon && e.entry_date <= sun),
    [subjectEntries, mon, sun],
  );
  const actualWeekSales = weekEntriesList.reduce((s, e) => s + Number(e.sales || 0), 0);
  const actualWeekTb = weekEntriesList.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const todayEntriesList = useMemo(
    () => subjectEntries.filter((e) => e.entry_date === today),
    [subjectEntries, today],
  );
  const actualDaySales = todayEntriesList.reduce((s, e) => s + Number(e.sales || 0), 0);
  const actualDayTb = todayEntriesList.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));
  const curBounds = useMemo(() => monthBounds(curMonth), [curMonth]);
  const curWorkdays = Math.max(1, workdaysInMonth(curMonth));
  const curElapsed = today < curBounds.start ? 0 : workdaysBetween(curBounds.start, today > curBounds.end ? curBounds.end : today);
  const curRemaining = Math.max(0, curWorkdays - curElapsed + (isWorkday(today) && today <= curBounds.end ? 1 : 0));

  const parsedMonthSales = Math.max(0, Math.round(Number(monthSales) || 0));
  const parsedMonthTb = Math.max(0, Math.round(Number(monthTb) || 0));
  const parsedWeekSales = Math.max(0, Math.round(Number(weekSales) || 0));
  const parsedWeekTb = Math.max(0, Math.round(Number(weekTb) || 0));
  const parsedDaySales = Math.max(0, Math.round(Number(daySales) || 0));
  const parsedDayTb = Math.max(0, Math.round(Number(dayTb) || 0));

  const monthPacePct = pct(actualMonthSales, parsedMonthSales);
  const weekPacePct = pct(actualWeekSales, parsedWeekSales);
  const dayPacePct = pct(actualDaySales, parsedDaySales);
  const expectedCurMonthPct = selectedMonth === curMonth ? pct(curElapsed, curWorkdays) : 0;

  const needPerDay = selectedMonth === curMonth
    ? requiredDailyRate({ current: actualMonthSales, target: parsedMonthSales, remainingWorkdays: curRemaining })
    : null;

  function applySuggestedBreakdown() {
    const ms = Math.max(0, Math.round(Number(monthSales) || 0));
    const mt = Math.max(0, Math.round(Number(monthTb) || 0));
    if (ms <= 0 && mt <= 0) {
      toast('Fyll i månadsmålet först så räknas vecka och dag ut automatiskt.', 'info');
      return;
    }
    const perDayS = Math.max(1, Math.round(ms / workdays));
    const perWeekS = Math.max(perDayS, Math.round((ms / workdays) * 5));
    const perDayT = Math.max(0, Math.round((mt / workdays) / 100) * 100);
    const perWeekT = Math.max(0, Math.round(((mt / workdays) * 5) / 100) * 100);

    setWeekSales(String(perWeekS));
    setWeekTb(String(perWeekT));
    setDaySales(String(perDayS));
    setDayTb(String(perDayT));
    toast(`Föreslog ${perWeekS} sälj/vecka och ${perDayS} sälj/dag utifrån ${workdays} arbetsdagar.`);
  }

  async function saveTeamMonthGoal(e?: React.FormEvent) {
    e?.preventDefault();
    if (!isManager) return;
    const s = Number(teamMonthSales);
    const tb = Number(teamMonthTb);
    if (!Number.isInteger(s) || s < 0 || !Number.isFinite(tb) || tb < 0) {
      toast('Ange giltiga heltal ≥ 0 för teammålet.', 'err');
      return;
    }
    setSavingSection('team');
    try {
      const res = await fetch('/api/monthly-goals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          month_key: selectedMonth,
          scope: 'team',
          sales_target: s,
          tb_target: tb,
          goal_note: teamMonthNote.trim(),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error || 'Kunde inte spara teammålet.');
      await reload();
      toast(`Teamets mål för ${monthLabel(selectedMonth)} sparades.`);
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara teammålet.', 'err');
    } finally {
      setSavingSection(null);
    }
  }

  async function savePersonalMonthOnly(e?: React.FormEvent) {
    e?.preventDefault();
    const s = Number(monthSales);
    const tb = Number(monthTb);
    if (!Number.isInteger(s) || s < 0 || !Number.isFinite(tb) || tb < 0) {
      toast('Försäljningsmål och TB-mål måste vara ≥ 0.', 'err');
      return;
    }
    setSavingSection('month');
    try {
      const res = await fetch('/api/monthly-goals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          month_key: selectedMonth,
          scope: 'personal',
          username: activeSellerUsername,
          sales_target: s,
          tb_target: tb,
          goal_note: monthNote.trim(),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error || 'Kunde inte spara månadsmålet.');
      await reload();
      toast(`Månadsmålet för ${monthLabel(selectedMonth)} sparades.`);
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara månadsmålet.', 'err');
    } finally {
      setSavingSection(null);
    }
  }

  async function saveWeekAndDayGoals(e?: React.FormEvent) {
    e?.preventDefault();
    const ds = Number(daySales);
    const dt = Number(dayTb);
    const ws = Number(weekSales);
    const wt = Number(weekTb);
    const ms = Number(monthSales) || curResolved.personal[activeSellerUsername]?.sales_target || 140;
    const mt = Number(monthTb) || curResolved.personal[activeSellerUsername]?.tb_target || 60000;

    if (
      !Number.isInteger(ds) || ds < 0 ||
      !Number.isInteger(ws) || ws < 0 ||
      !Number.isFinite(dt) || dt < 0 ||
      !Number.isFinite(wt) || wt < 0
    ) {
      toast('Ange giltiga siffror (≥ 0) för vecko- och dagsmål.', 'err');
      return;
    }

    setSavingSection('week-day');
    try {
      const res = await fetch('/api/goals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          target_username: activeSellerUsername,
          daily_sales: ds,
          daily_tb: dt,
          weekly_sales: ws,
          weekly_tb: wt,
          monthly_sales: Math.max(0, Math.round(ms)),
          monthly_tb: Math.max(0, Math.round(mt)),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error || 'Kunde inte spara vecko- och dagsmål.');

      if (!isManager && (dayGoalText.trim() || dayFocusArea.trim() || ds > 0)) {
        await fetch('/api/daily-focus', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            focus_date: today,
            sales_target: ds,
            tb_target: dt,
            goal_text: dayGoalText.trim(),
            focus_area: dayFocusArea.trim(),
          }),
        }).catch(() => {});
      }

      await reload();
      toast('Vecko- och dagsmålen sparades.');
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara målen.', 'err');
    } finally {
      setSavingSection(null);
    }
  }

  async function saveAllGoals() {
    if (savingAll) return;
    const ms = Number(monthSales);
    const mt = Number(monthTb);
    const ws = Number(weekSales);
    const wt = Number(weekTb);
    const ds = Number(daySales);
    const dt = Number(dayTb);

    if (
      !Number.isInteger(ms) || ms < 0 ||
      !Number.isInteger(ws) || ws < 0 ||
      !Number.isInteger(ds) || ds < 0 ||
      !Number.isFinite(mt) || mt < 0 ||
      !Number.isFinite(wt) || wt < 0 ||
      !Number.isFinite(dt) || dt < 0
    ) {
      toast('Kontrollera att alla mål har giltiga värden (≥ 0).', 'err');
      return;
    }

    setSavingAll(true);
    try {
      const reqs: Promise<Response>[] = [
        fetch('/api/monthly-goals', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            month_key: selectedMonth,
            scope: 'personal',
            username: activeSellerUsername,
            sales_target: ms,
            tb_target: mt,
            goal_note: monthNote.trim(),
          }),
        }),
        fetch('/api/goals', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            target_username: activeSellerUsername,
            daily_sales: ds,
            daily_tb: dt,
            weekly_sales: ws,
            weekly_tb: wt,
            monthly_sales: ms,
            monthly_tb: mt,
          }),
        }),
      ];

      if (isManager) {
        const ts = Number(teamMonthSales);
        const tt = Number(teamMonthTb);
        if (Number.isInteger(ts) && ts >= 0 && Number.isFinite(tt) && tt >= 0) {
          reqs.push(
            fetch('/api/monthly-goals', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                month_key: selectedMonth,
                scope: 'team',
                sales_target: ts,
                tb_target: tt,
                goal_note: teamMonthNote.trim(),
              }),
            }),
          );
        }
      } else if (dayGoalText.trim() || dayFocusArea.trim() || ds > 0) {
        reqs.push(
          fetch('/api/daily-focus', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              focus_date: today,
              sales_target: ds,
              tb_target: dt,
              goal_text: dayGoalText.trim(),
              focus_area: dayFocusArea.trim(),
            }),
          }),
        );
      }

      const results = await Promise.all(reqs);
      for (const r of results) {
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw new Error(j?.error || 'Ett av målen kunde inte sparas.');
        }
      }
      await reload();
      toast('Alla mål för månad, vecka och dag är sparade!');
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara alla mål.', 'err');
    } finally {
      setSavingAll(false);
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <div className="grid g-3">
          <Skeleton height={130} />
          <Skeleton height={130} />
          <Skeleton height={130} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">ARBETE · MÅLSTYRNING</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Mål för månad, vecka &amp; dag</h1>
          <p className="ll-subtitle">
            Bestäm vad ni siktar mot på alla tre nivåer. Ändringar syns direkt på Dashboard, Månad och i AI Coachen.
          </p>
        </div>

        <div className="ll-actions">
          <div className="seg" role="group" aria-label="Välj månad för månadsmål">
            {[curMonth, upcomingMonth].map((m) => (
              <button
                key={m}
                type="button"
                className={selectedMonth === m ? 'on' : ''}
                onClick={() => setSelectedMonth(m)}
              >
                {monthLabel(m, 'short')}
              </button>
            ))}
          </div>

          {isManager && sellers.length > 0 && (
            <select
              className="select"
              value={activeSellerUsername}
              onChange={(e) => setSelectedSeller(e.target.value)}
              aria-label="Välj säljare"
            >
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>
                  {s.display_name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void saveAllGoals()}
            disabled={savingAll}
          >
            <Icon name="save" size={15} /> {savingAll ? 'Sparar allt…' : 'Spara alla mål'}
          </button>
        </div>
      </header>

      {/* Steg 0: Live-överblick Månad / Vecka / Dag */}
      <section className="grid g-3" aria-label="Live-status mot dina tre mål">
        <div className="card ll-goal-summary-card">
          <div className="row-between">
            <span className="ll-kicker aqua">Månad · {monthLabel(selectedMonth, 'short')}</span>
            <Badge tone={monthPacePct >= expectedCurMonthPct ? 'mint' : 'ice'}>{monthPacePct}%</Badge>
          </div>
          <div className="ll-goal-big-num">
            {fmt(actualMonthSales)} <span className="ll-goal-denom">/ {fmt(parsedMonthSales)} sälj</span>
          </div>
          <Progress value={monthPacePct} tone={monthPacePct >= expectedCurMonthPct ? 'aqua' : 'ice'} />
          <div className="row-between" style={{ fontSize: 12, color: 'var(--mu)', marginTop: 4 }}>
            <span>TB: <b style={{ color: 'var(--tx)' }}>{fmtMoney(actualMonthTb)}</b> / {fmtMoney(parsedMonthTb)}</span>
            <span>
              {needPerDay
                ? needPerDay.done
                  ? 'Målet nått!'
                  : needPerDay.perDay != null
                    ? `${f1(needPerDay.perDay)}/dag kvar`
                    : `${fmt(needPerDay.remaining)} kvar`
                : `${workdays} arbetsdagar`}
            </span>
          </div>
        </div>

        <div className="card ll-goal-summary-card">
          <div className="row-between">
            <span className="ll-kicker ice">Denna vecka (Mån–Sön)</span>
            <Badge tone={weekPacePct >= 100 ? 'mint' : 'default'}>{weekPacePct}%</Badge>
          </div>
          <div className="ll-goal-big-num">
            {fmt(actualWeekSales)} <span className="ll-goal-denom">/ {fmt(parsedWeekSales)} sälj</span>
          </div>
          <Progress value={weekPacePct} tone={weekPacePct >= 100 ? 'aqua' : 'ice'} />
          <div className="row-between" style={{ fontSize: 12, color: 'var(--mu)', marginTop: 4 }}>
            <span>TB: <b style={{ color: 'var(--tx)' }}>{fmtMoney(actualWeekTb)}</b> / {fmtMoney(parsedWeekTb)}</span>
            <span>{Math.max(0, parsedWeekSales - actualWeekSales)} kvar i veckan</span>
          </div>
        </div>

        <div className="card ll-goal-summary-card">
          <div className="row-between">
            <span className="ll-kicker mint">Idag · {dateLabel(today)}</span>
            <Badge tone={dayPacePct >= 100 ? 'mint' : 'default'}>{dayPacePct}%</Badge>
          </div>
          <div className="ll-goal-big-num">
            {fmt(actualDaySales)} <span className="ll-goal-denom">/ {fmt(parsedDaySales)} sälj</span>
          </div>
          <Progress value={dayPacePct} tone="aqua" />
          <div className="row-between" style={{ fontSize: 12, color: 'var(--mu)', marginTop: 4 }}>
            <span>TB: <b style={{ color: 'var(--tx)' }}>{fmtMoney(actualDayTb)}</b> / {fmtMoney(parsedDayTb)}</span>
            <span>{Math.max(0, parsedDaySales - actualDaySales)} kvar idag</span>
          </div>
        </div>
      </section>

      {/* Steg 1: Månadsmål */}
      <section className="card ll-goal-editor" aria-label="Steg 1 Månadsmål">
        <div className="ll-goal-editor-head">
          <div>
            <span className="ll-step-pill">STEG 1 · MÅNAD</span>
            <h2 style={{ fontSize: 19, fontWeight: 700, marginTop: 8 }}>
              Månadsmål för {monthLabel(selectedMonth)}
            </h2>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              Sparas isolerat per månad så att tidigare månaders mål aldrig skrivs över.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={applySuggestedBreakdown}
            title="Räknar ut lagom vecko- och dagsmål utifrån månadsmålet och månadens arbetsdagar"
          >
            <Icon name="sparkles" size={14} /> Föreslå vecko- &amp; dagsmål
          </button>
        </div>

        <div className={isManager ? 'grid g-2' : 'stack'} style={{ gap: 18 }}>
          <form onSubmit={savePersonalMonthOnly} className="ll-goal-subbox">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 650, fontSize: 15 }}>
                {isManager ? `${activeSeller?.display_name || 'Säljare'} · Personligt månadsmål` : 'Mitt månadsmål'}
              </div>
              <Badge tone="ice">{workdays} arbetsdagar</Badge>
            </div>
            <div className="grid g-2" style={{ gap: 12 }}>
              <label className="field">
                <span className="field-label">Antal sälj i månaden</span>
                <input
                  id="goal-month-sales"
                  type="number"
                  min={0}
                  step={1}
                  className="input"
                  value={monthSales}
                  onChange={(e) => setMonthSales(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">TB-mål i månaden (kr)</span>
                <input
                  id="goal-month-tb"
                  type="number"
                  min={0}
                  step={500}
                  className="input"
                  value={monthTb}
                  onChange={(e) => setMonthTb(e.target.value)}
                />
              </label>
            </div>
            <label className="field" style={{ marginTop: 10 }}>
              <span className="field-label">Månadens målsättning / kommentar (valfritt)</span>
              <input
                type="text"
                maxLength={300}
                className="input"
                placeholder="T.ex. Hålla minst 7 sälj/dag och högt snitt-TB"
                value={monthNote}
                onChange={(e) => setMonthNote(e.target.value)}
              />
            </label>
            <div className="row-between" style={{ marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
              <span className="muted" style={{ fontSize: 12 }}>
                Snittbehov: ~{f1(parsedMonthSales / workdays)} sälj/dag · {fmtMoney(Math.round(parsedMonthTb / workdays))}/dag
              </span>
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={savingSection === 'month' || savingAll}
              >
                <Icon name="save" size={13} /> {savingSection === 'month' ? 'Sparar…' : 'Spara månadsmål'}
              </button>
            </div>
          </form>

          {isManager && (
            <form onSubmit={saveTeamMonthGoal} className="ll-goal-subbox">
              <div className="row-between" style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 650, fontSize: 15 }}>Teamets månadsmål (Chefsinställning)</div>
                <Badge tone="aqua">Team</Badge>
              </div>
              <div className="grid g-2" style={{ gap: 12 }}>
                <label className="field">
                  <span className="field-label">Teamets sälj i månaden</span>
                  <input
                    id="goal-team-sales"
                    type="number"
                    min={0}
                    step={1}
                    className="input"
                    value={teamMonthSales}
                    onChange={(e) => setTeamMonthSales(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Teamets TB-mål (kr)</span>
                  <input
                    id="goal-team-tb"
                    type="number"
                    min={0}
                    step={500}
                    className="input"
                    value={teamMonthTb}
                    onChange={(e) => setTeamMonthTb(e.target.value)}
                  />
                </label>
              </div>
              <label className="field" style={{ marginTop: 10 }}>
                <span className="field-label">Teamets gemensamma fokus</span>
                <input
                  type="text"
                  maxLength={300}
                  className="input"
                  placeholder="T.ex. Kvalitet i varje avslut"
                  value={teamMonthNote}
                  onChange={(e) => setTeamMonthNote(e.target.value)}
                />
              </label>
              <div className="row-between" style={{ marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 12 }}>
                  Visas på Teamöversikten &amp; Månadsöversikten
                </span>
                <button
                  type="submit"
                  className="btn btn-sm btn-primary"
                  disabled={savingSection === 'team' || savingAll}
                >
                  <Icon name="save" size={13} /> {savingSection === 'team' ? 'Sparar…' : 'Spara teammål'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Steg 2 & 3: Veckomål & Dagsmål */}
      <form onSubmit={saveWeekAndDayGoals} className="grid g-2" style={{ gap: 18 }}>
        <section className="card ll-goal-editor" aria-label="Steg 2 Veckomål">
          <div>
            <span className="ll-step-pill">STEG 2 · VECKA</span>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>Veckomål (Mån–Fre)</h2>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              Används för Veckosprinten på startsidan så ni ser tempot varje måndag till fredag.
            </p>
          </div>

          <div className="grid g-2" style={{ gap: 12 }}>
            <label className="field">
              <span className="field-label">Antal sälj / vecka</span>
              <input
                id="goal-week-sales"
                type="number"
                min={0}
                step={1}
                className="input"
                value={weekSales}
                onChange={(e) => setWeekSales(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">TB-mål / vecka (kr)</span>
              <input
                id="goal-week-tb"
                type="number"
                min={0}
                step={500}
                className="input"
                value={weekTb}
                onChange={(e) => setWeekTb(e.target.value)}
              />
            </label>
          </div>

          <div className="ll-info-box" style={{ fontSize: 12.5 }}>
            Motsvarar <b>~{f1(parsedWeekSales / 5)} sälj</b> och <b>{fmtMoney(Math.round(parsedWeekTb / 5))} TB</b> per arbetsdag (5 dagars vecka).
          </div>
        </section>

        <section className="card ll-goal-editor" aria-label="Steg 3 Dagsmål">
          <div>
            <span className="ll-step-pill">STEG 3 · DAG</span>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>
              {isManager ? `${activeSeller?.display_name || 'Säljare'} · Dagsmål` : 'Dagsmål & Dagens Fokus'}
            </h2>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              {isManager
                ? 'Säljarens standardmål per arbetsdag på Dashboarden.'
                : 'Ditt standard dagsmål varje arbetsdag — plus vad du fokuserar på just idag.'}
            </p>
          </div>

          <div className="grid g-2" style={{ gap: 12 }}>
            <label className="field">
              <span className="field-label">Antal sälj / dag</span>
              <input
                id="goal-day-sales"
                type="number"
                min={0}
                step={1}
                className="input"
                value={daySales}
                onChange={(e) => setDaySales(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">TB-mål / dag (kr)</span>
              <input
                id="goal-day-tb"
                type="number"
                min={0}
                step={250}
                className="input"
                value={dayTb}
                onChange={(e) => setDayTb(e.target.value)}
              />
            </label>
          </div>

          {!isManager && (
            <div className="stack" style={{ gap: 10 }}>
              <label className="field">
                <span className="field-label">Dagens fokusområde (valfritt)</span>
                <input
                  id="goal-day-focus"
                  type="text"
                  maxLength={140}
                  className="input"
                  placeholder="T.ex. Avslutsfrekvens eller Tydligare värde"
                  value={dayFocusArea}
                  onChange={(e) => setDayFocusArea(e.target.value)}
                />
              </label>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {FOCUS_AREA_SUGGESTIONS.slice(0, 4).map((area) => (
                  <button
                    key={area}
                    type="button"
                    className={`cc-preset-btn ${dayFocusArea === area ? 'on' : ''}`}
                    onClick={() => setDayFocusArea(area)}
                  >
                    {area}
                  </button>
                ))}
              </div>
              <label className="field">
                <span className="field-label">Dagens personliga målsättning</span>
                <input
                  id="goal-day-note"
                  type="text"
                  maxLength={220}
                  className="input"
                  placeholder="T.ex. 4 avslut redan före lunch"
                  value={dayGoalText}
                  onChange={(e) => setDayGoalText(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="row-between" style={{ marginTop: 'auto', paddingTop: 6, gap: 10, flexWrap: 'wrap' }}>
            <Link href="/" className="btn btn-sm btn-ghost">
              Till Dashboard <Icon name="arrow-right" size={13} />
            </Link>
            <button
              type="submit"
              className="btn btn-sm btn-primary"
              disabled={savingSection === 'week-day' || savingAll}
            >
              <Icon name="save" size={13} /> {savingSection === 'week-day' ? 'Sparar…' : 'Spara vecko- & dagsmål'}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
