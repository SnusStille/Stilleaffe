/* ------------------------------------------------------------------ *
 * Label Lab 7.0 — Instant Phrase Search
 *
 * Ett enda sökfält över formuleringsbiblioteket, egna formuleringar,
 * manus, invändningar och loop 1–3. Byggt ovanpå befintliga källor och
 * befintliga synonymer (power-phrases-search) och avsikter
 * (power-phrases-intelligence). Inget nytt sökspår: ett ord som "dyrt"
 * ger samma begrepp överallt.
 *
 * Indexet byggs från de manus som är gällande för användaren (inklusive
 * sparade redigeringar), så nya och ändrade stycken hittas direkt.
 * ------------------------------------------------------------------ */

import { PP_LIBRARY, categoryOf, searchableText, type OwnPhrase, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import { expansionsFor, fold, queryTokens } from '@/lib/power-phrases-search';
import { detectIntents } from '@/lib/power-phrases-intelligence';
import {
  INVANDNINGAR_SCRIPT,
  LOOP_VIEW_SCRIPTS,
  SERVICES,
  STORY_SCRIPT,
  resolveScript,
  type ContentViewId,
  type SalesScript,
  type ScriptBlock,
  type ServiceId,
} from '@/lib/strategies';

import type { InstantFilter } from '@/lib/instant-filters';
export { INSTANT_FILTERS, type InstantFilter } from '@/lib/instant-filters';

export type InstantKind = 'bibliotek' | 'egen' | 'loop' | 'manus' | 'invandning';

export type InstantItem = {
  /** Stabil nyckel (favoriter, React). Ändras om stycket redigeras. */
  key: string;
  kind: InstantKind;
  text: string;
  /** Filtergrupp. Null = syns bara under "Alla". */
  group: PhraseCategoryId | 'loopar' | null;
  /** Visad källa, t.ex. "Loop 2 · 02. Företagspresentation". */
  source: string;
  /** Sökbar, normaliserad text. */
  folded: string;
  /** Bibliotek och egna formuleringar har en Phrase: kopiering, favorit och omskrivning fungerar direkt. */
  phrase?: Phrase;
  /** Var i appen källan finns. */
  open?: { serviceId: ServiceId; viewId: ContentViewId; scriptId?: string; sectionIndex?: number };
};

export type InstantHit = InstantItem & { score: number; matched: string[] };

/* ---------- Index ---------- */

function blockTexts(block: ScriptBlock): string[] {
  if (block.kind === 'p') return [block.segments.map((s) => s.t).join('').trim()].filter(Boolean);
  return block.items.map((item) => item.map((s) => s.t).join('').trim()).filter(Boolean);
}

function scriptItems(
  script: SalesScript,
  base: { kind: InstantKind; group: InstantItem['group']; label: string; open: InstantItem['open'] },
  overrideMarkdown: string | null,
): InstantItem[] {
  const resolved = resolveScript(script, overrideMarkdown);
  const out: InstantItem[] = [];
  resolved.sections.forEach((sec, sectionIndex) => {
    sec.blocks.forEach((block, blockIndex) => {
      blockTexts(block).forEach((text, itemIndex) => {
        out.push({
          key: `${script.id}#${sectionIndex}.${blockIndex}.${itemIndex}`,
          kind: base.kind,
          text,
          group: base.group,
          source: [base.label, sec.heading].filter(Boolean).join(' · '),
          folded: fold(`${text} ${base.label} ${sec.heading ?? ''}`),
          open: { ...base.open!, scriptId: script.id, sectionIndex },
        });
      });
    });
  });
  return out;
}

export type InstantIndexInput = {
  own: OwnPhrase[];
  /** Gällande manustext (override) för ett manus, eller null. */
  overrideFor: (script: SalesScript) => string | null;
};

/** Bygger sökindexet. Anropas på nytt när formuleringar eller manus ändras. */
export function buildInstantIndex({ own, overrideFor }: InstantIndexInput): InstantItem[] {
  const items: InstantItem[] = [];

  for (const p of [...PP_LIBRARY, ...own]) {
    const isOwn = (p as OwnPhrase).own === true;
    const label = categoryOf(p.category).label;
    items.push({
      key: `${isOwn ? 'egen' : 'bibliotek'}:${p.id}`,
      kind: isOwn ? 'egen' : 'bibliotek',
      text: p.text,
      group: p.category,
      source: isOwn ? `Egen · ${label}` : label,
      folded: fold(searchableText(p)),
      phrase: p,
    });
  }

  // Loop 1–3
  for (const l of LOOP_VIEW_SCRIPTS) {
    items.push(
      ...scriptItems(
        l.script,
        { kind: 'loop', group: 'loopar', label: l.label, open: { serviceId: 'konsumentkollen', viewId: 'loop' } },
        overrideFor(l.script),
      ),
    );
  }

  // Manus i alla tjänster
  const seenScripts = new Set<string>();
  for (const service of SERVICES) {
    for (const script of service.scripts) {
      if (seenScripts.has(script.id)) continue;
      seenScripts.add(script.id);
      items.push(
        ...scriptItems(
          script,
          { kind: 'manus', group: null, label: script.title, open: { serviceId: service.id, viewId: 'manus' } },
          overrideFor(script),
        ),
      );
    }
  }
  items.push(
    ...scriptItems(
      STORY_SCRIPT,
      { kind: 'manus', group: null, label: 'Story telling', open: { serviceId: 'konsumentkollen', viewId: 'storytelling' } },
      overrideFor(STORY_SCRIPT),
    ),
  );

  // Invändningar (varje alternativ svar är ett eget resultat)
  (INVANDNINGAR_SCRIPT.groups ?? []).forEach((g, groupIndex) => {
    const title = g.title.replace(/^\d+\.\s*/, '');
    g.alternatives.forEach((alt, altIndex) => {
      alt.blocks.forEach((block, blockIndex) => {
        blockTexts(block).forEach((text, itemIndex) => {
          items.push({
            key: `invandning:${groupIndex}.${altIndex}.${blockIndex}.${itemIndex}`,
            kind: 'invandning',
            text,
            group: 'invandningar',
            source: `Invändning: ${title} · ${alt.label}`,
            folded: fold(`${text} Invändning ${title} ${alt.label}`),
            open: { serviceId: 'konsumentkollen', viewId: 'invandningar' },
          });
        });
      });
    });
  });

  return items;
}

/* ---------- Sökning ---------- */

/** Ord i en normaliserad text. */
function wordsOf(folded: string): string[] {
  return folded.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Hur väl ett sökord (eller dess synonym) matchar ett ord i texten. 0 = ingen träff. */
function wordScore(term: string, words: string[]): number {
  let best = 0;
  for (const w of words) {
    if (w === term) return 3;
    // Prefix: "kapn" → "kapning". Böjning: "kapningar" → "kapning" (högst tre tecken extra).
    // Ett långt sökord får inte matcha ett kort ord inuti sig.
    if (term.length >= 4 && w.startsWith(term)) best = Math.max(best, 2);
    else if (w.length >= 5 && term.startsWith(w) && term.length - w.length <= 3) best = Math.max(best, 1.5);
  }
  return best;
}

const KIND_ORDER: Record<InstantKind, number> = { bibliotek: 0, egen: 1, loop: 2, manus: 3, invandning: 4 };

/**
 * Söker i indexet. Ett ord ger träffar för ordet och dess synonymer.
 * Flera ord kräver att ungefär hälften av orden hittas. Avsikter ("pris",
 * "tid", "skydd") ger extra vikt åt de kategorier som brukar passa.
 */
export function searchInstant(
  query: string,
  items: InstantItem[],
  opts: { filter?: InstantFilter } = {},
): InstantHit[] {
  // Enstaka siffror (t.ex. "2" i "Loop 2") räknas också, annars rankas fel loop först.
  const tokens = [...new Set([...queryTokens(query), ...(query.match(/\d+/g) ?? [])])];
  if (tokens.length === 0) return [];
  const filter = opts.filter ?? 'alla';
  const intents = detectIntents(query);
  const boostFor = (group: InstantItem['group']) =>
    group ? intents.reduce((sum, i) => sum + (i.boosts[group as PhraseCategoryId] ?? 0), 0) : 0;
  const needed = Math.max(1, Math.ceil(tokens.length / 2));

  // Synonymer per sökord: ordet själv väger mer än synonymerna.
  const variants = tokens.map((t) =>
    expansionsFor(t).map((alt) => ({ term: fold(alt), weight: fold(alt) === fold(t) ? 1 : 0.6 })),
  );

  const hits: InstantHit[] = [];
  for (const item of items) {
    if (filter !== 'alla' && item.group !== filter) continue;
    const words = wordsOf(item.folded);
    let score = 0;
    const matched: string[] = [];
    tokens.forEach((t, i) => {
      let best = 0;
      for (const v of variants[i]) best = Math.max(best, wordScore(v.term, words) * v.weight);
      if (best > 0) {
        matched.push(t);
        score += best;
      }
    });
    if (matched.length < needed) continue;
    score += matched.length * 2 + (matched.length > 0 ? boostFor(item.group) * 0.5 : 0);
    hits.push({ ...item, score, matched });
  }

  return hits.sort((a, b) => b.score - a.score || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** Sökord i en formulering, för diskret markering. Returnerar delar i ordning. */
export function highlightParts(text: string, query: string): { t: string; hit: boolean }[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0 || !text) return [{ t: text, hit: false }];
  const chars = [...text];
  const folded = chars.map((c) => fold(c));
  const flat = folded.join('');
  // Teckenposition i originaltexten för varje position i den normaliserade texten
  const origIndex: number[] = [];
  folded.forEach((f, i) => {
    for (let k = 0; k < f.length; k++) origIndex.push(i);
  });
  const marks = new Array<boolean>(chars.length).fill(false);
  for (const t of tokens) {
    let from = 0;
    while (from < flat.length) {
      const at = flat.indexOf(t, from);
      if (at < 0) break;
      const before = at === 0 || /[^\p{L}\p{N}]/u.test(flat[at - 1]);
      if (before) {
        for (let k = at; k < at + t.length; k++) marks[origIndex[k]] = true;
      }
      from = at + t.length;
    }
  }
  const parts: { t: string; hit: boolean }[] = [];
  chars.forEach((c, i) => {
    const hit = marks[i];
    const last = parts[parts.length - 1];
    if (last && last.hit === hit) last.t += c;
    else parts.push({ t: c, hit });
  });
  return parts;
}

/** Visar etiketten för avsikter (för förklaring under sökfältet). */
export function intentLabels(query: string): string[] {
  return detectIntents(query).map((i) => i.label);
}


/* ---------- Åtgärder ---------- */

/**
 * Favorit-id. Formuleringar delar favoritlistan med /phrases (prefixet "pp:"
 * där är detsamma). Övriga källor får egna id så att de inte blandas ihop.
 */
export function instantFavId(item: InstantItem): string {
  return item.phrase ? `pp:${item.phrase.id}` : `instant:${item.key}`;
}

/** Kort version: första meningen, utan att något läggs till. */
export function shortText(text: string): string {
  const m = text.match(/^.*?[.!?](?=\s|$)/);
  return m ? m[0] : text;
}

/** Adress till källan i ursprungligt sammanhang. */
export function openTarget(item: InstantItem): string {
  if (item.phrase) {
    const q = encodeURIComponent(item.phrase.text.slice(0, 60));
    return item.kind === 'egen' ? `/phrases?q=${q}` : `/phrases?kategori=${item.phrase.category}&q=${q}`;
  }
  const o = item.open ?? { serviceId: 'konsumentkollen' as ServiceId, viewId: 'manus' as ContentViewId };
  const params = new URLSearchParams({ service: o.serviceId, view: o.viewId });
  if (o.scriptId) {
    params.set('script', o.scriptId);
    params.set('section', String(o.sectionIndex ?? 0));
  }
  return `/strategies?${params.toString()}`;
}

/** AI-omskrivning tar 5–400 tecken (samma gräns som API:t). */
export const REWRITE_MIN = 5;
export const REWRITE_MAX = 400;

export function rewriteProblem(text: string): string | null {
  if (text.trim().length < REWRITE_MIN) return 'Texten är för kort för omskrivning.';
  if (text.length > REWRITE_MAX) return 'Texten är för lång för AI-omskrivning. Använd Kopiera eller Öppna.';
  return null;
}
