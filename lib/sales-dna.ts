/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Sales DNA: personlig säljprofil och Phrase DNA-signaler.
 *
 * Profilen lagras i användarens egen rad (power_phrase_user_data.data.dna).
 * Signaler är bara räknare, aldrig texter. AI får bara se sammanfattningen
 * (siffror och enum-värden), aldrig anteckningar eller egna formuleringar.
 * AI-förslag ändrar aldrig profilen. Användaren måste välja dem själv.
 * ------------------------------------------------------------------ */

import type { PhraseCategoryId, PhraseTone } from '@/lib/power-phrases';
import type { RemixStyleId } from '@/lib/power-phrases-search';

export const DNA_LIST_MAX = 12;
export const DNA_SIGNATURE_MAX = 30;
export const DNA_NOTES_MAX = 600;
export const DNA_KEYS_MAX = 30;
export const DNA_COUNT_MAX = 100_000;
/** Under detta antal signaler byggs profilen fortfarande upp och inga slutsatser visas. */
export const DNA_READY_AT = 12;
/** Minsta antal val av en ton innan en "vanligaste ton" visas. */
export const DNA_TONE_MIN = 5;

export const COMM_STYLES = [
  { id: 'naturlig', label: 'Naturlig' },
  { id: 'lugn', label: 'Lugn' },
  { id: 'engagerad', label: 'Engagerad' },
  { id: 'saklig', label: 'Saklig' },
  { id: 'vardaglig', label: 'Vardaglig' },
] as const;
export type CommStyleId = (typeof COMM_STYLES)[number]['id'];

export const HUMOR_LEVELS = [
  { id: 'ingen', label: 'Ingen humor' },
  { id: 'latt', label: 'Lätt' },
  { id: 'tydlig', label: 'Tydlig' },
] as const;
export type HumorId = (typeof HUMOR_LEVELS)[number]['id'];

export const OBJECTION_APPROACHES = [
  { id: 'bekrafta-fraga', label: 'Bekräfta och fråga' },
  { id: 'forklara-exempel', label: 'Förklara med ett exempel' },
  { id: 'ge-utrymme', label: 'Ge utrymme och tid' },
  { id: 'skriftligt', label: 'Erbjud skriftligt underlag' },
  { id: 'aterkom', label: 'Återkom vid bestämd tid' },
  { id: 'humor', label: 'Lätt humor' },
] as const;
export type ObjectionApproachId = (typeof OBJECTION_APPROACHES)[number]['id'];
export const OBJECTION_APPROACH_MAX = 3;

export const CLOSING_APPROACHES = [
  { id: 'sammanfatta', label: 'Sammanfatta' },
  { id: 'nasta-steg', label: 'Tydligt nästa steg' },
  { id: 'ge-tid', label: 'Ge tid att fundera' },
  { id: 'fraga', label: 'Fråga om tanken' },
] as const;
export type ClosingApproachId = (typeof CLOSING_APPROACHES)[number]['id'];

export type SalesDna = {
  communication: CommStyleId | null;
  humor: HumorId | null;
  tone: PhraseTone | null;
  objectionApproach: ObjectionApproachId[];
  closingApproach: ClosingApproachId | null;
  /** Föredragna formuleringar per sektion (id i biblioteket eller egna). */
  openings: string[];
  objections: string[];
  closings: string[];
  /** Signaturfraser: formuleringar användaren vill ha nära till hands. */
  signature: string[];
  /** Personliga anteckningar. Skickas aldrig till AI. */
  notes: string;
  updatedAt: string | null;
};

/** Räknare för Phrase DNA. Inga texter. */
export type DnaSignals = {
  tones: Record<string, number>;
  categories: Record<string, number>;
  styles: Record<string, number>;
  feedbackUp: Record<string, number>;
  feedbackDown: Record<string, number>;
  /** Antal redigeringar av egna formuleringar. */
  edits: number;
  /** Antal gånger en formulering favoritmarkerats. */
  favs: number;
};

export const EMPTY_DNA: SalesDna = {
  communication: null,
  humor: null,
  tone: null,
  objectionApproach: [],
  closingApproach: null,
  openings: [],
  objections: [],
  closings: [],
  signature: [],
  notes: '',
  updatedAt: null,
};

export const EMPTY_SIGNALS: DnaSignals = {
  tones: {},
  categories: {},
  styles: {},
  feedbackUp: {},
  feedbackDown: {},
  edits: 0,
  favs: 0,
};

