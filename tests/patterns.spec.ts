import { describe, expect, it } from 'vitest';
import { analyzeWinPatterns } from '@/lib/patterns';
import type { Entry } from '@/lib/types';

function mkEntry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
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
    ...extra,
  };
}

describe('analyzeWinPatterns', () => {
  it('computes tag lift, mood correlation, rating spread, unit TB and recent notes honestly', () => {
    const entries = [
      mkEntry('2026-11-10', 10, { tags: ['Tidig start'], mood: 'fire', rating: 5, brandkollen_sales: 5, brandkollen_tb: 2500, note: 'Stark morgon' }),
      mkEntry('2026-11-11', 10, { tags: ['tidig start'], mood: 'fire', rating: 4, konsumentkollen_sales: 5, konsumentkollen_tb: 1750 }),
      mkEntry('2026-11-12', 4, { tags: ['tuff dag'], mood: 'tired', rating: 2, note: 'Många obesvarade' }),
      mkEntry('2026-11-13', 4, { tags: ['tuff dag', 'unik-enkel'], mood: 'tired', rating: 3 }),
    ];

    const res = analyzeWinPatterns(entries);
    expect(res.hasPatternData).toBe(true);
    expect(res.baselineAvgSales).toBe(7);

    // 'unik-enkel' appeared once -> filtered out; 'tidig start' (10) & 'tuff dag' (4) stay
    expect(res.tagImpacts.map((t) => t.tag)).toEqual(['tidig start', 'tuff dag']);
    expect(res.tagImpacts[0].avgSales).toBe(10);
    expect(res.tagImpacts[0].liftPct).toBe(43);

    expect(res.moodImpacts.map((m) => m.mood)).toEqual(['fire', 'tired']);
    expect(res.ratingComparison?.highAvgSales).toBe(10);
    expect(res.ratingComparison?.lowAvgSales).toBe(4);
    expect(res.ratingComparison?.diffPct).toBe(150);

    expect(res.productUnitEconomics.brandAvgTb).toBe(500);
    expect(res.productUnitEconomics.konsAvgTb).toBe(350);
    expect(res.recentNotes[0].note).toBe('Många obesvarade'); // newest first
  });

  it('returns hasPatternData=false when entries lack tags, moods, ratings, split TB, and notes', () => {
    const res = analyzeWinPatterns([mkEntry('2026-11-10', 7), mkEntry('2026-11-11', 8)]);
    expect(res.hasPatternData).toBe(false);
    expect(res.tagImpacts).toEqual([]);
    expect(res.moodImpacts).toEqual([]);
    expect(res.ratingComparison).toBeNull();
  });
});
