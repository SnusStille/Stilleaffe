import { describe, expect, it } from 'vitest';
import {
  SERVICE_SHARE_SHIFT_PTS,
  SERVICE_TREND_MIN_UNITS,
  buildServiceIntelligence,
} from '@/lib/service-intelligence';
import type { Entry } from '@/lib/types';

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

describe('buildServiceIntelligence — grunddata', () => {
  it('summerar per tjänst och räknar ej uppdelat separat', () => {
    const cur = [
      e('2026-12-01', { sales: 6, tb_sek: 2400, brandkollen_sales: 2, brandkollen_tb: 960, konsumentkollen_sales: 4, konsumentkollen_tb: 1440 }),
      e('2026-12-02', { sales: 2, tb_sek: 800 }), // ej uppdelad
    ];
    const r = buildServiceIntelligence({ current: cur, previous: [] });
    const brand = r.rows.find((x) => x.key === 'brandkollen')!;
    const kons = r.rows.find((x) => x.key === 'konsumentkollen')!;
    expect(brand.sales).toBe(2);
    expect(kons.sales).toBe(4);
    expect(brand.avgTb).toBe(480);
    expect(kons.avgTb).toBe(360);
    expect(r.totals.sales).toBe(8);
    expect(r.totals.unsplitSales).toBe(2);
    expect(brand.shareOfSales).toBeCloseTo(2 / 8);
  });

  it('räknar aldrig okänd TB som 0 i snitt-TB', () => {
    const cur = [
      e('2026-12-01', { sales: 3, brandkollen_sales: 3, brandkollen_tb: null }),
      e('2026-12-02', { sales: 2, brandkollen_sales: 2, brandkollen_tb: 1000 }),
    ];
    const brand = buildServiceIntelligence({ current: cur, previous: [] }).rows.find((x) => x.key === 'brandkollen')!;
    expect(brand.sales).toBe(5);
    expect(brand.tbKnownSales).toBe(2);
    expect(brand.avgTb).toBe(500);
  });

  it('ger null för snitt-TB när ingen TB är registrerad', () => {
    const cur = [e('2026-12-01', { sales: 3, bolagskollen_sales: 3, bolagskollen_tb: null })];
    const bolag = buildServiceIntelligence({ current: cur, previous: [] }).rows.find((x) => x.key === 'bolagskollen')!;
    expect(bolag.avgTb).toBeNull();
    expect(bolag.shareOfTb).toBeNull();
  });

  it('tom period ger inga observationer och inga NaN', () => {
    const r = buildServiceIntelligence({ current: [], previous: [] });
    expect(r.observations).toEqual([]);
    for (const row of r.rows) {
      expect(row.shareOfSales).toBeNull();
      expect(Number.isNaN(row.sales)).toBe(false);
    }
  });
});

