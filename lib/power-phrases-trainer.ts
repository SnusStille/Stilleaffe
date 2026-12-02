/* ------------------------------------------------------------------ *
 * Power Phrases 4.0 — 03. Sales Scenario Trainer (ren logik)
 *
 * AI spelar en simulerad kund. Träningen sparar ingenting i databasen och
 * läser ingen kunddata. Samtalet finns bara i webbläsaren under träningen.
 * ------------------------------------------------------------------ */

import { CUSTOMER_TYPES, CUSTOMER_TYPE_IDS, customerType, type CustomerTypeId } from '@/lib/power-phrases-customers';

export const TRAINER_DIFFICULTIES = [
  { id: 'latt', label: 'Lätt', hint: 'Kunden är öppen men har några frågor.' },
  { id: 'medel', label: 'Medel', hint: 'Kunden är tveksam och vill ha tydliga svar.' },
  { id: 'svar', label: 'Svår', hint: 'Kunden är skeptisk och ger inte lätt med sig.' },
] as const;

export const TRAINER_SITUATIONS = [
  { id: 'kall', label: 'Kall uppringning' },
  { id: 'uppfoljning', label: 'Uppföljning efter ett tidigare samtal' },
  { id: 'befintligt-skydd', label: 'Kunden har redan ett skydd' },
  { id: 'avslut', label: 'Det är dags att avsluta' },
] as const;

export const TRAINER_OBJECTIONS = [
  { id: 'pris', label: 'Det är för dyrt' },
  { id: 'skydd', label: 'Jag har redan ett skydd' },
  { id: 'fortroende', label: 'Jag litar inte på er' },
  { id: 'tid', label: 'Jag har inte tid' },
  { id: 'fundera', label: 'Jag vill fundera' },
  { id: 'behov', label: 'Det här händer inte mig' },
  { id: 'fri', label: 'Kunden väljer själv' },
] as const;

export type TrainerDifficultyId = (typeof TRAINER_DIFFICULTIES)[number]['id'];
export type TrainerSituationId = (typeof TRAINER_SITUATIONS)[number]['id'];
export type TrainerObjectionId = (typeof TRAINER_OBJECTIONS)[number]['id'];

export type TrainerConfig = {
  customer: CustomerTypeId;
  difficulty: TrainerDifficultyId;
  situation: TrainerSituationId;
  objection: TrainerObjectionId;
};

export type TrainerMessage = { role: 'user' | 'customer'; content: string };

export const TRAINER_LIMITS = {
  /** Högst så många repliker i ett träningspass. */
  maxMessages: 40,
  maxMessageChars: 600,
};

const pick = <T extends { id: string }>(list: readonly T[], id: unknown): T['id'] | null =>
  typeof id === 'string' && list.some((x) => x.id === id) ? (id as T['id']) : null;

export function sanitizeTrainerConfig(raw: unknown): TrainerConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const customer = CUSTOMER_TYPE_IDS.includes(r.customer as CustomerTypeId) ? (r.customer as CustomerTypeId) : null;
  const difficulty = pick(TRAINER_DIFFICULTIES, r.difficulty);
  const situation = pick(TRAINER_SITUATIONS, r.situation);
  const objection = pick(TRAINER_OBJECTIONS, r.objection);
  if (!customer || !difficulty || !situation || !objection) return null;
  return { customer, difficulty, situation, objection };
}

/**
 * Kontrollerar ett samtal: växlar mellan säljare (user) och kund, börjar med
 * säljaren, har en rimlig längd och inga tomma repliker.
 */
export function sanitizeTranscript(raw: unknown): TrainerMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > TRAINER_LIMITS.maxMessages) return null;
  const out: TrainerMessage[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const r = m as Record<string, unknown>;
    if (r.role !== 'user' && r.role !== 'customer') return null;
    if (typeof r.content !== 'string') return null;
    const content = r.content.replace(/\r\n/g, '\n').trim();
    if (!content || content.length > TRAINER_LIMITS.maxMessageChars) return null;
    const expected = out.length % 2 === 0 ? 'user' : 'customer';
    if (r.role !== expected) return null;
    out.push({ role: r.role, content });
  }
  return out;
}

