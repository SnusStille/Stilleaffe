import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { getGoalsFor, normalizeGoals } from '@/lib/users';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: privateHeaders });

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.username === 'kvist') return err('Ditt konto är inaktiverat.', 403);
  return NextResponse.json({ goals: await getGoalsFor(session.username) }, { headers: privateHeaders });
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.username === 'kvist') return err('Ditt konto är inaktiverat.', 403);
  let b: any;
  try {
    b = await req.json();
  } catch {
    return err('Ogiltig förfrågan');
  }
  const requestedTarget = typeof b?.target_username === 'string' ? b.target_username.trim().toLowerCase() : '';
  if (session.role !== 'manager' && requestedTarget && requestedTarget !== session.username) {
    return err('Bara chefer kan ändra andra användares mål.', 403);
  }
  const targetUsername = session.role === 'manager' && requestedTarget ? requestedTarget : session.username;

  const goals = normalizeGoals(b);
  if (!Number.isInteger(goals.daily_sales) || goals.daily_sales < 0) return err('Ogiltigt dagsmål.');
  if (!Number.isInteger(goals.weekly_sales) || goals.weekly_sales < 0) return err('Ogiltigt veckomål.');
  if (!Number.isInteger(goals.monthly_sales) || goals.monthly_sales < 0) return err('Ogiltigt månadsmål.');
  if (goals.daily_tb < 0 || goals.weekly_tb < 0 || goals.monthly_tb < 0) return err('Ogiltigt TB-mål.');
  if (goals.planned_hours != null && (goals.planned_hours < 0 || goals.planned_hours > 744)) {
    return err('Ogiltigt antal planerade timmar.');
  }

  let sb: ReturnType<typeof admin>;
  try {
    sb = admin();
  } catch (e: any) {
    return err('Databasen är inte konfigurerad: ' + (e?.message || 'okänt fel'), 503);
  }

  const now = new Date().toISOString();
  const payloadWithPlanned = { username: targetUsername, ...goals, updated_at: now };
  let { error } = await sb
    .from('user_goals')
    .upsert(payloadWithPlanned, { onConflict: 'username' });
  if (error && /planned_hours/i.test(error.message || '')) {
    const { planned_hours: _ignored, ...legacyGoals } = goals;
    const retry = await sb
      .from('user_goals')
      .upsert({ username: targetUsername, ...legacyGoals, updated_at: now }, { onConflict: 'username' });
    error = retry.error;
  }
  if (error) return err('Kunde inte spara mål: ' + error.message, 500);
  return NextResponse.json({ ok: true, username: targetUsername, goals }, { headers: privateHeaders });
}
