import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { addDays, todayISO } from '@/lib/calc';
import {
  aggregateHeroBaseDailyStats,
  aggregateHeroBaseHourlyMap,
  fetchHeroBaseCalls,
  fetchHeroBasePauses,
  fetchHeroBaseReadyPeriods,
  fetchHeroBaseSuccessLeads,
  getHeroBaseConfig,
  mergeMaxHourlyMaps,
  timingSafeSecretMatch,
} from '@/lib/herobase';
import { getUsers } from '@/lib/users';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: privateHeaders });

function isValidDate(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

function isAuthorizedCron(req: Request): boolean {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (!cronSecret) return false;
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return timingSafeSecretMatch(bearer, cronSecret);
}

async function executeHeroBaseSync(opts: {
  fromDate: string;
  toDate: string;
  syncSalesCounts: boolean;
  actor: string | null;
  source: 'manual' | 'cron';
}) {
  let cfg;
  try {
    cfg = getHeroBaseConfig();
  } catch (e: any) {
    return err(e?.message || 'Ogiltig HeroBase-konfiguration.', 400);
  }
  if (!cfg) {
    if (opts.source === 'cron') {
      return NextResponse.json(
        { ok: true, skipped: true, reason: 'HeroBase03 Webservice-konto är inte konfigurerat ännu.' },
        { headers: privateHeaders },
      );
    }
    return err(
      'HeroBase03 Webservice-konto saknas i Vercel (HEROBASE_USERNAME & HEROBASE_PASSWORD).',
      503,
    );
  }

  const sb = admin();
  const runStart = new Date().toISOString();
  const runInsert = await sb
    .from('herobase_sync_runs')
    .insert({
      started_at: runStart,
      triggered_by: opts.actor,
      source: opts.source,
      period_start: opts.fromDate,
      period_end: opts.toDate,
      status: 'running',
    })
    .select('id')
    .single();
  const runId = runInsert.data?.id;

  const warnings: string[] = [];
  try {
    const mapRes = await sb.from('herobase_user_map').select('*');
    const userMap: Record<string, string> = {};
    for (const row of mapRes.data || []) {
      const target = String(row.label_username || '').trim().toLowerCase();
      if (!target) continue;
      if (row.herobase_org_code) userMap[String(row.herobase_org_code).trim().toLowerCase()] = target;
      if (row.herobase_username) userMap[String(row.herobase_username).trim().toLowerCase()] = target;
      if (row.herobase_name) userMap[String(row.herobase_name).trim().toLowerCase()] = target;
    }
    const activeSellers = (await getUsers()).filter((u) => u.role === 'seller');
    for (const s of activeSellers) {
      if (!userMap[s.username]) userMap[s.username] = s.username;
    }

    const [calls, readyPeriods, pauses, leads] = await Promise.all([
      fetchHeroBaseCalls(cfg, opts.fromDate, opts.toDate).catch((e) => {
        warnings.push(`Calls: ${e.message}`);
        return [];
      }),
      fetchHeroBaseReadyPeriods(cfg, opts.fromDate, opts.toDate).catch((e) => {
        warnings.push(`ReadyPeriods: ${e.message}`);
        return [];
      }),
      fetchHeroBasePauses(cfg, opts.fromDate, opts.toDate).catch((e) => {
        warnings.push(`Pauses: ${e.message}`);
        return [];
      }),
      fetchHeroBaseSuccessLeads(cfg, opts.fromDate, opts.toDate).catch((e) => {
        warnings.push(`SimpleLeads: ${e.message}`);
        return [];
      }),
    ]);

    const buckets = aggregateHeroBaseDailyStats({ calls, readyPeriods, pauses, leads, userMap });
    const hourlyByBucket = aggregateHeroBaseHourlyMap({ calls, leads, userMap });
    let daysUpdated = 0;

    for (const day of buckets) {
      const existing = await sb
        .from('sales_entries')
        .select('*')
        .eq('seller_username', day.labelUsername)
        .eq('entry_date', day.entryDate)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      const salesVal = existing.data?.sales ?? (opts.syncSalesCounts ? Math.max(day.salesFromLeads, day.salesFromCalls) : 0);
      const tbVal = existing.data?.tb_sek ?? (opts.syncSalesCounts && day.tbFromLeads != null ? day.tbFromLeads : 0);
      const hoursVal = existing.data?.hours ?? day.hours;
      const syncedHourly = hourlyByBucket[`${day.labelUsername}::${day.entryDate}`];
      const mergedHourly = mergeMaxHourlyMaps(existing.data?.hourly_sales || null, syncedHourly);

      const row: Record<string, unknown> = {
        seller_username: day.labelUsername,
        entry_date: day.entryDate,
        sales: opts.syncSalesCounts ? Math.max(Number(salesVal), day.salesFromLeads || day.salesFromCalls) : Number(salesVal),
        tb_sek: opts.syncSalesCounts && day.tbFromLeads != null ? day.tbFromLeads : Number(tbVal),
        hours: hoursVal,
        calls: day.calls,
        contacts: day.contacts,
        avg_call_minutes: day.avgCallMinutes,
        answered_calls: day.answeredCalls,
        unanswered_calls: day.unansweredCalls,
        logged_in_minutes: day.loggedInMinutes,
        active_talk_minutes: day.activeTalkMinutes,
        pause_minutes: day.pauseMinutes,
        herobase_synced_at: nowIso,
        updated_at: nowIso,
      };
      if (mergedHourly && Object.keys(mergedHourly).length > 0) {
        row.hourly_sales = mergedHourly;
      }

      let up = await sb.from('sales_entries').upsert(row, { onConflict: 'seller_username,entry_date' });
      if (up.error && /hourly_sales/i.test(up.error.message)) {
        const { hourly_sales: _ignored, ...fallbackRow } = row;
        up = await sb.from('sales_entries').upsert(fallbackRow, { onConflict: 'seller_username,entry_date' });
      }
      if (!up.error) daysUpdated++;
    }

    const summaryMsg =
      warnings.length > 0
        ? `Synkad med varningar: ${warnings.join(' | ')}`
        : `Hämtade ${calls.length} samtal och ${leads.length} avslutade leads (${daysUpdated} dagar uppdaterade).`;

    if (runId) {
      await sb
        .from('herobase_sync_runs')
        .update({
          finished_at: new Date().toISOString(),
          status: 'ok',
          calls_fetched: calls.length,
          leads_fetched: leads.length,
          days_updated: daysUpdated,
          message: summaryMsg,
        })
        .eq('id', runId);
    }

    return NextResponse.json(
      {
        ok: true,
        fromDate: opts.fromDate,
        toDate: opts.toDate,
        callsFetched: calls.length,
        leadsFetched: leads.length,
        daysUpdated,
        warnings,
        message: summaryMsg,
      },
      { headers: privateHeaders },
    );
  } catch (e: any) {
    const msg = e?.message || 'Okänt fel vid HeroBase03-synk';
    if (runId) {
      await sb
        .from('herobase_sync_runs')
        .update({ finished_at: new Date().toISOString(), status: 'error', message: msg })
        .eq('id', runId);
    }
    return err(msg, 502);
  }
}

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return err('Inte behörig', 401);
  const today = todayISO();
  return executeHeroBaseSync({
    fromDate: addDays(today, -1),
    toDate: today,
    syncSalesCounts: false,
    actor: null,
    source: 'cron',
  });
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  const isCron = isAuthorizedCron(req);

  if (!session && !isCron) return err('Inte inloggad', 401);
  if (session && session.role !== 'manager') {
    return err('Bara chefer kan konfigurera eller köra HeroBase03-synk.', 403);
  }

  let b: any = {};
  try {
    b = await req.json();
  } catch {
    b = {};
  }

  const sb = admin();
  const actor = session?.username || null;

  if (b.action === 'save-map') {
    const orgCode = String(b.herobase_org_code || '').trim();
    const hbUsername = String(b.herobase_username || '').trim();
    const hbName = String(b.herobase_name || '').trim();
    const labelUsername = String(b.label_username || '').trim().toLowerCase();
    if (!orgCode) return err('HeroBase OrgCode krävs.');
    const users = await getUsers();
    if (!users.some((u) => u.username === labelUsername && u.role === 'seller')) {
      return err('Välj en aktiv säljare i Label Lab.');
    }

    const res = await sb.from('herobase_user_map').upsert(
      {
        herobase_org_code: orgCode,
        herobase_username: hbUsername,
        herobase_name: hbName,
        label_username: labelUsername,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'herobase_org_code' },
    );
    if (res.error) return err('Kunde inte spara användarmappning: ' + res.error.message, 500);
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  }

  if (b.action === 'delete-map') {
    const orgCode = String(b.herobase_org_code || '').trim();
    if (!orgCode) return err('OrgCode saknas.');
    const res = await sb.from('herobase_user_map').delete().eq('herobase_org_code', orgCode);
    if (res.error) return err('Kunde inte ta bort mappning: ' + res.error.message, 500);
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  }

  const today = todayISO();
  const toDate = isValidDate(b.toDate) && b.toDate <= today ? b.toDate : today;
  const fromDate = isValidDate(b.fromDate) && b.fromDate <= toDate ? b.fromDate : addDays(toDate, -2);
  const syncSalesCounts = Boolean(b.syncSales);

  return executeHeroBaseSync({
    fromDate,
    toDate,
    syncSalesCounts,
    actor,
    source: isCron ? 'cron' : 'manual',
  });
}
