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
  const settings: Record<string, string> = {};
  try {
    const { data } = await admin().from('app_settings').select('key,value');
    for (const r of data || []) {
      if (!/^seen_[a-z0-9_-]{1,40}$/.test(r.key)) continue;
      settings[r.key] = r.value;
    }
  } catch {}
  const users = session.role === 'manager' ? await getUsers() : undefined;
  const ai = await keyStatus().catch(() => ({ configured: false, source: null }));
  return NextResponse.json(
    { ok: true, serverNow: new Date().toISOString(), me: session, settings, users, ai: { configured: ai.configured, source: ai.source } },
    { headers: privateHeaders },
  );
}

export async function PATCH(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: privateHeaders });
  if (session.role !== 'manager') {
    return NextResponse.json({ error: 'Endast chefer kan uppdatera e-postinställningar.' }, { status: 403, headers: privateHeaders });
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ogiltig JSON' }, { status: 400, headers: privateHeaders });
  }
  const username = String(body?.username || '').trim().toLowerCase();
  const email = body?.email == null || String(body.email).trim() === '' ? null : String(body.email).trim();
  if (!['affe', 'fredland', 'stille'].includes(username)) {
    return NextResponse.json({ error: 'Okänd användare.' }, { status: 400, headers: privateHeaders });
  }
  if (email !== null && !isValidRealEmail(email)) {
    return NextResponse.json({ error: 'Ange en giltig, riktig e-postadress.' }, { status: 400, headers: privateHeaders });
  }
  const { error } = await admin()
    .from('app_users')
    .update({ email })
    .eq('username', username);
  if (error) {
    return NextResponse.json({ error: 'Kunde inte spara e-post: ' + error.message }, { status: 500, headers: privateHeaders });
  }
  clearUsersCache();
  return NextResponse.json({ ok: true, username, email }, { headers: privateHeaders });
}
