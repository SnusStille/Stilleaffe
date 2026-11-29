import { describe, expect, it } from 'vitest';
import { buildBenchmarks, evaluateAchievements } from '@/lib/achievements';

describe('achievements & 30-day benchmarks', () => {
  it('evaluates streaks, goal hits, high-roller and 100-club badges', () => {
    const res = evaluateAchievements(
      [
        { entry_date: '2026-11-25', sales: 8, tb_sek: 3200 },  // Wed >= 7
        { entry_date: '2026-11-26', sales: 11, tb_sek: 5000 }, // Thu >= 7 & >= 1.5*7 (11) & >= 10
        { entry_date: '2026-11-27', sales: 7, tb_sek: 3000 },  // Fri >= 7 (3 hits, 3 streak)
      ],
      { daily_sales: 7 },
      '2026-11-27',
    );

    expect(res.currentStreak).toBe(3);
    expect(res.bestStreak).toBe(3);
    expect(res.monthGoalHits).toBe(3);
    expect(res.badges.find((b) => b.id === 'first_10')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'streak_3')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'hattrick')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'sniper')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'record_day')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'streak_5')?.unlocked).toBe(false);
    expect(res.badges.find((b) => b.id === 'century')?.unlocked).toBe(false);
  });

  it('computes honest 30-day rolling benchmarks vs prior 30 days', () => {
    const b = buildBenchmarks(
      [
        // Previous 30d window (2026-10-01 .. 2026-10-30 relative to 2026-11-29)
        { entry_date: '2026-10-15', sales: 5, tb_sek: 2000, hours: 5, calls: 40, contacts: 10 },
        // Recent 30d window (2026-10-31 .. 2026-11-29)
        { entry_date: '2026-11-15', sales: 10, tb_sek: 6000, hours: 5, calls: 50, contacts: 20 },
      ],
      '2026-11-29',
    );

    expect(b.recentDays).toBe(1);
    expect(b.prevDays).toBe(1);
    expect(b.salesPerDay).toBe(10);
    expect(b.salesPerDayDeltaPct).toBe(100);
    expect(b.avgTbPerSale).toBe(600);
    expect(b.avgTbDeltaPct).toBe(50);
    expect(b.salesPerHour).toBe(2);
    expect(b.salesPerHourDeltaPct).toBe(100);
    expect(b.answerRatePct).toBe(40);
    expect(b.answerRateDeltaPts).toBe(15);
  });

  it('returns null deltas when previous window has no data', () => {
    const b = buildBenchmarks(
      [{ entry_date: '2026-11-20', sales: 6, tb_sek: 2400, hours: null, calls: null, contacts: null }],
      '2026-11-29',
    );
    expect(b.salesPerDay).toBe(6);
    expect(b.salesPerDayDeltaPct).toBeNull();
    expect(b.salesPerHour).toBeNull();
    expect(b.answerRatePct).toBeNull();
  });
});