const ID_RE = /^[\p{L}\p{N}_:.-]{1,80}$/u;

function pick<T extends readonly { id: string }[]>(list: T, v: unknown): T[number]['id'] | null {
  return typeof v === 'string' && list.some((x) => x.id === v) ? (v as T[number]['id']) : null;
}

function ids(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const x of raw) {
    if (typeof x !== 'string' || !ID_RE.test(x) || out.includes(x)) continue;
    out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

function countMap(raw: unknown, allowed?: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= DNA_KEYS_MAX) break;
    if (allowed && !allowed.includes(k)) continue;
    const n = Math.floor(Number(v));
    if (Number.isFinite(n) && n > 0) out[k] = Math.min(n, DNA_COUNT_MAX);
  }
  return out;
}

const TONES: readonly string[] = ['skamtsam', 'avslappnad', 'professionell', 'tydlig', 'empatisk', 'direkt'];
const CATS: readonly string[] = ['oppningar', 'skamtsamma', 'behovsfragor', 'invandningar', 'forklaringar', 'avslut'];
const STYLES: readonly string[] = ['naturlig', 'personlig', 'avslappnad', 'skamtsam', 'professionell', 'direkt', 'oliver', 'empatisk', 'sjalvsaker'];

/** Saneras alltid vid läsning och skrivning. Gamla rader utan fälten får tomma värden. */
export function sanitizeDna(raw: unknown): SalesDna {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_DNA };
  const r = raw as Record<string, unknown>;
  const updatedAt = typeof r.updatedAt === 'string' && !Number.isNaN(Date.parse(r.updatedAt)) ? r.updatedAt : null;
  const approaches: ObjectionApproachId[] = [];
  if (Array.isArray(r.objectionApproach)) {
    for (const a of r.objectionApproach) {
      const p = pick(OBJECTION_APPROACHES, a) as ObjectionApproachId | null;
      if (p && !approaches.includes(p)) approaches.push(p);
      if (approaches.length >= OBJECTION_APPROACH_MAX) break;
    }
  }
  return {
    communication: pick(COMM_STYLES, r.communication) as CommStyleId | null,
    humor: pick(HUMOR_LEVELS, r.humor) as HumorId | null,
    tone: typeof r.tone === 'string' && TONES.includes(r.tone) ? (r.tone as PhraseTone) : null,
    objectionApproach: approaches,
    closingApproach: pick(CLOSING_APPROACHES, r.closingApproach) as ClosingApproachId | null,
    openings: ids(r.openings, DNA_LIST_MAX),
    objections: ids(r.objections, DNA_LIST_MAX),
    closings: ids(r.closings, DNA_LIST_MAX),
    signature: ids(r.signature, DNA_SIGNATURE_MAX),
    notes: typeof r.notes === 'string' ? r.notes.slice(0, DNA_NOTES_MAX) : '',
    updatedAt,
  };
}

export function sanitizeSignals(raw: unknown): DnaSignals {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_SIGNALS, tones: {}, categories: {}, styles: {}, feedbackUp: {}, feedbackDown: {} };
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => Math.min(Math.max(0, Math.floor(Number(v)) || 0), DNA_COUNT_MAX);
  return {
    tones: countMap(r.tones, TONES),
    categories: countMap(r.categories, CATS),
    styles: countMap(r.styles, STYLES),
    feedbackUp: countMap(r.feedbackUp, STYLES),
    feedbackDown: countMap(r.feedbackDown, STYLES),
    edits: num(r.edits),
    favs: num(r.favs),
  };
}

/* ---------- Signaler ---------- */

function bump(map: Record<string, number>, key: string): Record<string, number> {
  if (!(key in map) && Object.keys(map).length >= DNA_KEYS_MAX) return map;
  return { ...map, [key]: Math.min((map[key] ?? 0) + 1, DNA_COUNT_MAX) };
}

