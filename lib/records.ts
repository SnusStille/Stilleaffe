import { addDays, isWorkday, monthOf } from './calc';
import type { Entry } from './types';

export type TeamRecords = {
  bestDay: {
    entry_date: string;
    sales: number;
    tb_sek: number;
    seller_username: string;
    display_name: string;
  } | null;
  bestMonth: {
    month_key: string;
    sales: number;
    tb_sek: number;
  } | null;
  longestStreak: number;
  lifetime: {
    sales: number;
    tb: number;
    days: number;
  };
};

export function computeTeamRecords(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'seller_username'>[],
  nameByUser: Record<string, string>,
): TeamRecords {
  if (!entries.length) {
    return {
      bestDay: null,
      bestMonth: null,
      longestStreak: 0,
      lifetime: { sales: 0, tb: 0, days: 0 },
    };
  }

  let bestDay: TeamRecords['bestDay'] = null;
  const byMonth = new Map<string, { sales: number; tb_sek: number }>();
  const activeDates = new Set<string>();
  let totalSales = 0;
  let totalTb = 0;

  for (const e of entries) {
    const s = Number(e.sales || 0);
    const tb = Number(e.tb_sek || 0);
    totalSales += s;
    totalTb += tb;

    if (s > 0) activeDates.add(e.entry_date);

    if (
      !bestDay ||
      s > bestDay.sales ||
      (s === bestDay.sales && tb > bestDay.tb_sek)
    ) {
      bestDay = {
        entry_date: e.entry_date,
        sales: s,
        tb_sek: tb,
        seller_username: e.seller_username,
        display_name: nameByUser[e.seller_username] || e.seller_username,
      };
    }

    const mk = monthOf(e.entry_date);
    const mAgg = byMonth.get(mk);
    if (mAgg) {
      mAgg.sales += s;
      mAgg.tb_sek += tb;
    } else {
      byMonth.set(mk, { sales: s, tb_sek: tb });
    }
  }

  let bestMonth: TeamRecords['bestMonth'] = null;
  for (const [month_key, agg] of byMonth.entries()) {
    if (!bestMonth || agg.sales > bestMonth.sales || (agg.sales === bestMonth.sales && agg.tb_sek > bestMonth.tb_sek)) {
      bestMonth = { month_key, sales: agg.sales, tb_sek: agg.tb_sek };
    }
  }

  // Longest team workday streak with sales > 0
  const sortedDates = [...activeDates].sort();
  let longestStreak = 0;
  if (sortedDates.length > 0) {
    let run = 0;
    const start = sortedDates[0];
    const end = sortedDates[sortedDates.length - 1];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (activeDates.has(d)) {
        run += 1;
        if (run > longestStreak) longestStreak = run;
      } else if (isWorkday(d)) {
        run = 0;
      }
    }
  }

  return {
    bestDay,
    bestMonth,
    longestStreak,
    lifetime: {
      sales: totalSales,
      tb: totalTb,
      days: activeDates.size,
    },
  };
}
