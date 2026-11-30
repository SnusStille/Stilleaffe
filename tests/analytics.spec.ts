import { describe, expect, it } from 'vitest';
import {
  buildBenchmarks,
  buildDailySalesRhythm,
  buildHourlyPerformanceMatrix,
  buildMonthlyComparison,
  computeAdaptiveFunnel,
  computeManagerCoverage,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
  computeTeamVsMe,
  levelForQuantile,
  quantileThresholds,
} from '@/lib/analytics';
import type { Entry, Goals, TeamMember } from '@/lib/types';

const BASE_GOALS: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
};

function makeEntry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e6),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 450,
    hours: null,
    calls: null,
    contacts: null,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    ...extra,
  };
}

describe('1. computeMonthlyForecast', () => {
  it('stays unverified when fewer than 2 distinct days are logged', () => {
    const f = computeMonthlyForecast({
      entries: [makeEntry('2026-11-02', 9)],
      currentSales: 9,
      currentTb: 4050,
      targetSales: 140,
      targetTb: 60000,
      elapsedWorkdays: 1,
      totalWorkdays: 21,
      remainingWorkdays: 20,
    });
    expect(f.reliable).toBe(false);
    expect(f.confidence).toBe('insufficient');
    expect(f.projectedSales).toBeNull();
  });

  it('projects full month outcome accurately from logged pace & workdays', () => {
    const entries = [
      makeEntry('2026-11-02', 8),
      makeEntry('2026-11-03', 8),
      makeEntry('2026-11-04', 8),
      makeEntry('2026-11-05', 8),
      makeEntry('2026-11-06', 8),
      makeEntry('2026-11-09', 8),
    ];
    const f = computeMonthlyForecast({
      entries,
      currentSales: 48,
      currentTb: 21600,
      targetSales: 140,
      targetTb: 60000,
      elapsedWorkdays: 6,
      totalWorkdays: 21,
      remainingWorkdays: 15,
    });
    expect(f.reliable).toBe(true);
    expect(f.confidence).toBe('high');
    expect(f.projectedSales).toBe(168);
    expect(f.salesForecastPct).toBe(120);
    expect(f.status).toBe('ahead');
    expect(f.neededSalesPerDay).toBe(6.1);
  });
});

describe('2. computeTeamVsMe', () => {
  it('flags solo seller transparently when only 1 active seller exists', () => {
    const team: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: BASE_GOALS,
        entries: [makeEntry('2026-11-05', 10, { hours: 5 })],
      },
      {
        username: 'affe',
        display_name: 'Affe',
        role: 'manager',
        goals: BASE_GOALS,
        entries: [],
      },
    ];
    const res = computeTeamVsMe({
      subjectUsername: 'stille',
      members: team,
      start: '2026-11-01',
      end: '2026-11-30',
    });
    expect(res.multiSeller).toBe(false);
    expect(res.activeSellersCount).toBe(1);
    expect(res.salesDeltaPct).toBeNull();
    expect(res.shareOfTeamSalesPct).toBe(100);
  });

  it('computes honest personal vs active team average when 2+ sellers log data', () => {
    const team: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: BASE_GOALS,
        entries: [makeEntry('2026-11-05', 15, { hours: 5 })],
      },
      {
        username: 'emma',
        display_name: 'Emma',
        role: 'seller',
        goals: BASE_GOALS,
        entries: [makeEntry('2026-11-05', 5, { hours: 5 })],
      },
    ];
    const res = computeTeamVsMe({
      subjectUsername: 'stille',
      members: team,
      start: '2026-11-01',
      end: '2026-11-30',
    });
    expect(res.multiSeller).toBe(true);
    expect(res.teamAvg.sales).toBe(10);
    expect(res.salesDeltaPct).toBe(50);
    expect(res.myRank).toBe(1);
  });
});

describe('3. computeSalesPerHourSummary', () => {
  it('marks manual vs verified HeroBase03 hours accurately', () => {
    const manual = computeSalesPerHourSummary({
      entries: [makeEntry('2026-11-05', 8, { hours: 4 })],
      heroBaseStatus: { configured: false, verifiedSyncedDays: 0, hasHourlyData: false, lastSyncedAt: null },
    });
    expect(manual.sourceMode).toBe('manual_hours');
    expect(manual.salesPerHour).toBe(2);
    expect(manual.tbPerHour).toBe(900);

    const verified = computeSalesPerHourSummary({
      entries: [
        makeEntry('2026-11-05', 10, {
          hours: 4,
          logged_in_minutes: 300, // 5h ready time
          active_talk_minutes: 120,
          herobase_synced_at: '2026-11-05T17:00:00Z',
        }),
      ],
      heroBaseStatus: { configured: true, verifiedSyncedDays: 1, hasHourlyData: false, lastSyncedAt: '2026-11-05T17:00:00Z' },
    });
    expect(verified.sourceMode).toBe('herobase_verified');
    expect(verified.workedHours).toBe(5);
    expect(verified.salesPerHour).toBe(2);
    expect(verified.salesPerTalkHour).toBe(5);
  });
});

