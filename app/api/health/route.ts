import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { classifySupabaseAdminKey, getSupabaseAdminConfig } from '@/lib/supabase-config';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const noStore = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

type Probe = { status: 'ok' | 'FEL' | 'saknas'; detail?: string };

async function probe(fn: () => Promise<any>): Promise<Probe> {
  try {
    const result = await fn();
    if (result?.error) return { status: 'FEL', detail: result.error.message };
    return { status: 'ok' };
  } catch (e: any) {
    return { status: 'FEL', detail: e?.message || String(e) };
  }
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  const isManager = session?.role === 'manager';

  // Public part: liveness + version only. No configuration details leak to anonymous callers.
  const config = getSupabaseAdminConfig();
  let dbStatus: 'ok' | 'FEL' | 'saknas' = 'saknas';
  if (config.url) {
    const p = await probe(() => admin().from('app_users').select('username', { head: true }));
    dbStatus = p.status === 'ok' ? 'ok' : 'FEL';
  }
  const base = { ok: dbStatus === 'ok', v: 'label-lab-2.0', db: dbStatus, now: new Date().toISOString() };
  if (!isManager) return NextResponse.json(base, { headers: noStore });

  // Manager-only diagnostics
  const env = {
    STILLE_PASSWORD: !!process.env.STILLE_PASSWORD?.trim() || !!process.env.SELLER_PASSWORD?.trim(),
    AFFE_PASSWORD: !!process.env.AFFE_PASSWORD?.trim() || !!process.env.MANAGER_PASSWORD?.trim(),
    FREDLAND_PASSWORD: !!process.env.FREDLAND_PASSWORD?.trim(),
    NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
    SUPABASE_SECRET_KEY: !!process.env.SUPABASE_SECRET_KEY?.trim(),
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    SESSION_SECRET: !!process.env.SESSION_SECRET?.trim() && (process.env.SESSION_SECRET || '').trim().length >= 32,
    HEROBASE_USERNAME: !!process.env.HEROBASE_USERNAME?.trim(),
    HEROBASE_PASSWORD: !!process.env.HEROBASE_PASSWORD?.trim(),
    HEROBASE_WEBHOOK_SECRET: !!process.env.HEROBASE_WEBHOOK_SECRET?.trim(),
    ANTHROPIC_API_KEY: !!process.env.ANTHROPIC_API_KEY?.trim(),
    RESEND_API_KEY: !!process.env.RESEND_API_KEY?.trim(),
  };
  const adminKey = { source: config.keySource, type: classifySupabaseAdminKey(config.key) };

  let db: Probe = { status: 'saknas', detail: 'NEXT_PUBLIC_SUPABASE_URL saknas' };
  const tables: Record<string, Probe> = {};
  let migration: Record<string, Probe> = {};

  if (config.url) {
    try {
      const sb = admin();
      const [sales, activityCols, heroCols, hourlyCols, goals, userGoals, monthlyGoals, users, activity, audit, advent, heroRuns, dailyFocusProbe, teamChatProbe, aiThreadsProbe, aiMessagesProbe] = await Promise.all([
        probe(() => sb.from('sales_entries').select('id,seller_username,entry_date,sales,brandkollen_sales,konsumentkollen_sales', { head: true })),
        probe(() => sb.from('sales_entries').select('calls,contacts,avg_call_minutes', { head: true })),
        probe(() => sb.from('sales_entries').select('logged_in_minutes,active_talk_minutes,pause_minutes,answered_calls,unanswered_calls,herobase_synced_at', { head: true })),
        probe(() => sb.from('sales_entries').select('hourly_sales', { head: true })),
        probe(() => sb.from('goals').select('id', { head: true }).eq('id', 1)),
        probe(() => sb.from('user_goals').select('username', { head: true })),
        probe(() => sb.from('monthly_goals').select('month_key', { head: true })),
        probe(() => sb.from('app_users').select('username', { head: true })),
        probe(() => sb.from('activity_log').select('id,actor_username', { head: true })),
        probe(() => sb.from('sales_audit').select('id,actor_username', { head: true })),
        probe(() => sb.from('advent_progress').select('username', { head: true })),
        probe(() => sb.from('herobase_sync_runs').select('id', { head: true })),
        probe(() => sb.from('daily_focus').select('id', { head: true })),
        probe(() => sb.from('team_chat_messages').select('id', { head: true })),
        probe(() => sb.from('ai_coach_threads').select('id', { head: true })),
        probe(() => sb.from('ai_coach_messages').select('id', { head: true })),
      ]);
      tables.sales_entries = sales;
      tables.goals = goals;
      tables.user_goals = userGoals;
      tables.monthly_goals = monthlyGoals;
      tables.app_users = users;
      tables.activity_log = activity;
      tables.sales_audit = audit;
      tables.advent_progress = advent;
      tables.herobase_sync_runs = heroRuns;
      tables.daily_focus = dailyFocusProbe;
      tables.team_chat_messages = teamChatProbe;
      tables.ai_coach_threads = aiThreadsProbe;
      tables.ai_coach_messages = aiMessagesProbe;

      const failed = Object.values(tables).filter((t) => t.status === 'FEL');
      db = failed.length ? { status: 'FEL', detail: failed.map((t) => t.detail).join('; ') } : { status: 'ok' };

      migration = {
        app_users: users,
        monthly_goals: monthlyGoals,
        herobase_telemetry: heroCols,
        herobase_hourly_sales: hourlyCols,
        herobase_sync_runs: heroRuns,
        command_center_metrics: activityCols,
        advent_progress: advent,
        sales_audit: audit,
        daily_focus: dailyFocusProbe,
        team_chat_messages: teamChatProbe,
        ai_coach_threads: aiThreadsProbe,
        ai_coach_messages: aiMessagesProbe,
      };
    } catch (e: any) {
      db = { status: 'FEL', detail: e?.message || String(e) };
    }
  }

  return NextResponse.json({ ...base, env, adminKey, db, tables, migration }, { headers: noStore });
}