export function signalTone(s: DnaSignals, tone: PhraseTone): DnaSignals {
  return { ...s, tones: bump(s.tones, tone) };
}
export function signalCategory(s: DnaSignals, cat: PhraseCategoryId): DnaSignals {
  return { ...s, categories: bump(s.categories, cat) };
}
export function signalStyle(s: DnaSignals, style: string): DnaSignals {
  return { ...s, styles: bump(s.styles, style) };
}
export function signalFeedback(s: DnaSignals, style: string, up: boolean): DnaSignals {
  return up ? { ...s, feedbackUp: bump(s.feedbackUp, style) } : { ...s, feedbackDown: bump(s.feedbackDown, style) };
}
export function signalEdit(s: DnaSignals): DnaSignals {
  return { ...s, edits: Math.min(s.edits + 1, DNA_COUNT_MAX) };
}
export function signalFav(s: DnaSignals, cat: PhraseCategoryId | null): DnaSignals {
  const next = { ...s, favs: Math.min(s.favs + 1, DNA_COUNT_MAX) };
  return cat ? signalCategory(next, cat) : next;
}

const total = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);

/** Antal signaler sammanlagt. Kopieringar räknas separat av anroparen. */
export function signalTotal(s: DnaSignals): number {
  return total(s.tones) + total(s.categories) + total(s.styles) + total(s.feedbackUp) + total(s.feedbackDown) + s.edits + s.favs;
}

/* ---------- Profilfält ---------- */

export function toggleDnaId(list: string[], id: string, max: number = DNA_LIST_MAX): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= max) return list;
  return [...list, id];
}

export function patchDna(dna: SalesDna, patch: Partial<SalesDna>, now: string): SalesDna {
  return sanitizeDna({ ...dna, ...patch, updatedAt: now });
}

/* ---------- Sammanfattning ---------- */

export type DnaSummary = {
  total: number;
  ready: boolean;
  progress: number;
  topTone: PhraseTone | null;
  topCategories: { id: PhraseCategoryId; count: number }[];
  savedTypes: { id: PhraseCategoryId; count: number }[];
  feedbackLeader: string | null;
  signatureCount: number;
  ownCount: number;
  favCount: number;
};

function top<K extends string>(m: Record<string, number>, n: number): { id: K; count: number }[] {
  return Object.entries(m)
    .filter(([, c]) => c > 0)
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .slice(0, n)
    .map(([id, count]) => ({ id: id as K, count }));
}

/**
 * Sammanfattning av användarens mönster. Under DNA_READY_AT signaler visas inga
 * slutsatser (topTone, feedbackLeader). Det markeras som "byggs upp" i UI:t.
 */
export function dnaSummary(input: {
  dna: SalesDna;
  signals: DnaSignals;
  own: { category: PhraseCategoryId }[];
  copies: Record<string, number>;
  categoryOf: (id: string) => PhraseCategoryId | undefined;
  favCount: number;
}): DnaSummary {
  const { dna, signals } = input;
  const copyByCat: Record<string, number> = {};
  for (const [id, n] of Object.entries(input.copies)) {
    const c = input.categoryOf(id);
    if (c) copyByCat[c] = (copyByCat[c] ?? 0) + n;
  }
  const ownByCat: Record<string, number> = {};
  for (const p of input.own) ownByCat[p.category] = (ownByCat[p.category] ?? 0) + 1;

  const sigTotal = signalTotal(signals) + total(input.copies);
  const toneTotal = total(signals.tones);
  const ready = sigTotal >= DNA_READY_AT;
  const topToneEntry = top<PhraseTone>(signals.tones, 1)[0];
  const upTop = top<string>(signals.feedbackUp, 1)[0];
  const upCount = upTop?.count ?? 0;

  return {
    total: sigTotal,
    ready,
    progress: Math.min(1, sigTotal / DNA_READY_AT),
    topTone: ready && toneTotal >= DNA_TONE_MIN && topToneEntry ? topToneEntry.id : null,
    topCategories: ready ? top<PhraseCategoryId>(mergeCounts(signals.categories, copyByCat), 3) : [],
    savedTypes: ready ? top<PhraseCategoryId>(ownByCat, 3) : [],
    feedbackLeader: ready && upCount >= 3 ? upTop.id : null,
    signatureCount: dna.signature.length,
    ownCount: input.own.length,
    favCount: input.favCount,
  };
}

