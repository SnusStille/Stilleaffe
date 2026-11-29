import type { Entry, Goals, TeamMember } from './types';
import { monthOf, todayISO, workdaysBetween, monthBounds, fmtMoney } from './calc';

export type MissionMetric = 'tb' | 'sales' | 'days' | 'streak';
export type MissionStatus = 'locked' | 'active' | 'completed';

export type MissionDef = {
  id?: number;
  slug: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target_value: number;
  start_date: string;
  end_date: string;
  scope: 'team' | 'individual';
  assigned_to?: string | null;
  reward: string;
  unlock_after_slug?: string | null;
};

export type MissionProgress = MissionDef & {
  current_value: number;
  pct: number;
  status: MissionStatus;
  remaining: number;
};

export type Achievement = {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  earnedBy?: string[];
  progressText: string;
};

export type DecemberConfig = {
  min_target_tb: number;
  main_target_tb: number;
  beast_target_tb: number;
  daily_focus: string;
};

export const DEFAULT_DECEMBER_CONFIG: DecemberConfig = {
  min_target_tb: 60000,
  main_target_tb: 80000,
  beast_target_tb: 100000,
  daily_focus: 'Fokus på högt snitt-TB och konsekvent dagsrytm.',
};

export const DEFAULT_MISSIONS: MissionDef[] = [
  {
    slug: 'road-to-100k',
    title: 'ROAD TO 100K',
    description: 'Gemensamt TB-mål för december 2026. Hela teamet drar åt samma håll.',
    metric: 'tb',
    target_value: 100000,
    start_date: '2026-12-01',
    end_date: '2026-12-31',
    scope: 'team',
    reward: 'Beast Mode Unlocked',
  },
  {
    slug: 'monday-takeover',
    title: 'MONDAY TAKEOVER',
    description: 'Sätt tonen för veckan: nå minst 4 500 kr TB på veckans första arbetsdag.',
    metric: 'tb',
    target_value: 4500,
    start_date: '2026-11-30',
    end_date: '2026-12-07',
    scope: 'team',
    reward: 'Momentum Boost',
  },
  {
    slug: 'perfect-week',
    title: 'PERFECT WEEK',
    description: 'Registrera samtliga 5 arbetsdagar i veckan med hög kvalitet.',
    metric: 'days',
    target_value: 5,
    start_date: '2026-11-30',
    end_date: '2026-12-06',
    scope: 'team',
    reward: 'Perfect Week Badge',
  },
  {
    slug: 'beast-mode',
    title: 'BEAST MODE',
    description: 'Låses upp när vi passerar 80 000 kr TB. Extra push mot 100K+.',
    metric: 'tb',
    target_value: 100000,
    start_date: '2026-12-01',
    end_date: '2026-12-31',
    scope: 'team',
    reward: 'December Legend',
    unlock_after_slug: 'road-to-100k',
  },
  {
    slug: 'record-breaker',
    title: 'RECORD BREAKER',
    description: 'Slå tidigare dagsrekord på 15+ affärer på en och samma dag.',
    metric: 'sales',
    target_value: 15,
    start_date: '2026-11-01',
    end_date: '2026-12-31',
    scope: 'team',
    reward: 'Record Wall Entry',
  },
];

export function computeStreak(entries: Entry[]): number {
  const dates = Array.from(new Set(entries.filter((e) => e.sales > 0).map((e) => e.entry_date))).sort();
  if (!dates.length) return 0;
  let streak = 1;
  let maxStreak = 1;
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1] + 'T00:00:00Z');
    const curr = new Date(dates[i] + 'T00:00:00Z');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    // Allow weekend gap (Fri -> Mon = 3 days)
    if (diffDays <= 3) {
      streak++;
      if (streak > maxStreak) maxStreak = streak;
    } else {
      streak = 1;
    }
  }
  return maxStreak;
}

export function evaluateMission(m: MissionDef, allEntries: Entry[], completedSlugs: Set<string>): MissionProgress {
  const scoped = m.assigned_to
    ? allEntries.filter((e) => e.seller_username === m.assigned_to)
    : allEntries;
  const inRange = scoped.filter((e) => e.entry_date >= m.start_date && e.entry_date <= m.end_date);

  let current = 0;
  if (m.metric === 'tb') {
    current = inRange.reduce((s, e) => s + (e.tb_sek || 0), 0);
  } else if (m.metric === 'sales') {
    if (m.slug === 'record-breaker') {
      current = inRange.reduce((max, e) => Math.max(max, e.sales || 0), 0);
    } else {
      current = inRange.reduce((s, e) => s + (e.sales || 0), 0);
    }
  } else if (m.metric === 'days') {
    current = new Set(inRange.filter((e) => e.sales > 0 || e.tb_sek > 0).map((e) => e.entry_date)).size;
  } else if (m.metric === 'streak') {
    current = computeStreak(inRange);
  }

  const pct = m.target_value > 0 ? Math.min(100, Math.round((current / m.target_value) * 100)) : 0;
  const isLocked = Boolean(m.unlock_after_slug && !completedSlugs.has(m.unlock_after_slug) && current < m.target_value);
  const status: MissionStatus = current >= m.target_value ? 'completed' : isLocked ? 'locked' : 'active';

  return {
    ...m,
    current_value: current,
    pct,
    status,
    remaining: Math.max(0, m.target_value - current),
  };
}