const DIFFICULTY_TEXT: Record<TrainerDifficultyId, string> = {
  latt: 'Kunden är öppen och ger säljaren gott om chans. Invändningen kommer fram, men mjukt.',
  medel: 'Kunden är tveksam och ställer följdfrågor. Hen ger inte upp direkt men kräver tydliga svar.',
  svar: 'Kunden är skeptisk och ifrågasätter. Hen ger bara efter om säljaren verkligen bemöter det som sägs.',
};

const SITUATION_TEXT: Record<TrainerSituationId, string> = {
  kall: 'Säljaren ringer upp kunden för första gången. Kunden vet inte varför hen ringer.',
  uppfoljning: 'Säljaren ringer för att följa upp ett tidigare samtal som kunden minns vagt.',
  'befintligt-skydd': 'Kunden säger att hen redan har ett skydd, till exempel via hemförsäkringen.',
  avslut: 'Samtalet har gått en bra bit. Säljaren vill ta nästa steg.',
};

const OBJECTION_TEXT: Record<TrainerObjectionId, string> = {
  pris: 'Kunden tycker att det verkar dyrt. Ta upp det naturligt, inte som första replik.',
  skydd: 'Kunden tror att hen redan är skyddad och tycker att det inte behövs något mer.',
  fortroende: 'Kunden litar inte på att samtalet är seriöst och undrar vem som ringer.',
  tid: 'Kunden säger att hen inte har tid just nu.',
  fundera: 'Kunden vill tänka efter och vet inte om hen vill gå vidare.',
  behov: 'Kunden tycker inte att det här är något som kan hända hen.',
  fri: 'Kunden tar upp en invändning själv, vilken som helst som passar samtalet.',
};

/** Systemprompten för kunden. Den förbjuder påhittade fakta och siffror. */
export function buildCustomerSystemPrompt(config: TrainerConfig): string {
  const type = customerType(config.customer);
  const difficulty = TRAINER_DIFFICULTIES.find((d) => d.id === config.difficulty)!;
  return [
    'Du spelar en simulerad kund i ett träningssamtal på telefon för en säljare på ViPo, som säljer ID-skydd.',
    'Svara alltid på svenska. Du är en påhittad kund i en övning, inte en verklig person.',
    'Svara naturligt, som i ett riktigt telefonsamtal: 1 till 3 korta meningar, ett eller två steg i taget.',
    'Hitta inte på siffror, priser, villkor, statistik eller påståenden om ViPos tjänster. Om du behöver veta något, fråga efter det.',
    'Bli inte fientlig, nedlåtande eller tydligt stötande. Var realistisk.',
    'Bryt aldrig rollen om inte säljaren skriver att träningen ska avslutas.',
    '',
    `Samtalsläge: ${type?.label ?? 'Kund'}. ${type?.guidance ?? ''}`,
    `Svårighetsgrad: ${difficulty.label}. ${DIFFICULTY_TEXT[config.difficulty]}`,
    `Situation: ${SITUATION_TEXT[config.situation]}`,
    `Invändning att spela: ${OBJECTION_TEXT[config.objection]} Ta upp den naturligt, och låt den vara kvar tills säljaren bemöter den.`,
    'Om säljaren bemöter invändningen bra och ställer relevanta frågor kan du bli lite mer öppen. Annars håll dig till din roll.',
  ].join('\n');
}

/** Meddelanden till modellen. Kunden är assistenten. Säljaren är användaren. */
export function buildCustomerMessages(transcript: TrainerMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  return transcript.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
}

export type TrainerFeedback = {
  /** Hur naturligt säljarens svar lät, 1 till 5. */
  naturlighet: { betyg: number; kommentar: string };
  /** Om invändningen bemöttes. */
  invandning: { bemotades: boolean; kommentar: string };
  /** Om säljaren ställde relevanta frågor. */
  fragor: { kommentar: string };
  /** Om förklaringen var tydlig. */
  forklaring: { kommentar: string };
  /** Om kommunikationen skapade förtroende. */
  fortroende: { kommentar: string };
  /** Konkreta alternativ. */
  alternativ: { istallet: string; forslag: string }[];
  sammanfattning: string;
};

