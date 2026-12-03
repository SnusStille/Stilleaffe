import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getUsers } from '@/lib/users';
import { getKeys } from '@/lib/secrets';
import { requestClaude } from '@/lib/power-phrases-anthropic';
import { PP_CATEGORIES, PP_TEXT_MAX, type PhraseCategoryId } from '@/lib/power-phrases';
import { buildQualityUser, parseQualityResult, QUALITY_SYSTEM_PROMPT } from '@/lib/power-phrases-quality';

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
 * AI-kontroll av en formulering. Texten skickas från klienten men ändrar inget i
 * biblioteket. Resultatet visas bara för säljaren, som själv väljer att använda det.
 */
export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  const now = Date.now();
  const recent = (hits.get(session.username) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return jsonReply({ error: 'För många kontroller på kort tid. Vänta en stund.' }, 429);
  recent.push(now);
  hits.set(session.username, recent);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }
  const text = typeof body?.text === 'string' ? body.text.replace(/\r\n/g, '\n').trim() : '';
  if (text.length < 5 || text.length > PP_TEXT_MAX) return jsonReply({ error: 'Formuleringen har fel längd.' }, 400);
  const category = PP_CATEGORIES.some((c) => c.id === body?.category) ? (body.category as PhraseCategoryId) : null;

  const keys = await getKeys().catch(() => [] as string[]);
  if (!keys.length) {
    return jsonReply({ error: 'AI-kontroll är inte aktiverad i den här miljön (ANTHROPIC_API_KEY saknas).' }, 503);
  }

  const result = await requestClaude({
    keys,
    system: QUALITY_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildQualityUser(text, category) }],
    maxTokens: 700,
    temperature: 0.3,
  });
  if (result.ok === false) return jsonReply({ error: result.error }, result.status);
  const parsed = parseQualityResult(result.text);
  if (!parsed) return jsonReply({ error: 'AI:n gav inget godkänt förbättringsförslag. Försök igen.' }, 502);
  return jsonReply({ result: parsed, model: result.model });
}
