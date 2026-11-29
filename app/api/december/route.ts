import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { DEFAULT_DECEMBER_CONFIG } from '@/lib/missions';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, status = 400) => NextResponse.json({ error: m }, { status, headers: privateHeaders });

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);

  try {
    const { data, error } = await admin().from('december_config').select('*').eq('id', 1).maybeSingle();
    if (error || !data) {
      return NextResponse.json({ config: DEFAULT_DECEMBER_CONFIG, source: 'default' }, { headers: privateHeaders });
    }
    return NextResponse.json({ config: data, source: 'db' }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ config: DEFAULT_DECEMBER_CONFIG, source: 'default' }, { headers: privateHeaders });
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.role !== 'manager') return err('Bara chefer kan ändra decembermålen.', 403);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return err('Ogiltig förfrågan');
  }

  const min_target_tb = Math.max(1000, Number(b?.min_target_tb || DEFAULT_DECEMBER_CONFIG.min_target_tb));
  const main_target_tb = Math.max(min_target_tb, Number(b?.main_target_tb || DEFAULT_DECEMBER_CONFIG.main_target_tb));
  const beast_target_tb = Math.max(main_target_tb, Number(b?.beast_target_tb || DEFAULT_DECEMBER_CONFIG.beast_target_tb));
  const daily_focus = String(b?.daily_focus || DEFAULT_DECEMBER_CONFIG.daily_focus).trim();

  try {
    const { data, error } = await admin()
      .from('december_config')
      .upsert({
        id: 1,
        min_target_tb,
        main_target_tb,
        beast_target_tb,
        daily_focus,
        updated_by: session.username,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) return err('Kunde inte spara: ' + error.message, 500);
    return NextResponse.json({ ok: true, config: data }, { headers: privateHeaders });
  } catch (e: any) {
    return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
  }
}
