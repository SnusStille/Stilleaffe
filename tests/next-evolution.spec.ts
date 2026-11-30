import { describe, expect, it } from 'vitest';
import {
  buildDayReplay,
  buildOperationsIntelligencePack,
  computeRevenueImpact,
  createDefaultTwinOverrides,
  detectSalesAnomalies,
  listReplayCandidateDates,
  pickDefaultReplayDate,
  simulateTeamDigitalTwin,
} from '@/lib/next-evolution';
import { ASK_SUGGESTED_QUESTIONS, answerLabelLabQuestion } from '@/lib/ask-engine';
import { LABEL_LAB_RADIO_PLAYLIST, LABEL_LAB_RADIO_SHARE_URL } from '@/lib/spotify-embed';
import type { Entry, Goals, MonthlyGoalRow } from '@/lib/types';

const GOALS_A: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
  planned_hours: 120,
};

const GOALS_B: Goals = {
  daily_sales: 6,
  daily_tb: 2600,
  weekly_sales: 30,
  weekly_tb: 13000,
  monthly_sales: 120,
  monthly_tb: 50000,
  planned_hours: 110,
};

function makeEntry(
  seller: string,
  date: string,
  sales: number,
  tbPerSale = 430,
  hours: number | null = 6,
  extra: Partial<Entry> = {},
): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: seller,
    entry_date: date,
    sales,
    tb_sek: sales * tbPerSale,
    hours,
    calls: 60,
    contacts: 20,
    note: null,
    rating: 4,
    mood: 'great',
    tags: [],
    brandkollen_sales: Math.floor(sales * 0.6),
    konsumentkollen_sales: Math.ceil(sales * 0.4),
    brandkollen_tb: Math.round(sales * 0.6 * 450),
    konsumentkollen_tb: Math.round(sales * 0.4 * 400),
    ...extra,
  };
}

