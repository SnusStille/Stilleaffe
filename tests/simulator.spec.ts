import { describe, expect, it } from 'vitest';
import { requiredDailyRate, simulateMonth } from '@/lib/simulator';

describe('simulator math', () => {
  it('simulates monthly sales and TB from daily call volume and conversion', () => {
    const out = simulateMonth({
      callsPerDay: 50,
      contactRatePct: 40, // 20 contacts/day
      conversionPct: 35, // 7 sales/day
      avgTbPerSale: 450,
      workdays: 20,
      salesTarget: 140,
      tbTarget: 60000,
    });
    expect(out.contactsPerDay).toBe(20);
    expect(out.salesPerDay).toBe(7);
    expect(out.monthlySales).toBe(140);
    expect(out.monthlyTb).toBe(63000);
    expect(out.salesGoalPct).toBe(100);
    expect(out.tbGoalPct).toBe(105);
    expect(out.salesDelta).toBe(0);
  });

  it('calculates remaining required daily sales rate honestly', () => {
    expect(requiredDailyRate({ current: 100, target: 140, remainingWorkdays: 5 })).toEqual({
      done: false,
      remaining: 40,
      perDay: 8,
    });
    expect(requiredDailyRate({ current: 150, target: 140, remainingWorkdays: 5 })).toEqual({
      done: true,
      remaining: 0,
      perDay: 0,
    });
    expect(requiredDailyRate({ current: 100, target: 140, remainingWorkdays: 0 })).toEqual({
      done: false,
      remaining: 40,
      perDay: null,
    });
  });
});
