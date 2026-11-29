import { NextResponse } from 'next/server';
import { createSessionValue, SESSION_COOKIE, sessionCookieOptions, sessionFromRequest } from '@/lib/auth';
import { changePasswordViaSupabaseAuth, getSecurityStatus } from '@/lib/supabase-auth';

export const dynamic = 'force-dynamic';
const noStore = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: noStore });
  if (session.username === 'kvist') return NextResponse.json({ error: 'Åtkomst nekad.' }, { status: 403, headers: noStore });

  try {
    const security = await getSecurityStatus(session.username);
    return NextResponse.json(security, { headers: noStore });
  } catch {
    return NextResponse.json({ provider: 'env-secret', email: `${session.username}@labellab.local` }, { headers: noStore });
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: noStore });
  if (session.username === 'kvist') return NextResponse.json({ error: 'Åtkomst nekad.' }, { status: 403, headers: noStore });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ogiltig förfrågan' }, { status: 400, headers: noStore });
  }

  const currentPassword = String(body?.currentPassword || '');
  const newPassword = String(body?.newPassword || '');
  const confirmPassword = String(body?.confirmPassword || '');

  if (!currentPassword || !newPassword || !confirmPassword) {
    return NextResponse.json({ error: 'Fyll i nuvarande lösenord, nytt lösenord och bekräftelse.' }, { status: 400, headers: noStore });
  }
  if (newPassword !== confirmPassword) {
    return NextResponse.json({ error: 'De nya lösenorden matchar inte.' }, { status: 400, headers: noStore });
  }

  const result = await changePasswordViaSupabaseAuth({
    username: session.username,
    currentPassword,
    newPassword,
  });

  if (result.ok === false) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: noStore });
  }

  const nextCookie = await createSessionValue(session.username, session.role);
  const res = NextResponse.json(
    {
      ok: true,
      authMode: result.authMode,
      message: 'Ditt lösenord har uppdaterats säkert via Supabase Auth.',
    },
    { headers: noStore },
  );
  res.cookies.set(SESSION_COOKIE, nextCookie, sessionCookieOptions());
  return res;
}