function mergeCounts(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/* ---------- Standardstil och poängsättning ---------- */

/** Stil som föreslås i Omskrivningen utifrån profilen. Användaren kan alltid välja annan. */
export function defaultRemixStyle(dna: SalesDna): RemixStyleId {
  if (dna.humor === 'tydlig') return 'skamtsam';
  switch (dna.communication) {
    case 'lugn':
    case 'vardaglig':
      return 'avslappnad';
    case 'engagerad':
      return 'empatisk';
    case 'saklig':
      return 'professionell';
    default:
      return 'naturlig';
  }
}

/** Enum-värden som får följa med till AI-omskrivning. Inga texter, inga anteckningar. */
export function dnaHint(dna: SalesDna): { communication?: CommStyleId; humor?: HumorId; tone?: PhraseTone } {
  const out: { communication?: CommStyleId; humor?: HumorId; tone?: PhraseTone } = {};
  if (dna.communication) out.communication = dna.communication;
  if (dna.humor) out.humor = dna.humor;
  if (dna.tone) out.tone = dna.tone;
  return out;
}

/** Hur väl en formulering passar användarens profil. Används för att sortera förslag. */
export function dnaScore(id: string, tone: PhraseTone, dna: SalesDna): number {
  let s = 0;
  if (dna.signature.includes(id)) s += 4;
  if (dna.openings.includes(id) || dna.objections.includes(id) || dna.closings.includes(id)) s += 3;
  if (dna.tone && dna.tone === tone) s += 2;
  if (dna.humor === 'ingen' && tone === 'skamtsam') s -= 3;
  return s;
}

/* ---------- AI-förslag (endast enum och siffror) ---------- */

export type DnaSuggestion = {
  field: 'communication' | 'humor' | 'tone' | 'objectionApproach' | 'closingApproach';
  value: string;
  reason: string;
};

const SUGGEST_FIELDS: DnaSuggestion['field'][] = ['communication', 'humor', 'tone', 'objectionApproach', 'closingApproach'];

export function suggestionValueValid(field: DnaSuggestion['field'], value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (field === 'communication') return COMM_STYLES.some((x) => x.id === value);
  if (field === 'humor') return HUMOR_LEVELS.some((x) => x.id === value);
  if (field === 'tone') return TONES.includes(value);
  if (field === 'objectionApproach') return OBJECTION_APPROACHES.some((x) => x.id === value);
  return CLOSING_APPROACHES.some((x) => x.id === value);
}

/** Tolkar AI-svaret. Okända fält, ogiltiga värden och överlånga motiveringar släpps. */
export function parseDnaSuggestions(raw: string): DnaSuggestion[] {
  const m = raw.match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr: unknown;
  try {
    arr = JSON.parse(m[0]);
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out: DnaSuggestion[] = [];
  for (const x of arr) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const field = SUGGEST_FIELDS.find((f) => f === r.field);
    if (!field || !suggestionValueValid(field, r.value)) continue;
    const reason = typeof r.reason === 'string' ? r.reason.trim().slice(0, 200) : '';
    if (!reason || /\d/.test(reason)) continue;
    out.push({ field, value: r.value, reason });
    if (out.length >= 3) break;
  }
  return out;
}

export const DNA_SUGGEST_SYSTEM = [
  'Du hjälper en säljare att förbättra sin personliga säljprofil på svenska.',
  'Du får en sammanfattning med enum-värden och räknare. Du får inte se några texter.',
  'Föreslå högst tre ändringar som bygger på mönstret. Om underlaget är litet, föreslå inget.',
  'Föreslå aldrig ändringar som gör profilen mer pressande eller vilseledande.',
  'Motiveringen ska vara en kort mening utan siffror.',
  'Svara endast med en JSON-array: [{"field":"communication|humor|tone|objectionApproach|closingApproach","value":"...","reason":"..."}].',
  'Tillåtna värden: communication (naturlig, lugn, engagerad, saklig, vardaglig); humor (ingen, latt, tydlig); tone (skamtsam, avslappnad, professionell, tydlig, empatisk, direkt); objectionApproach (bekrafta-fraga, forklara-exempel, ge-utrymme, skriftligt, aterkom, humor); closingApproach (sammanfatta, nasta-steg, ge-tid, fraga).',
].join('\n');

export function suggestionSummaryForAi(summary: DnaSummary, dna: SalesDna) {
  return {
    ready: summary.ready,
    total: summary.total,
    topTone: summary.topTone,
    topCategories: summary.topCategories.map((c) => c.id),
    savedTypes: summary.savedTypes.map((c) => c.id),
    feedbackLeader: summary.feedbackLeader,
    favCount: summary.favCount,
    ownCount: summary.ownCount,
    signatureCount: summary.signatureCount,
    current: {
      communication: dna.communication,
      humor: dna.humor,
      tone: dna.tone,
      objectionApproach: dna.objectionApproach,
      closingApproach: dna.closingApproach,
    },
  };
}