describe('4. buildHourlyPerformanceMatrix & quantile scale', () => {
  it('leaves unobserved slots as honest gaps and maps observed sales with quantiles', () => {
    const empty = buildHourlyPerformanceMatrix({
      entries: [makeEntry('2026-11-23', 6)],
    });
    expect(empty.hasHourlyData).toBe(false);
    expect(empty.peakSlot).toBeNull();
    expect(empty.bestWeekdayByEntries?.short).toBe('Mån');

    const withHours = buildHourlyPerformanceMatrix({
      entries: [
        makeEntry('2026-11-23', 6, {
          hourly_sales: {
            '09': { calls: 14, contacts: 6, sales: 1 },
            '10': { calls: 18, contacts: 9, sales: 4 },
          },
        }),
        makeEntry('2026-11-24', 3, {
          hourly_sales: {
            '11': { calls: 10, contacts: 4, sales: 2 },
          },
        }),
      ],
    });
    expect(withHours.hasHourlyData).toBe(true);
    expect(withHours.peakSlot).toEqual({
      weekdayLabel: 'Måndag',
      hourLabel: '10:00',
      sales: 4,
      calls: 18,
    });
    const monRow = withHours.rows[0];
    const hour12 = monRow.cells.find((c) => c.hour === 12);
    expect(hour12?.observed).toBe(false);
    expect(hour12?.level).toBe(0);
    // Mon–Fri only by default when no weekend hourly_sales exist
    expect(withHours.rows).toHaveLength(5);
    expect(withHours.morningVsAfternoon).toEqual({
      morningSales: 7,
      morningCalls: 42,
      afternoonSales: 0,
      afternoonCalls: 0,
      strongerHalf: 'morning',
    });

    // Weekend row automatically joins when Saturday hourly_sales are present
    const withWeekend = buildHourlyPerformanceMatrix({
      entries: [
        makeEntry('2026-11-28', 2, {
          hourly_sales: { '13': { calls: 6, contacts: 3, sales: 2 } },
        }),
      ],
      metric: 'conversion',
    });
    expect(withWeekend.rows.map((r) => r.short)).toContain('Lör');
    expect(withWeekend.morningVsAfternoon.strongerHalf).toBe('afternoon');

    const thresholds = quantileThresholds([1, 2, 4, 8], 4);
    expect(thresholds).toEqual([1, 2, 4, 8]);
    expect(levelForQuantile(0, thresholds, 4)).toBe(0);
    expect(levelForQuantile(8, thresholds, 4)).toBe(4);
  });
});

describe('5. buildMonthlyComparison', () => {
  it('preserves full monthly history and computes MoM + historical average', () => {
    const team: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: BASE_GOALS,
        entries: [],
      },
    ];
    const entries = [
      makeEntry('2026-09-14', 20, { hours: 10 }),
      makeEntry('2026-10-12', 40, { hours: 20 }),
      makeEntry('2026-11-10', 60, { hours: 20 }),
    ];
    const cmp = buildMonthlyComparison({
      entries,
      monthlyGoals: [],
      team,
      baselineByUser: { stille: BASE_GOALS },
      scope: 'team',
      selectedMonth: '2026-11',
    });
    expect(cmp.rowsChronological.map((r) => r.monthKey)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(cmp.vsPreviousSalesPct).toBe(50);
    expect(cmp.historicalAvg?.avgSales).toBe(30); // avg(20, 40)
    expect(cmp.vsHistoricalAvgSalesPct).toBe(100);
    expect(cmp.selected.avgTbPerSale).toBe(450);
  });
});

