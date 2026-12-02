import { describe, expect, it } from 'vitest';
import {
  buildTimeline,
  comparePeriods,
  mondayOf,
  resolvePeriod,
  summarizePeriod,
} from '@/lib/period-compare';
import type { Entry } from '@/lib/types';

// 2026-12-02 är en onsdag.
const TODAY = '2026-12-02';

function e(date: string, p: Partial<Entry>): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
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
    ...p,
  } as Entry;
}

describe('resolvePeriod', () => {
  it('löser dag-, vecko- och månadsperioder mot idag', () => {
    expect(resolvePeriod('today', TODAY)).toMatchObject({ start: '2026-12-02', end: '2026-12-02' });
    expect(resolvePeriod('yesterday', TODAY)).toMatchObject({ start: '2026-12-01', end: '2026-12-01' });
    expect(resolvePeriod('this_week', TODAY)).toMatchObject({ start: '2026-11-30', end: '2026-12-02' });
    expect(resolvePeriod('last_week', TODAY)).toMatchObject({ start: '2026-11-23', end: '2026-11-29' });
    expect(resolvePeriod('this_month', TODAY)).toMatchObject({ start: '2026-12-01', end: '2026-12-02' });
    expect(resolvePeriod('last_month', TODAY)).toMatchObject({ start: '2026-11-01', end: '2026-11-30' });
  });

  it('veckostart är alltid måndag, även när idag är söndag', () => {
    expect(mondayOf('2026-11-29')).toBe('2026-11-23');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
  });

  it('eget datum: ogiltigt intervall ger null, framtid klipps mot idag', () => {
    expect(resolvePeriod('custom', TODAY, { from: '2026-12-02', to: '2026-11-01' })).toBeNull();
    expect(resolvePeriod('custom', TODAY, { from: '2026-13-01', to: '2026-12-01' })).toBeNull();
    expect(resolvePeriod('custom', TODAY, { from: '2026-12-05', to: '2026-12-09' })).toBeNull();
    expect(resolvePeriod('custom', TODAY, { from: '2026-11-20', to: '2026-12-09' })).toMatchObject({
      start: '2026-11-20',
      end: TODAY,
    });
    expect(resolvePeriod('custom', TODAY)).toBeNull();
  });
});

describe('summarizePeriod', () => {
  const rows = [
    e('2026-12-01', { sales: 6, tb_sek: 2400, brandkollen_sales: 2, brandkollen_tb: 960, konsumentkollen_sales: 4, konsumentkollen_tb: 1440 }),
    e('2026-12-02', { sales: 2, tb_sek: 800 }), // ej uppdelad
    e('2026-11-30', { sales: 99, tb_sek: 99999 }), // utanför perioden
  ];

  it('summerar sälj, TB, aktiva dagar och tjänster inom perioden', () => {
    const s = summarizePeriod(rows, '2026-12-01', '2026-12-02');
    expect(s.sales).toBe(8);
    expect(s.tb).toBe(3200);
    expect(s.activeDays).toBe(2);
    expect(s.services.brandkollen.sales).toBe(2);
    expect(s.services.konsumentkollen.sales).toBe(4);
    expect(s.unsplitSales).toBe(2);
    expect(s.avgTb).toBe(400);
  });

  it('snitt-TB är null när ingen TB är registrerad, aldrig 0', () => {
    const s = summarizePeriod([e('2026-12-01', { sales: 3, tb_sek: null as unknown as number })], '2026-12-01', '2026-12-01');
    expect(s.avgTb).toBeNull();
    expect(s.sales).toBe(3);
  });

  it('tom period ger noll aktiva dagar och inga NaN', () => {
    const s = summarizePeriod(rows, '2026-10-01', '2026-10-31');
    expect(s.activeDays).toBe(0);
    expect(s.sales).toBe(0);
    expect(s.avgTb).toBeNull();
  });
});

