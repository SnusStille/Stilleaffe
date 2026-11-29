import {
  addDays,
  isWorkday,
  monthOf,
  pct,
  previousWorkday,
  todayISO,
} from './calc';
import type { Entry, Goals } from './types';

export type AchievementId =
  | 'first_10'
  | 'century'
  | 'streak_3'
  | 'streak_5'
  | 'hattrick'
  | 'sniper'
  | 'record_day';

export type Achievement = {
  id: AchievementId;
  title: string;
  desc: string;
  emoji: string;
  tone: 'mint' | 'ice' | 'gold' | 'violet';
  unlocked: boolean;
  progressText: string;
};

export type AchievementSummary = {
  currentStreak: number;
  bestStreak: number;
  monthGoalHits: number;
  unlockedCount: number;
  badges: Achievement[];
};

export function evaluateAchievements(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek'>[],
  goals: Pick<Goals, 'daily_sales'>,
  today = todayISO(),
): AchievementSummary {
  const dailyGoal = Math.max(1, Number(goals.daily_sales || 7));
  const curMonth = monthOf(today);

  const byDate = new Map<string, { sales: number; tb: number }>();
  let totalSales = 0;
  let maxDaySales = 0;
  let monthGoalHits = 0;

  for (const e of entries) {
    const s = Number(e.sales || 0);
    const tb = Number(e.tb_sek || 0);
    totalSales += s;
    const prev = byDate.get(e.entry_date);
    if (prev) {
      prev.sales += s;
      prev.tb += tb;
    } else {
      byDate.set(e.entry_date, { sales: s, tb });
    }
  }

  for (const [date, agg] of byDate.entries()) {
    if (agg.sales > maxDaySales) maxDaySales = agg.sales;
    if (monthOf(date) === curMonth && agg.sales >= dailyGoal) {
      monthGoalHits += 1;
    }
  }

  // Active workday streak (sales > 0)
  const activeDates = new Set(
    [...byDate.entries()].filter(([, v]) => v.sales > 0).map(([d]) => d),
  );

  let currentStreak = 0;
  let cursor = activeDates.has(today) ? today : previousWorkday(today);
  while (activeDates.has(cursor) && currentStreak < 400) {
    currentStreak += 1;
    cursor = previousWorkday(cursor);
  }

  let bestStreak = 0;
  const sortedActive = [...activeDates].sort();
  if (sortedActive.length > 0) {
    let run = 0;
    const start = sortedActive[0];
    const end = sortedActive[sortedActive.length - 1];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (activeDates.has(d)) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else if (isWorkday(d)) {
        run = 0;
      }
    }
  }

  const sniperTarget = Math.ceil(dailyGoal * 1.5);
  const badges: Achievement[] = [
    {
      id: 'first_10',
      title: '10+ Affärer',
      desc: 'Minst 10 totala försäljningar loggade.',
      emoji: '⚡',
      tone: 'ice',
      unlocked: totalSales >= 10,
      progressText: `${Math.min(totalSales, 10)} / 10`,
    },
    {
      id: 'streak_3',
      title: 'Het Svit (3 dgr)',
      desc: '3 arbetsdagar i följd med minst 1 sälj.',
      emoji: '🔥',
      tone: 'gold',
      unlocked: bestStreak >= 3,
      progressText: `${Math.min(bestStreak, 3)} / 3 dgr`,
    },
    {
      id: 'streak_5',
      title: 'Obesegrad Vecka',
      desc: '5 arbetsdagar i följd med försäljning.',
      emoji: '🛡️',
      tone: 'mint',
      unlocked: bestStreak >= 5,
      progressText: `${Math.min(bestStreak, 5)} / 5 dgr`,
    },
    {
      id: 'hattrick',
      title: 'Målspräckare',
      desc: `Nått dagsmålet (${dailyGoal} st) minst 3 gånger i månaden.`,
      emoji: '🎯',
      tone: 'mint',
      unlocked: monthGoalHits >= 3,
      progressText: `${Math.min(monthGoalHits, 3)} / 3 ggr`,
    },
    {
      id: 'sniper',
      title: 'High-Roller',
      desc: `Minst ${sniperTarget} sälj på en och samma dag (1,5× dagsmål).`,
      emoji: '💎',
      tone: 'violet',
      unlocked: maxDaySales >= sniperTarget,
      progressText: `${Math.min(maxDaySales, sniperTarget)} / ${sniperTarget}`,
    },
    {
      id: 'record_day',
      title: '10-Klubben (Dag)',
      desc: 'Tvåsiffrigt antal affärer (10+) på en enda dag.',
      emoji: '👑',
      tone: 'gold',
      unlocked: maxDaySales >= 10,
      progressText: `${Math.min(maxDaySales, 10)} / 10`,
    },
    {
      id: 'century',
      title: '100-Klubben',
      desc: 'Minst 100 affärer levererade totalt.',
      emoji: '🏆',
      tone: 'gold',
      unlocked: totalSales >= 100,
      progressText: `${Math.min(totalSales, 100)} / 100`,
    },
  ];

  return {
    currentStreak,
    bestStreak,
    monthGoalHits,
    unlockedCount: badges.filter((b) => b.unlocked).length,
    badges,
  };
}

