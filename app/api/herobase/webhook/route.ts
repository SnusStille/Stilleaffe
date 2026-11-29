import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import {
  extractProfitFromLead,
  getHeroBaseWebhookSecret,
  stockholmDayFromIso,
  timingSafeSecretMatch,
  type HeroBaseLead,
} from '@/lib/herobase';
import { getUsers } from '@/lib/users';

export const dynamic = 'force-dynamic';

/**
 * Webhook endpoint for HeroBase / Outbound by Enreach `WebHooks` (`StandardTemplate.PostJson`).
 * Triggered in HeroBase when LeadReleaseType=CallWrappedUp, LeadStatus=UserProcessed, LeadClosure=Success.
 */
export async function POST(req: Request) {
  const expected = getHeroBaseWebhookSecret();
  if (!expected) {
    return NextResponse.json({ error: 'HEROBASE_WEBHOOK_SECRET är inte konfigurerad.' }, { status: 503 });
  }

  const url = new URL(req.url);
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = req.headers.get('x-herobase-secret') || bearer || url.searchParams.get('token');

  if (!timingSafeSecretMatch(token, expected)) {
    return NextResponse.json({ error: 'Ogiltig webhook-nyckel.' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ogiltig JSON' }, { status: 400 });
  }

  const sb = admin();
  const lead: HeroBaseLead = payload?.lead || payload || {};
  const userObj = lead.lastModifiedByUser || lead.firstProcessedByUser || lead.ownerUser || payload?.user || null;
  const day = stockholmDayFromIso(lead.lastModifiedTime || lead.firstProcessedTime || new Date().toISOString());

  let labelUsername: string | null = null;
  try {
    const [mapRes, users] = await Promise.all([sb.from('herobase_user_map').select('*'), getUsers()]);
    const lookup: Record<string, string> = {};
    for (const m of mapRes.data || []) {
      const target = String(m.label_username || '').toLowerCase();
      if (m.herobase_org_code) lookup[String(m.herobase_org_code).toLowerCase()] = target;
      if (m.herobase_username) lookup[String(m.herobase_username).toLowerCase()] = target;
    }
    for (const u of users.filter((x) => x.role === 'seller')) {
      if (!lookup[u.username]) lookup[u.username] = u.username;
    }
    const candidates = [userObj?.orgCode, userObj?.username, userObj?.name, payload?.orgCode]
      .filter(Boolean)
      .map((s) => String(s).trim().toLowerCase());
    for (const c of candidates) {
      if (lookup[c]) {
        labelUsername = lookup[c];
        break;
      }
    }
  } catch {}

  const profit = extractProfitFromLead(lead);

  await sb
    .from('herobase_sync_runs')
    .insert({
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      source: 'webhook',
      period_start: day,
      period_end: day,
      status: 'ok',
      leads_fetched: 1,
      days_updated: labelUsername && day ? 1 : 0,
      message: `Webhook mottagen${labelUsername ? ` för @${labelUsername}` : ''}${profit != null ? ` · TB ${profit} kr` : ''}.`,
    })
    .then(() => {})
    .catch(() => {});

  return NextResponse.json({ ok: true, mappedUser: labelUsername, day, profit });
}
