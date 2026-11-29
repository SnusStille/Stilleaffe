import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { DEFAULT_MISSIONS, type MissionDef } from '@/lib/missions';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: privateHeaders });

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);

  try {
    const sb = admin();
    const { data, error } = await sb.from('missions').select('*').order('start_date', { ascending: true });
    if (error || !data?.length) {
      return NextResponse.json({ missions: DEFAULT_MISSIONS, source: 'default' }, { headers: privateHeaders });
    }
    return NextResponse.json({ missions: data, source: 'db' }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ missions: DEFAULT_MISSIONS, source: 'default' }, { headers: privateHeaders });
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.role !== 'manager') return err('Bara chefer kan skapa eller ändra missions.', 403);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return err('Ogiltig förfrågan');
  }

  const title = String(b?.title || '').trim();
  if (!title) return err('Titel krävs.');
  const slug =
    String(b?.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-') ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString().slice(-4);

  const payload: Partial<MissionDef> & { created_by: string } = {
    slug,
    title,
    description: String(b?.description || '').trim(),
    metric: ['tb', 'sales', 'days', 'streak'].includes(b?.metric) ? b.metric : 'tb',
    target_value: Math.max(1, Number(b?.target_value || 1000)),
    start_date: String(b?.start_date || '2026-12-01').slice(0, 10),
    end_date: String(b?.end_date || '2026-12-31').slice(0, 10),
    scope: b?.scope === 'individual' ? 'individual' : 'team',
    assigned_to: b?.scope === 'individual' && b?.assigned_to ? String(b.assigned_to) : null,
    reward: String(b?.reward || 'Team Milestone').trim(),
    unlock_after_slug: b?.unlock_after_slug ? String(b.unlock_after_slug) : null,
    created_by: session.username,
  };

  try {
    const { data, error } = await admin()
      .from('missions')
      .upsert(payload, { onConflict: 'slug' })
      .select()
      .single();
    if (error) return err('Kunde inte spara mission: ' + error.message, 500);
    return NextResponse.json({ ok: true, mission: data }, { headers: privateHeaders });
  } catch (e: any) {
    return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
  }
}
