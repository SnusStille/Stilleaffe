import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import {
  extractProfitFromLead,
  getHeroBaseWebhookSecret,
  mergeHourlyBucket,
  stockholmDayFromIso,
  stockholmHourFromIso,
  timingSafeSecretMatch,
  type HeroBaseLead,
} from '@/lib/herobase';
import type { HourlyMap } from '@/lib/types';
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
  const eventTimestamp = lead.lastModifiedTime || lead.firstProcessedTime || new Date().toISOString();
  const day = stockholmDayFromIso(eventTimestamp);
  const hour = stockholmHourFromIso(eventTimestamp);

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
  const isSuccess =
    (!lead.status || lead.status === 'UserProcessed') &&
    (!lead.closure || lead.closure === 'Success');

  let updatedEntry = false;
  if (labelUsername && day && hour) {
    try {
      const existing = await sb
        .from('sales_entries')
        .select('*')
        .eq('seller_username', labelUsername)
        .eq('entry_date', day)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      const prevHourly = (existing.data?.hourly_sales as HourlyMap | null | undefined) || null;
      const mergedHourly = mergeHourlyBucket(prevHourly, hour, {
        calls: 1,
        contacts: 1,
        sales: isSuccess ? 1 : 0,
      });

      if (existing.data) {
        const updatePayload: Record<string, unknown> = {
          herobase_synced_at: nowIso,
          updated_at: nowIso,
        };
        if (mergedHourly) updatePayload.hourly_sales = mergedHourly;
        const up = await sb
          .from('sales_entries')
          .update(updatePayload)
          .eq('id', existing.data.id);
        if (!up.error) updatedEntry = true;
      } else if (mergedHourly && isSuccess) {
        const ins = await sb.from('sales_entries').upsert(
          {
            seller_username: labelUsername,
            entry_date: day,
            sales: 1,
            tb_sek: profit ?? 0,
            calls: 1,
            contacts: 1,
            hourly_sales: mergedHourly,
            herobase_synced_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'seller_username,entry_date' },
        );
        if (!ins.error) updatedEntry = true;
      }
    } catch {
      // Safe fallback if hourly_sales column hasn't been migrated yet
    }
  }

  try {
    await sb.from('herobase_sync_runs').insert({
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      source: 'webhook',
      period_start: day,
      period_end: day,
      status: 'ok',
      leads_fetched: 1,
      days_updated: updatedEntry ? 1 : 0,
      message: `Webhook mottagen${labelUsername ? ` för @${labelUsername}` : ''}${hour ? ` kl ${hour}:00` : ''}${profit != null ? ` · TB ${profit} kr` : ''}.`,
    });
  } catch {}

  if (updatedEntry && labelUsername) {
    try {
      await sb.from('activity_log').insert({
        actor_username: labelUsername,
        event: 'herobase_webhook',
        payload: { entry_date: day, hour, profit },
      });
    } catch {}
  }

  return NextResponse.json({ ok: true, mappedUser: labelUsername, day, hour, profit, updatedEntry });
}
