import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { admin } from '@/lib/secrets';
import { getUsers } from '@/lib/users';
import { EMPTY_PERSONAL_DATA, sanitizePersonalData } from '@/lib/power-phrases-data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const jsonReply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: privateHeaders });

const MAX_BODY_CHARS = 250_000;

/** Samma regel som övriga personliga API:er: bara aktiva konton. Vid fel nekas åtkomst. */
async function isActiveUser(username: string): Promise<boolean> {
  try {
    const users = await getUsers();
    return users.some((u) => u.username === username);
  } catch {
    return false;
  }
}

/**
 * Personliga Power Phrases (en rad per användare). Användarnamnet tas bara från den
 * verifierade sessionen, aldrig från request-kroppen, så att data inte kan läsas
 * eller skrivas över för någon annan.
 */
export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  try {
    const { data, error } = await admin()
      .from('power_phrase_user_data')
      .select('data')
      .eq('username', session.username)
      .maybeSingle();
    if (error) return jsonReply({ error: 'Kunde inte läsa dina formuleringar just nu.' }, 500);
    return jsonReply({ data: sanitizePersonalData(data?.data ?? EMPTY_PERSONAL_DATA) });
  } catch {
    return jsonReply({ error: 'Databasen är inte korrekt konfigurerad.' }, 503);
  }
}

export async function PUT(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return jsonReply({ error: 'Inte inloggad' }, 401);
  if (!(await isActiveUser(session.username))) return jsonReply({ error: 'Ditt konto är inaktiverat eller saknas.' }, 403);

  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) return jsonReply({ error: 'För mycket data.' }, 413);
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return jsonReply({ error: 'Ogiltig JSON-förfrågan.' }, 400);
  }

  const clean = sanitizePersonalData(body?.data);
  try {
    const { error } = await admin()
      .from('power_phrase_user_data')
      .upsert({ username: session.username, data: clean, updated_at: new Date().toISOString() }, { onConflict: 'username' });
    if (error) return jsonReply({ error: 'Kunde inte spara just nu. Försök igen.' }, 500);
    return jsonReply({ data: clean });
  } catch {
    return jsonReply({ error: 'Databasen är inte korrekt konfigurerad.' }, 503);
  }
}
