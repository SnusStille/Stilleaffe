/* ------------------------------------------------------------------ *
 * Manager Intelligence — proaktiv insiktsfeed för chefer.
 *
 * Slår samman två befintliga, testade motorer till EN prioriterad lista:
 *   1. detectSalesAnomalies  (lib/next-evolution) — statistiska avvikelser:
 *      team-tempo, TB-erosion, volymskiften. Klassificerade som
 *      faktiskt problem / positiv prestationstopp / statistisk varians.
 *   2. buildTeamInsights     (lib/analysis) — regelbaserade teaminsikter:
 *      registreringstäckning, jämn toppstrid, pace-skillnader, WoW-trend.
 *
 * Allt bygger på registrerade sales_entries + mål. Inga AI-anrop, inga
 * antaganden om dagar utan registrering. Endast avsett för manager-rollen.
 * ------------------------------------------------------------------ */

import { buildTeamInsights, type InsightTone, type MemberLike } from './analysis';
import { detectSalesAnomalies } from './next-evolution';
import type { HeroBaseVerificationStatus, MonthlyGoalRow, TeamMember } from './types';

export type ManagerFeedItem = {
  id: string;
  tone: InsightTone;
  /** Kort etikett, t.ex. "Faktiskt problem" / "Styrka". */
  label: string;
  title: string;
  body: string;
  weight: number;
};

const CLASSIFICATION_TONE: Record<string, InsightTone> = {
  actual_issue: 'warn',
  positive_surge: 'good',
  statistical_variance: 'info',
};

const CLASSIFICATION_LABEL: Record<string, string> = {
  actual_issue: 'Att agera på',
  positive_surge: 'Positiv avvikelse',
  statistical_variance: 'Att bevaka',
};

export const MANAGER_TONE_LABEL: Record<InsightTone, string> = {
  good: 'Styrka',
  warn: 'Att se över',
  info: 'Mönster',
};

export function buildManagerInsightFeed(params: {
  members: MemberLike[];
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
  maxItems?: number;
}): ManagerFeedItem[] {
  const { members, sellers, monthlyGoals, monthKey, heroBaseStatus, today, maxItems = 6 } = params;
  const feed: ManagerFeedItem[] = [];
  const seen = new Set<string>();

  // 1. Statistiska avvikelser först — de är tidskänsliga och klassificerade.
  for (const a of detectSalesAnomalies({ sellers, monthlyGoals, monthKey, heroBaseStatus, today })) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    feed.push({
      id: a.id,
      tone: CLASSIFICATION_TONE[a.classification] ?? 'info',
      label: CLASSIFICATION_LABEL[a.classification] ?? a.classificationLabel,
      title: a.title,
      body: `${a.whyDetected} ${a.actionTip}`.trim(),
      // Faktiska problem tyngst, positiva surges näst, varians sist.
      weight: a.classification === 'actual_issue' ? 100 : a.classification === 'positive_surge' ? 80 : 50,
    });
  }

  // 2. Regelbaserade teaminsikter (täckning, toppstrid, pace, WoW).
  for (const i of buildTeamInsights(members, monthKey, today)) {
    if (seen.has(i.id)) continue;
    seen.add(i.id);
    feed.push({ id: i.id, tone: i.tone, label: MANAGER_TONE_LABEL[i.tone], title: i.title, body: i.body, weight: i.weight });
  }

  return feed.sort((a, b) => b.weight - a.weight).slice(0, Math.max(1, maxItems));
}
