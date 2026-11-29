import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { ADVENT_DOORS, isDoorUnlocked, stockholmTodayISO } from '@/lib/advent';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, status = 400) => NextResponse.json({ error: m }, { status, headers: privateHeaders });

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
      title: unlocked ? (ov?.title || d.title) : `Lucka ${d.day}`,
      category: d.category,
      kind: d.kind,
      points: ov?.points != null ? Number(ov.points) : d.points,
      unlocked,
      openedByMe: Boolean(mine),
      completedByMe: Boolean(mine?.completed_at),
      completedBy: doorProgress.filter((p) => p.completed_at).map((p) => p.username),
      // Only expose interactive payload when unlocked
      prompt: unlocked ? (ov?.prompt || d.prompt) : 'Låst tills decemberdagen är här.',
      options: unlocked ? d.options : undefined,
      correctIndex: unlocked ? d.correctIndex : undefined,
      answerText: unlocked ? d.answerText : undefined,
      rewardText: unlocked ? (ov?.reward_text || d.rewardText) : '',
    };
  });

  const totalTeamPoints = progress.reduce((s, p) => s + Number(p.points || 0), 0);

  return NextResponse.json(
    {
      today,
      doors,
      totalTeamPoints,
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
        return NextResponse.json({ ok: true, alreadyCompleted: true, points: existing.points }, { headers: privateHeaders });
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
