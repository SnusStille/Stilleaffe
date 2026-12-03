/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Live Call Intelligence. Ren logik.
 *
 * Ett valt samtalsläge ger tre formuleringar, en rekommenderad följdfråga och
 * en övergång. Formuleringarna rankas efter användarens Sales DNA, men ett
 * förslag läggs aldrig till utanför det valda läget. Inget skrivs till biblioteket.
 * ------------------------------------------------------------------ */

import type { Phrase } from '@/lib/power-phrases';
import { radarFor, radarPhrases, RADAR_DEFS, type RadarSituationId } from '@/lib/power-phrases-radar';
import { followUpFromText } from '@/lib/power-phrases-followup';
import { situationSearch } from '@/lib/power-phrases-intelligence';
import { dnaScore, type SalesDna } from '@/lib/sales-dna';

export const LIVE_MODES: { id: LiveModeId; label: string; situation: RadarSituationId | null }[] = [
  { id: 'positiv', label: 'Positiv kund', situation: 'positiv' },
  { id: 'skeptisk', label: 'Skeptisk kund', situation: 'skeptisk' },
  { id: 'stressad', label: 'Stressad kund', situation: 'bradrask' },
  { id: 'pris', label: 'Prisinvändning', situation: 'dyrt' },
  { id: 'skydd', label: 'Har redan ID-skydd', situation: 'har-skydd' },
  { id: 'forstar', label: 'Förstår inte behovet', situation: 'forstar-inte' },
  { id: 'avsluta', label: 'Vill avsluta', situation: 'vill-avsluta' },
  { id: 'annat', label: 'Annat', situation: null },
];
export type LiveModeId = 'positiv' | 'skeptisk' | 'stressad' | 'pris' | 'skydd' | 'forstar' | 'avsluta' | 'annat';

export const LIVE_PHRASE_COUNT = 3;

export type LiveCall = {
  mode: LiveModeId;
  phrases: Phrase[];
  followUp: string;
  transition: string | null;
  /** Rubrik för nästa manusavsnitt, om det finns ett. */
  nextHeading: string | null;
  /** Visas när inget kunde hittas, i stället för att gissa. */
  empty: string | null;
};

export function liveCallFor(input: {
  mode: LiveModeId;
  all: Phrase[];
  dna: SalesDna;
  step?: number;
  note?: string;
  nextHeading?: string | null;
}): LiveCall {
  const { mode, all, dna, nextHeading = null } = input;
  const step = input.step ?? 0;
  const note = (input.note ?? '').trim();
  const meta = LIVE_MODES.find((m) => m.id === mode);
  const situation: RadarSituationId = meta?.situation ?? 'stannat';

  let candidates: Phrase[];
  if (meta?.situation) {
    const radar = radarPhrases(meta.situation, all);
    const search = situationSearch(RADAR_DEFS[meta.situation].query, all, { limit: 8, perCategory: 4, minRatio: 0.3 }).map((h) => h.phrase);
    candidates = dedupe([...radar, ...search]);
  } else if (note) {
    candidates = situationSearch(note, all, { limit: 8, perCategory: 4 }).map((h) => h.phrase);
  } else {
    candidates = radarPhrases('stannat', all);
  }

  // Sortera efter profil. Stabil sortering, så lika poäng behåller ordningen.
  const ranked = candidates
    .map((p, i) => ({ p, i, s: dnaScore(p.id, p.tone, dna) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p)
    .slice(0, LIVE_PHRASE_COUNT);

  const radar = radarFor(situation, step, all);
  const followUp = meta?.situation || !note ? radar.followUp : followUpFromText(note, step).follow;

  return {
    mode,
    phrases: ranked,
    followUp,
    transition: radar.bridge?.text ?? null,
    nextHeading,
    empty: ranked.length === 0 ? 'Inga träffar. Prova ett annat ord eller välj ett läge.' : null,
  };
}

function dedupe(list: Phrase[]): Phrase[] {
  const seen = new Set<string>();
  return list.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}
