import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import {
  getMissionDashboardPayload,
  markMissionOpenedBySeller,
  resolveServerNow,
  updateMissionWithAudit,
  type FocusKey,
} from '@/lib/mission';
import {
  isValidRealEmail,
  sendManualTestMissionEmail,
} from '@/lib/mission-email';
import { clearUsersCache } from '@/lib/users';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, status = 400) =>
  NextResponse.json({ error: m }, { status, headers: privateHeaders });

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.username === 'kvist') return err('Ditt konto är inaktiverat.', 403);

  try {
    const missionData = await getMissionDashboardPayload({
      role: session.role,
      username: session.username,
      now: resolveServerNow(req),
    });
    return NextResponse.json(
      { ok: true, missionData },
      { headers: privateHeaders },
    );
  } catch (e: any) {
    console.error('[api/advent] missionData error:', e?.message || e);
    return err('Kunde inte hämta Julkalendern just nu.', 500);
  }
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

  const action = String(b?.action || '');

  // Säljare öppnar sin tillgängliga lucka i Julkalendern (max 1 arbetsdag i förväg)
  if (action === 'open_mission') {
    if (session.role !== 'seller') {
      return err('Chefer öppnar luckor automatiskt kl 10:00 svensk tid.', 403);
    }
    const missionDate = String(b?.missionDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(missionDate)) {
      return err('Ogiltigt datumformat (YYYY-MM-DD krävs).');
    }
    try {
      const res = await markMissionOpenedBySeller({
        missionDate,
        sellerUsername: session.username,
        now: resolveServerNow(req),
      });
      return NextResponse.json({ ok: true, missionDate, openedAt: res.openedAt }, { headers: privateHeaders });
    } catch (e: any) {
      return err(e?.message || 'Kunde inte öppna luckan.', 403);
    }
  }

  // Chefer justerar eller skickar testmejl
  if (action === 'update_mission') {
    if (session.role !== 'manager') {
      return err('Endast chefer kan uppdatera eller korrigera Julkalendern.', 403);
    }
    const missionDate = String(b?.missionDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(missionDate)) {
      return err('Ogiltigt datumformat (YYYY-MM-DD krävs).');
    }
    try {
      const saved = await updateMissionWithAudit({
        missionDate,
        actorUsername: session.username,
        workHours: Number(b?.workHours),
        salesTarget: Number(b?.salesTarget),
        focusKey: String(b?.focusKey || 'avslut') as FocusKey,
        challengeText: b?.challengeText ? String(b.challengeText) : undefined,
        reason: b?.reason ? String(b.reason) : undefined,
      });
      return NextResponse.json({ ok: true, missionDate: saved.mission_date }, { headers: privateHeaders });
    } catch (e: any) {
      return err(e?.message || 'Kunde inte uppdatera luckan.', 400);
    }
  }

  if (action === 'save_andreen_email' || action === 'save_recipient_email') {
    const requestedUser =
      action === 'save_andreen_email'
        ? 'affe'
        : String(b?.username || session.username).trim().toLowerCase();

    if (session.role !== 'manager' && requestedUser !== session.username) {
      return err('Du kan bara ändra din egen e-postadress.', 403);
    }
    if (!['affe', 'stille'].includes(requestedUser)) {
      return err('Endast Andreen och Stille tar emot morgonmejlet.', 400);
    }
    const rawEmail = b?.email == null ? '' : String(b.email).trim();
    if (rawEmail !== '' && !isValidRealEmail(rawEmail)) {
      return err('Ange en giltig, riktig e-postadress (inte @labellab.local).');
    }
    try {
      const { error } = await admin()
        .from('app_users')
        .update({ email: rawEmail === '' ? null : rawEmail })
        .eq('username', requestedUser);
      if (error) return err('Kunde inte spara e-post: ' + error.message, 500);
      clearUsersCache();
      return NextResponse.json(
        { ok: true, username: requestedUser, email: rawEmail === '' ? null : rawEmail },
        { headers: privateHeaders },
      );
    } catch (e: any) {
      return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
    }
  }

  if (action === 'send_test_email') {
    const requestedTarget = String(b?.targetUsername || (session.role === 'seller' ? 'stille' : 'all')).trim();
    if (session.role !== 'manager' && requestedTarget !== session.username) {
      return err('Du kan bara skicka testmejl till din egen adress.', 403);
    }
    const targetUsername =
      requestedTarget === 'affe' || requestedTarget === 'stille' || requestedTarget === 'all'
        ? requestedTarget
        : 'affe';
    const result = await sendManualTestMissionEmail({
      targetUsername,
      overrideRecipientEmail:
        session.role === 'manager' && b?.recipientEmail ? String(b.recipientEmail) : undefined,
    });
    return NextResponse.json(result, {
      status: result.ok ? 200 : 400,
      headers: privateHeaders,
    });
  }

  return err('Okänd åtgärd för Julkalendern.', 400);
}
