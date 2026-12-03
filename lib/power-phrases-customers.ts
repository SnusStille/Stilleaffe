/* ------------------------------------------------------------------ *
 * Power Phrases 4.0 — 01. Kundpsykologi: anpassa samtalet
 *
 * Kundtyperna är ett stöd för säljaren: hur man formulerar sig när samtalet
 * känns på ett visst sätt. De är inte en etikett på personen. Inga uppgifter
 * om kunden lagras, och valet gäller bara för den aktuella sessionen.
 * ------------------------------------------------------------------ */

import type { Phrase, PhraseCategoryId, PhraseSituation, PhraseTone } from '@/lib/power-phrases';

export const CUSTOMER_TYPE_IDS = [
  'skeptisk',
  'pratglad',
  'stressad',
  'analytisk',
  'skamtsam',
  'kortfattad',
  'osaker',
  'ointresserad',
] as const;

export type CustomerTypeId = (typeof CUSTOMER_TYPE_IDS)[number];

export type CustomerType = {
  id: CustomerTypeId;
  label: string;
  /** Så kan säljaren anpassa tonläge och kommunikation. Beskriver ett samtalsläge, inte personen. */
  guidance: string;
  /** Tonlägen som ofta passar bra i samtalet. */
  tones: PhraseTone[];
  /** Situationer som ofta passar bra i samtalet. */
  situations: PhraseSituation[];
  /** Kategorier som ofta passar bra i samtalet. */
  categories: PhraseCategoryId[];
};

export const CUSTOMER_TYPES: CustomerType[] = [
  {
    id: 'skeptisk',
    label: 'Den skeptiska',
    guidance:
      'Ge tid för frågor och visa underlag. Svara konkret på det som frågas, och pressa inte fram ett beslut i det här samtalet.',
    tones: ['empatisk', 'tydlig', 'professionell'],
    situations: ['skeptisk', 'id-kapning', 'lasa-sjalv', 'varde'],
    categories: ['invandningar', 'forklaringar'],
  },
  {
    id: 'pratglad',
    label: 'Den pratglada',
    guidance:
      'Låt samtalet få ta plats. Styr tillbaka med korta sammanfattningar och en fråga i taget, så att det viktigaste inte drunknar.',
    tones: ['avslappnad', 'skamtsam', 'empatisk'],
    situations: ['oppning', 'personligt', 'behov'],
    categories: ['oppningar', 'skamtsamma', 'behovsfragor'],
  },
  {
    id: 'stressad',
    label: 'Den stressade',
    guidance:
      'Börja med det viktigaste och håll det kort. Erbjud gärna att ringa tillbaka vid ett bättre tillfälle, så att det känns enkelt att säga ja.',
    tones: ['direkt', 'tydlig', 'empatisk'],
    situations: ['ingen-tid', 'avslut', 'uppfoljning'],
    categories: ['oppningar', 'avslut'],
  },
  {
    id: 'analytisk',
    label: 'Den analytiska',
    guidance:
      'Gå igenom sakerna i ordning och förklara hur de hänger ihop. Använd bara siffror och villkor som du kan stå för.',
    tones: ['professionell', 'tydlig'],
    situations: ['id-kapning', 'varde', 'lasa-sjalv'],
    categories: ['forklaringar', 'invandningar'],
  },
  {
    id: 'skamtsam',
    label: 'Den skämtsamma',
    guidance:
      'Haka på humorn en stund och gå sedan över till sak när det passar. Skämta aldrig på kundens bekostnad.',
    tones: ['skamtsam', 'avslappnad'],
    situations: ['skamt', 'personligt', 'oppning'],
    categories: ['skamtsamma', 'oppningar'],
  },
  {
    id: 'kortfattad',
    label: 'Den kortfattade',
    guidance:
      'Håll meningarna korta och gå direkt till nästa steg. Ett långt svar kan kännas tungt, även när det är välment.',
    tones: ['direkt', 'tydlig'],
    situations: ['avslut', 'ingen-tid', 'behov'],
    categories: ['behovsfragor', 'avslut'],
  },
  {
    id: 'osaker',
    label: 'Den osäkra',
    guidance:
      'Ta ett lugnt tempo, ge ett val i taget och förklara vad som händer härnäst. Det hjälper när någon inte vet vad som är normalt.',
    tones: ['empatisk', 'avslappnad', 'tydlig'],
    situations: ['oppning', 'varde', 'lasa-sjalv'],
    categories: ['oppningar', 'forklaringar'],
  },
  {
    id: 'ointresserad',
    label: 'Den ointresserade',
    guidance:
      'Var kort och relevant. Fråga vad som skulle göra samtalet värt tiden, och respektera ett nej utan att argumentera emot.',
    tones: ['direkt', 'avslappnad'],
    situations: ['ingen-tid', 'aldrig-drabbad', 'avslut'],
    categories: ['oppningar', 'avslut'],
  },
];

export const CUSTOMER_DISCLAIMER =
  'Det här är ett stöd för hur du formulerar dig i samtalet. Det säger inget om personen du pratar med.';

export function customerType(id: string | null | undefined): CustomerType | null {
  return CUSTOMER_TYPES.find((c) => c.id === id) ?? null;
}

/** Hur väl en formulering passar valt samtalsläge. Högre är bättre. */
export function customerFitScore(phrase: Phrase, type: CustomerType): number {
  let score = 0;
  if (type.tones.includes(phrase.tone)) score += 3;
  if (type.situations.includes(phrase.situation)) score += 3;
  if (type.categories.includes(phrase.category)) score += 2;
  return score;
}

/**
 * Prioriterar formuleringar som passar samtalsläget. Ingen formulering döljs:
 * de bästa kommer först, och ordningen i biblioteket avgör vid lika poäng.
 */
export function rankForCustomer<T extends Phrase>(phrases: T[], type: CustomerType | null): T[] {
  if (!type) return phrases;
  return phrases
    .map((p, index) => ({ p, index, score: customerFitScore(p, type) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.p);
}
