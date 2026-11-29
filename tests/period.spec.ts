import { describe, expect, it } from 'vitest';
import {
  buildPeriodAnalysis,
  buildPeriodSeries,
  comparePeriod,
  computeFunnelSummary,
  computeKpis,
  defaultPeriodSelection,
  resolvePeriodWindow,
  stepPeriod,
} from '@/lib/period';
import type { Entry, Goals } from '@/lib/types';

const GOALS: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
};

function e(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 450,
    hours: null,
    calls: null,
    contacts: null,
    avg_call_minutes: null,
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

describe('resolvePeriodWindow & stepPeriod', () => {
  const TODAY = '2026-11-29';

  it('resolves all 6 period modes cleanly with fair prior-period ranges', () => {
    const base = defaultPeriodSelection(TODAY);
    expect(base.mode).toBe('month');
    expect(base.month).toBe('2026-11');
    expect(base.quarter).toBe(4);
    expect(base.year).toBe(2026);

    const dayW = resolvePeriodWindow({ ...base, mode: 'day', date: '2026-11-25' }, GOALS, TODAY);
    expect(dayW.start).toBe('2026-11-25');
    expect(dayW.prevStart).toBe('2026-11-24');

    const weekW = resolvePeriodWindow({ ...base, mode: 'week', date: '2026-11-25' }, GOALS, '2026-11-25');
    expect(weekW.start).toBe('2026-11-23');
    expect(weekW.end).toBe('2026-11-29');
    expect(weekW.prevStart).toBe('2026-11-16');
    expect(weekW.prevEnd).toBe('2026-11-18'); // Mon..Wed matched

    const monthW = resolvePeriodWindow({ ...base, mode: 'month', month: '2026-11' }, GOALS, '2026-11-18');
    expect(monthW.prevStart).toBe('2026-10-01');
    expect(monthW.prevEnd).toBe('2026-10-18');

    const qW = resolvePeriodWindow({ ...base, mode: 'quarter', year: 2026, quarter: 4 }, GOALS, TODAY);
    expect(qW.start).toBe('2026-10-01');
    expect(qW.end).toBe('2026-12-31');
    expect(qW.prevStart).toBe('2026-07-01');

    const yW = resolvePeriodWindow({ ...base, mode: 'year', year: 2026 }, GOALS, TODAY);
    expect(yW.start).toBe('2026-01-01');
    expect(yW.prevStart).toBe('2025-01-01');
    expect(yW.prevEnd).toBe('2025-11-29');

    const cW = resolvePeriodWindow(
      { ...base, mode: 'custom', customStart: '2026-11-10', customEnd: '2026-11-19' },
      GOALS,
      TODAY,
    );
    expect(cW.prevStart).toBe('2026-10-31');
    expect(cW.prevEnd).toBe('2026-11-09');
  });

  it('steps backward and forward across quarters and months accurately', () => {
    const base = defaultPeriodSelection('2026-01-15');
    const prevM = stepPeriod(base, -1);
    expect(prevM.month).toBe('2025-12');
    const prevQ = stepPeriod({ ...base, mode: 'quarter', year: 2026, quarter: 1 }, -1);
    expect(prevQ.year).toBe(2025);
    expect(prevQ.quarter).toBe(4);
  });
});

describe('computeKpis — null-honest activity & efficiency metrics', () => {
  it('keeps unlogged calls/contacts/avg_call_minutes/hours as null instead of zero', () => {
    const k = computeKpis([e('2026-11-10', 8), e('2026-11-11', 6)]);
    expect(k.sales).toBe(14);
    expect(k.tb).toBe(14 * 450);
    expect(k.avgTbPerSale).toBe(450);
    expect(k.calls).toBeNull();
    expect(k.contacts).toBeNull();
    expect(k.conversionPct).toBeNull();
    expect(k.avgCallMinutes).toBeNull();
    expect(k.hours).toBeNull();
    expect(k.salesPerHour).toBeNull();
    expect(k.tbPerHour).toBeNull();
  });

  it('calculates conversion from contacts first, falling back to calls, and weights avg_call_minutes by calls', () => {
    const rows = [
      e('2026-11-10', 6, { calls: 40, contacts: 20, avg_call_minutes: 4.0, hours: 8 }),
      e('2026-11-11', 9, { calls: 60, contacts: 30, avg_call_minutes: 2.0, hours: 7 }),
    ];
    const k = computeKpis(rows);
    expect(k.calls).toBe(100);
    expect(k.contacts).toBe(50);
    expect(k.conversionPct).toBeCloseTo(30, 5); // 15 sales / 50 contacts = 30%
    expect(k.conversionBasis).toBe('contacts');
    expect(k.avgCallMinutes).toBeCloseTo((4 * 40 + 2 * 60) / 100, 5);
    expect(k.hours).toBe(15);
    expect(k.salesPerHour).toBeCloseTo(1, 5);
    expect(k.tbPerHour).toBeCloseTo(450, 5);
  });

  it('only divides salesPerHour over rows that actually logged hours', () => {
    const rows = [
      e('2026-11-10', 10, { hours: null }),
      e('2026-11-11', 8, { hours: 4 }),
    ];
    const k = computeKpis(rows);
    expect(k.sales).toBe(18);
    expect(k.hours).toBe(4);
    expect(k.salesPerHour).toBe(2); // 8 / 4, NOT 18 / 4!
  });
});

describe('comparePeriod, buildPeriodSeries & buildPeriodAnalysis', () => {
  it('computes comparison deltas, today performance, chart series, and insights', () => {
    const TODAY = '2026-11-18';
    const rows = [
      e('2026-10-05', 5, { calls: 30, contacts: 10, hours: 6 }),
      e('2026-11-02', 6, { calls: 40, contacts: 15, hours: 8, avg_call_minutes: 3.5 }),
      e('2026-11-18', 8, { calls: 50, contacts: 20, hours: 8, avg_call_minutes: 3.2 }),
    ];
    const sel = defaultPeriodSelection(TODAY);
    const comp = comparePeriod(rows, sel, GOALS, TODAY);
    expect(comp.current.sales).toBe(14);
    expect(comp.previous.sales).toBe(5);
    expect(comp.deltas.sales).toBe(180);
    expect(comp.todayPerformance.registered).toBe(true);
    expect(comp.todayPerformance.sales).toBe(8);
    expect(comp.todayPerformance.salesGoalPct).toBe(114);

    const series = buildPeriodSeries(rows, comp.window, GOALS, TODAY);
    expect(series.length).toBe(30); // daily series for November
    expect(series.find((p) => p.key === '2026-11-18')?.sales).toBe(8);
    expect(series.find((p) => p.key === '2026-11-03')?.isRegistered).toBe(false);

    const yWin = resolvePeriodWindow({ ...sel, mode: 'year', year: 2026 }, GOALS, TODAY);
    const ySeries = buildPeriodSeries(rows, yWin, GOALS, TODAY);
    expect(ySeries).toHaveLength(12); // Jan..Dec

    const qWin = resolvePeriodWindow({ ...sel, mode: 'quarter', year: 2026, quarter: 4 }, GOALS, TODAY);
    const qSeries = buildPeriodSeries(rows, qWin, GOALS, TODAY);
    expect(qSeries.length).toBeGreaterThanOrEqual(12);

    const insights = buildPeriodAnalysis(comp);
    expect(insights.length).toBeGreaterThan(0);

    // 3.0 moving average & conversion series enrichment
    const pt18 = series.find((p) => p.key === '2026-11-18');
    expect(pt18?.convPct).toBeCloseTo(40, 5); // 8 / 20 contacts
    expect(pt18?.ma7Sales).toBeCloseTo(7, 5); // mean(6, 8) over registered days in trailing 7-point window
    expect(pt18?.ma7Tb).toBeCloseTo(7 * 450, 5);
    expect(series.find((p) => p.key === '2026-11-03')?.convPct).toBeNull();
  });

  it('computes null-honest funnel conversion & SEK per call/contact telemetry', () => {
    const emptyFunnel = computeFunnelSummary(computeKpis([e('2026-11-10', 4)]));
    expect(emptyFunnel.calls).toBeNull();
    expect(emptyFunnel.contacts).toBeNull();
    expect(emptyFunnel.answerRatePct).toBeNull();
    expect(emptyFunnel.closeRatePct).toBeNull();
    expect(emptyFunnel.tbPerCall).toBeNull();
    expect(emptyFunnel.tbPerContact).toBeNull();

    const richKpis = computeKpis([
      e('2026-11-10', 10, { calls: 100, contacts: 40 }),
    ]);
    const f = computeFunnelSummary(richKpis);
    expect(f.calls).toBe(100);
    expect(f.contacts).toBe(40);
    expect(f.sales).toBe(10);
    expect(f.tb).toBe(4500);
    expect(f.answerRatePct).toBeCloseTo(40, 5);
    expect(f.closeRatePct).toBeCloseTo(25, 5);
    expect(f.tbPerCall).toBeCloseTo(45, 5);
    expect(f.tbPerContact).toBeCloseTo(112.5, 5);
  });
});
