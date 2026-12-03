import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getUsers } from '@/lib/users';
import { getKeys } from '@/lib/secrets';
import { requestClaude } from '@/lib/power-phrases-anthropic';
import {
  FEEDBACK_SYSTEM_PROMPT,
  TRAINER_LIMITS,
  buildCustomerMessages,
  buildCustomerSystemPrompt,
  buildFeedbackMessage,
  parseTrainerFeedback,
  sanitizeTrainerConfig,
  sanitizeTranscript,
} from '@/lib/power-phrases-trainer';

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
const LIMIT = 60;

async function isActiveUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return false;
  }
}

/**
 * Sales Scenario Trainer. AI spelar kunden (action "turn") eller ger feedback
 * på träningssamtalet (action "feedback"). Ingenting sparas i databasen och ingen
 * kunddata läses. Samtalet skickas av klienten varje gång.
 */
export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  const now = Date.now();
  const recent = (hits.get(session.username) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return jsonReply({ error: 'För många träningssvar på kort tid. Vänta en stund.' }, 429);
  recent.push(now);
  hits.set(session.username, recent);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }

  const config = sanitizeTrainerConfig(body?.config);
  if (!config) return jsonReply({ error: 'Träningens upplägg är ogiltigt.' }, 400);
  const transcript = sanitizeTranscript(body?.messages);
  if (!transcript) return jsonReply({ error: `Samtalet är ogiltigt eller längre än ${TRAINER_LIMITS.maxMessages} repliker.` }, 400);

  const keys = await getKeys().catch(() => [] as string[]);
  if (!keys.length) {
    return jsonReply({ error: 'Träning med AI är inte aktiverad i den här miljön (ANTHROPIC_API_KEY saknas).' }, 503);
  }

  if (body?.action === 'turn') {
    if (transcript[transcript.length - 1].role !== 'user') {
      return jsonReply({ error: 'Det är inte kundens tur att svara.' }, 400);
    }
    const result = await requestClaude({
      keys,
      system: buildCustomerSystemPrompt(config),
      messages: buildCustomerMessages(transcript),
      maxTokens: 300,
      temperature: 0.9,
    });
    if (result.ok === false) return jsonReply({ error: result.error }, result.status);
    return jsonReply({ reply: result.text.trim().slice(0, TRAINER_LIMITS.maxMessageChars) });
  }

  if (body?.action === 'feedback') {
    const result = await requestClaude({
      keys,
      system: FEEDBACK_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildFeedbackMessage(config, transcript) }],
      maxTokens: 900,
      temperature: 0.4,
    });
    if (result.ok === false) return jsonReply({ error: result.error }, result.status);
    const feedback = parseTrainerFeedback(result.text);
    if (!feedback) return jsonReply({ error: 'Feedbacken kunde inte läsas. Försök igen.' }, 502);
    return jsonReply({ feedback });
  }

  return jsonReply({ error: 'Okänd åtgärd.' }, 400);
}