describe('6. computeAdaptiveFunnel & buildBenchmarks', () => {
  it('only includes funnel stages backed by actual calls/contacts', () => {
    const salesOnly = computeAdaptiveFunnel([makeEntry('2026-11-10', 5)]);
    expect(salesOnly.mode).toBe('sales_only');
    expect(salesOnly.stages).toHaveLength(0);

    const callsOnly = computeAdaptiveFunnel([makeEntry('2026-11-10', 5, { calls: 50 })]);
    expect(callsOnly.mode).toBe('calls_to_sales');
    expect(callsOnly.stages.map((s) => s.id)).toEqual(['calls', 'sales']);

    const full = computeAdaptiveFunnel([makeEntry('2026-11-10', 5, { calls: 50, contacts: 20 })]);
    expect(full.mode).toBe('full');
    expect(full.usesAnsweredCallsFallback).toBe(false);
    expect(full.stages.map((s) => s.id)).toEqual(['calls', 'contacts', 'sales']);
    expect(full.contactAnswerRatePct).toBe(40);
    expect(full.contactCloseRatePct).toBe(25);
    expect(full.tbPerCall).toBe(45);
    expect(full.tbPerContact).toBe(113);

    const answeredFallback = computeAdaptiveFunnel([
      makeEntry('2026-11-10', 5, { calls: 50, answered_calls: 25 }),
    ]);
    expect(answeredFallback.mode).toBe('full');
    expect(answeredFallback.usesAnsweredCallsFallback).toBe(true);
    expect(answeredFallback.stages[1]?.label).toBe('Besvarade samtal');
    expect(answeredFallback.contactCloseRatePct).toBe(20);
  });

  it('builds rolling 30d benchmarks cleanly without gamification dependencies', () => {
    const rows = [
      makeEntry('2026-10-10', 4, { hours: 4, calls: 40, contacts: 10 }),
      makeEntry('2026-11-20', 8, { hours: 4, calls: 40, contacts: 20 }),
    ];
    const b = buildBenchmarks(rows, '2026-11-25');
    expect(b.recentDays).toBe(1);
    expect(b.prevDays).toBe(1);
    expect(b.salesPerDayDeltaPct).toBe(100);
    expect(b.answerRatePct).toBe(50);
    expect(b.answerRateDeltaPts).toBe(25);
  });
});

describe('7. buildDailySalesRhythm', () => {
  it('stays honest when no hourly timestamps exist', () => {
    const res = buildDailySalesRhythm({
      entries: [makeEntry('2026-11-23', 6)],
    });
    expect(res.hasHourlyData).toBe(false);
    expect(res.totalLoggedSales).toBe(6);
    expect(res.totalSalesInTimeline).toBe(0);
    expect(res.untrackedSales).toBe(6);
    expect(res.peakSlot).toBeNull();
    expect(res.slots.map((s) => s.hourLabel)).toEqual(['08', '09', '10', '11', '12', '13', '14', '15', '16', '17']);
  });

  it('aggregates hourly_sales accurately across workday hours, peaks and AM/PM split', () => {
    const res = buildDailySalesRhythm({
      entries: [
        makeEntry('2026-11-23', 6, {
          hourly_sales: {
            '09': { calls: 12, contacts: 5, sales: 1 },
            '10': { calls: 20, contacts: 10, sales: 3 },
            '14': { calls: 15, contacts: 6, sales: 2 },
          },
        }),
        makeEntry('2026-11-24', 2, {
          hourly_sales: {
            '10': { calls: 8, contacts: 4, sales: 2 },
          },
        }),
      ],
    });
    expect(res.hasHourlyData).toBe(true);
    expect(res.totalLoggedSales).toBe(8);
    expect(res.totalSalesInTimeline).toBe(8);
    expect(res.untrackedSales).toBe(0);
    expect(res.peakSlot?.hour).toBe(10);
    expect(res.peakSlot?.sales).toBe(5);
    expect(res.peakSlot?.sharePct).toBe(63);
    expect(res.morningSales).toBe(6);
    expect(res.afternoonSales).toBe(2);
    expect(res.morningPct).toBe(75);
    expect(res.strongerHalf).toBe('morning');
  });

  it('expands timeline bounds automatically when activity occurs outside 08–17', () => {
    const res = buildDailySalesRhythm({
      entries: [
        makeEntry('2026-11-23', 2, {
          hourly_sales: {
            '07': { calls: 4, contacts: 2, sales: 1 },
            '19': { calls: 5, contacts: 2, sales: 1 },
          },
        }),
      ],
    });
    expect(res.slots[0]?.hour).toBe(7);
    expect(res.slots[res.slots.length - 1]?.hour).toBe(19);
  });
});

