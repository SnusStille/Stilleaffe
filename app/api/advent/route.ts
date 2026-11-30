import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { ADVENT_DOORS, isDoorUnlocked, stockholmTodayISO } from '@/lib/advent';
import {
  getMissionDashboardPayload,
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

  const today = stockholmTodayISO();
  let progress: any[] = [];
  let overrides: any[] = [];

  try {
    const sb = admin();
    const [pRes, oRes] = await Promise.all([
      sb.from('advent_progress').select('*'),
      sb.from('advent_overrides').select('*'),
    ]);
    if (!pRes.error && pRes.data) progress = pRes.data;
    if (!oRes.error && oRes.data) overrides = oRes.data;
  } catch {
    // Graceful fallback if migration hasn't been run yet
  }

  const overrideMap = new Map(overrides.map((o) => [Number(o.day), o]));

  const doors = ADVENT_DOORS.map((d) => {
    const ov = overrideMap.get(d.day);
    const unlocked = isDoorUnlocked(d.day, today);
    const doorProgress = progress.filter((p) => Number(p.day) === d.day);
    const mine = doorProgress.find((p) => p.username === session.username);

    return {
      day: d.day,
      title: unlocked ? ov?.title || d.title : `Lucka ${d.day}`,
      category: d.category,
      kind: d.kind,
      points: ov?.points != null ? Number(ov.points) : d.points,
      unlocked,
      openedByMe: Boolean(mine),
      completedByMe: Boolean(mine?.completed_at),
      completedBy: doorProgress.filter((p) => p.completed_at).map((p) => p.username),
      prompt: unlocked ? ov?.prompt || d.prompt : 'Låst tills decemberdagen är här.',
      options: unlocked ? d.options : undefined,
      correctIndex: unlocked ? d.correctIndex : undefined,
      answerText: unlocked ? d.answerText : undefined,
      rewardText: unlocked ? ov?.reward_text || d.rewardText : '',
    };
  });

  const totalTeamPoints = progress.reduce((s, p) => s + Number(p.points || 0), 0);

  let missionData = null;
  try {
    missionData = await getMissionDashboardPayload({
      role: session.role,
      username: session.username,
    });
  } catch (e: any) {
    console.error('[api/advent] missionData error:', e?.message || e);
  }

  return NextResponse.json(
    {
      today,
      doors,
      totalTeamPoints,
      missionData,
    },
    { headers: privateHeaders },
  );
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return err('Ogiltig förfrågan');
  }

  const action = String(b?.action || '');

  // ---- THE DAILY MISSION ACTIONS ----
  if (action === 'update_mission') {
    if (session.role !== 'manager') {
      return err('Endast chefer kan uppdatera eller korrigera Daily Mission.', 403);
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
      return err(e?.message || 'Kunde inte uppdatera uppdraget.', 400);
    }
  }

  if (action === 'save_andreen_email') {
    if (session.role !== 'manager') {
      return err('Endast chefer kan uppdatera e-postmottagare.', 403);
    }
    const rawEmail = String(b?.email || '').trim();
    if (!isValidRealEmail(rawEmail)) {
      return err('Ange en giltig, riktig e-postadress (inte @labellab.local).');
    }
    try {
      const { error } = await admin()
        .from('app_users')
        .update({ email: rawEmail })
        .eq('username', 'affe');
      if (error) return err('Kunde inte spara e-post: ' + error.message, 500);
      clearUsersCache();
      return NextResponse.json({ ok: true, email: rawEmail }, { headers: privateHeaders });
    } catch (e: any) {
      return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
    }
  }

  if (action === 'send_test_email') {
    if (session.role !== 'manager') {
      return err('Endast chefer kan skicka testmejl.', 403);
    }
    const result = await sendManualTestMissionEmail({
      overrideRecipientEmail: b?.recipientEmail ? String(b.recipientEmail) : undefined,
    });
    return NextResponse.json(result, {
      status: result.ok ? 200 : 400,
      headers: privateHeaders,
    });
  }

  // ---- LEGACY DECEMBER DOORS (1–24) ----
  const day = Number(b?.day);
  if (!Number.isInteger(day) || day < 1 || day > 24) return err('Ogiltig lucka (1–24).');

  if (action === 'override') {
    if (session.role !== 'manager') return err('Bara chefer kan redigera julkalendern.', 403);
    try {
      const { error } = await admin()
        .from('advent_overrides')
        .upsert({
          day,
          title: b?.title ? String(b.title).trim() : null,
          prompt: b?.prompt ? String(b.prompt).trim() : null,
          points: b?.points != null ? Math.max(0, Number(b.points)) : null,
          reward_text: b?.reward_text ? String(b.reward_text).trim() : null,
          updated_by: session.username,
          updated_at: new Date().toISOString(),
        });
      if (error) return err('Kunde inte spara: ' + error.message, 500);
      return NextResponse.json({ ok: true }, { headers: privateHeaders });
    } catch (e: any) {
      return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
    }
  }

  const today = stockholmTodayISO();
  if (!isDoorUnlocked(day, today)) {
    return err(`Lucka ${day} är låst tills ${day} december 2026 (svensk tid).`, 403);
  }

  const door = ADVENT_DOORS.find((d) => d.day === day)!;

  try {
    const sb = admin();
    const { data: existing } = await sb
      .from('advent_progress')
      .select('*')
      .eq('username', session.username)
      .eq('day', day)
      .maybeSingle();

    if (action === 'open') {
      if (!existing) {
        await sb.from('advent_progress').insert({
          username: session.username,
          day,
          points: 0,
        });
      }
      return NextResponse.json({ ok: true }, { headers: privateHeaders });
    }

    if (action === 'complete') {
      if (existing?.completed_at) {
        return NextResponse.json(
          { ok: true, alreadyCompleted: true, points: existing.points },
          { headers: privateHeaders },
        );
      }
      const awarded = door.points;
      await sb.from('advent_progress').upsert(
        {
          username: session.username,
          day,
          opened_at: existing?.opened_at || new Date().toISOString(),
          completed_at: new Date().toISOString(),
          points: awarded,
          answer: b?.answer != null ? String(b.answer).slice(0, 200) : null,
        },
        { onConflict: 'username,day' },
      );
      return NextResponse.json({ ok: true, points: awarded }, { headers: privateHeaders });
    }

    return err('Okänd åtgärd.');
  } catch (e: any) {
    return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
  }
}