describe('Label Lab Next Evolution Engines', () => {
  const monthKey = '2026-11';
  const today = '2026-11-18';

  const stilleEntries: Entry[] = [
    makeEntry('stille', '2026-11-02', 6, 440, 6),
    makeEntry('stille', '2026-11-03', 7, 450, 6.5),
    makeEntry('stille', '2026-11-05', 5, 420, 6),
    makeEntry('stille', '2026-11-09', 6, 445, 6),
    makeEntry('stille', '2026-11-12', 7, 450, 6.5),
    makeEntry('stille', '2026-11-16', 8, 460, 7, {
      hourly_sales: {
        '09': { sales: 1, calls: 12, contacts: 4 },
        '11': { sales: 2, calls: 14, contacts: 5 },
        '14': { sales: 3, calls: 18, contacts: 6 },
        '16': { sales: 2, calls: 16, contacts: 5 },
      },
    }),
    makeEntry('stille', '2026-11-18', 11, 510, 6.5, {
      hourly_sales: {
        '09': { sales: 2, calls: 14, contacts: 5 },
        '11': { sales: 3, calls: 14, contacts: 5 },
        '13': { sales: 3, calls: 14, contacts: 6 },
        '15': { sales: 3, calls: 16, contacts: 5 },
      },
    }),
  ];

  const marcusEntries: Entry[] = [
    makeEntry('marcus', '2026-11-02', 6, 430, 6),
    makeEntry('marcus', '2026-11-04', 7, 440, 6),
    makeEntry('marcus', '2026-11-06', 6, 425, 6),
    makeEntry('marcus', '2026-11-11', 5, 420, 6),
    makeEntry('marcus', '2026-11-16', 2, 260, 6),
    makeEntry('marcus', '2026-11-18', 2, 240, 6),
  ];

  const sellers = [
    { username: 'stille', display_name: 'Stille', role: 'seller' as const, goals: GOALS_A, entries: stilleEntries },
    { username: 'marcus', display_name: 'Marcus', role: 'seller' as const, goals: GOALS_B, entries: marcusEntries },
  ];

  const monthlyGoals: MonthlyGoalRow[] = [];

  it('Team Digital Twin simulates scenario without altering real baseline metrics', () => {
    const sellerOverrides = createDefaultTwinOverrides({
      sellers,
      monthlyGoals,
      monthKey,
    });
    const baselineSnapshot = JSON.stringify(sellers);

    const baselineResult = simulateTeamDigitalTwin({
      sellers,
      monthlyGoals,
      monthKey,
      remainingWorkdays: 8,
      globalHoursPerDay: 6.5,
      globalPaceDeltaPct: 0,
      globalTbLiftPerDeal: 0,
      sellerOverrides,
      today,
    });

    expect(baselineResult.isSimulation).toBe(true);
    expect(baselineResult.actualTeamSales).toBe(50 + 28);
    expect(baselineResult.simulatedFinalSales).toBeGreaterThan(baselineResult.actualTeamSales);

    const boosted = simulateTeamDigitalTwin({
      sellers,
      monthlyGoals,
      monthKey,
      remainingWorkdays: 9,
      globalHoursPerDay: 8,
      globalPaceDeltaPct: 15,
      globalTbLiftPerDeal: 40,
      sellerOverrides,
      today,
    });

    expect(boosted.simulatedFinalSales).toBeGreaterThan(baselineResult.simulatedFinalSales);
    expect(boosted.simulatedFinalTb).toBeGreaterThan(baselineResult.simulatedFinalTb);
    expect(boosted.actualTeamSales).toBe(baselineResult.actualTeamSales);
    expect(boosted.baselineForecastSales).toBe(baselineResult.baselineForecastSales);
    expect(JSON.stringify(sellers)).toBe(baselineSnapshot);
  });

  it('Day Replay respects real timestamps and never invents hourly curves when timestamps are missing', () => {
    const dates = listReplayCandidateDates(sellers);
    expect(dates[0]).toBe('2026-11-18');
    expect(pickDefaultReplayDate(sellers, today)).toBe('2026-11-18');

    const replayWithHours = buildDayReplay({ sellers, dateIso: '2026-11-18' });
    expect(replayWithHours.hasHourlyTimestamps).toBe(true);
    expect(replayWithHours.hoursTimeline.length).toBeGreaterThanOrEqual(4);
    expect(replayWithHours.totalSales).toBe(13);
    expect(replayWithHours.strongestPeriod).toBeTruthy();

    // 2026-11-02 has no hourly_sales => must stay strictly honest (hasHourlyTimestamps = false)
    const replayWithoutHours = buildDayReplay({ sellers, dateIso: '2026-11-02' });
    expect(replayWithoutHours.hasHourlyTimestamps).toBe(false);
    expect(replayWithoutHours.hoursTimeline).toHaveLength(0);
    expect(replayWithoutHours.totalSales).toBe(12);
  });

  it('Anomaly Detector identifies drops and breakouts and classifies operational vs statistical', () => {
    const anomalies = detectSalesAnomalies({
      sellers,
      monthlyGoals,
      monthKey,
      today,
    });

    expect(anomalies.length).toBeGreaterThan(0);
    expect(anomalies.some((a) => a.classification === 'actual_issue')).toBe(true);
    expect(anomalies.some((a) => a.classification === 'positive_surge')).toBe(true);
    for (const a of anomalies) {
      expect(a.whyDetected.length).toBeGreaterThan(15);
      expect(a.actionTip.length).toBeGreaterThan(10);
    }
  });

  it('Revenue Impact computes exact compounding weekly & monthly habit deltas', () => {
    const impact = computeRevenueImpact({
      baselineDailySales: 7,
      baselineAvgTbPerSale: 430,
      baselineDailyHours: 7,
      baselineSalesPerHour: 1,
      workdaysInMonth: 20,
      extraDealsPerDay: 1,
      extraTbPerDeal: 10,
      extraHoursPerDay: 1,
      paceLiftPct: 10,
    });

    expect(impact.monthlyDeltaSales).toBeGreaterThan(20);
    expect(impact.monthlyDeltaTb).toBeGreaterThan(10000);
    expect(impact.weeklyDeltaTb).toBeGreaterThan(2500);
    expect(impact.breakdown).toHaveLength(4);
    for (const row of impact.breakdown) {
      expect(row.monthlyTbDelta).toBeGreaterThan(0);
    }
  });

  it('Operations Intelligence Pack builds morning/EOD briefs, sensitivity matrix, blueprint, and scorecards', () => {
    const pack = buildOperationsIntelligencePack({
      sellers,
      monthlyGoals,
      monthKey,
      subjectUsername: 'stille',
      today,
    });

    expect(pack.morningStandupText).toContain('MORNING BRIEF');
    expect(pack.eodRecapText).toContain('DAGSAVSTÄMNING');
    expect(pack.sensitivityMatrix).toHaveLength(4);
    expect(pack.topFormBlueprint).toBeTruthy();
    expect(pack.optimalPowerHours.length).toBeGreaterThan(0);
    expect(pack.consistencyScore.score).toBeGreaterThan(0);
  });

  it('Ask Label Lab answers all suggested questions with grounded period & dataPoints', () => {
    expect(ASK_SUGGESTED_QUESTIONS.length).toBeGreaterThanOrEqual(5);

    for (const q of ASK_SUGGESTED_QUESTIONS) {
      const ans = answerLabelLabQuestion({
        question: q,
        sellers,
        monthlyGoals,
        monthKey,
        viewerUsername: 'affe',
        today,
      });
      expect(ans.headline.length).toBeGreaterThan(5);
      expect(ans.period.length).toBeGreaterThan(5);
      expect(ans.dataPoints.length).toBeGreaterThan(0);
    }

    const whoBestToday = answerLabelLabQuestion({
      question: 'Vem har bäst TB idag?',
      sellers,
      monthlyGoals,
      monthKey,
      viewerUsername: 'affe',
      today,
    });
    expect(whoBestToday.headline).toContain('Stille');
    expect(whoBestToday.period).toContain('2026-11-18');
  });

  it('Spotify Label Lab Radio constants target the exact official playlist', () => {
    expect(LABEL_LAB_RADIO_PLAYLIST.id).toBe('3SvjoGoo8opOcxKzgijuyE');
    expect(LABEL_LAB_RADIO_PLAYLIST.embedUrl).toContain('https://open.spotify.com/embed/playlist/3SvjoGoo8opOcxKzgijuyE');
    expect(LABEL_LAB_RADIO_SHARE_URL).toContain('https://open.spotify.com/playlist/3SvjoGoo8opOcxKzgijuyE');
  });
});