const FB_TEXT_MAX = 400;
const FB_ALT_MAX = 3;

/** En formulering som föreslås i feedbacken får inte innehålla siffror eller kronor. */
export function isSafeSuggestion(text: string): boolean {
  return !/\d/.test(text) && !/\bkr\b|kronor/i.test(text);
}

function str(v: unknown, max = FB_TEXT_MAX): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

/**
 * Tolkar modellens svar som JSON. Ogiltiga delar hoppas över. Om grundstrukturen
 * saknas returneras null, så att UI:t kan säga att feedbacken inte kunde läsas.
 */
export function parseTrainerFeedback(raw: string): TrainerFeedback | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let obj: Record<string, any>;
  try {
    obj = JSON.parse(m[0]);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const nat = obj.naturlighet ?? {};
  const inv = obj.invandning ?? {};
  const fr = obj.fragor ?? {};
  const fo = obj.forklaring ?? {};
  const fi = obj.fortroende ?? {};
  const betyg = Math.round(Number(nat.betyg));
  const kNat = str(nat.kommentar);
  const kInv = str(inv.kommentar);
  const kFr = str(fr.kommentar);
  const kFo = str(fo.kommentar);
  const kFi = str(fi.kommentar);
  const summary = str(obj.sammanfattning);
  if (!kNat || !kInv || !kFr || !kFo || !kFi || !summary || !Number.isFinite(betyg)) return null;

  const alternativ: TrainerFeedback['alternativ'] = [];
  if (Array.isArray(obj.alternativ)) {
    for (const a of obj.alternativ) {
      const istallet = str(a?.istallet, 200);
      const forslag = str(a?.forslag, 200);
      if (!istallet || !forslag || !isSafeSuggestion(forslag)) continue;
      alternativ.push({ istallet, forslag });
      if (alternativ.length >= FB_ALT_MAX) break;
    }
  }

  return {
    naturlighet: { betyg: Math.min(5, Math.max(1, betyg)), kommentar: kNat },
    invandning: { bemotades: inv.bemotades === true, kommentar: kInv },
    fragor: { kommentar: kFr },
    forklaring: { kommentar: kFo },
    fortroende: { kommentar: kFi },
    alternativ,
    sammanfattning: summary,
  };
}

/** Systemprompt för feedbacken. Svaret ska vara ren JSON. */
export const FEEDBACK_SYSTEM_PROMPT = [
  'Du är en erfaren säljcoach. Du ger konstruktiv, vänlig och konkret feedback på en säljares svar i ett träningssamtal.',
  'Svara på svenska och endast med ett JSON-objekt, utan annan text, med detta format:',
  '{"naturlighet":{"betyg":1-5,"kommentar":""},"invandning":{"bemotades":true|false,"kommentar":""},"fragor":{"kommentar":""},"forklaring":{"kommentar":""},"fortroende":{"kommentar":""},"alternativ":[{"istallet":"","forslag":""}],"sammanfattning":""}',
  'Bedöm säljarens svar, inte kundens. Var konkret: citera gärna en kort del av samtalet.',
  'Ge högst tre alternativ. Varje forslag ska vara en naturlig replik på svenska, utan siffror, priser, löften eller påståenden om ViPos tjänster.',
  'Hitta inte på fakta. Om något saknas i samtalet, säg det hellre än att gissa.',
].join('\n');

export function buildFeedbackMessage(config: TrainerConfig, transcript: TrainerMessage[]): string {
  const type = customerType(config.customer);
  const lines = transcript.map((m) => `${m.role === 'user' ? 'Säljare' : 'Kund'}: ${m.content}`);
  return [
    `Träningens upplägg: kundtyp ${type?.label ?? ''}, svårighetsgrad ${config.difficulty}, invändning "${TRAINER_OBJECTIONS.find((o) => o.id === config.objection)?.label ?? ''}".`,
    'Samtalet:',
    ...lines,
  ].join('\n');
}

export { CUSTOMER_TYPES };