describe('buildServiceIntelligence — observationer', () => {
  it('pekar ut tjänsten med störst TB, bara vid tydligt ledarskap', () => {
    const cur = [
      e('2026-12-01', { sales: 5, brandkollen_sales: 2, brandkollen_tb: 1000, konsumentkollen_sales: 3, konsumentkollen_tb: 600 }),
    ];
    const top = buildServiceIntelligence({ current: cur, previous: [] }).observations.find((o) => o.kind === 'top_tb');
    expect(top?.service).toBe('brandkollen');
  });

  it('visar ingen toppobservation vid lika TB', () => {
    const cur = [
      e('2026-12-01', { sales: 2, brandkollen_sales: 1, brandkollen_tb: 500, konsumentkollen_sales: 1, konsumentkollen_tb: 500 }),
    ];
    const obs = buildServiceIntelligence({ current: cur, previous: [] }).observations;
    expect(obs.some((o) => o.kind === 'top_tb')).toBe(false);
  });

  it('visar ingen trend när underlaget är för litet', () => {
    const prev = [e('2026-11-01', { sales: 1, brandkollen_sales: 1 })];
    const cur = [e('2026-12-01', { sales: 6, brandkollen_sales: 6 })];
    const r = buildServiceIntelligence({ current: cur, previous: prev });
    const brand = r.rows.find((x) => x.key === 'brandkollen')!;
    expect(brand.salesDeltaPct).toBeNull();
    expect(r.observations.some((o) => o.kind === 'fastest_growth')).toBe(false);
  });

  it('pekar ut snabbast växande tjänst när båda perioderna har tillräckligt underlag', () => {
    const n = SERVICE_TREND_MIN_UNITS;
    const prev = [e('2026-11-01', { sales: 2 * n, brandkollen_sales: n, konsumentkollen_sales: n })];
    const cur = [e('2026-12-01', { sales: 2 * n + 3, brandkollen_sales: n, konsumentkollen_sales: n + 3 })];
    const r = buildServiceIntelligence({ current: cur, previous: prev });
    const fast = r.observations.find((o) => o.kind === 'fastest_growth');
    expect(fast?.service).toBe('konsumentkollen');
    expect(fast?.evidence).toContain('+');
  });

  it('påstår inte snabbast växande vid litet underlag (4 mot 3 enheter)', () => {
    const prev = [e('2026-11-01', { sales: 3, konsumentkollen_sales: 3 })];
    const cur = [e('2026-12-01', { sales: 4, konsumentkollen_sales: 4 })];
    const r = buildServiceIntelligence({ current: cur, previous: prev });
    expect(r.observations.some((o) => o.kind === 'fastest_growth')).toBe(false);
  });

  it('flaggar förskjutning i andel när den är märkbar', () => {
    // Bolagskollen: 30 % → 50 % (+20 pts). Brand och Kons: −10 pts var.
    const prev = [e('2026-11-01', { sales: 20, brandkollen_sales: 8, konsumentkollen_sales: 6, bolagskollen_sales: 6 })];
    const cur = [e('2026-12-01', { sales: 20, brandkollen_sales: 6, konsumentkollen_sales: 4, bolagskollen_sales: 10 })];
    const shift = buildServiceIntelligence({ current: cur, previous: prev }).observations.find((o) => o.kind === 'share_shift');
    expect(shift?.service).toBe('bolagskollen');
    expect(shift?.title).toContain('ökat');
    expect(SERVICE_SHARE_SHIFT_PTS).toBeGreaterThan(0);
  });

  it('ignorerar liten andelsförändring', () => {
    const prev = [e('2026-11-01', { sales: 20, brandkollen_sales: 10, bolagskollen_sales: 10 })];
    const cur = [e('2026-12-01', { sales: 20, brandkollen_sales: 10, bolagskollen_sales: 10 })];
    const obs = buildServiceIntelligence({ current: cur, previous: prev }).observations;
    expect(obs.some((o) => o.kind === 'share_shift')).toBe(false);
  });

  it('varnar när stor del av försäljningen saknar uppdelning', () => {
    const cur = [e('2026-12-01', { sales: 10 }), e('2026-12-02', { sales: 10, brandkollen_sales: 2 })];
    const unsplit = buildServiceIntelligence({ current: cur, previous: [] }).observations.find((o) => o.kind === 'unsplit');
    expect(unsplit?.tone).toBe('warn');
    expect(unsplit?.evidence).toContain('18 av 20');
  });

  it('visar högst fyra observationer', () => {
    const prev = [e('2026-11-01', { sales: 12, brandkollen_sales: 4, konsumentkollen_sales: 4, bolagskollen_sales: 4 })];
    const cur = [e('2026-12-01', { sales: 30, brandkollen_sales: 3, konsumentkollen_sales: 3, bolagskollen_sales: 3, brandkollen_tb: 1000, konsumentkollen_tb: 2000 })];
    expect(buildServiceIntelligence({ current: cur, previous: prev }).observations.length).toBeLessThanOrEqual(4);
  });
});
