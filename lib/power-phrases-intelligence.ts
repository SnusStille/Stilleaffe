/* ------------------------------------------------------------------ *
 * Power Phrases 4.0 — 04. Phrase Intelligence
 *
 * Bygger ovanpå den befintliga sökningen. Den förstår vad säljaren behöver
 * (en avsikt, t.ex. "pris" eller "tid") och lyfter formuleringar från de
 * kategorier som brukar passa. Svaga träffar sorteras bort, så att relevans
 * prioriteras framför mängd.
 * ------------------------------------------------------------------ */

import { PP_LIBRARY, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import { fold, queryTokens, searchPhrases } from '@/lib/power-phrases-search';

type Intent = {
  id: string;
  label: string;
  triggers: string[];
  /** Extra poäng per kategori när avsikten hittas i sökningen. */
  boosts: Partial<Record<PhraseCategoryId, number>>;
};

export const INTENTS: Intent[] = [
  {
    id: 'pris',
    label: 'Pris',
    triggers: ['dyr', 'dyrt', 'pris', 'kostar', 'kostnad', 'billig', 'billigt', 'betala', 'budget', 'rimlig'],
    boosts: { invandningar: 3, behovsfragor: 2, avslut: 2, forklaringar: 1 },
  },
  {
    id: 'tid',
    label: 'Tid',
    triggers: ['tid', 'hinner', 'stressad', 'stressat', 'brattom', 'senare', 'upptagen'],
    boosts: { avslut: 3, oppningar: 2 },
  },
  {
    id: 'skepsis',
    label: 'Förtroende',
    triggers: ['skeptisk', 'skeptiskt', 'lita', 'litar', 'bluff', 'bedragare', 'lurad', 'ifragasatt', 'misstro'],
    boosts: { invandningar: 3, forklaringar: 2 },
  },
  {
    id: 'skydd',
    label: 'Befintligt skydd',
    triggers: ['skydd', 'idskydd', 'forsakring', 'hemforsakring', 'redan'],
    boosts: { behovsfragor: 2, forklaringar: 2, invandningar: 1 },
  },
  {
    id: 'forstaelse',
    label: 'Förståelse',
    triggers: ['forsta', 'forstar', 'forstod', 'forklara', 'begripa', 'betyder', 'kapning'],
    boosts: { forklaringar: 3, behovsfragor: 1 },
  },
  {
    id: 'fundering',
    label: 'Fundering',
    triggers: ['fundera', 'tanka', 'tveka', 'tvekar', 'osaker', 'betanketid'],
    boosts: { invandningar: 2, avslut: 2 },
  },
];

function tokenMatches(token: string, trigger: string): boolean {
  const t = fold(trigger);
  return token === t || (token.length >= 4 && t.length >= 4 && (token.startsWith(t) || t.startsWith(token)));
}

/** Vilka avsikter som finns i söksträngen. */
export function detectIntents(query: string): Intent[] {
  const tokens = queryTokens(query);
  return INTENTS.filter((i) => tokens.some((tok) => i.triggers.some((t) => tokenMatches(tok, t))));
}

export type SituationHit = { phrase: Phrase; score: number; intents: string[] };

export type SituationOptions = {
  /** Högst så många formuleringar totalt. */
  limit?: number;
  /** Högst så många från samma kategori, så att resultatet visar flera vinklar. */
  perCategory?: number;
  /** Andel av bästa poäng som en träff måste nå för att visas. */
  minRatio?: number;
  /** Extra poäng för formuleringar som passar valt samtalsläge (kundtyp). */
  bonus?: (p: Phrase) => number;
};

/**
 * Hittar formuleringar för en situation. Returnerar färre träffar hellre än
 * svaga träffar. Tom lista om söksträngen inte matchar något alls.
 */
export function situationSearch(query: string, phrases: Phrase[] = PP_LIBRARY, opts: SituationOptions = {}): SituationHit[] {
  const limit = opts.limit ?? 6;
  const perCategory = opts.perCategory ?? 2;
  const minRatio = opts.minRatio ?? 0.5;
  const bonus = opts.bonus ?? (() => 0);

  const lexical = searchPhrases(query, phrases, phrases.length);
  if (lexical.length === 0) return [];

  const intents = detectIntents(query);
  const boostFor = (cat: PhraseCategoryId) => intents.reduce((sum, i) => sum + (i.boosts[cat] ?? 0), 0);

  const scored = lexical
    .map((h) => ({
      phrase: h.phrase,
      score: h.score + boostFor(h.phrase.category) + bonus(h.phrase),
      intents: intents.map((i) => i.id),
    }))
    .sort((a, b) => b.score - a.score);

  const top = scored[0].score;
  const threshold = Math.max(3, top * minRatio);
  const counts = new Map<PhraseCategoryId, number>();
  const out: SituationHit[] = [];
  for (const h of scored) {
    if (h.score < threshold) break;
    const n = counts.get(h.phrase.category) ?? 0;
    if (n >= perCategory) continue;
    counts.set(h.phrase.category, n + 1);
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}
