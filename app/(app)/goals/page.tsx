'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon } from '@/components/icons';
import { Badge, Progress, Skeleton } from '@/components/ui';
import {
  addDays,
  currentMonthKey,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  pct,
  todayISO,
  weekMonday,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { buildSmartGoalEngine } from '@/lib/evolution-engine';
import { SmartGoalEngineCard } from '@/components/smart-goal-engine-card';
import type { Entry, Goals } from '@/lib/types';

function nextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
}

export default function GoalsPage() {
  const { me, data, loading, reload, toast, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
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

  const subjectEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    if (!isManager) return (data.myEntries || []) as Entry[];
    return (activeSeller?.entries || []) as Entry[];
  }, [data, isManager, activeSeller?.entries]);

  const selectableMonths = useMemo(() => {
    const past = monthOptions(subjectEntries, curMonth);
    const set = new Set<string>([...past, curMonth, upcomingMonth]);
    for (const mg of data?.monthlyGoals || []) set.add(mg.month_key);
    return [...set].sort().reverse();
  }, [subjectEntries, curMonth, upcomingMonth, data?.monthlyGoals]);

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
    planned_hours: activeSeller?.goals.planned_hours ?? null,
    goal_note: '',
  };

  // Unified Mina mål form state (endast antal sälj & TB)
  const [monthSales, setMonthSales] = useState('');
  const [monthTb, setMonthTb] = useState('');

  const [weekSales, setWeekSales] = useState('');
  const [weekTb, setWeekTb] = useState('');

  const [daySales, setDaySales] = useState('');
  const [dayTb, setDayTb] = useState('');

  // Manager team target state
  const [teamMonthSales, setTeamMonthSales] = useState('');
  const [teamMonthTb, setTeamMonthTb] = useState('');
  const [teamMonthNote, setTeamMonthNote] = useState('');

  const [savingAll, setSavingAll] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);
  const [activeGoalTab, setActiveGoalTab] = useState<'personal' | 'team'>('personal');

  // Sync monthly goal fields when selectedMonth or seller changes (strictly isolated per month)
  useEffect(() => {
    setTeamMonthSales(String(resolvedGoals.team.sales_target ?? 140));
    setTeamMonthTb(String(resolvedGoals.team.tb_target ?? 60000));
    setTeamMonthNote(resolvedGoals.team.goal_note || '');

    setMonthSales(String(personalMonthGoal.sales_target ?? 140));
    setMonthTb(String(personalMonthGoal.tb_target ?? 60000));
  }, [
    selectedMonth,
    activeSellerUsername,
    resolvedGoals.team.sales_target,
    resolvedGoals.team.tb_target,
    resolvedGoals.team.goal_note,
    personalMonthGoal.sales_target,
    personalMonthGoal.tb_target,
  ]);

  // Sync week & day targets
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
    if (data?.dailyFocusToday?.sales_target) setDaySales(String(data.dailyFocusToday.sales_target));
    if (data?.dailyFocusToday?.tb_target) setDayTb(String(data.dailyFocusToday.tb_target));
  }, [isManager, data?.dailyFocusToday]);

  // Actual performance math for Smart måltakt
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

  const parsedMonthSales = Math.max(0, Math.round(Number(monthSales) || 0));
  const parsedMonthTb = Math.max(0, Math.round(Number(monthTb) || 0));
  const parsedWeekSales = Math.max(0, Math.round(Number(weekSales) || 0));
  const parsedWeekTb = Math.max(0, Math.round(Number(weekTb) || 0));
  const parsedDaySales = Math.max(0, Math.round(Number(daySales) || 0));
  const parsedDayTb = Math.max(0, Math.round(Number(dayTb) || 0));

  const monthPacePct = pct(actualMonthSales, parsedMonthSales);
  const weekPacePct = pct(actualWeekSales, parsedWeekSales);
  const dayPacePct = pct(actualDaySales, parsedDaySales);

  const smartSnapshot = useMemo(
    () =>
      buildSmartGoalEngine({
        scope: 'personal',
        username: activeSellerUsername,
        displayName: activeSeller?.display_name || me.display_name,
        monthKey: selectedMonth,
        entries: subjectEntries,
        targetSales: parsedMonthSales,
        targetTb: parsedMonthTb,
        explicitPlannedHours: personalMonthGoal.planned_hours,
        defaultHoursPerWorkday: data?.dailyMissionBridge?.workHours ?? null,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [
      activeSellerUsername,
      activeSeller?.display_name,
      me.display_name,
      selectedMonth,
      subjectEntries,
      parsedMonthSales,
      parsedMonthTb,
      personalMonthGoal.planned_hours,
      data?.dailyMissionBridge?.workHours,
      data?.heroBaseStatus,
      today,
    ],
  );

  async function savePlannedHours(plannedHours: number | null) {
    const res = await fetch('/api/monthly-goals', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        month_key: selectedMonth,
        scope: 'personal',
        username: activeSellerUsername,
        sales_target: parsedMonthSales,
        tb_target: parsedMonthTb,
        planned_hours: plannedHours,
        goal_note: personalMonthGoal.goal_note || '',
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(j?.error || 'Kunde inte spara planerade timmar.', 'err');
      return;
    }
    await reload();
    toast('Planerade timmar uppdaterade.');
  }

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

  async function saveTeamMonthGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    const s = Number(teamMonthSales);
    const tb = Number(teamMonthTb);
    if (!Number.isInteger(s) || s < 0 || !Number.isFinite(tb) || tb < 0) {
      toast('Ange giltiga heltal ≥ 0 för teammålet.', 'err');
      return;
    }
    setSavingTeam(true);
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
      setSavingTeam(false);
    }
  }

  async function saveAll(e: React.FormEvent) {
    e.preventDefault();
    const ms = Number(monthSales);
    const mt = Number(monthTb);
    const ws = Number(weekSales);
    const wt = Number(weekTb);
    const ds = Number(daySales);
    const dt = Number(dayTb);

    if (
      ![ms, mt, ws, wt, ds, dt].every((n) => Number.isFinite(n) && n >= 0) ||
      !Number.isInteger(ms) ||
      !Number.isInteger(ws) ||
      !Number.isInteger(ds)
    ) {
      toast('Kontrollera att alla mål är giltiga heltal ≥ 0.', 'err');
      return;
    }

    // Preserve active month's user_goals baseline when editing a past/future month
    const baselineMonthSales =
      selectedMonth === curMonth
        ? ms
        : curResolved.personal[activeSellerUsername]?.sales_target ?? activeSeller?.goals.monthly_sales ?? ms;
    const baselineMonthTb =
      selectedMonth === curMonth
        ? mt
        : curResolved.personal[activeSellerUsername]?.tb_target ?? activeSeller?.goals.monthly_tb ?? mt;

    setSavingAll(true);
    try {
      const calls: Promise<Response>[] = [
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
            goal_note: personalMonthGoal.goal_note || '',
          }),
        }),
        fetch('/api/goals', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: activeSellerUsername,
            daily_sales: ds,
            daily_tb: dt,
            weekly_sales: ws,
            weekly_tb: wt,
            monthly_sales: baselineMonthSales,
            monthly_tb: baselineMonthTb,
          }),
        }),
      ];

      const responses = await Promise.all(calls);
      for (const r of responses) {
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw new Error(j?.error || 'Kunde inte spara alla mål.');
        }
      }

      await reload();
      toast('Mina mål sparades.');
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara målen.', 'err');
    } finally {
      setSavingAll(false);
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={56} />
        <Skeleton height={300} />
        <Skeleton height={180} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      <SpotlightSurface className="card" ariaLabel="Målstyrningshuvud" beam>
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">
              {isManager ? 'MÅLSTYRNING · CHEF' : 'PERSONLIGT · MÅLSTYRNING'}
            </span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Mina mål</h1>
            <p className="ll-subtitle" style={{ marginTop: 4 }}>
              Planera din månad, vecka och arbetsdag på ett ställe.
            </p>
          </div>

          <div className="ll-actions">
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad för mål"
            >
              {selectableMonths.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                  {m === curMonth ? ' (nu)' : ''}
                </option>
              ))}
            </select>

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

            {isManager && (
              <Link href="/team" className="btn btn-sm btn-ghost">
                Teamöversikt <Icon name="arrow-right" size={13} />
              </Link>
            )}
            <Link href="/month" className="btn btn-sm btn-ghost">
              Öppna Månad <Icon name="arrow-right" size={13} />
            </Link>
          </div>
        </div>
      </SpotlightSurface>

      {isManager && (
        <nav className="ll-radar-tabs" role="tablist" aria-label="Välj målvy">
          <button
            type="button"
            role="tab"
            aria-selected={activeGoalTab === 'personal'}
            className={`ll-radar-tab ${activeGoalTab === 'personal' ? 'on' : ''}`}
            onClick={() => setActiveGoalTab('personal')}
          >
            {activeGoalTab === 'personal' && !quiet && (
              <motion.span
                layoutId="goals-tab-pill"
                className="ll-tab-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
              />
            )}
            <span className="ll-tab-inner">
              <Icon name="goals" size={14} />
              <span>Mina mål &amp; Takt</span>
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGoalTab === 'team'}
            className={`ll-radar-tab ${activeGoalTab === 'team' ? 'on' : ''}`}
            onClick={() => setActiveGoalTab('team')}
          >
            {activeGoalTab === 'team' && !quiet && (
              <motion.span
                layoutId="goals-tab-pill"
                className="ll-tab-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
              />
            )}
            <span className="ll-tab-inner">
              <Icon name="team" size={14} />
              <span>Teammål (Chef)</span>
            </span>
          </button>
        </nav>
      )}

      {(!isManager || activeGoalTab === 'personal') && (
        <>
          {/* 1. Smart måltakt & Smart Goal Engine — högst upp direkt under rubriken */}
          <SmartGoalEngineCard
            snapshot={smartSnapshot}
            canEditPlannedHours
            onSavePlannedHours={savePlannedHours}
          >
            <div className="goals-progress-list" style={{ marginTop: 14 }}>
              <div className="goals-progress-row">
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Månad ({monthLabel(selectedMonth, 'short')})</span>
                  <span>
                    <b>{fmt(actualMonthSales)}</b> / {fmt(parsedMonthSales)} sälj · {fmtMoney(actualMonthTb)}
                  </span>
                </div>
                <Progress value={monthPacePct} tone="aqua" />
              </div>
              <div className="goals-progress-row">
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Denna vecka</span>
                  <span>
                    <b>{fmt(actualWeekSales)}</b> / {fmt(parsedWeekSales)} sälj · {fmtMoney(actualWeekTb)}
                  </span>
                </div>
                <Progress value={weekPacePct} tone="ice" />
              </div>
              <div className="goals-progress-row">
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Idag</span>
                  <span>
                    <b>{fmt(actualDaySales)}</b> / {fmt(parsedDaySales)} sälj · {fmtMoney(actualDayTb)}
                  </span>
                </div>
                <Progress value={dayPacePct} tone="aqua" />
              </div>
            </div>
          </SmartGoalEngineCard>

          {/* 2. Samlad panel under Smart måltakt: Enbart antal sälj & TB för månad, vecka & dag */}
          <form className="card goals-unified-card" onSubmit={saveAll}>
            <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
              <div>
                <span className="ll-kicker aqua">
                  {isManager ? activeSeller?.display_name || 'Säljare' : 'Personliga mål'} · {monthLabel(selectedMonth)}
                </span>
                <h2 style={{ fontSize: 18, fontWeight: 650, marginTop: 4 }}>
                  Månad, vecka &amp; dag
                </h2>
              </div>
              <button type="button" className="btn btn-sm btn-ghost" onClick={applySuggestedBreakdown}>
                <Icon name="zap" size={13} /> Räkna ut vecka &amp; dag från månadsmål
              </button>
            </div>

            <div className="goals-unified-grid">
              {/* Månadsmål */}
              <div className="goals-col">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 14 }}>Månadsmål</strong>
                  <Badge tone="aqua">{workdays} dgr</Badge>
                </div>
                <div className="stack" style={{ gap: 10 }}>
                  <div>
                    <label className="label" htmlFor="goal-month-sales">Antal sälj ({monthLabel(selectedMonth, 'short')})</label>
                    <input
                      id="goal-month-sales"
                      type="number"
                      min={0}
                      step={1}
                      className="input num"
                      value={monthSales}
                      onChange={(e) => setMonthSales(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="goal-month-tb">TB-mål (kr)</label>
                    <input
                      id="goal-month-tb"
                      type="number"
                      min={0}
                      step={500}
                      className="input num"
                      value={monthTb}
                      onChange={(e) => setMonthTb(e.target.value)}
                    />
                  </div>
                  <div className="goals-hint-box">
                    <span className="muted num" style={{ fontSize: 12 }}>
                      Hittills: <b>{fmt(actualMonthSales)}</b> / {fmt(parsedMonthSales)} sälj ({fmtMoney(actualMonthTb)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Veckomål */}
              <div className="goals-col">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 14 }}>Veckomål</strong>
                  <span className="muted" style={{ fontSize: 12 }}>Mån–Fre</span>
                </div>
                <div className="stack" style={{ gap: 10 }}>
                  <div>
                    <label className="label" htmlFor="goal-week-sales">Antal sälj / vecka</label>
                    <input
                      id="goal-week-sales"
                      type="number"
                      min={0}
                      step={1}
                      className="input num"
                      value={weekSales}
                      onChange={(e) => setWeekSales(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="goal-week-tb">TB-mål / vecka (kr)</label>
                    <input
                      id="goal-week-tb"
                      type="number"
                      min={0}
                      step={500}
                      className="input num"
                      value={weekTb}
                      onChange={(e) => setWeekTb(e.target.value)}
                    />
                  </div>
                  <div className="goals-hint-box">
                    <span className="muted num" style={{ fontSize: 12 }}>
                      Denna vecka: <b>{fmt(actualWeekSales)}</b> / {fmt(parsedWeekSales)} sälj ({fmtMoney(actualWeekTb)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Dagsmål */}
              <div className="goals-col">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 14 }}>Dagsmål</strong>
                  <span className="muted" style={{ fontSize: 12 }}>Per arbetsdag</span>
                </div>
                <div className="stack" style={{ gap: 10 }}>
                  <div>
                    <label className="label" htmlFor="goal-day-sales">Antal sälj / dag</label>
                    <input
                      id="goal-day-sales"
                      type="number"
                      min={0}
                      step={1}
                      className="input num"
                      value={daySales}
                      onChange={(e) => setDaySales(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="goal-day-tb">TB-mål / dag (kr)</label>
                    <input
                      id="goal-day-tb"
                      type="number"
                      min={0}
                      step={100}
                      className="input num"
                      value={dayTb}
                      onChange={(e) => setDayTb(e.target.value)}
                    />
                  </div>
                  <div className="goals-hint-box">
                    <span className="muted num" style={{ fontSize: 12 }}>
                      Idag: <b>{fmt(actualDaySales)}</b> / {fmt(parsedDaySales)} sälj ({fmtMoney(actualDayTb)})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="goals-form-foot">
              <span className="muted" style={{ fontSize: 12 }}>
                Månadsmålet sparas isolerat för {monthLabel(selectedMonth)} och påverkar inte tidigare månader.
              </span>
              <button type="submit" className="btn btn-primary" disabled={savingAll}>
                <Icon name="check" size={15} /> {savingAll ? 'Sparar…' : 'Spara Mina mål'}
              </button>
            </div>
          </form>
        </>
      )}

      {/* Chef: gemensamt teammål för vald månad */}
      {isManager && activeGoalTab === 'team' && (
        <form className="card" onSubmit={saveTeamMonthGoal}>
          <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div>
              <span className="ll-kicker">Chef · Teammål</span>
              <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
                Gemensamt teammål för {monthLabel(selectedMonth)}
              </h2>
            </div>
            <button type="submit" className="btn btn-sm btn-primary" disabled={savingTeam}>
              {savingTeam ? 'Sparar…' : 'Spara teammål'}
            </button>
          </div>
          <div className="grid g-3">
            <div>
              <label className="label" htmlFor="team-month-sales">Teamets säljmål</label>
              <input
                id="team-month-sales"
                type="number"
                min={0}
                className="input"
                value={teamMonthSales}
                onChange={(e) => setTeamMonthSales(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="team-month-tb">Teamets TB-mål (kr)</label>
              <input
                id="team-month-tb"
                type="number"
                min={0}
                step={500}
                className="input"
                value={teamMonthTb}
                onChange={(e) => setTeamMonthTb(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="team-month-note">Teamfokus</label>
              <input
                id="team-month-note"
                type="text"
                maxLength={160}
                className="input"
                value={teamMonthNote}
                onChange={(e) => setTeamMonthNote(e.target.value)}
              />
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
