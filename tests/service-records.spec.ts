import { describe, expect, it } from 'vitest';
import { computeServiceRecords, SERVICE_AVG_RECORD_MIN_UNITS } from '@/lib/records';
import type { Entry } from '@/lib/types';

function e(date: string, extra: Partial<Entry> = {}): Entry {
  return {
    id: 1,
    seller_username: 'stille',
    entry_date: date,
    sales: 0,
    tb_sek: 0,
    hours: null,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    bolagskollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    bolagskollen_tb: null,
    calls: null,
    contacts: null,
    avg_call_minutes: null,
    ...extra,
  } as Entry;
}

describe('computeServiceRecords', () => {
  it('computes best day, best day-average TB and lifetime per service', () => {
    const recs = computeServiceRecords([
      e('2026-11-02', { brandkollen_sales: 2, brandkollen_tb: 1000 }),
      e('2026-11-03', { brandkollen_sales: 5, brandkollen_tb: 2000 }), // 400/st, 5 st
      e('2026-11-04', { brandkollen_sales: 3, brandkollen_tb: 1800 }), // 600/st, 3 st → snitt-rekord
      e('2026-11-05', { bolagskollen_sales: 4 }), // ingen TB
    ]);
    const brand = recs.find((r) => r.service === 'brandkollen')!;
    expect(brand.bestDay).toEqual({ entry_date: '2026-11-03', units: 5 });
    expect(brand.bestAvgTb).toEqual({ entry_date: '2026-11-04', avg: 600, units: 3 });
    expect(brand.lifetimeUnits).toBe(10);
    expect(brand.lifetimeAvgTb).toBe(Math.round(4800 / 10));
  });

  it('ignores single-unit days for average-TB records', () => {
    const recs = computeServiceRecords([e('2026-11-02', { konsumentkollen_sales: 1, konsumentkollen_tb: 900 })]);
    expect(SERVICE_AVG_RECORD_MIN_UNITS).toBe(2);
    expect(recs.find((r) => r.service === 'konsumentkollen')!.bestAvgTb).toBeNull();
  });

  it('keeps unknown TB as null, not zero, and reports empty services honestly', () => {
    const recs = computeServiceRecords([e('2026-11-02', { bolagskollen_sales: 3 })]);
    const bolag = recs.find((r) => r.service === 'bolagskollen')!;
    expect(bolag.lifetimeAvgTb).toBeNull();
    expect(bolag.lifetimeUnits).toBe(3);
    const brand = recs.find((r) => r.service === 'brandkollen')!;
    expect(brand.bestDay).toBeNull();
    expect(brand.lifetimeUnits).toBe(0);
  });

  it('historical rows with no split contribute nothing to service records', () => {
    const recs = computeServiceRecords([e('2026-01-05', { sales: 12, tb_sek: 4800 })]);
    expect(recs.every((r) => r.lifetimeUnits === 0)).toBe(true);
  });
});
