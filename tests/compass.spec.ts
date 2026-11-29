import { describe, expect, it } from 'vitest';
import { buildShiftCompass, buildWeeklySprint } from '@/lib/compass';
import type { Entry } from '@/lib/types';

function mkEntry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 450,
    hours: 8,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    calls: null,
    contacts: null,
    avg_call_minutes: null,
    ...extra,
  };
}

describe('buildWeeklySprint', () => {
  it('tracks Monday-Friday statuses honestly without counting missing days as zero', () => {
    // 2026-11-18 is Wednesday in week 47 (Mon 2026-11-16 .. Fri 2026-11-20)
    const entries = [
      mkEntry('2026-11-16', 8), // hit (dailyTarget = 7)
      // 2026-11-17 missing -> 'miss'
      mkEntry('2026-11-18', 4), // partial (today, logged)
    ];
    const sprint = buildWeeklySprint(entries, 35, '2026-11-18');
    expect(sprint.weekSales).toBe(12);
    expect(sprint.target).toBe(35);
    expect(sprint.hitDays).toBe(1);
    expect(sprint.days.map((d) => d.status)).toEqual(['hit', 'miss', 'partial', 'future', 'future']);
    expect(sprint.days[1].sales).toBeNull();
    expect(sprint.remainingWorkdays).toBe(2); // Thu + Fri
    expect(sprint.neededPerDay).toBe(11.5); // (35 - 12) / 2
  });

  it('marks unlogged today as today and achieved target as 0 neededPerDay', () => {
    const entries = [
      mkEntry('2026-11-16', 18),
      mkEntry('2026-11-17', 18),
    ];
    const sprint = buildWeeklySprint(entries, 35, '2026-11-18');
    expect(sprint.days[2].status).toBe('today');
    expect(sprint.neededPerDay).toBe(0);
    expect(sprint.pct).toBe(103);
  });
});

describe('buildShiftCompass', () => {
  it('computes call budget and product TB leverage when telemetry exists', () => {
    const entries = [
      mkEntry('2026-11-10', 8, { calls: 40, contacts: 20, brandkollen_sales: 4, brandkollen_tb: 2400, konsumentkollen_sales: 4, konsumentkollen_tb: 1400 }),
      mkEntry('2026-11-11', 6, { calls: 30, contacts: 15, brandkollen_sales: 3, brandkollen_tb: 1800, konsumentkollen_sales: 3, konsumentkollen_tb: 1050 }),
      mkEntry('2026-11-12', 10, { calls: 50, contacts: 25 }),
      mkEntry('2026-11-17', 7, { calls: 35, contacts: 17 }),
      mkEntry('2026-11-18', 9, { calls: 45, contacts: 23 }),
    ];
    // Total calls = 200, contacts = 100 (50% answer), sales = 40 (40% close, 0.2 sales/call)
    const compass = buildShiftCompass(entries, {
      currentMonthSales: 100,
      currentMonthTb: 45000,
      salesTarget: 140,
      tbTarget: 60000,
      remainingWorkdays: 5,
      today: '2026-11-18',
    });

    expect(compass.neededSalesToday).toBe(8);
    expect(compass.neededTbToday).toBe(3000);
    expect(compass.estimatedCallsToday).toBe(40); // 8 / 0.2
    expect(compass.estimatedContactsToday).toBe(20); // 8 / 0.4
    expect(compass.historicalAnswerRatePct).toBe(50);
    expect(compass.historicalCloseRatePct).toBe(40);
    expect(compass.brandAvgTb).toBe(600);
    expect(compass.konsAvgTb).toBe(350);
    expect(compass.strongerProduct).toBe('brandkollen');
    expect(compass.productDeltaKr).toBe(250);
  });

  it('returns null for call budget when fewer than 3 call days exist', () => {
    const entries = [
      mkEntry('2026-11-16', 7, { calls: 40 }),
      mkEntry('2026-11-17', 8),
    ];
    const compass = buildShiftCompass(entries, {
      currentMonthSales: 15,
      currentMonthTb: 6750,
      salesTarget: 140,
      tbTarget: 60000,
      remainingWorkdays: 10,
      today: '2026-11-18',
    });
    expect(compass.estimatedCallsToday).toBeNull();
    expect(compass.historicalAnswerRatePct).toBeNull();
    expect(compass.brandAvgTb).toBeNull();
  });
});
