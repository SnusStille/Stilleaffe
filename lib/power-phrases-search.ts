/* ------------------------------------------------------------------ *
 * Power Phrases 3.0 — smart sökning, dagens formulering, koppling till
 * Live Call Mode och säkerhetskontroll av AI-varianter. Ren logik utan
 * UI, så att allt kan testas och köras snabbt i webbläsaren.
 * ------------------------------------------------------------------ */

import { PP_LIBRARY, PP_TEXT_MAX, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';

/** Gemener utan diakritik (å/ä → a, ö → o) så att söktermer matchar oavsett skrivsätt. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------ *
 * 01. Smart Phrase Finder
 * ------------------------------------------------------------------ */

/** Ord som inte säger något om vad säljaren söker. */
const STOPWORDS = new Set(
  [
    'kunden', 'kunde', 'jag', 'du', 'vill', 'behover', 'behöver', 'ar', 'är', 'det', 'den', 'en', 'ett', 'och',
    'att', 'som', 'vad', 'lite', 'mer', 'skapa', 'tycker', 'samtalet', 'hur', 'inte', 'med', 'for', 'för', 'av',
    'pa', 'på', 'om', 'nagon', 'någon', 'den', 'hon', 'han', 'de', 'vi', 'min', 'mitt', 'sig', 'sin', 'har',
    'nagot', 'något', 'saga', 'säga', 'nar', 'när', 'sa', 'sitt', 'denna', 'detta', 'ska', 'skulle',
  ].map(fold),
);

/**
 * Begrepp som säljare skriver med egna ord. Nyckeln är ett ord eller en rot i
 * söksträngen, värdena är ord som brukar stå i formuleringarna. Ingen AI behövs:
 * träffarna blir snabba och förutsägbara.
 */
const CONCEPTS: { triggers: string[]; expands: string[] }[] = [
  {
    triggers: ['dyr', 'dyrt', 'billigt', 'pris', 'kostnad', 'kostar', 'billig', 'betala', 'budget', 'rimlig', 'pengar'],
    expands: ['dyr', 'pris', 'kostnad', 'kostar', 'betala', 'rimlig', 'värde', 'nivån', 'jämför'],
  },
  {
    triggers: ['skydd', 'idskydd', 'hemforsakring', 'forsakring', 'forsakringen', 'redan'],
    expands: ['id-skydd', 'hemförsäkring', 'hemforsakring', 'skydd', 'försäkring', 'försäkringsbrev', 'villkor'],
  },
  {
    triggers: ['skeptisk', 'misstro', 'ifragasatt', 'lita', 'litar', 'bluff', 'bedragare', 'lurad', 'vem', 'officiell', 'verifiera', 'kontrollera'],
    expands: ['skeptisk', 'ifrågasätta', 'litar', 'kontrollera', 'officiellt', 'vem som ringer', 'själv', 'bedragare'],
  },
  {
    triggers: ['avsluta', 'avslut', 'stoppa', 'sluta', 'lagga', 'hinner', 'tid', 'kort', 'intresserad'],
    expands: ['tid', 'avslut', 'nästa steg', 'intresserad', 'kort', 'återkomma', 'hör av mig', 'lägga på', 'nej tack'],
  },
  {
    triggers: ['forsta', 'forstar', 'forstod', 'forklara', 'forklaring', 'begripa', 'betyder', 'innebar', 'kapning', 'kapa', 'idkapning', 'idstold', 'stold'],
    expands: ['id-kapning', 'id-stöld', 'identitet', 'vad är', 'innebär', 'förklar', 'uppgifter', 'personnummer'],
  },
  {
    triggers: ['rolig', 'roligt', 'skamt', 'skamta', 'humor', 'lattsam', 'kommentar', 'lustig', 'lustigt'],
    expands: ['skämt', 'bedragare', 'lösenord', 'tråkig', 'post', 'vardag'],
  },
  {
    triggers: ['fortroende', 'trygg', 'trygghet', 'arlig', 'tillit', 'lugn', 'pålitlig', 'palitlig', 'ärlig'],
    expands: ['förtroende', 'trygg', 'ärlig', 'rakt ut', 'lugn', 'själv', 'kontrollera', 'steg för steg'],
  },
  {
    triggers: ['fundera', 'tanka', 'betanketid', 'osaker', 'tvekar', 'tvekan', 'tankt'],
    expands: ['fundera', 'tänka', 'betänketid', 'osäker', 'tvekar', 'skriftligt'],
  },
  {
    triggers: ['lasa', 'lasapa', 'underlag', 'mer info', 'information'],
    expands: ['läsa', 'underlag', 'skriftligt', 'själv', 'läsa på'],
  },
];

/** Vilka ord en fras "tänker" på, för att träffa på begrepp i söksträngen. */
export function expansionsFor(token: string): string[] {
  const out = new Set<string>([token]);
  for (const c of CONCEPTS) {
    if (c.triggers.some((t) => token === t || (t.length >= 4 && token.startsWith(t)) || (token.length >= 4 && t.startsWith(token)))) {
      for (const e of c.expands) out.add(fold(e));
    }
  }
  return [...out];
}

export function queryTokens(query: string): string[] {
  return fold(query)
    .split(/[^\p{L}\p{N}-]+/u)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export type SearchHit = { phrase: Phrase; score: number };

/**
 * Söker efter formuleringar utifrån fri text, även när orden inte står ordagrant i frasen.
 * Poängen byggs av: exakta ord i texten, begrepp i texten, begrepp i gruppnamn/notering,
 * träff på situation och kategorinamn. Högre poäng först, och ordningen i biblioteket
 * avgör vid lika poäng.
 */
export function searchPhrases(query: string, phrases: Phrase[] = PP_LIBRARY, limit = 12): SearchHit[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];

  const groups = tokens.map((t) => ({ token: t, terms: expansionsFor(t) }));
  const hits: { phrase: Phrase; score: number; index: number }[] = [];

  phrases.forEach((p, index) => {
    const text = fold(p.text);
    const meta = fold(`${p.group ?? ''} ${p.hint ?? ''}`);
    const sit = fold(p.situation.replace(/-/g, ' '));
    const cat = fold(p.category);
    let score = 0;

    for (const g of groups) {
      if (text.includes(g.token)) score += 4;
      if (meta.includes(g.token)) score += 3;
      const inText = g.terms.some((t) => t.length >= 3 && text.includes(t));
      if (inText) score += 3;
      if (g.terms.some((t) => t.length >= 3 && meta.includes(t))) score += 3;
      if (g.terms.some((t) => t.length >= 3 && (sit.includes(t) || t.includes(sit)))) score += 2;
      if (g.terms.some((t) => t.length >= 4 && cat.includes(t))) score += 1;
    }
    if (score > 0) hits.push({ phrase: p, score, index });
  });

  hits.sort((a, b) => b.score - a.score || a.index - b.index);
  return hits.slice(0, limit).map((h) => ({ phrase: h.phrase, score: h.score }));
}

/* ------------------------------------------------------------------ *
 * 04. Dagens Power Phrase — utan upprepning
 * ------------------------------------------------------------------ */

/** Hur många senast visade formuleringar som undviks. */
export const DAILY_HISTORY_LIMIT = 40;

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Väljer dagens formulering. Formuleringar som visats nyligen hoppas över så
 * långt det går. Samma dag ger samma val, och "Visa en ny" tar ett annat val
 * än den nuvarande (`avoidId`).
 */
export function pickDailyPhrase(opts: {
  dateKey: string;
  shownIds: string[];
  avoidId?: string | null;
  library?: Phrase[];
  salt?: string;
}): Phrase {
  const library = opts.library ?? PP_LIBRARY;
  const recentWindow = Math.min(DAILY_HISTORY_LIMIT, Math.floor(library.length / 2));
  const recent = new Set(opts.shownIds.slice(0, recentWindow));

  let pool = library.filter((p) => !recent.has(p.id) && p.id !== opts.avoidId);
  if (pool.length === 0) pool = library.filter((p) => p.id !== opts.avoidId);
  if (pool.length === 0) pool = library;

  const idx = hashString(`${opts.dateKey}|${opts.salt ?? ''}`) % pool.length;
  return pool[idx];
}

/* ------------------------------------------------------------------ *
 * 05. Call Companion — koppling till Live Call Mode
 * ------------------------------------------------------------------ */

/** Gissar vilken kategori som passar ett manusavsnitt, från rubrikens text. */
export function categoryForScriptHeading(heading: string | null | undefined): PhraseCategoryId | null {
  if (!heading) return null;
  const h = fold(heading);
  if (/invand|motargument|ifragasatt/.test(h)) return 'invandningar';
  if (/avslut|nasta steg|sammanfatt|sluta/.test(h)) return 'avslut';
  // Behovsanalys före förklaring: "Undersök kundens befintliga skydd" är en fråga, inte en förklaring.
  if (/behov|fraga|fragor|analys|undersok|befintlig|kundens/.test(h)) return 'behovsfragor';
  if (/forklar|id-kapning|id-stold|skydd|vardet|varde|hemforsakring/.test(h)) return 'forklaringar';
  if (/oppning|inled|intro|hej|kontakt/.test(h)) return 'oppningar';
  if (/skamt|humor/.test(h)) return 'skamtsamma';
  return null;
}

/** Formuleringar för en kategori, prioriterade efter att ha en tydlig gruppering först. */
export function callCompanionPhrases(category: PhraseCategoryId, phrases: Phrase[] = PP_LIBRARY, limit = 3): Phrase[] {
  const list = phrases.filter((p) => p.category === category);
  // Sprid ut över grupper så att säljaren ser flera vinklar i stället för tre nästan lika.
  const seen = new Set<string>();
  const picked: Phrase[] = [];
  for (const p of list) {
    const key = p.group ?? p.id;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(p);
    if (picked.length === limit) break;
  }
  for (const p of list) {
    if (picked.length >= limit) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
}

/* ------------------------------------------------------------------ *
 * 02. Phrase Remix — stilar, prompt och säkerhetskontroll
 * ------------------------------------------------------------------ */

export const REMIX_STYLES = [
  { id: 'naturlig', label: 'Mer naturlig', hint: 'låter som hur man faktiskt pratar, utan fraser', tone: 'avslappnad' },
  { id: 'avslappnad', label: 'Mer avslappnad', hint: 'vardagligt språk och korta meningar', tone: 'avslappnad' },
  { id: 'skamtsam', label: 'Mer humoristisk', hint: 'en lätt, vänlig glimt. Aldrig på kundens bekostnad', tone: 'skamtsam' },
  { id: 'professionell', label: 'Mer professionell', hint: 'saklig och korrekt, utan slang', tone: 'professionell' },
  { id: 'empatisk', label: 'Mer empatisk', hint: 'visar förståelse för kundens läge, utan att gissa vad kunden känner', tone: 'empatisk' },
  { id: 'sjalvsaker', label: 'Mer självsäker', hint: 'bestämd och lugn, utan att pressa kunden', tone: 'tydlig' },
  { id: 'direkt', label: 'Kortare och tydligare', hint: 'högst två korta meningar, rakt på sak', tone: 'direkt' },
  { id: 'personlig', label: 'Mer personlig', hint: 'talar direkt till kunden, utan att gissa om kundens situation', tone: 'empatisk' },
  { id: 'oliver', label: 'Mer Oliver/Stille', hint: 'varm och rak, som en kollega i lugn ton', tone: 'avslappnad' },
] as const;

export type RemixStyleId = (typeof REMIX_STYLES)[number]['id'];

export const REMIX_STYLE_IDS = REMIX_STYLES.map((s) => s.id) as RemixStyleId[];

export const REMIX_VARIANT_COUNT = 3;

/** Ord och uttryck som AI-varianter aldrig får införa. Gäller bara om originalet inte redan har dem. */
const REMIX_FORBIDDEN = [
  '%', 'procent', 'statistik', 'miljon', 'garanter', 'ersätt', 'ersatt', 'ersättning', 'ångerrätt', 'angerratt',
  'självrisk', 'sjalvrisk', 'per månad', 'i månaden', 'rekommenderar', 'vanligaste', 'medlem', 'bevakning',
  'vipo', 'förhindrar', 'forhindrar', 'stoppar all', 'blockerar',
];

/** Enum-bakgrund från säljprofilen. Endast värden från en förtecknad lista, aldrig texter. */
export type RemixProfileHint = { communication?: string; humor?: string; tone?: string };

const PROFILE_LABEL: Record<string, Record<string, string>> = {
  communication: { naturlig: 'naturlig', lugn: 'lugn', engagerad: 'engagerad', saklig: 'saklig', vardaglig: 'vardaglig' },
  humor: { ingen: 'ingen humor', latt: 'lätt humor', tydlig: 'tydlig humor' },
};

export function buildRemixMessages(
  phrase: Phrase,
  style: RemixStyleId,
  profile?: RemixProfileHint,
): { system: string; user: string } {
  const s = REMIX_STYLES.find((x) => x.id === style) ?? REMIX_STYLES[0];
  const profileLines: string[] = [];
  if (profile?.communication && PROFILE_LABEL.communication[profile.communication]) {
    profileLines.push(`Säljarens kommunikationsstil: ${PROFILE_LABEL.communication[profile.communication]}. Använd som bakgrund, inte som krav.`);
  }
  if (profile?.humor && PROFILE_LABEL.humor[profile.humor]) {
    profileLines.push(`Humor enligt säljarens profil: ${PROFILE_LABEL.humor[profile.humor]}. Följ stilen i uppgiften först.`);
  }
  const system = [
    'Du skriver om en färdig formulering för ett säljsamtal på svenska.',
    'Regler som aldrig får brytas:',
    '- Behåll exakt samma sakinnebörd som originalet. Lägg inte till fakta, siffror, statistik, priser, löften eller ersättningar.',
    '- Lägg inte till villkor, täckning, garantier eller produktegenskaper som inte redan finns i originalet.',
    '- Skriv aldrig att ID-skydd förhindrar ID-kapning. Lägg inte till påståenden om ViPos tjänster som inte redan finns i originalet.',
    '- Inga siffror och inga procenttal.',
    '- Varje variant ska vara en egen formulering, inte bara ett synonymbyte av originalet.',
    '- Max 300 tecken per variant.',
    `Svara endast med en JSON-array med ${REMIX_VARIANT_COUNT} strängar, utan någon annan text.`,
  ].join('\n');
  const user = [
    `Originalformulering: "${phrase.text}"`,
    `Kategori: ${phrase.category}`,
    `Stil: ${s.label} (${s.hint}).`,
    ...profileLines,
    'Skriv tre alternativa formuleringar i den stilen.',
  ].join('\n');
  return { system, user };
}

/** Plockar ut strängar ur modellens svar. Accepterar JSON-array och, som reserv, en rad per variant. */
export function parseRemixOutput(raw: string): string[] {
  const text = raw.trim();
  const arr = text.match(/\[[\s\S]*\]/);
  if (arr) {
    try {
      const parsed = JSON.parse(arr[0]);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      // faller tillbaka på radvis tolkning
    }
  }
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^"|"$/g, '').trim())
    .filter((l) => l.length > 0);
}

