'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Progress, Skeleton } from '@/components/ui';
import {
  addDays,
  currentMonthKey,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOptions,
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
    goal_note: '',
  };

  // Unified Mina mål form state
  const [monthSales, setMonthSales] = useState('');
  const [monthTb, setMonthTb] = useState('');
  const [monthNote, setMonthNote] = useState('');

  const [weekSales, setWeekSales] = useState('');
  const [weekTb, setWeekTb] = useState('');

  const [daySales, setDaySales] = useState('');
  const [dayTb, setDayTb] = useState('');
  const [dayGoalText, setDayGoalText] = useState('');
  const [dayFocusArea, setDayFocusArea] = useState('');

  // Manager team target state
  const [teamMonthSales, setTeamMonthSales] = useState('');
  const [teamMonthTb, setTeamMonthTb] = useState('');
  const [teamMonthNote, setTeamMonthNote] = useState('');

  const [savingAll, setSavingAll] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);

  // Sync monthly goal fields when selectedMonth or seller changes (strictly isolated per month)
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
    setDayGoalText(data?.dailyFocusToday?.goal_text || '');
    setDayFocusArea(data?.dailyFocusToday?.focus_area || '');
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
  const loggedDays = monthEntriesList.length;

  const monthHoursRows = monthEntriesList.filter((e) => e.hours != null && Number(e.hours) > 0);
  const loggedHours = monthHoursRows.reduce((s, e) => s + Number(e.hours || 0), 0);
  const salesWithHours = monthHoursRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const salesPerHour = loggedHours > 0 ? salesWithHours / loggedHours : null;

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
  const isCurrent = selectedMonth === curMonth;
  const isFuture = selectedMonth > curMonth;
  const isPast = selectedMonth < curMonth;

  const elapsedWorkdays = isCurrent
    ? Math.max(1, today < selBounds.start ? 0 : workdaysBetween(selBounds.start, today > selBounds.end ? selBounds.end : today))
    : isPast
      ? workdays
      : 0;
  const remainingWorkdays = isCurrent
    ? Math.max(0, workdays - elapsedWorkdays + (isWorkday(today) && today <= selBounds.end ? 1 : 0))
    : isFuture
      ? workdays
      : 0;

  const parsedMonthSales = Math.max(0, Math.round(Number(monthSales) || 0));
  const parsedMonthTb = Math.max(0, Math.round(Number(monthTb) || 0));
  const parsedWeekSales = Math.max(0, Math.round(Number(weekSales) || 0));
  const parsedWeekTb = Math.max(0, Math.round(Number(weekTb) || 0));
  const parsedDaySales = Math.max(0, Math.round(Number(daySales) || 0));
  const parsedDayTb = Math.max(0, Math.round(Number(dayTb) || 0));

  const monthPacePct = pct(actualMonthSales, parsedMonthSales);
  const weekPacePct = pct(actualWeekSales, parsedWeekSales);
  const dayPacePct = pct(actualDaySales, parsedDaySales);
  const expectedPacePct = isCurrent ? pct(elapsedWorkdays, workdays) : isPast ? 100 : 0;

  const needPerDay = isCurrent || isFuture
    ? requiredDailyRate({
        current: actualMonthSales,
        target: parsedMonthSales,
        remainingWorkdays: Math.max(1, remainingWorkdays),
      })
    : null;

  const needTbPerDay =
    (isCurrent || isFuture) && remainingWorkdays > 0
      ? Math.max(0, parsedMonthTb - actualMonthTb) / remainingWorkdays
      : null;

  // Smart måltakt — computed strictly from actual logged days & workdays
  const smartPace = useMemo(() => {
    const actualAvgPerLoggedDay = loggedDays > 0 ? actualMonthSales / loggedDays : null;
    const actualTbPerLoggedDay = loggedDays > 0 ? actualMonthTb / loggedDays : null;

    if (isFuture) {
      const targetPerDay = parsedMonthSales / workdays;
      return {
        tone: 'ice' as const,
        badge: 'Kommande månad',
        headline: `${workdays} arbetsdagar planerade i ${monthLabel(selectedMonth, 'short')}.`,
        advice: `För att nå ${fmt(parsedMonthSales)} sälj krävs ${f1(targetPerDay)} sälj/dag (${fmtMoney(parsedMonthTb / workdays)} TB/dag).`,
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    if (isPast) {
      const hit = actualMonthSales >= parsedMonthSales && parsedMonthSales > 0;
      return {
        tone: (hit ? 'mint' : 'default') as 'mint' | 'default',
        badge: hit ? 'Mål nått' : 'Avslutad månad',
        headline: `${fmt(actualMonthSales)} av ${fmt(parsedMonthSales)} sälj på ${loggedDays} loggade dagar.`,
        advice:
          actualAvgPerLoggedDay != null
            ? `Ditt faktiska snitt var ${f1(actualAvgPerLoggedDay)} sälj/dag och ${fmtMoney(actualTbPerLoggedDay || 0)} TB/dag.`
            : 'Inga loggade dagar registrerades den här månaden.',
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    if (parsedMonthSales > 0 && actualMonthSales >= parsedMonthSales) {
      return {
        tone: 'mint' as const,
        badge: 'Mål nått',
        headline: `Du har redan nått månadsmålet (${fmt(actualMonthSales)} / ${fmt(parsedMonthSales)} sälj).`,
        advice:
          actualAvgPerLoggedDay != null
            ? `Fortsätt på ditt snitt (${f1(actualAvgPerLoggedDay)} sälj/dag) för att bygga ett nytt rekord.`
            : 'Stark månad! Sätt gärna ett nytt delmål för slutspurten.',
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    const diffVsExpected = monthPacePct - expectedPacePct;
    const req = needPerDay?.perDay ?? null;

    if (loggedDays === 0) {
      return {
        tone: 'ice' as const,
        badge: 'Redo att starta',
        headline: `${remainingWorkdays} arbetsdagar kvar i ${monthLabel(selectedMonth, 'short')}.`,
        advice:
          req != null
            ? `Sikta på ${f1(req)} sälj/dag för att nå ${fmt(parsedMonthSales)} sälj i månaden.`
            : 'Registrera din första dag så beräknas din smarta måltakt automatiskt.',
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    if (diffVsExpected >= 6) {
      return {
        tone: 'mint' as const,
        badge: 'Före mål',
        headline: `Du ligger +${diffVsExpected}% före förväntad takt i ${monthLabel(selectedMonth, 'short')}.`,
        advice: `Ditt snitt är ${f1(actualAvgPerLoggedDay || 0)} sälj/dag över ${loggedDays} loggade dagar. Behåll ${req != null ? `${f1(req)} sälj/dag` : 'takten'} under kvarvarande ${remainingWorkdays} arbetsdagar så går du förbi målet.`,
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    if (diffVsExpected >= -8) {
      return {
        tone: 'aqua' as const,
        badge: 'I fas med mål',
        headline: `Du följer målkurvan (${monthPacePct}% nått vs ${expectedPacePct}% av månaden).`,
        advice: `Snitt hittills: ${f1(actualAvgPerLoggedDay || 0)} sälj/dag (${loggedDays} dgr). Krav kvar: ${req != null ? `${f1(req)} sälj/dag` : '—'} de sista ${remainingWorkdays} arbetsdagarna.`,
        actualAvgPerLoggedDay,
        actualTbPerLoggedDay,
      };
    }

    const gapPerDay = req != null && actualAvgPerLoggedDay != null ? req - actualAvgPerLoggedDay : null;
    return {
      tone: 'gold' as const,
      badge: 'Behöver öka takten',
      headline: `Behöver ${req != null ? `${f1(req)} sälj/dag` : `${fmt(parsedMonthSales - actualMonthSales)} sälj`} för att nå målet.`,
      advice:
        gapPerDay != null && gapPerDay > 0
          ? `Ditt snitt är ${f1(actualAvgPerLoggedDay || 0)} sälj/dag på ${loggedDays} loggade dagar — öka med ${f1(gapPerDay)} sälj/dag över ${remainingWorkdays} kvarvarande arbetsdagar.`
          : `Fokusera på fler kundkontakter de ${remainingWorkdays} kvarvarande arbetsdagarna.`,
      actualAvgPerLoggedDay,
      actualTbPerLoggedDay,
    };
  }, [
    loggedDays,
    actualMonthSales,
    actualMonthTb,
    isFuture,
    isPast,
    parsedMonthSales,
    parsedMonthTb,
    workdays,
    selectedMonth,
    monthPacePct,
    expectedPacePct,
    needPerDay?.perDay,
    remainingWorkdays,
  ]);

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
            goal_note: monthNote.trim(),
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

      if (!isManager) {
        calls.push(
          fetch('/api/daily-focus', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              focus_date: today,
              sales_target: ds,
              tb_target: dt,
              focus_area: dayFocusArea.trim() || 'Dagens fokus',
              goal_text: dayGoalText.trim(),
            }),
          }),
        );
      }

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
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">ARBETE · MÅLSTYRNING</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Mina mål</h1>
          <p className="ll-subtitle">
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

          <Link href="/month" className="btn btn-sm btn-ghost">
            Öppna Månad <Icon name="arrow-right" size={13} />
          </Link>
        </div>
      </header>

      {/* Samlad panel: Månad, Vecka & Dag */}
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
                <label className="label" htmlFor="goal-month-sales">Säljmål ({monthLabel(selectedMonth, 'short')})</label>
                <input
                  id="goal-month-sales"
                  type="number"
                  min={0}
                  step={1}
                  className="input"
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
                  className="input"
                  value={monthTb}
                  onChange={(e) => setMonthTb(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="goal-month-note">Månadsfokus (valfritt)</label>
                <input
                  id="goal-month-note"
                  type="text"
                  maxLength={160}
                  className="input"
                  placeholder="T.ex. Hög svarsfrekvens på förmiddagar"
                  value={monthNote}
                  onChange={(e) => setMonthNote(e.target.value)}
                />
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
                <label className="label" htmlFor="goal-week-sales">Säljmål / vecka</label>
                <input
                  id="goal-week-sales"
                  type="number"
                  min={0}
                  step={1}
                  className="input"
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
                  className="input"
                  value={weekTb}
                  onChange={(e) => setWeekTb(e.target.value)}
                />
              </div>
              <div className="goals-hint-box">
                <span className="muted" style={{ fontSize: 12 }}>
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
                <label className="label" htmlFor="goal-day-sales">Säljmål / dag</label>
                <input
                  id="goal-day-sales"
                  type="number"
                  min={0}
                  step={1}
                  className="input"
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
                  className="input"
                  value={dayTb}
                  onChange={(e) => setDayTb(e.target.value)}
                />
              </div>
              {!isManager && (
                <div>
                  <label className="label" htmlFor="goal-day-focus">Fokusområde idag</label>
                  <input
                    id="goal-day-focus"
                    type="text"
                    maxLength={80}
                    className="input"
                    placeholder="T.ex. Avslutsfrekvens"
                    value={dayFocusArea}
                    onChange={(e) => setDayFocusArea(e.target.value)}
                  />
                  <div className="goals-chip-row">
                    {FOCUS_AREA_SUGGESTIONS.slice(0, 4).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`cc-preset-btn ${dayFocusArea === s ? 'on' : ''}`}
                        onClick={() => setDayFocusArea(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {!isManager && (
          <div style={{ marginTop: 14 }}>
            <label className="label" htmlFor="goal-day-text">Dagens målanteckning (valfritt)</label>
            <input
              id="goal-day-text"
              type="text"
              maxLength={140}
              className="input"
              placeholder="T.ex. Boka 25 beslutsmöten före 14:30"
              value={dayGoalText}
              onChange={(e) => setDayGoalText(e.target.value)}
            />
          </div>
        )}

        <div className="goals-form-foot">
          <span className="muted" style={{ fontSize: 12 }}>
            Månadsmålet sparas isolerat för {monthLabel(selectedMonth)} och påverkar inte tidigare månader.
          </span>
          <button type="submit" className="btn btn-primary" disabled={savingAll}>
            <Icon name="check" size={15} /> {savingAll ? 'Sparar…' : 'Spara Mina mål'}
          </button>
        </div>
      </form>

      {/* Smart måltakt — verklighetsbaserad rekommendation utan grafstapling */}
      <section className="card smart-pace-card" aria-label="Smart måltakt">
        <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <span className="ll-kicker ice">Smart måltakt · Verkliga data</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>{smartPace.headline}</h2>
          </div>
          <Badge tone={smartPace.tone}>{smartPace.badge}</Badge>
        </div>

        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--tx-2)', lineHeight: 1.55 }}>
          {smartPace.advice}
        </p>

        <div className="ll-strip" style={{ marginTop: 16 }}>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Faktiskt snitt</span>
            <span className="ll-strip-val">
              {smartPace.actualAvgPerLoggedDay != null ? `${f1(smartPace.actualAvgPerLoggedDay)}/dag` : '—'}
            </span>
            <span className="ll-strip-sub">
              {loggedDays} loggade {loggedDays === 1 ? 'dag' : 'dagar'} i {monthLabel(selectedMonth, 'short')}
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Krävs per arbetsdag</span>
            <span className="ll-strip-val" style={{ color: 'var(--aqua-2)' }}>
              {needPerDay?.done
                ? 'Klart!'
                : needPerDay?.perDay != null
                  ? `${f1(needPerDay.perDay)}/dag`
                  : '—'}
            </span>
            <span className="ll-strip-sub">
              {needTbPerDay != null ? `${fmtMoney(needTbPerDay)} TB/dag · ${remainingWorkdays} dgr kvar` : `${workdays} arbetsdagar`}
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Effektivitet</span>
            <span className="ll-strip-val">{salesPerHour != null ? `${f1(salesPerHour)}/h` : '—'}</span>
            <span className="ll-strip-sub">
              {loggedHours > 0 ? `${f1(loggedHours)} arbetade timmar` : 'Logga timmar för sälj/h'}
            </span>
          </div>
        </div>

        {/* Enkel översikt för Månad, Vecka & Idag */}
        <div className="goals-progress-list">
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
      </section>

      {/* Chef: gemensamt teammål för vald månad */}
      {isManager && (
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
