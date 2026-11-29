import { MOOD_EMOJI, MOOD_LABEL } from './calc';
import type { Entry } from './types';

export type TagImpact = {
  tag: string;
  count: number;
  avgSales: number;
  avgTb: number;
  liftPct: number;
};

export type MoodImpact = {
  mood: string;
  emoji: string;
  label: string;
  count: number;
  avgSales: number;
  avgTb: number;
  liftPct: number;
};

export type ShiftNoteItem = {
  id: number;
  entry_date: string;
  sales: number;
  tb_sek: number;
  mood: string | null;
  rating: number | null;
  tags: string[];
  note: string | null;
  seller_username: string;
};

export type WinPatternsSummary = {
  totalDays: number;
  baselineAvgSales: number;
  tagImpacts: TagImpact[];
  moodImpacts: MoodImpact[];
  ratingComparison: {
    highCount: number;
    highAvgSales: number;
    lowCount: number;
    lowAvgSales: number;
    diffPct: number;
  } | null;
  productUnitEconomics: {
    brandDeals: number;
    brandAvgTb: number | null;
    konsDeals: number;
    konsAvgTb: number | null;
  };
  recentNotes: ShiftNoteItem[];
  hasPatternData: boolean;
};

/**
 * Extracts honest, minimum-sample-guarded correlations from the seller's
 * logged tags, moods, 1-5 day ratings, product splits, and shift notes.
 */
export function analyzeWinPatterns(entries: Entry[]): WinPatternsSummary {
  const sorted = entries.slice().sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  const totalDays = sorted.length;
  const baselineAvgSales =
    totalDays > 0
      ? Number((sorted.reduce((s, e) => s + Number(e.sales || 0), 0) / totalDays).toFixed(1))
      : 0;

  // 1. Tag lift analysis (only tags appearing >= 2 days)
  const tagMap = new Map<string, { count: number; sales: number; tb: number }>();
  for (const e of sorted) {
    const uniqueTags = new Set(
      (Array.isArray(e.tags) ? e.tags : [])
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean),
    );
    for (const tag of uniqueTags) {
      const prev = tagMap.get(tag) || { count: 0, sales: 0, tb: 0 };
      tagMap.set(tag, {
        count: prev.count + 1,
        sales: prev.sales + Number(e.sales || 0),
        tb: prev.tb + Number(e.tb_sek || 0),
      });
    }
  }

  const tagImpacts: TagImpact[] = [];
  for (const [tag, agg] of tagMap.entries()) {
    if (agg.count < 2) continue;
    const avgSales = Number((agg.sales / agg.count).toFixed(1));
    const avgTb = Math.round(agg.tb / agg.count);
    const liftPct =
      baselineAvgSales > 0 ? Math.round(((avgSales - baselineAvgSales) / baselineAvgSales) * 100) : 0;
    tagImpacts.push({ tag, count: agg.count, avgSales, avgTb, liftPct });
  }
  tagImpacts.sort((a, b) => b.liftPct - a.liftPct || b.avgSales - a.avgSales);

  // 2. Mood correlation (only moods appearing >= 2 days)
  const moodMap = new Map<string, { count: number; sales: number; tb: number }>();
  for (const e of sorted) {
    const m = e.mood ? String(e.mood).trim().toLowerCase() : '';
    if (!m) continue;
    const prev = moodMap.get(m) || { count: 0, sales: 0, tb: 0 };
    moodMap.set(m, {
      count: prev.count + 1,
      sales: prev.sales + Number(e.sales || 0),
      tb: prev.tb + Number(e.tb_sek || 0),
    });
  }

  const moodImpacts: MoodImpact[] = [];
  for (const [mood, agg] of moodMap.entries()) {
    if (agg.count < 2) continue;
    const avgSales = Number((agg.sales / agg.count).toFixed(1));
    const avgTb = Math.round(agg.tb / agg.count);
    const liftPct =
      baselineAvgSales > 0 ? Math.round(((avgSales - baselineAvgSales) / baselineAvgSales) * 100) : 0;
    moodImpacts.push({
      mood,
      emoji: MOOD_EMOJI[mood] || '🙂',
      label: MOOD_LABEL[mood] || mood,
      count: agg.count,
      avgSales,
      avgTb,
      liftPct,
    });
  }
  moodImpacts.sort((a, b) => b.avgSales - a.avgSales);

  // 3. Rating 4–5 vs 1–3 comparison (when >= 2 in each bucket)
  const highRated = sorted.filter((e) => e.rating != null && Number(e.rating) >= 4);
  const lowRated = sorted.filter((e) => e.rating != null && Number(e.rating) <= 3);
  let ratingComparison: WinPatternsSummary['ratingComparison'] = null;
  if (highRated.length >= 2 && lowRated.length >= 2) {
    const highAvgSales = Number(
      (highRated.reduce((s, e) => s + Number(e.sales || 0), 0) / highRated.length).toFixed(1),
    );
    const lowAvgSales = Number(
      (lowRated.reduce((s, e) => s + Number(e.sales || 0), 0) / lowRated.length).toFixed(1),
    );
    const diffPct =
      lowAvgSales > 0 ? Math.round(((highAvgSales - lowAvgSales) / lowAvgSales) * 100) : 0;
    ratingComparison = {
      highCount: highRated.length,
      highAvgSales,
      lowCount: lowRated.length,
      lowAvgSales,
      diffPct,
    };
  }

  // 4. Product unit economics (average TB per deal for Brandkollen vs Konsumentkollen)
  let brandDeals = 0;
  let brandTb = 0;
  let konsDeals = 0;
  let konsTb = 0;
  for (const e of sorted) {
    if (e.brandkollen_sales != null && e.brandkollen_tb != null && Number(e.brandkollen_sales) > 0) {
      brandDeals += Number(e.brandkollen_sales);
      brandTb += Number(e.brandkollen_tb);
    }
    if (e.konsumentkollen_sales != null && e.konsumentkollen_tb != null && Number(e.konsumentkollen_sales) > 0) {
      konsDeals += Number(e.konsumentkollen_sales);
      konsTb += Number(e.konsumentkollen_tb);
    }
  }
  const productUnitEconomics = {
    brandDeals,
    brandAvgTb: brandDeals > 0 ? Math.round(brandTb / brandDeals) : null,
    konsDeals,
    konsAvgTb: konsDeals > 0 ? Math.round(konsTb / konsDeals) : null,
  };

  // 5. Recent shift notes / reflections (only entries with written notes)
  const recentNotes: ShiftNoteItem[] = sorted
    .filter((e) => e.note && e.note.trim().length > 0)
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      entry_date: e.entry_date,
      sales: Number(e.sales || 0),
      tb_sek: Number(e.tb_sek || 0),
      mood: e.mood ?? null,
      rating: e.rating ?? null,
      tags: Array.isArray(e.tags) ? e.tags : [],
      note: e.note!.trim(),
      seller_username: e.seller_username,
    }));

  const hasPatternData =
    tagImpacts.length > 0 ||
    moodImpacts.length > 0 ||
    ratingComparison !== null ||
    productUnitEconomics.brandAvgTb !== null ||
    productUnitEconomics.konsAvgTb !== null ||
    recentNotes.length > 0;

  return {
    totalDays,
    baselineAvgSales,
    tagImpacts,
    moodImpacts,
    ratingComparison,
    productUnitEconomics,
    recentNotes,
    hasPatternData,
  };
}
