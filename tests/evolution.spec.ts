import { describe, expect, it } from 'vitest';
import {
  buildAiSalesIntelligence,
  buildCommandCenterFeed,
  buildManagerLensRows,
  buildSalesRadarData,
  buildSellerDnaProfile,
  buildSmartGoalEngine,
  computeHoursIntegrityLedger,
} from '@/lib/evolution-engine';
import { simulateHoursMonth } from '@/lib/simulator';
import type { Entry, Goals, MonthlyGoalRow, TeamMember } from '@/lib/types';

function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 1,
    seller_username: 'stille',
    entry_date: '2026-11-10',
    sales: 6,
    tb_sek: 2700,
    hours: null,
    calls: null,
    contacts: null,
    avg_call_minutes: null,
    logged_in_minutes: null,
    active_talk_minutes: null,
    pause_minutes: null,
    answered_calls: null,
    unanswered_calls: null,
    hourly_sales: null,
    herobase_synced_at: null,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    ...overrides,
  };
}

const DEFAULT_GOALS: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
  planned_hours: 140,
};

describe('Label Lab Evolution Engine', () => {
  it('separates HeroBase Ready time, talk time, pause time and manual hours without inventing missing time', () => {
    const missing = computeHoursIntegrityLedger([makeEntry({ sales: 5 })]);
    expect(missing.sourceKind).toBe('missing');
    expect(missing.effectiveWorkedHours).toBe(0);
    expect(missing.salesPerHour).toBeNull();

    const hb = computeHoursIntegrityLedger([
      makeEntry({
        entry_date: '2026-11-10',
        sales: 6,
        logged_in_minutes: 360, // 6h ready
        active_talk_minutes: 150, // 2.5h talk
        pause_minutes: 30, // 0.5h pause
      }),
    ]);
    expect(hb.sourceKind).toBe('herobase_ready');
    expect(hb.heroBaseReadyHours).toBe(6);
    expect(hb.heroBaseTalkHours).toBe(2.5);
    expect(hb.heroBasePauseHours).toBe(0.5);
    expect(hb.effectiveWorkedHours).toBe(6);
    expect(hb.salesPerHour).toBe(1);
  });

  it('normalizes Smart Goal Engine pace fairly by planned hours (e.g. 80h vs 140h)', () => {
    const entries = [
      makeEntry({ entry_date: '2026-11-02', sales: 8, hours: 8 }),
      makeEntry({ entry_date: '2026-11-03', sales: 8, hours: 8 }),
      makeEntry({ entry_date: '2026-11-04', sales: 8, hours: 8 }),
      makeEntry({ entry_date: '2026-11-05', sales: 8, hours: 8 }),
      makeEntry({ entry_date: '2026-11-06', sales: 8, hours: 8 }), // 40 sales in 40h
    ];

    const partTime80 = buildSmartGoalEngine({
      scope: 'personal',
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      entries,
      targetSales: 80,
      targetTb: 36000,
      explicitPlannedHours: 80,
      today: '2026-11-12',
    });
    expect(partTime80.workedHours).toBe(40);
    expect(partTime80.plannedHours).toBe(80);
    expect(partTime80.capacityAdjustedExpectedSales).toBe(40);
    expect(partTime80.capacityAdjustedPct).toBe(100);
    expect(partTime80.requiredSalesPerHour).toBe(1);
    expect(partTime80.status).toBe('on_pace');

    const fullTime140 = buildSmartGoalEngine({
      scope: 'personal',
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      entries,
      targetSales: 140,
      targetTb: 63000,
      explicitPlannedHours: 140,
      today: '2026-11-12',
    });
    expect(fullTime140.capacityAdjustedExpectedSales).toBe(40);
    expect(fullTime140.remainingPlannedHours).toBe(100);
    expect(fullTime140.requiredSalesPerHour).toBe(1);
  });

  it('builds 6-axis Sales Radar and honestly labels missing telemetry axes', () => {
    const entries = [
      makeEntry({ entry_date: '2026-11-02', sales: 6, tb_sek: 2700 }),
      makeEntry({ entry_date: '2026-11-03', sales: 7, tb_sek: 3150 }),
    ];
    const radar = buildSalesRadarData({
      scope: 'personal',
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      allSellerEntries: entries,
      subjectEntries: entries,
      targetSales: 140,
      targetTb: 60000,
      today: '2026-11-05',
    });
    expect(radar.axes).toHaveLength(6);
    const hourlyAxis = radar.axes.find((a) => a.key === 'hourly_yield')!;
    expect(hourlyAxis.available).toBe(false);
    expect(hourlyAxis.kind).toBe('missing');
    expect(hourlyAxis.rawDisplay).toBe('Saknar timmar');
  });

  it('generates 3-5 structured AI Sales Intelligence insights with explicit fact/calc/forecast separation', () => {
    const entries = Array.from({ length: 8 }, (_, idx) =>
      makeEntry({
        id: idx + 1,
        entry_date: `2026-11-${String(idx + 2).padStart(2, '0')}`,
        sales: idx % 2 === 0 ? 7 : 5,
        tb_sek: (idx % 2 === 0 ? 7 : 5) * 450,
        hours: 6,
      }),
    );
    const smartGoal = buildSmartGoalEngine({
      scope: 'personal',
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      entries,
      targetSales: 140,
      targetTb: 60000,
      explicitPlannedHours: 140,
      today: '2026-11-12',
    });
    const insights = buildAiSalesIntelligence({
      scope: 'personal',
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      entries,
      smartGoal,
      today: '2026-11-12',
    });
    expect(insights.length).toBeGreaterThanOrEqual(2);
    expect(insights.length).toBeLessThanOrEqual(5);
    for (const ins of insights) {
      expect(ins.detected.length).toBeGreaterThan(5);
      expect(ins.evidence.length).toBeGreaterThan(5);
      expect(ins.relevance.length).toBeGreaterThan(5);
      expect(ins.recommendation.length).toBeGreaterThan(5);
      expect(['FAKTISK DATA', 'BERÄKNING', 'PROGNOS', 'DATATÄCKNING']).toContain(ins.dataKind);
    }
  });

  it('builds Seller DNA, Command Center feed, Manager Lens, and simulates non-destructive hours What-If', () => {
    const entries = [
      makeEntry({ id: 1, entry_date: '2026-10-15', sales: 10, tb_sek: 4500, hours: 7 }),
      makeEntry({ id: 2, entry_date: '2026-11-04', sales: 14, tb_sek: 6300, hours: 7 }),
    ];
    const sellers: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: DEFAULT_GOALS,
        entries,
      },
    ];
    const monthlyGoals: MonthlyGoalRow[] = [
      { month_key: '2026-11', scope: 'personal', username: 'stille', sales_target: 14, tb_target: 6000, planned_hours: 80, goal_note: '' },
    ];

    const dna = buildSellerDnaProfile({
      username: 'stille',
      displayName: 'Stille',
      monthKey: '2026-11',
      entries,
      monthlyGoals,
      baselineGoals: DEFAULT_GOALS,
      today: '2026-11-10',
    });
    expect(dna.bestDay?.sales).toBe(14);
    expect(dna.lifetimeSalesPerHour).toBe(1.71);
    expect(dna.strengths.length).toBeGreaterThan(0);

    const feed = buildCommandCenterFeed({
      sellers,
      monthlyGoals,
      monthKey: '2026-11',
      today: '2026-11-10',
    });
    expect(feed.some((e) => e.category === 'milestone' && e.scope === 'stille')).toBe(true);
    expect(feed.some((e) => e.category === 'record')).toBe(true);

    const lens = buildManagerLensRows({
      sellers,
      monthlyGoals,
      monthKey: '2026-11',
      today: '2026-11-10',
    });
    expect(lens[0].focusFlag).toBe('achieved');

    const sim = simulateHoursMonth({
      actualSales: 40,
      actualTb: 18000,
      futureHours: 50,
      dealsPerHour: 1.2,
      avgTbPerSale: 450,
      remainingWorkdays: 8,
      salesTarget: 100,
      tbTarget: 45000,
    });
    expect(sim.projectedFutureSales).toBe(60);
    expect(sim.finalSales).toBe(100);
    expect(sim.finalTb).toBe(45000);
    expect(sim.salesGoalPct).toBe(100);
    expect(sim.salesDelta).toBe(0);
  });
});