export function evaluateAllMissions(defs: MissionDef[], allEntries: Entry[]): MissionProgress[] {
  const completedSlugs = new Set<string>();
  // First pass to find completed
  for (const m of defs) {
    const res = evaluateMission(m, allEntries, completedSlugs);
    if (res.current_value >= m.target_value) {
      completedSlugs.add(m.slug);
    }
  }
  return defs.map((m) => evaluateMission(m, allEntries, completedSlugs));
}

export function computeAchievements(team: TeamMember[], allEntries: Entry[]): Achievement[] {
  const totalSales = allEntries.reduce((s, e) => s + e.sales, 0);
  const totalTb = allEntries.reduce((s, e) => s + e.tb_sek, 0);
  const bestDaySales = allEntries.reduce((max, e) => Math.max(max, e.sales), 0);
  const bestStreak = Math.max(0, ...team.map((t) => computeStreak(t.entries as Entry[])));
  const sellersWithTarget = team.filter((t) => {
    const g = t.goals.daily_sales || 7;
    return t.entries.some((e) => e.sales >= g);
  });

  return [
    {
      id: 'first-blood',
      title: 'First Blood',
      description: 'Första registrerade affären i systemet.',
      earned: totalSales >= 1,
      progressText: totalSales >= 1 ? 'Upplåst' : '0 / 1 affär',
    },
    {
      id: 'hot-streak',
      title: 'Hot Streak',
      description: 'Minst 5 arbetsdagar i följd med registrerad försäljning.',
      earned: bestStreak >= 5,
      progressText: `${Math.min(bestStreak, 5)} / 5 dagar`,
    },
    {
      id: 'record-breaker',
      title: 'Record Breaker',
      description: 'Minst 12 affärer på en och samma dag.',
      earned: bestDaySales >= 12,
      progressText: `Bästa dag: ${bestDaySales} sälj`,
    },
    {
      id: 'target-locked',
      title: 'Target Locked',
      description: 'Uppnått individuellt dagsmål.',
      earned: sellersWithTarget.length > 0,
      earnedBy: sellersWithTarget.map((s) => s.display_name),
      progressText: sellersWithTarget.length > 0 ? `Uppnått av ${sellersWithTarget.map((s) => s.display_name).join(', ')}` : 'Ej uppnått ännu',
    },
    {
      id: 'beast-mode',
      title: 'Beast Mode',
      description: 'Passerat 100 000 kr TB totalt.',
      earned: totalTb >= 100000,
      progressText: `${fmtMoney(Math.min(totalTb, 100000))} / 100 000 kr`,
    },
  ];
}

export function smartGoalEngine(entries: Entry[], targetTb: number, today = todayISO()) {
  const ym = monthOf(today);
  const { start, end } = monthBounds(ym);
  const monthEntries = entries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const currentTb = monthEntries.reduce((s, e) => s + e.tb_sek, 0);
  const remainingTb = Math.max(0, targetTb - currentTb);
  const remainingDays = Math.max(0, workdaysBetween(today, end) - (entries.some((e) => e.entry_date === today) ? 1 : 0));
  const elapsedDays = Math.max(1, workdaysBetween(start, today));
  const avgDailyTb = currentTb / elapsedDays;
  const requiredDailyTb = remainingDays > 0 ? remainingTb / remainingDays : remainingTb;
  const projectedTb = Math.round(avgDailyTb * workdaysBetween(start, end));
  const momentum: 'accelerating' | 'on-track' | 'behind' =
    projectedTb >= targetTb * 1.05 ? 'accelerating' : projectedTb >= targetTb * 0.9 ? 'on-track' : 'behind';

  return {
    currentTb,
    targetTb,
    remainingTb,
    remainingDays,
    avgDailyTb: Math.round(avgDailyTb),
    requiredDailyTb: Math.round(requiredDailyTb),
    projectedTb,
    momentum,
    pct: targetTb > 0 ? Math.min(100, Math.round((currentTb / targetTb) * 100)) : 0,
  };
}