describe('8. Matched-denominator & time-source honesty', () => {
  it('pairs salesPerHour and tbPerHour strictly to entries with logged hours (never dividing total sales by partial hours)', () => {
    const entries = [
      makeEntry('2026-11-10', 8, { hours: 4 }), // 8 sales in 4h -> 2.0/h
      makeEntry('2026-11-11', 12, { hours: null }), // 12 sales with no hours logged
    ];
    const summary = computeSalesPerHourSummary({ entries });
    expect(summary.sales).toBe(20);
    expect(summary.entriesCount).toBe(2);
    expect(summary.coverageDays).toBe(1);
    expect(summary.isPartialCoverage).toBe(true);
    expect(summary.manualHours).toBe(4);
    expect(summary.salesPerHour).toBe(2);
    expect(summary.tbPerHour).toBe(900);
    expect(summary.avgSalesPerEntry).toBe(10);
  });

  it('keeps manual hours separate from HeroBase Ready-time even on mixed days', () => {
    const entries = [
      makeEntry('2026-11-10', 4, {
        hours: 6,
        logged_in_minutes: 240,
        herobase_synced_at: '2026-11-10T18:00:00Z',
      }),
      makeEntry('2026-11-11', 6, { hours: 3 }),
    ];
    const summary = computeSalesPerHourSummary({
      entries,
      heroBaseStatus: { configured: true, verifiedSyncedDays: 1, hasHourlyData: false, lastSyncedAt: '2026-11-10T18:00:00Z' },
    });
    expect(summary.sourceMode).toBe('herobase_verified');
    expect(summary.readyHours).toBe(4);
    expect(summary.readySalesPerHour).toBe(1); // 4 sales / 4h ready
    expect(summary.manualHours).toBe(9); // 6h + 3h kept separate!
    expect(summary.manualSalesPerHour).toBe(1.11); // (4+6)/9 = 1.11
  });

  it('pairs funnel close rates strictly to rows with calls/contacts and flags tiny samples', () => {
    const partial = computeAdaptiveFunnel([
      makeEntry('2026-11-10', 2, { calls: 20, contacts: 10 }),
      makeEntry('2026-11-11', 18), // no calls/contacts logged
    ]);
    expect(partial.totalSales).toBe(20);
    expect(partial.matchedSales).toBe(2);
    expect(partial.isPartialTelemetry).toBe(true);
    expect(partial.hasReliableSample).toBe(true);
    expect(partial.overallCloseRatePct).toBe(10); // 2/20 = 10%, NOT 20/20 = 100%
    expect(partial.contactCloseRatePct).toBe(20); // 2/10 = 20%

    const tiny = computeAdaptiveFunnel([makeEntry('2026-11-12', 2, { calls: 3 })]);
    expect(tiny.hasReliableSample).toBe(false);
  });
});

describe('9. computeManagerCoverage', () => {
  it('identifies unlogged elapsed workdays and zero-sales days without fabricating gaps', () => {
    // Nov 2026: Mon 2, Tue 3, Wed 4, Thu 5, Fri 6 => 5 workdays up to 2026-11-06
    const sellers = [
      {
        username: 'stille',
        display_name: 'Stille',
        entries: [
          makeEntry('2026-11-02', 4),
          makeEntry('2026-11-04', 0),
          makeEntry('2026-11-06', 6),
        ],
      },
    ];
    const cov = computeManagerCoverage({ sellers, monthKey: '2026-11', today: '2026-11-06' });
    expect(cov.elapsedWorkdays).toBe(5);
    expect(cov.totalMissingWorkdays).toBe(2);
    expect(cov.totalZeroSalesDays).toBe(1);
    expect(cov.overallCoveragePct).toBe(60);
    expect(cov.sellers[0]?.missingDates).toEqual(['2026-11-03', '2026-11-05']);
    expect(cov.sellers[0]?.zeroSalesDates).toEqual(['2026-11-04']);
    expect(cov.sellers[0]?.lastLoggedDate).toBe('2026-11-06');
  });

  it('handles future months cleanly with null coveragePct', () => {
    const cov = computeManagerCoverage({
      sellers: [{ username: 'stille', display_name: 'Stille', entries: [] }],
      monthKey: '2026-12',
      today: '2026-11-29',
    });
    expect(cov.elapsedWorkdays).toBe(0);
    expect(cov.overallCoveragePct).toBeNull();
    expect(cov.totalMissingWorkdays).toBe(0);
  });
});

