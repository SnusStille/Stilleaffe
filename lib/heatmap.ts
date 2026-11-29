import { addDays, isWorkday, parseISO } from './calc';
import type { Entry } from './types';

export type HeatmapCell = {
  iso: string;
  weekday: number; // 0 = Mon .. 6 = Sun
  sales: number;
  tb: number;
  hours: number;
  calls: number;
  hasEntry: boolean;
  isToday: boolean;
  isFuture: boolean;
  isWorkday: boolean;
  /** 0 = no entry/zero, 1 = below half goal, 2 = logged (< goal), 3 = daily goal met, 4 = >= 1.5x daily goal */
  level: 0 | 1 | 2 | 3 | 4;
};

export type ActivityMatrix = {
  weeks: HeatmapCell[][];
  activeDays: number;
  goalDays: number;
  currentStreak: number;
  bestStreak: number;
  bestDay: { iso: string; sales: number; tb: number } | null;
};

export type WeekdayStat = {
  weekday: number; // 0 = Mon .. 4 = Fri
  label: string;
  short: string;
  days: number;
  totalSales: number;
  totalTb: number;
  avgSales: number;
  avgTb: number;
  isBest: boolean;
};

const WEEKDAY_NAMES: { label: string; short: string }[] = [
  { label: 'Måndag', short: 'Mån' },
  { label: 'Tisdag', short: 'Tis' },
  { label: 'Onsdag', short: 'Ons' },
  { label: 'Torsdag', short: 'Tor' },
  { label: 'Fredag', short: 'Fre' },
];

/** Monday-indexed weekday: 0 = Mon .. 6 = Sun */
function mondayIndex(iso: string): number {
  const wd = parseISO(iso).getUTCDay(); // 0=Sun..6=Sat
  return (wd + 6) % 7;
}

export function buildActivityMatrix(params: {
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'hours' | 'calls'>[];
  today: string;
  dailyGoalSales: number;
  weeksCount?: number;
}): ActivityMatrix {
  const { entries, today, dailyGoalSales, weeksCount = 20 } = params;
  const safeGoal = Math.max(1, dailyGoalSales);

  const byDate = new Map<string, { sales: number; tb: number; hours: number; calls: number; count: number }>();
  for (const e of entries) {
    const prev = byDate.get(e.entry_date);
    if (prev) {
      prev.sales += Number(e.sales || 0);
      prev.tb += Number(e.tb_sek || 0);
      prev.hours += Number(e.hours || 0);
      prev.calls += Number(e.calls || 0);
      prev.count += 1;
    } else {
      byDate.set(e.entry_date, {
        sales: Number(e.sales || 0),
        tb: Number(e.tb_sek || 0),
        hours: Number(e.hours || 0),
        calls: Number(e.calls || 0),
        count: 1,
      });
    }
  }

  // Align grid so final column ends on the Sunday of today's week
  const todayWd = mondayIndex(today);
  const weekEndSunday = addDays(today, 6 - todayWd);
  const totalDays = weeksCount * 7;
  const gridStart = addDays(weekEndSunday, -(totalDays - 1));

  const weeks: HeatmapCell[][] = [];
  let activeDays = 0;
  let goalDays = 0;
  let bestDay: { iso: string; sales: number; tb: number } | null = null;

  for (let w = 0; w < weeksCount; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const iso = addDays(gridStart, w * 7 + d);
      const isFuture = iso > today;
      const isToday = iso === today;
      const agg = byDate.get(iso);
      const sales = agg ? agg.sales : 0;
      const tb = agg ? agg.tb : 0;
      const hours = agg ? agg.hours : 0;
      const calls = agg ? agg.calls : 0;
      const hasEntry = !!agg;

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (hasEntry && sales > 0) {
        activeDays += 1;
        if (sales >= safeGoal * 1.45) {
          level = 4;
          goalDays += 1;
        } else if (sales >= safeGoal) {
          level = 3;
          goalDays += 1;
        } else if (sales >= safeGoal * 0.5) {
          level = 2;
        } else {
          level = 1;
        }
        if (!bestDay || sales > bestDay.sales || (sales === bestDay.sales && tb > bestDay.tb)) {
          bestDay = { iso, sales, tb };
        }
      }

      col.push({
        iso,
        weekday: d,
        sales,
        tb,
        hours,
        calls,
        hasEntry,
        isToday,
        isFuture,
        isWorkday: isWorkday(iso),
        level,
      });
    }
    weeks.push(col);
  }

  // Workday streaks ending up to today (if today isn't logged yet, allow yesterday to keep streak alive)
  let bestStreak = 0;
  let running = 0;
  for (let iso = gridStart; iso <= today; iso = addDays(iso, 1)) {
    const agg = byDate.get(iso);
    if (!isWorkday(iso) && (!agg || agg.sales <= 0)) continue;
    if (agg && agg.sales > 0) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (isWorkday(iso)) {
      if (iso !== today) running = 0;
    }
  }
  const currentStreak = running;

  return { weeks, activeDays, goalDays, currentStreak, bestStreak, bestDay };
}

export function buildWeekdayDna(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek'>[],
): WeekdayStat[] {
  const buckets = WEEKDAY_NAMES.map((meta, idx) => ({
    weekday: idx,
    label: meta.label,
    short: meta.short,
    days: 0,
    totalSales: 0,
    totalTb: 0,
    avgSales: 0,
    avgTb: 0,
    isBest: false,
  }));

  for (const e of entries) {
    const idx = mondayIndex(e.entry_date);
    if (idx < 0 || idx > 4) continue;
    buckets[idx].days += 1;
    buckets[idx].totalSales += Number(e.sales || 0);
    buckets[idx].totalTb += Number(e.tb_sek || 0);
  }

  let topAvg = 0;
  let topIdx = -1;
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (b.days > 0) {
      b.avgSales = Math.round((b.totalSales / b.days) * 10) / 10;
      b.avgTb = Math.round(b.totalTb / b.days);
      if (b.avgSales > topAvg) {
        topAvg = b.avgSales;
        topIdx = i;
      }
    }
  }
  if (topIdx >= 0) buckets[topIdx].isBest = true;
  return buckets;
}

export function projectMonthOutcome(params: {
  currentSales: number;
  currentTb: number;
  elapsedWorkdays: number;
  totalWorkdays: number;
}): { projectedSales: number; projectedTb: number } | null {
  const { currentSales, currentTb, elapsedWorkdays, totalWorkdays } = params;
  if (elapsedWorkdays <= 0 || totalWorkdays <= 0) return null;
  const factor = totalWorkdays / elapsedWorkdays;
  return {
    projectedSales: Math.round(currentSales * factor),
    projectedTb: Math.round(currentTb * factor),
  };
}
