import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { monthOf, todayISO } from '@/lib/calc';
import { getHeroBaseConfig } from '@/lib/herobase';
import { normalizeMonthlyGoalRow, resolveMonthGoals } from '@/lib/monthly-goals';
import { buildTeamGoalStatus } from '@/lib/team-goal';
import { listDailyFocus } from '@/lib/daily-focus';
import { listTeamChatSnapshot } from '@/lib/chat-store';
import { getMissionDashboardPayload, resolveServerNow } from '@/lib/mission';
import { getAllGoals, getUsers, normalizeGoals } from '@/lib/users';
import type { DailyMissionBridge, DataPayload, DailyFocus, Entry, HourlyMap, MonthlyGoalRow, PublicEntry, TeamMember } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

const fail = (message: string, status = 500) =>
  NextResponse.json({ error: message }, { status, headers: privateHeaders });

function parseHourlyMap(raw: unknown): HourlyMap | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: HourlyMap = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{2}$/.test(k) || !val || typeof val !== 'object') continue;
    const v = val as Record<string, unknown>;
    out[k] = {
      calls: Math.max(0, Number(v.calls || 0)),
      contacts: Math.max(0, Number(v.contacts || 0)),
      sales: Math.max(0, Number(v.sales || 0)),
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

function toEntry(row: any): Entry {
  return {
    id: Number(row.id),
    seller_username: String(row.seller_username || 'stille'),
    entry_date: String(row.entry_date),
    sales: Number(row.sales || 0),
    tb_sek: Number(row.tb_sek || 0),
    hours: row.hours == null ? null : Number(row.hours),
    calls: row.calls == null ? null : Number(row.calls),
    contacts: row.contacts == null ? null : Number(row.contacts),
    avg_call_minutes: row.avg_call_minutes == null ? null : Number(row.avg_call_minutes),
    logged_in_minutes: row.logged_in_minutes == null ? null : Number(row.logged_in_minutes),
    active_talk_minutes: row.active_talk_minutes == null ? null : Number(row.active_talk_minutes),
    pause_minutes: row.pause_minutes == null ? null : Number(row.pause_minutes),
    answered_calls: row.answered_calls == null ? null : Number(row.answered_calls),
    unanswered_calls: row.unanswered_calls == null ? null : Number(row.unanswered_calls),
    hourly_sales: parseHourlyMap(row.hourly_sales),
    herobase_synced_at: row.herobase_synced_at ?? null,
    note: row.note ?? null,
    rating: row.rating == null ? null : Number(row.rating),
    mood: row.mood || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    brandkollen_sales: row.brandkollen_sales == null ? null : Number(row.brandkollen_sales),
    konsumentkollen_sales: row.konsumentkollen_sales == null ? null : Number(row.konsumentkollen_sales),
    bolagskollen_sales: row.bolagskollen_sales == null ? null : Number(row.bolagskollen_sales),
    brandkollen_tb: row.brandkollen_tb == null ? null : Number(row.brandkollen_tb),
    konsumentkollen_tb: row.konsumentkollen_tb == null ? null : Number(row.konsumentkollen_tb),
    bolagskollen_tb: row.bolagskollen_tb == null ? null : Number(row.bolagskollen_tb),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function publicEntry(e: Entry): PublicEntry {
  return {
    id: e.id,
    seller_username: e.seller_username,
    entry_date: e.entry_date,
    sales: e.sales,
    tb_sek: e.tb_sek,
    hours: e.hours,
    calls: e.calls ?? null,
    contacts: e.contacts ?? null,
    avg_call_minutes: e.avg_call_minutes ?? null,
    logged_in_minutes: e.logged_in_minutes ?? null,
    active_talk_minutes: e.active_talk_minutes ?? null,
    pause_minutes: e.pause_minutes ?? null,
    answered_calls: e.answered_calls ?? null,
    unanswered_calls: e.unanswered_calls ?? null,
    hourly_sales: e.hourly_sales ?? null,
    herobase_synced_at: e.herobase_synced_at ?? null,
    brandkollen_sales: e.brandkollen_sales,
    konsumentkollen_sales: e.konsumentkollen_sales,
    bolagskollen_sales: e.bolagskollen_sales,
    brandkollen_tb: e.brandkollen_tb,
    konsumentkollen_tb: e.konsumentkollen_tb,
    bolagskollen_tb: e.bolagskollen_tb,
  };
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return fail('Inte inloggad', 401);
  if (session.username === 'kvist') return fail('Ditt konto är inaktiverat.', 403);

  let sb: ReturnType<typeof admin>;
  try {
    sb = admin();
  } catch (e: any) {
    return fail('Databasen är inte konfigurerad: ' + (e?.message || 'okänt fel'), 503);
  }

  try {
    const [users, goalsMap, sales, monthlyGoalsRes, activity] = await Promise.all([
      getUsers(),
      getAllGoals(),
      sb.from('sales_entries').select('*').order('entry_date', { ascending: true }),
      sb.from('monthly_goals').select('*').order('month_key', { ascending: false }),
      sb.from('activity_log').select('*').order('created_at', { ascending: false }).limit(20),
    ]);

    if (sales.error) {
      const hint = /seller_username|column/i.test(sales.error.message)
        ? ' Migreringen (supabase/migrations) verkar inte vara körd ännu.'
        : '';
      return fail('Databasfel: ' + sales.error.message + hint, 500);
    }

    const allEntries: Entry[] = (sales.data || []).map(toEntry);
    const me = users.find((u) => u.username === session.username);
    if (!me) return fail('Ditt konto är inaktiverat eller saknas.', 403);

    const monthlyGoals: MonthlyGoalRow[] = [];
    if (!monthlyGoalsRes.error && Array.isArray(monthlyGoalsRes.data)) {
      for (const item of monthlyGoalsRes.data) {
        const norm = normalizeMonthlyGoalRow(item);
        if (norm) monthlyGoals.push(norm);
      }
    }

    const team: TeamMember[] = users.map((u) => {
      const own = allEntries.filter((e) => e.seller_username === u.username);
      return {
        username: u.username,
        display_name: u.display_name,
        role: u.role,
        goals: goalsMap[u.username] || normalizeGoals({}),
        entries: own.map(publicEntry),
      };
    });

    let hbConfigured = false;
    try {
      hbConfigured = getHeroBaseConfig() !== null;
    } catch {
      hbConfigured = false;
    }
    const syncedDates = allEntries.filter((e) => Boolean(e.herobase_synced_at));
    const latestSync = syncedDates
      .map((e) => e.herobase_synced_at as string)
      .sort()
      .pop() || null;

    const today = todayISO();
    let dailyFocusHistory: DailyFocus[] = [];
    let chatUnreadCount = 0;
    try {
      const [focusRows, chatSnap] = await Promise.all([
        me.role === 'seller' ? listDailyFocus(me.username, 90) : Promise.resolve<DailyFocus[]>([]),
        listTeamChatSnapshot(me.username, 60),
      ]);
      dailyFocusHistory = focusRows;
      chatUnreadCount = chatSnap.unreadCount;
    } catch {}
    const dailyFocusToday = dailyFocusHistory.find((f) => f.focus_date === today) || null;

    let dailyMissionBridge: DailyMissionBridge | null = null;
    try {
      const m = await getMissionDashboardPayload({
        role: me.role,
        username: me.username,
        now: resolveServerNow(req),
      });
      const pm = m.primaryMission;
      const tm = m.todayMission;
      dailyMissionBridge = {
        viewerRole: me.role,
        missionDate: m.primaryDate,
        revealed: Boolean(pm?.revealed),
        openedBySellerAt: pm?.openedBySellerAt ?? null,
        unlockIsoUtc: m.unlockInfo.unlockIsoUtc,
        remainingSeconds: m.unlockInfo.remainingSeconds,
        shiftLabel: pm?.revealed ? pm.shiftLabel : null,
        workHours: pm?.revealed ? pm.workHours : null,
        salesTarget: pm?.revealed ? pm.salesTarget : null,
        focusTitle: pm?.revealed ? pm.focusTitle : null,
        paceStatus: m.pace.paceStatus,
        paceLabel: m.pace.paceLabel,
        paceHeadline: m.pace.paceHeadline,
        todayMission: tm
          ? {
              missionDate: tm.missionDate,
              revealed: Boolean(tm.revealed),
              workHours: tm.revealed ? tm.workHours : null,
              salesTarget: tm.revealed ? tm.salesTarget : null,
              shiftLabel: tm.revealed ? tm.shiftLabel : null,
              focusTitle: tm.revealed ? tm.focusTitle : null,
            }
          : null,
        nextDoor: m.nextDoor ?? null,
      };
    } catch {
      dailyMissionBridge = null;
    }

    // Teamets gemensamma mål (standard 100 avtal/månad, explicit team-rad vinner) —
    // beräknas server-side från samma källa för Dashboard, Team, Chatt & Coach.
    let teamGoalStatus: DataPayload['teamGoalStatus'] = null;
    try {
      const monthKey = monthOf(today);
      const resolvedForTeam = resolveMonthGoals(monthlyGoals, monthKey, users, goalsMap);
      const sellerUsernames = new Set(users.filter((u) => u.role === 'seller').map((u) => u.username));
      const sellerEntries = allEntries.filter((e) => sellerUsernames.has(e.seller_username));
      teamGoalStatus = buildTeamGoalStatus({
        monthKey,
        target: resolvedForTeam.team.sales_target,
        entries: sellerEntries,
        today,
      });
    } catch {
      teamGoalStatus = null;
    }

    const payload: DataPayload = {
      me: { username: me.username, display_name: me.display_name, role: me.role },
      team,
      myEntries: allEntries.filter((e) => e.seller_username === me.username),
      monthlyGoals,
      activity: (activity.data || []).map((a: any) => ({
        id: Number(a.id),
        actor_username: a.actor_username || null,
        actor_name:
          users.find((u) => u.username === a.actor_username)?.display_name ||
          (a.actor_username ? String(a.actor_username) : 'System'),
        event: String(a.event || ''),
        payload: (a.payload as Record<string, unknown>) || {},
        created_at: a.created_at,
      })),
      heroBaseStatus: {
        configured: hbConfigured,
        verifiedSyncedDays: syncedDates.length,
        hasHourlyData: allEntries.some((e) => e.hourly_sales != null && Object.keys(e.hourly_sales).length > 0),
        lastSyncedAt: latestSync,
      },
      dailyFocusToday,
      dailyFocusHistory,
      dailyMissionBridge,
      teamGoalStatus,
      chatUnreadCount,
      now: new Date().toISOString(),
    };

    return NextResponse.json(payload, { headers: privateHeaders });
  } catch (e: any) {
    return fail('Databasfel: ' + (e?.message || String(e)), 500);
  }
}
