import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { todayISO } from '@/lib/calc';
import {
  getDailyFocusForDate,
  listDailyFocus,
  updateDailyFocusPreferences,
  upsertDailyFocus,
} from '@/lib/daily-focus';

export const dynamic = 'force-dynamic';
const noStore = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

function validDate(d: unknown): d is string {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(d + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Åtkomst nekad.', 403);

  try {
    const today = todayISO();
    const [focusToday, history] = await Promise.all([
      getDailyFocusForDate(session.username, today),
      listDailyFocus(session.username, 90),
    ]);
    return NextResponse.json({ today: focusToday, history }, { headers: noStore });
  } catch (e: any) {
    return fail('Kunde inte hämta dagens fokus: ' + (e?.message || 'okänt fel'), 500);
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Åtkomst nekad.', 403);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail('Ogiltig förfrågan');
  }

  const focusDate = body?.focus_date ? String(body.focus_date) : todayISO();
  if (!validDate(focusDate)) return fail('Ogiltigt datum.');
  if (focusDate > todayISO()) return fail('Du kan inte skapa fokus för ett framtidsdatum.');

  const salesTarget = Number(body?.sales_target ?? 0);
  const tbTarget = Number(body?.tb_target ?? 0);
  const goalText = String(body?.goal_text ?? '').trim();
  const focusArea = String(body?.focus_area ?? '').trim();

  if (!Number.isInteger(salesTarget) || salesTarget < 0 || salesTarget > 999) {
    return fail('Dagligt säljmål måste vara ett heltal mellan 0 och 999.');
  }
  if (!Number.isFinite(tbTarget) || tbTarget < 0 || tbTarget > 1_000_000) {
    return fail('Dagligt TB-mål måste vara ≥ 0.');
  }
  if (!goalText && !focusArea && salesTarget === 0) {
    return fail('Ange minst ett säljmål eller ett fokusområde för dagen.');
  }

  try {
    const saved = await upsertDailyFocus({
      username: session.username,
      focus_date: focusDate,
      sales_target: salesTarget,
      tb_target: tbTarget,
      goal_text: goalText,
      focus_area: focusArea,
      reminders_muted: typeof body?.reminders_muted === 'boolean' ? body.reminders_muted : undefined,
    });
    return NextResponse.json({ ok: true, focus: saved }, { headers: noStore });
  } catch (e: any) {
    const msg = e?.message || 'okänt fel';
    const status = /NEXT_PUBLIC_SUPABASE_URL|SUPABASE/i.test(msg) ? 503 : 500;
    return fail('Kunde inte spara dagens fokus: ' + msg, status);
  }
}

export async function PATCH(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Åtkomst nekad.', 403);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail('Ogiltig förfrågan');
  }

  const focusDate = body?.focus_date ? String(body.focus_date) : todayISO();
  if (!validDate(focusDate)) return fail('Ogiltigt datum.');

  try {
    await updateDailyFocusPreferences({
      username: session.username,
      focus_date: focusDate,
      reminders_muted: typeof body?.reminders_muted === 'boolean' ? body.reminders_muted : undefined,
      dismiss_today: body?.dismiss_today === true,
    });
    const updated = await getDailyFocusForDate(session.username, focusDate);
    return NextResponse.json({ ok: true, focus: updated }, { headers: noStore });
  } catch (e: any) {
    return fail('Kunde inte uppdatera påminnelseinställningar: ' + (e?.message || 'okänt fel'), 500);
  }
}
