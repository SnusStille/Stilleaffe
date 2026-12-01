import {
  addDays,
  isWorkday,
  monthBounds,
  monthOf,
  todayISO,
  weekMonday,
} from './calc';
import type { Entry, TeamGoalDayStatus, TeamGoalStatus, TeamGoalWeekStatus } from './types';

/**
 * Teamets gemensamma månadsmål (avtal). Gäller när ingen explicit
 * `monthly_goals`-rad med scope 'team' finns för månaden — en chef kan alltid
 * justera målet via Team → Teammål, och den explicita raden vinner då.
 */
export const TEAM_MONTH_SALES_TARGET = 100;

/**
 * Fördelar ett helt månadsmål på faktiska arbetsdagar (mån–fre, svenska
 * helgdagar undantagna) så att dagsmålen summerar EXAKT till målet.
 * Kumulativ avrundning sprider udda avtal jämnt över månaden:
 *   dag[i] = round(total * (i+1) / n) - round(total * i / n)
 */
export function distributeTeamGoal(
  totalTarget: number,
  workdays: string[],
): { date: string; target: number }[] {
  const n = workdays.length;
  const total = Math.max(0, Math.round(totalTarget));
  if (n === 0) return [];
  return workdays.map((date, i) => {
    const cum = Math.round((total * (i + 1)) / n);
    const prev = Math.round((total * i) / n);
    return { date, target: cum - prev };
  });
}

export function listTeamWorkdays(monthKey: string): string[] {
  const { start, end } = monthBounds(monthKey);
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (isWorkday(d)) out.push(d);
  }
  return out;
}

/**
 * Bygger teamets kompletta målstatus för en månad utifrån verkliga
 * registreringar. Samma funktion används av Dashboard, Team, Chatt och
 * API:t — en enda datakälla, aldrig hårdkodade dagsmål.
 */
export function buildTeamGoalStatus(params: {
  monthKey?: string;
  target?: number;
  entries: Pick<Entry, 'entry_date' | 'sales'>[];
  today?: string;
}): TeamGoalStatus {
  const today = params.today || todayISO();
  const monthKey = params.monthKey || monthOf(today);
  const target = Math.max(0, Math.round(params.target ?? TEAM_MONTH_SALES_TARGET));
  const { start, end } = monthBounds(monthKey);

  const workdays = listTeamWorkdays(monthKey);
  const totalWorkdays = workdays.length;
  const plan = distributeTeamGoal(target, workdays);

  const salesByDate = new Map<string, number>();
  for (const e of params.entries) {
    if (e.entry_date < start || e.entry_date > end) continue;
    salesByDate.set(e.entry_date, (salesByDate.get(e.entry_date) || 0) + Number(e.sales || 0));
  }

  const capDate = today < start ? start : today > end ? end : today;
  let runningActual = 0;
  const days: TeamGoalDayStatus[] = plan.map((p) => {
    const actual = salesByDate.get(p.date) || 0;
    return { date: p.date, target: p.target, actual: p.date <= capDate ? actual : 0 };
  });
  const actualSales = params.entries
    .filter((e) => e.entry_date >= start && e.entry_date <= capDate)
    .reduce((s, e) => s + Number(e.sales || 0), 0);

  const elapsedWorkdays = workdays.filter((d) => d <= capDate).length;
  const remainingWorkdays = workdays.filter((d) => d > capDate).length;

  const todayIsWorkday = today >= start && today <= end && isWorkday(today);
  const todayPlan = plan.find((p) => p.date === today);
  const todayTarget = todayIsWorkday ? todayPlan?.target ?? 0 : 0;
  const todaySales = today >= start && today <= end ? salesByDate.get(today) || 0 : 0;

  // Veckomål: summan av dagsmålen i den ISO-vecka (mån–sön) som innehåller idag
  const monday = weekMonday(today);
  const sunday = addDays(monday, 6);
  const weekDays = days.filter((d) => d.date >= monday && d.date <= sunday);
  const weekTarget = weekDays.reduce((s, d) => s + d.target, 0);
  const weekSales = params.entries
    .filter((e) => e.entry_date >= monday && e.entry_date <= sunday && e.entry_date >= start && e.entry_date <= end)
    .reduce((s, e) => s + Number(e.sales || 0), 0);

  // Idealackumulerat vid utgången av idag (eller månadens slutdatum om månaden passerat)
  const expectedByToday =
    totalWorkdays > 0 ? Math.round(((target * elapsedWorkdays) / totalWorkdays) * 10) / 10 : 0;
  const deltaDeals = Math.round((actualSales - expectedByToday) * 10) / 10;

  const remaining = Math.max(0, target - actualSales);
  const daysLeftIncludingToday = remainingWorkdays + (todayIsWorkday ? 1 : 0);
  const requiredPerDay =
    remaining <= 0
      ? 0
      : daysLeftIncludingToday > 0
        ? Math.round((remaining / daysLeftIncludingToday) * 10) / 10
        : remaining;

  let pace: TeamGoalStatus['pace'] = 'ontrack';
  if (target > 0 && actualSales >= target) pace = 'ahead';
  else if (deltaDeals >= 1.5) pace = 'ahead';
  else if (deltaDeals <= -1.5) pace = 'behind';

  // Veckouppdelning för hela månaden (används för veckomål & visualisering)
  const weekMap = new Map<string, TeamGoalWeekStatus>();
  for (const d of days) {
    const wStart = weekMonday(d.date);
    const existing = weekMap.get(wStart) || {
      weekStart: wStart,
      weekEnd: addDays(wStart, 6),
      target: 0,
      actual: 0,
      days: [],
    };
    existing.target += d.target;
    existing.actual += d.actual;
    existing.days.push(d);
    weekMap.set(wStart, existing);
  }
  const weeks = Array.from(weekMap.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));

  // Garanti: dagsmålen summerar alltid exakt till månadsmålet (aldrig 99/101)
  const daySumMatches = days.reduce((s, d) => s + d.target, 0) === target;

  return {
    monthKey,
    target,
    actualSales,
    remaining,
    percent: target > 0 ? Math.min(999, Math.round((actualSales / target) * 100)) : 0,
    totalWorkdays,
    elapsedWorkdays,
    remainingWorkdays,
    todayTarget,
    todaySales,
    todayIsWorkday,
    weekTarget,
    weekSales,
    weekStart: monday,
    weekEnd: sunday,
    expectedByToday,
    deltaDeals,
    pace,
    requiredPerDay,
    goalReached: target > 0 && actualSales >= target,
    daySumMatches,
    days,
    weeks,
  };
}
