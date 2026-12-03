/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — 06. Quality Check (regler)
 *
 * Snabba regler som alltid körs, utan AI. De flaggar vad som bör ses över.
 * Regler kan inte avgöra sanningshalten i ett påstående. Därför markeras
 * produktpåståenden som "obekräftade" tills verifierade ViPo-villkor finns.
 * ------------------------------------------------------------------ */

import { PP_LIBRARY, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import { fold, queryTokens } from '@/lib/power-phrases-search';

export type QualityFlag = {
  id: 'kort' | 'lang' | 'siffror' | 'produkt' | 'press' | 'overdrift' | 'upprepning' | 'liknande';
  severity: 'info' | 'varning';
  label: string;
};

/** Verifierade ViPo-villkor finns inte i systemet än. Då är alla produktpåståenden obekräftade. */
export const VIPO_TERMS_VERIFIED = false;

const PRODUCT_CLAIM = /\b(garant\w*|ersätt\w*|ersatt\w*|självrisk\w*|sjalvrisk\w*|ångerrätt\w*|angerratt\w*|gratis|förhindr\w*|forhindr\w*|stoppar|skyddar dig helt|ingår alltid|billigast|bäst|kostar \d)/i;
const PRESSURE = /\b(måste bestämma|bestäm dig nu|nu direkt|sista chansen|missa inte|du måste|måste du)\b/i;
const OVERSTATE = /\b(inga risker|ingen risk|helt säker\w*|inget kan hända|alla blir drabbade|du är redan drabbad|kan inte hända dig|100 ?%)\b/i;

export function ruleCheck(
  text: string,
  opts: { phrase?: Phrase; category?: PhraseCategoryId | null; others?: Phrase[] } = {},
): QualityFlag[] {
  const flags: QualityFlag[] = [];
  const t = text.trim();
  const f = fold(t);

  if (t.length < 15) flags.push({ id: 'kort', severity: 'info', label: 'Kort. Kan vara svårt att förstå utan sammanhang.' });
  if (t.length > 220) flags.push({ id: 'lang', severity: 'info', label: 'Lång för ett telefonsamtal. Överväg att dela upp den.' });
  if (/\d/.test(t) || /\bkr\b|kronor/i.test(t)) {
    flags.push({ id: 'siffror', severity: 'varning', label: 'Innehåller siffror eller pris. Stäm av mot verifierade villkor innan du använder den.' });
  }
  if (PRODUCT_CLAIM.test(t) || opts.phrase?.vipo) {
    flags.push({
      id: 'produkt',
      severity: 'varning',
      label: VIPO_TERMS_VERIFIED
        ? 'Produktpåstående. Stäm av mot ViPos villkor.'
        : 'Obekräftat produktpåstående. Verifierade ViPo-villkor saknas, så påståendet kan inte bedömas.',
    });
  }
  if (PRESSURE.test(t)) flags.push({ id: 'press', severity: 'varning', label: 'Pressande språk. Låt kunden få tid att välja.' });
  if (OVERSTATE.test(f)) flags.push({ id: 'overdrift', severity: 'varning', label: 'Överdriven säkerhet. Kan kännas vilseledande.' });

  // Upprepning inom meningen: samma innehållsord flera gånger.
  const counts = new Map<string, number>();
  for (const tok of queryTokens(t)) if (tok.length >= 5) counts.set(tok, (counts.get(tok) ?? 0) + 1);
  if ([...counts.values()].some((n) => n >= 3)) {
    flags.push({ id: 'upprepning', severity: 'info', label: 'Samma ord återkommer flera gånger.' });
  }

  // Liknar en befintlig formulering i samma kategori.
  const pool = opts.others ?? PP_LIBRARY;
  const mine = new Set(queryTokens(t).filter((x) => x.length >= 4));
  if (mine.size >= 4) {
    const cat: PhraseCategoryId | undefined = opts.phrase?.category ?? opts.category ?? undefined;
    for (const p of pool) {
      if (p.id === opts.phrase?.id || (cat && p.category !== cat)) continue;
      const theirs = new Set(queryTokens(p.text).filter((x) => x.length >= 4));
      const inter = [...mine].filter((x) => theirs.has(x)).length;
      const union = new Set([...mine, ...theirs]).size;
      if (union && inter / union >= 0.6) {
        flags.push({ id: 'liknande', severity: 'info', label: `Liknar "${p.text.slice(0, 50)}…". Överväg om den tillför något nytt.` });
        break;
      }
    }
  }
  return flags;
}

export type QualityResult = {
  clarity: { score: number; comment: string };
  natural: { score: number; comment: string };
  relevance: { score: number; comment: string };
  repetition: string;
  pressure: string;
  /** Produktpåståenden och status. Status är alltid "obekräftat" när underlag saknas. */
  claims: { text: string; status: 'obekräftat' | 'stämmer' | 'stämmer inte' }[];
  improved: string;
  why: string;
};

export const QUALITY_SYSTEM_PROMPT = [
  'Du granskar en formulering som en säljare ska använda i ett telefonsamtal, på svenska.',
  'Bedöm: tydlighet, naturligt språk, relevans för samtalet, upprepningar, pressande eller vilseledande språk, och obekräftade produktpåståenden.',
  'Verifierade ViPo-villkor finns inte i systemet. Markera därför varje produktpåstående som "obekräftat". Gissa aldrig om ett villkor stämmer.',
  'Ge ett förbättrat alternativ. Det får inte innehålla nya påståenden, siffror, priser, garantier eller produktfunktioner. Ta bort obekräftade påståenden i förbättringen eller formulera dem som frågor.',
  'Förklara kort varför förbättringen är bättre.',
  'Svara endast med ett JSON-objekt i formatet:',
  '{"tydlighet":{"betyg":1-5,"kommentar":""},"naturligt":{"betyg":1-5,"kommentar":""},"relevans":{"betyg":1-5,"kommentar":""},"upprepningar":"","pressande":"","produktpastaenden":[{"text":"","status":"obekräftat"}],"forbattrad":"","varfor":""}',
].join('\n');

export function buildQualityUser(text: string, category: PhraseCategoryId | null): string {
  return [`Formulering: "${text}"`, category ? `Kategori: ${category}` : '', 'Underlag för produktpåståenden: saknas (inga verifierade ViPo-villkor).'].filter(Boolean).join('\n');
}

const str = (v: unknown, max = 400): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const score = (v: unknown): number => {
  const n = Math.round(Number((v as { betyg?: unknown })?.betyg ?? NaN));
  return Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 0;
};

/** Tolkar modellens svar. Krävs den förbättrade formuleringen och den måste vara säker. */
export function parseQualityResult(raw: string): QualityResult | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o: Record<string, any>;
  try {
    o = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const improved = str(o?.forbattrad, 300);
  if (!improved) return null;
  // Samma säkerhetsregler som för övriga AI-förslag.
  if (/\d/.test(improved) || /\bkr\b|kronor/i.test(improved)) return null;
  if (PRODUCT_CLAIM.test(improved) || PRESSURE.test(improved) || OVERSTATE.test(fold(improved))) return null;
  const claims = Array.isArray(o.produktpastaenden)
    ? o.produktpastaenden
        .map((c: any) => ({ text: str(c?.text, 200), status: 'obekräftat' as const }))
        .filter((c: { text: string }) => c.text)
        .slice(0, 5)
    : [];
  return {
    clarity: { score: score(o.tydlighet), comment: str((o.tydlighet as any)?.kommentar) },
    natural: { score: score(o.naturligt), comment: str((o.naturligt as any)?.kommentar) },
    relevance: { score: score(o.relevans), comment: str((o.relevans as any)?.kommentar) },
    repetition: str(o.upprepningar),
    pressure: str(o.pressande),
    claims,
    improved,
    why: str(o.varfor, 300),
  };
}