export type WindowBenchmarks = {
  recentDays: number;
  prevDays: number;
  salesPerDay: number | null;
  salesPerDayDeltaPct: number | null;
  avgTbPerSale: number | null;
  avgTbDeltaPct: number | null;
  salesPerHour: number | null;
  salesPerHourDeltaPct: number | null;
  answerRatePct: number | null;
  answerRateDeltaPts: number | null;
};

function deltaPct(curr: number | null, prev: number | null): number | null {
  if (curr == null || prev == null || prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

/**
 * Compares the last 30 calendar days against the preceding 30 calendar days.
 * Never fabricates zeros: windows with missing fields return null cleanly.
 */
export function buildBenchmarks(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'hours' | 'calls' | 'contacts'>[],
  today = todayISO(),
): WindowBenchmarks {
  const recentStart = addDays(today, -29);
  const prevStart = addDays(today, -59);
  const prevEnd = addDays(today, -30);

  const summarize = (rows: typeof entries) => {
    if (!rows.length) {
      return {
        days: 0,
        salesPerDay: null as number | null,
        avgTbPerSale: null as number | null,
        salesPerHour: null as number | null,
        answerRatePct: null as number | null,
      };
    }
    const sales = rows.reduce((s, r) => s + Number(r.sales || 0), 0);
    const tb = rows.reduce((s, r) => s + Number(r.tb_sek || 0), 0);
    const hours = rows.reduce((s, r) => s + Number(r.hours || 0), 0);
    const calls = rows.reduce((s, r) => s + Number(r.calls || 0), 0);
    const contacts = rows.reduce((s, r) => s + Number(r.contacts || 0), 0);
    const hasActivity = rows.some((r) => r.calls != null && r.contacts != null);

    return {
      days: rows.length,
      salesPerDay: sales / rows.length,
      avgTbPerSale: sales > 0 ? tb / sales : null,
      salesPerHour: hours > 0 ? sales / hours : null,
      answerRatePct: hasActivity && calls > 0 ? pct(contacts, calls) : null,
    };
  };

  const recent = summarize(entries.filter((e) => e.entry_date >= recentStart && e.entry_date <= today));
  const prev = summarize(entries.filter((e) => e.entry_date >= prevStart && e.entry_date <= prevEnd));

  return {
    recentDays: recent.days,
    prevDays: prev.days,
    salesPerDay: recent.salesPerDay,
    salesPerDayDeltaPct: deltaPct(recent.salesPerDay, prev.salesPerDay),
    avgTbPerSale: recent.avgTbPerSale,
    avgTbDeltaPct: deltaPct(recent.avgTbPerSale, prev.avgTbPerSale),
    salesPerHour: recent.salesPerHour,
    salesPerHourDeltaPct: deltaPct(recent.salesPerHour, prev.salesPerHour),
    answerRatePct: recent.answerRatePct,
    answerRateDeltaPts:
      recent.answerRatePct != null && prev.answerRatePct != null
        ? Math.round(recent.answerRatePct - prev.answerRatePct)
        : null,
  };
}
