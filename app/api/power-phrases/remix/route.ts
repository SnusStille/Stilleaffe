import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getUsers } from '@/lib/users';
import { getKeys } from '@/lib/secrets';
import { requestClaude } from '@/lib/power-phrases-anthropic';
import {
  PP_CATEGORIES,
  PP_LIBRARY,
  PP_TEXT_MAX,
  type Phrase,
  type PhraseCategoryId,
} from '@/lib/power-phrases';
import {
  REMIX_STYLE_IDS,
  buildRemixMessages,
  parseRemixOutput,
  selectRemixVariants,
  type RemixProfileHint,
  type RemixStyleId,
} from '@/lib/power-phrases-search';
import { COMM_STYLES, HUMOR_LEVELS } from '@/lib/sales-dna';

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
const LIMIT = 30;

async function isActiveUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return false;
  }
}

/**
 * Phrase Remix: skapar tre alternativ i vald stil via befintlig Anthropic-integration.
 * Biblioteksformuleringar hämtas från servern (klientens text ignoreras). Egna formuleringar
 * (id som börjar med egen-) får skickas med text. Varje variant kontrolleras innan den
 * skickas tillbaka.
 */
export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  const now = Date.now();
  const recent = (hits.get(session.username) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return jsonReply({ error: 'För många omskrivningar på kort tid. Vänta en stund.' }, 429);
  recent.push(now);
  hits.set(session.username, recent);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }

  const style = body?.style as RemixStyleId;
  if (!REMIX_STYLE_IDS.includes(style)) return jsonReply({ error: 'Välj en giltig stil.' }, 400);

  const id = typeof body?.phraseId === 'string' ? body.phraseId : '';
  let phrase: Phrase | null = PP_LIBRARY.find((p) => p.id === id) ?? null;
  // Fri text: inklistrad formulering som inte finns i biblioteket. Hålls kort och skickas aldrig vidare.
  const freeText = !phrase && (id === '' || id === 'fri');
  if (!phrase && (freeText || id.startsWith('egen-')) && typeof body?.text === 'string') {
    const text = body.text.trim();
    if (text.length < 5 || text.length > PP_TEXT_MAX) return jsonReply({ error: 'Formuleringen har fel längd.' }, 400);
    const category = PP_CATEGORIES.some((c) => c.id === body?.category) ? (body.category as PhraseCategoryId) : 'oppningar';
    phrase = { id: freeText ? 'fri' : id, text, category, situation: 'oppning', tone: 'avslappnad' };
  }
  if (!phrase) return jsonReply({ error: 'Formuleringen finns inte.' }, 404);

  // Profilens enum-värden som bakgrund. Anteckningar och texter skickas aldrig.
  const profile: RemixProfileHint = {};
  if (body?.profile && typeof body.profile === 'object') {
    const pr = body.profile as Record<string, unknown>;
    if (COMM_STYLES.some((c) => c.id === pr.communication)) profile.communication = pr.communication as string;
    if (HUMOR_LEVELS.some((h) => h.id === pr.humor)) profile.humor = pr.humor as string;
  }

  const keys = await getKeys().catch(() => [] as string[]);
  if (!keys.length) {
    return jsonReply(
      { error: 'Omskrivning med AI är inte aktiverad i den här miljön (ANTHROPIC_API_KEY saknas).' },
      503,
    );
  }

  const { system, user } = buildRemixMessages(phrase, style, profile);
  const result = await requestClaude({
    keys,
    system,
    messages: [{ role: 'user', content: user }],
    maxTokens: 500,
    temperature: 0.8,
  });
  if (result.ok === false) return jsonReply({ error: result.error }, result.status);
  const raw = result.text;
  const modelUsed = result.model;

  const { variants, rejected } = selectRemixVariants(parseRemixOutput(raw), phrase);
  if (variants.length === 0) {
    return jsonReply({ error: 'Inga förslag klarade kontrollen. Försök igen eller välj en annan stil.' }, 502);
  }
  return jsonReply({ variants, rejected, style, model: modelUsed });
}