/** Returnerar null om variant är säker att visa, annars skälet. */
export function remixVariantProblem(variant: string, original: Phrase): string | null {
  const v = variant.trim();
  if (v.length < 5) return 'för kort';
  if (v.length > 300 || v.length > PP_TEXT_MAX) return 'för lång';
  if (/\d/.test(v)) return 'innehåller siffror';
  const o = fold(original.text);
  const vf = fold(v);
  if (vf === o) return 'identisk med originalet';
  if (/\bkr\b/.test(vf) && !/\bkr\b/.test(o)) return 'innehåller kronor';
  for (const term of REMIX_FORBIDDEN) {
    const t = fold(term);
    if (vf.includes(t) && !o.includes(t)) return `innehåller "${term}"`;
  }
  if (/id-skydd|idskydd/.test(vf) && /förhindr|forhindr|stoppar|blockerar/.test(vf) && !/inte/.test(vf)) {
    return 'påstår att ID-skydd förhindrar';
  }
  return null;
}

/** Behåller de säkra, unika varianterna (högst tre). */
export function selectRemixVariants(candidates: string[], original: Phrase): { variants: string[]; rejected: number } {
  const out: string[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const c of candidates) {
    const text = c.trim();
    const key = fold(text);
    if (remixVariantProblem(text, original) !== null || seen.has(key)) {
      rejected += 1;
      continue;
    }
    seen.add(key);
    out.push(text);
    if (out.length === REMIX_VARIANT_COUNT) break;
  }
  return { variants: out, rejected };
}

/** Tonläge som en sparad remix får, utifrån vald stil. */
export function toneForStyle(style: RemixStyleId): Phrase['tone'] {
  return REMIX_STYLES.find((s) => s.id === style)?.tone ?? 'avslappnad';
}

