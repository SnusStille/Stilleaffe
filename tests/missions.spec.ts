import { describe, expect, it } from 'vitest';
import {
  computeAchievements,
  computeStreak,
  DEFAULT_MISSIONS,
  evaluateAllMissions,
  smartGoalEngine,
} from '@/lib/missions';
import type { Entry, TeamMember } from '@/lib/types';

const entry = (date: string, sales: number, tb_sek: number, seller = 'stille'): Entry => ({
  id: Math.floor(Math.random() * 10000),
  seller_username: seller,
  entry_date: date,
  sales,
  tb_sek,
  hours: 7,
  note: null,
  rating: null,
  mood: null,
  tags: [],
  brandkollen_sales: null,
  konsumentkollen_sales: null,
  brandkollen_tb: null,
  konsumentkollen_tb: null,
});

describe('StilleAffe 2.0 Missions & Smart Goal Engine', () => {
  it('computes work-week streaks accurately across weekends', () => {
    const entries = [
      entry('2026-12-03', 5, 2500),
      entry('2026-12-04', 6, 3000),
      entry('2026-12-07', 7, 3500), // Monday after weekend
      entry('2026-12-08', 8, 4000),
    ];
    expect(computeStreak(entries)).toBe(4);
  });

  it('evaluates missions and unlocks Beast Mode when Road to 100K is completed', () => {
    const entries = [entry('2026-12-02', 20, 105000)];
    const progress = evaluateAllMissions(DEFAULT_MISSIONS, entries);
    const road = progress.find((m) => m.slug === 'road-to-100k')!;
    const beast = progress.find((m) => m.slug === 'beast-mode')!;
    expect(road.status).toBe('completed');
    expect(beast.status).toBe('completed');
  });

  it('keeps Beast Mode locked when Road to 100K is not yet completed', () => {
    const entries = [entry('2026-12-02', 5, 10000)];
    const progress = evaluateAllMissions(DEFAULT_MISSIONS, entries);
    const beast = progress.find((m) => m.slug === 'beast-mode')!;
    expect(beast.status).toBe('locked');
  });

  it('computes verifiable achievements from real entries', () => {
    const entries = [entry('2026-12-02', 12, 6000)];
    const team: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: { daily_sales: 7, daily_tb: 3000, weekly_sales: 35, weekly_tb: 15000, monthly_sales: 140, monthly_tb: 60000 },
        entries,
      },
    ];
    const achievements = computeAchievements(team, entries);
    expect(achievements.find((a) => a.id === 'first-blood')?.earned).toBe(true);
    expect(achievements.find((a) => a.id === 'record-breaker')?.earned).toBe(true);
    expect(achievements.find((a) => a.id === 'target-locked')?.earned).toBe(true);
    expect(achievements.find((a) => a.id === 'beast-mode')?.earned).toBe(false);
  });

  it('calculates Smart Goal Engine pace and remaining daily TB', () => {
    const entries = [entry('2026-12-01', 10, 20000), entry('2026-12-02', 10, 20000)];
    const engine = smartGoalEngine(entries, 100000, '2026-12-02');
    expect(engine.currentTb).toBe(40000);
    expect(engine.remainingTb).toBe(60000);
    expect(engine.pct).toBe(40);
    expect(engine.requiredDailyTb).toBeGreaterThan(0);
  });
});
