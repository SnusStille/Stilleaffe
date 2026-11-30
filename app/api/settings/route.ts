import { NextResponse } from 'next/server';
import { admin, keyStatus } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { clearUsersCache, getUsers } from '@/lib/users';
import { isValidRealEmail } from '@/lib/mission-email';

export const dynamic = 'force-dynamic';

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: privateHeaders });
  if (session.username === 'kvist') return NextResponse.json({ error: 'Ditt konto är inaktiverat.' }, { status: 403, headers: privateHeaders });
  const settings: Record<string, string> = {};
  try {
    const { data } = await admin().from('app_settings').select('key,value');
    for (const r of data || []) {
      if (!/^seen_[a-z0-9_-]{1,40}$/.test(r.key)) continue;
      settings[r.key] = r.value;
    }
  } catch {}
  const users = session.role === 'manager' ? await getUsers() : undefined;
  let myEmail: string | null = null;
  try {
    const { data: selfRow } = await admin()
      .from('app_users')
      .select('email')
      .eq('username', session.username)
      .limit(1);
    myEmail = (selfRow || [])[0]?.email || null;
  } catch {}
  const ai = await keyStatus().catch(() => ({ configured: false, source: null }));
  return NextResponse.json(
    { ok: true, serverNow: new Date().toISOString(), me: session, myEmail, settings, users, ai: { configured: ai.configured, source: ai.source } },
    { headers: privateHeaders },
  );
}

export async function PATCH(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: privateHeaders });
  if (session.username === 'kvist') return NextResponse.json({ error: 'Ditt konto är inaktiverat.' }, { status: 403, headers: privateHeaders });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ogiltig JSON' }, { status: 400, headers: privateHeaders });
  }
  const username = String(body?.username || session.username).trim().toLowerCase();
  if (session.role !== 'manager' && username !== session.username) {
    return NextResponse.json({ error: 'Du kan endast uppdatera din egen e-postadress.' }, { status: 403, headers: privateHeaders });
  }
  const email = body?.email == null || String(body.email).trim() === '' ? null : String(body.email).trim();
  if (!['affe', 'fredland', 'stille'].includes(username)) {
    return NextResponse.json({ error: 'Okänd användare.' }, { status: 400, headers: privateHeaders });
  }
  if (email !== null && !isValidRealEmail(email)) {
    return NextResponse.json({ error: 'Ange en giltig, riktig e-postadress.' }, { status: 400, headers: privateHeaders });
  }
  let sb: ReturnType<typeof admin>;
  try {
    sb = admin();
  } catch (e: any) {
    return NextResponse.json({ error: 'Databasen är inte konfigurerad: ' + (e?.message || 'okänt fel') }, { status: 503, headers: privateHeaders });
  }
  const { error } = await sb
    .from('app_users')
    .update({ email })
    .eq('username', username);
  if (error) {
    return NextResponse.json({ error: 'Kunde inte spara e-post: ' + error.message }, { status: 500, headers: privateHeaders });
  }
  clearUsersCache();
  return NextResponse.json({ ok: true, username, email }, { headers: privateHeaders });
}
