import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getUsers } from '@/lib/users';
import { getKeys } from '@/lib/secrets';
import { requestClaude } from '@/lib/power-phrases-anthropic';
import {
  CLOSING_APPROACHES,
  COMM_STYLES,
  DNA_SUGGEST_SYSTEM,
  HUMOR_LEVELS,
  OBJECTION_APPROACHES,
  parseDnaSuggestions,
  suggestionValueValid,
  type DnaSuggestion,
} from '@/lib/sales-dna';

const COMM_IDS = COMM_STYLES.map((x) => x.id);
const HUMOR_IDS = HUMOR_LEVELS.map((x) => x.id);
const OBJECTION_IDS: string[] = OBJECTION_APPROACHES.map((x) => x.id);
const CLOSING_IDS = CLOSING_APPROACHES.map((x) => x.id);

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const jsonReply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: privateHeaders });

const hits = new Map<string, number[]>();
const WINDOW_MS = 600_000;
const LIMIT = 10;

async function isActiveUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return false;
  }
}

const num = (v: unknown, max = 1_000_000) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(0, Math.floor(v)), max) : 0);
const idOf = (v: unknown, allowed: string[]) => (typeof v === 'string' && allowed.includes(v) ? v : null);

/**
 * AI-förslag till säljprofilen. Får endast en sammanfattning med siffror och enum-värden,
 * aldrig texter, anteckningar eller namn på formuleringar. Förslagen ändrar inget. Användaren
 * måste själv välja att använda dem i klienten.
 */
export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  const now = Date.now();
  const recent = (hits.get(session.username) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return jsonReply({ error: 'För många förslag på kort tid. Vänta en stund.' }, 429);
  recent.push(now);
  hits.set(session.username, recent);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }
  const s = body?.summary;
  if (!s || typeof s !== 'object') return jsonReply({ error: 'Saknar underlag.' }, 400);

  const cats = ['oppningar', 'skamtsamma', 'behovsfragor', 'invandningar', 'forklaringar', 'avslut'];
  const tones = ['skamtsam', 'avslappnad', 'professionell', 'tydlig', 'empatisk', 'direkt'];
  const styles = ['naturlig', 'personlig', 'avslappnad', 'skamtsam', 'professionell', 'direkt', 'oliver', 'empatisk', 'sjalvsaker'];
  // Den aktuella profilen får bara skickas vidare som enum-värden. Fria texter släpps.
  const cur = s.current && typeof s.current === 'object' ? (s.current as Record<string, unknown>) : {};
  const enumOr = (v: unknown, allowed: string[]) => (typeof v === 'string' && allowed.includes(v) ? v : null);
  const objections = Array.isArray(cur.objectionApproach)
    ? cur.objectionApproach.filter((x) => typeof x === 'string' && OBJECTION_IDS.includes(x)).slice(0, 3)
    : [];
  const summary = {
    ready: s.ready === true,
    total: num(s.total),
    topTone: idOf(s.topTone, tones),
    topCategories: Array.isArray(s.topCategories) ? s.topCategories.filter((x: unknown) => idOf(x, cats)).slice(0, 3) : [],
    savedTypes: Array.isArray(s.savedTypes) ? s.savedTypes.filter((x: unknown) => idOf(x, cats)).slice(0, 3) : [],
    feedbackLeader: enumOr(s.feedbackLeader, styles),
    favCount: num(s.favCount),
    ownCount: num(s.ownCount),
    signatureCount: num(s.signatureCount),
    current: {
      communication: enumOr(cur.communication, COMM_IDS),
      humor: enumOr(cur.humor, HUMOR_IDS),
      tone: enumOr(cur.tone, tones),
      objectionApproach: objections,
      closingApproach: enumOr(cur.closingApproach, CLOSING_IDS),
    },
  };

  // Under tröskeln dras inga slutsatser, och AI anropas inte alls.
  if (!summary.ready) return jsonReply({ suggestions: [], building: true });

  const keys = await getKeys().catch(() => [] as string[]);
  if (!keys.length) {
    return jsonReply({ error: 'AI-förslag är inte aktiverade i den här miljön (ANTHROPIC_API_KEY saknas).' }, 503);
  }

  const user = ['Sammanfattning (endast siffror och enum-värden):', JSON.stringify(summary)].join('\n');
  const result = await requestClaude({
    keys,
    system: DNA_SUGGEST_SYSTEM,
    messages: [{ role: 'user', content: user }],
    maxTokens: 400,
    temperature: 0.3,
  });
  if (result.ok === false) return jsonReply({ error: result.error }, result.status);

  const current = summary.current as Record<string, unknown>;
  const suggestions = parseDnaSuggestions(result.text).filter((x: DnaSuggestion) => {
    if (!suggestionValueValid(x.field, x.value)) return false;
    // Förslag som redan gäller visas inte.
    if (x.field === 'objectionApproach') return !(current.objectionApproach as string[]).includes(x.value);
    return current[x.field] !== x.value;
  });
  return jsonReply({ suggestions, building: false, model: result.model });
}
