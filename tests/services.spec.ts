import { describe, expect, it } from 'vitest';
import { aggregate, buildMonthCsv, productSplit, PRODUCT_LABEL } from '@/lib/calc';
import { SERVICE_KEYS, SERVICE_LABEL, avgTbPerUnit, hasServiceSplit, serviceSalesSum, serviceTotals } from '@/lib/services';
import type { Entry } from '@/lib/types';

const GOALS = { daily_sales: 7, weekly_sales: 35, monthly_sales: 140, daily_tb: 3000, weekly_tb: 15000, monthly_tb: 60000 } as any;

function entry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 400,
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
  } as Entry;
}

describe('service model (Brandkollen · Konsumentkollen · Bolagskollen)', () => {
  it('lists the three services in a fixed order with Swedish labels', () => {
    expect(SERVICE_KEYS).toEqual(['brandkollen', 'konsumentkollen', 'bolagskollen']);
    expect(SERVICE_LABEL.bolagskollen).toBe('Bolagskollen');
    expect(PRODUCT_LABEL.bolagskollen).toBe('Bolagskollen');
  });

  it('treats null as "not split", not as zero', () => {
    expect(hasServiceSplit(entry('2026-11-01', 5))).toBe(false);
    expect(hasServiceSplit(entry('2026-11-01', 5, { bolagskollen_sales: 0 }))).toBe(true);
    expect(hasServiceSplit(entry('2026-11-01', 5, { bolagskollen_sales: 2 }))).toBe(true);
  });

  it('sums service sales across all three services', () => {
    const e = entry('2026-11-01', 10, { brandkollen_sales: 3, konsumentkollen_sales: 2, bolagskollen_sales: 4 });
    expect(serviceSalesSum(e)).toBe(9);
  });

  it('serviceTotals returns sales and TB per service, missing values as 0', () => {
    const totals = serviceTotals([
      entry('2026-11-01', 10, { brandkollen_sales: 3, brandkollen_tb: 1200, bolagskollen_sales: 4, bolagskollen_tb: 2000 }),
      entry('2026-11-02', 5, { konsumentkollen_sales: 5, konsumentkollen_tb: 1500 }),
    ]);
    expect(totals.brandkollen).toEqual({ sales: 3, tb: 1200 });
    expect(totals.konsumentkollen).toEqual({ sales: 5, tb: 1500 });
    expect(totals.bolagskollen).toEqual({ sales: 4, tb: 2000 });
  });

  it('avgTbPerUnit is null without sales and rounds otherwise', () => {
    expect(avgTbPerUnit(0, 0)).toBeNull();
    expect(avgTbPerUnit(3, 1000)).toBe(333);
  });
});

describe('product split with Bolagskollen', () => {
  it('counts Bolagskollen as a split and keeps historical rows as Ej uppdelat', () => {
    const rows = [
      entry('2026-11-01', 10, { brandkollen_sales: 3, konsumentkollen_sales: 2, bolagskollen_sales: 4 }),
      entry('2026-11-02', 5), // historik utan delning
    ];
    const split = productSplit(rows);
    expect(split.brandSales).toBe(3);
    expect(split.konsSales).toBe(2);
    expect(split.bolagSales).toBe(4);
    expect(split.unsplitSales).toBe(1 + 5); // 10 - 9 uppdelat + 5 helt odelat
    expect(split.splitEntries).toBe(1);
    expect(split.totalEntries).toBe(2);
  });

  it('a row with only Bolagskollen split is not counted as unsplit sales', () => {
    const split = productSplit([entry('2026-11-01', 6, { bolagskollen_sales: 6 })]);
    expect(split.bolagSales).toBe(6);
    expect(split.unsplitSales).toBe(0);
  });

  it('aggregate exposes Bolagskollen sales and TB alongside the other services', () => {
    const agg = aggregate([
      entry('2026-11-01', 10, { brandkollen_sales: 3, bolagskollen_sales: 4, bolagskollen_tb: 2400 }),
      entry('2026-11-02', 5),
    ]);
    expect(agg.bolagSales).toBe(4);
    expect(agg.bolagTb).toBe(2400);
    expect(agg.splitEntries).toBe(1);
    expect(agg.unsplitSales).toBe(15 - 7);
  });

  it('historical rows without any split stay unsplit and are not reclassified', () => {
    const split = productSplit([entry('2026-01-05', 8), entry('2026-01-06', 4)]);
    expect(split.unsplitSales).toBe(12);
    expect(split.bolagSales).toBe(0);
    expect(split.brandSales).toBe(0);
    expect(split.splitEntries).toBe(0);
  });
});

describe('CSV with Bolagskollen', () => {
  it('exports Bolagskollen sales and TB, empty when not split', () => {
    const members = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: GOALS,
        entries: [
          entry('2026-11-02', 10, { brandkollen_sales: 3, bolagskollen_sales: 4, bolagskollen_tb: 2400 }),
          entry('2026-11-03', 2),
        ],
      },
    ];
    const csv = buildMonthCsv('2026-11', members);
    const lines = csv.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines[0]).toBe('datum;säljare;sälj;tb_sek;brandkollen_sälj;konsumentkollen_sälj;bolagskollen_sälj;brandkollen_tb;konsumentkollen_tb;bolagskollen_tb;timmar;anteckning');
    expect(lines[1]).toBe('2026-11-02;Stille;10;4000;3;;4;;;2400;8;');
    expect(lines[2]).toBe('2026-11-03;Stille;2;800;;;;;;;8;');
  });
});