describe('comparePeriods', () => {
  it('markerar förbättringar och försämringar med procent', () => {
    const a = summarizePeriod(
      [e('2026-12-01', { sales: 10, tb_sek: 4000, brandkollen_sales: 10, brandkollen_tb: 4000 })],
      '2026-12-01',
      '2026-12-01',
    );
    const b = summarizePeriod(
      [e('2026-11-01', { sales: 8, tb_sek: 4800, brandkollen_sales: 8, brandkollen_tb: 4800 })],
      '2026-11-01',
      '2026-11-30',
    );
    const c = comparePeriods(a, b);
    expect(c.metrics.find((m) => m.key === 'sales')).toMatchObject({ delta: 2, direction: 'up' });
    expect(c.metrics.find((m) => m.key === 'tb')).toMatchObject({ delta: -800, direction: 'down' });
    expect(c.metrics.find((m) => m.key === 'sales')?.deltaPct).toBeCloseTo(0.25);
    expect(c.improved.some((t) => t.startsWith('Sälj per dag ökade'))).toBe(true);
    expect(c.worsened.some((t) => t.startsWith('TB per dag minskade'))).toBe(true);
  });

  it('ger ingen procentsats när basperioden är noll', () => {
    const a = summarizePeriod([e('2026-12-01', { sales: 3 })], '2026-12-01', '2026-12-01');
    const b = summarizePeriod([], '2026-11-01', '2026-11-30');
    const sales = comparePeriods(a, b).metrics.find((m) => m.key === 'sales');
    expect(sales?.deltaPct).toBeNull();
    expect(sales?.delta).toBe(3);
  });

  it('jämför TB endast när båda perioderna har registrerad TB', () => {
    const a = summarizePeriod([e('2026-12-01', { sales: 2, tb_sek: 1000 })], '2026-12-01', '2026-12-01');
    const b = summarizePeriod([e('2026-11-01', { sales: 5, tb_sek: null as unknown as number })], '2026-11-01', '2026-11-30');
    const tb = comparePeriods(a, b).metrics.find((m) => m.key === 'tb');
    expect(tb?.b).toBeNull();
    expect(tb?.delta).toBeNull();
    expect(tb?.direction).toBeNull();
  });

  it('jämför snitt-TB endast när båda perioderna har TB', () => {
    const a = summarizePeriod([e('2026-12-01', { sales: 2, tb_sek: 1000 })], '2026-12-01', '2026-12-01');
    const b = summarizePeriod([e('2026-11-01', { sales: 2, tb_sek: null as unknown as number })], '2026-11-01', '2026-11-30');
    const avg = comparePeriods(a, b).metrics.find((m) => m.key === 'avgTb');
    expect(avg?.delta).toBeNull();
    expect(avg?.direction).toBeNull();
  });

  it('visar tjänstförändringar per tjänst', () => {
    const a = summarizePeriod(
      [e('2026-12-01', { sales: 4, brandkollen_sales: 1, konsumentkollen_sales: 3, konsumentkollen_tb: 1500 })],
      '2026-12-01',
      '2026-12-01',
    );
    const b = summarizePeriod(
      [e('2026-11-01', { sales: 4, brandkollen_sales: 3, konsumentkollen_sales: 1, konsumentkollen_tb: 500 })],
      '2026-11-01',
      '2026-11-30',
    );
    const c = comparePeriods(a, b);
    const brand = c.services.find((s) => s.key === 'brandkollen');
    const kons = c.services.find((s) => s.key === 'konsumentkollen');
    expect(brand?.salesDelta).toBe(-2);
    expect(kons?.salesDelta).toBe(2);
    expect(kons?.tbDelta).toBe(1000);
    expect(brand?.tbDelta).toBeNull();
    expect(c.improved.some((t) => t.startsWith('Konsumentkollen: sälj per dag ökade med 2,0'))).toBe(true);
    expect(c.worsened.some((t) => t.startsWith('Brandkollen: sälj per dag minskade med 2,0'))).toBe(true);
  });

  it('bedömer inte totaler när perioderna har olika längd, utan per registrerad dag', () => {
    // A: 2 dagar, 10 sålda (5/dag). B: 12 dagar, 93 sålda (7,75/dag).
    const aRows = [e('2026-12-01', { sales: 5 }), e('2026-12-02', { sales: 5 })];
    const bRows = Array.from({ length: 12 }, (_, i) => e(`2026-11-${String(i + 1).padStart(2, '0')}`, { sales: i === 0 ? 17 : 6 }));
    const c = comparePeriods(summarizePeriod(aRows, '2026-12-01', '2026-12-02'), summarizePeriod(bRows, '2026-11-01', '2026-11-30'));
    expect(c.metrics.find((m) => m.key === 'sales')?.delta).toBe(-73); // 10 − 83
    expect(c.worsened.some((t) => t.startsWith('Sälj per dag minskade'))).toBe(true);
    expect(c.worsened.some((t) => t.startsWith('Sälj minskade'))).toBe(false);
  });

  it('lika sälj per dag ger ingen bedömning trots olika totaler', () => {
    const a = summarizePeriod([e('2026-12-01', { sales: 4 }), e('2026-12-02', { sales: 0 })], '2026-12-01', '2026-12-02');
    const b = summarizePeriod(
      [e('2026-11-01', { sales: 2 }), e('2026-11-02', { sales: 2 }), e('2026-11-03', { sales: 2 }), e('2026-11-04', { sales: 2 })],
      '2026-11-01',
      '2026-11-30',
    );
    const c = comparePeriods(a, b);
    expect(c.improved.some((t) => t.startsWith('Sälj'))).toBe(false);
    expect(c.worsened.some((t) => t.startsWith('Sälj'))).toBe(false);
  });

  it('lika värden ger ingen förbättring eller försämring', () => {
    const a = summarizePeriod([e('2026-12-01', { sales: 5, tb_sek: 2000 })], '2026-12-01', '2026-12-01');
    const b = summarizePeriod([e('2026-11-01', { sales: 5, tb_sek: 2000 })], '2026-11-01', '2026-11-30');
    const c = comparePeriods(a, b);
    expect(c.improved).toEqual([]);
    expect(c.worsened).toEqual([]);
  });
});

describe('buildTimeline', () => {
  it('dagsvy med tomma dagar som noll registreringar, inte som påhittade siffror', () => {
    const rows = [e('2026-12-01', { sales: 4, tb_sek: 1600 })];
    const t = buildTimeline(rows, '2026-12-01', '2026-12-03');
    expect(t.granularity).toBe('day');
    expect(t.buckets.map((b) => b.activeDays)).toEqual([1, 0, 0]);
    expect(t.buckets[0].sales).toBe(4);
  });

  it('veckovis för perioder längre än 31 dagar', () => {
    const t = buildTimeline([], '2026-10-01', '2026-11-30');
    expect(t.granularity).toBe('week');
    expect(t.buckets.length).toBeGreaterThan(4);
    expect(t.buckets.every((b) => b.activeDays === 0)).toBe(true);
  });

  it('tom eller omvänd period ger ingen tidslinje', () => {
    expect(buildTimeline([], '2026-12-05', '2026-12-01').buckets).toEqual([]);
  });
});
