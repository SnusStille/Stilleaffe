import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import { currentMonthKey } from '@/lib/calc';
import { isValidMonthKey, normalizeMonthlyGoalRow, resolveMonthGoals } from '@/lib/monthly-goals';
import { getAllGoals, getUsers } from '@/lib/users';
import type { MonthlyGoalRow } from '@/lib/types';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: privateHeaders });

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.username === 'kvist') return err('Ditt konto är inaktiverat.', 403);

  const url = new URL(req.url);
  const monthParam = url.searchParams.get('month') || currentMonthKey();
  if (!isValidMonthKey(monthParam)) return err('Ogiltigt månadsformat (använd ÅÅÅÅ-MM).');

  try {
    const sb = admin();
    const [users, baseline, res] = await Promise.all([
      getUsers(),
      getAllGoals(),
      sb.from('monthly_goals').select('*').order('month_key', { ascending: false }),
    ]);

    const rows: MonthlyGoalRow[] = [];
    if (!res.error && Array.isArray(res.data)) {
      for (const item of res.data) {
        const norm = normalizeMonthlyGoalRow(item);
        if (norm) rows.push(norm);
      }
    }

    return NextResponse.json(
      {
        month: monthParam,
        rows,
        resolved: resolveMonthGoals(rows, monthParam, users, baseline),
      },
      { headers: privateHeaders },
    );
  } catch (e: any) {
    return err('Kunde inte hämta månadsmål: ' + (e?.message || String(e)), 500);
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
    return err('Ogiltig förfrågan.');
  }

  const month_key = b?.month_key;
  if (!isValidMonthKey(month_key)) return err('Ogiltig månad (använd ÅÅÅÅ-MM).');

  const scope = b?.scope === 'team' ? 'team' : b?.scope === 'personal' ? 'personal' : null;
  if (!scope) return err('Ogiltig måltyp.');

  if (scope === 'team' && session.role !== 'manager') {
    return err('Bara chefer kan sätta eller ändra lagets månadsmål.', 403);
  }

  const requestedUser = typeof b?.username === 'string' ? b.username.trim().toLowerCase() : '';
  if (scope === 'personal' && session.role !== 'manager' && requestedUser && requestedUser !== session.username) {
    return err('Bara chefer kan ändra någon annans personliga mål.', 403);
  }

  const targetUser = scope === 'team' ? '' : session.role === 'manager' && requestedUser ? requestedUser : session.username;

  const sales_target = Number(b?.sales_target);
  const tb_target = Number(b?.tb_target);
  const goal_note = typeof b?.goal_note === 'string' ? b.goal_note.trim().slice(0, 300) : '';
  const hasPlannedHours = b?.planned_hours !== undefined;
  const rawPlanned = b?.planned_hours === null || b?.planned_hours === '' ? null : Number(b?.planned_hours);
  const planned_hours =
    !hasPlannedHours || rawPlanned === null
      ? null
      : Number.isFinite(rawPlanned) && rawPlanned >= 0 && rawPlanned <= 744
        ? Math.round(rawPlanned * 10) / 10
        : NaN;

  if (!Number.isInteger(sales_target) || sales_target < 0 || sales_target > 100_000) {
    return err('Försäljningsmål måste vara ett heltal ≥ 0.');
  }
  if (!Number.isFinite(tb_target) || tb_target < 0 || tb_target > 100_000_000) {
    return err('TB-mål måste vara ett giltigt belopp ≥ 0.');
  }
  if (Number.isNaN(planned_hours)) {
    return err('Planerade timmar måste vara mellan 0 och 744.');
  }

  try {
    const sb = admin();
    if (scope === 'personal') {
      const users = await getUsers();
      if (!users.some((u) => u.username === targetUser)) {
        return err('Okänd användare.', 404);
      }
    }

    const row: Record<string, any> = {
      month_key,
      scope,
      username: targetUser,
      sales_target,
      tb_target: Math.round(tb_target * 100) / 100,
      goal_note,
      updated_by: session.username,
      updated_at: new Date().toISOString(),
    };
    if (hasPlannedHours) {
      row.planned_hours = planned_hours;
    }

    let upsertRes = await sb.from('monthly_goals').upsert(row, { onConflict: 'month_key,scope,username' });
    if (upsertRes.error && /planned_hours/i.test(upsertRes.error.message || '')) {
      const { planned_hours: _ignored, ...legacyRow } = row;
      upsertRes = await sb.from('monthly_goals').upsert(legacyRow, { onConflict: 'month_key,scope,username' });
    }
    if (upsertRes.error) {
      const hint = /monthly_goals/i.test(upsertRes.error.message)
        ? ' Kör databasmigreringen (supabase/migrations/20261129040000_monthly_goals_and_herobase.sql) först.'
        : '';
      return err('Kunde inte spara månadsmål: ' + upsertRes.error.message + hint, 500);
    }

    // Also update current baseline user_goals only when editing the current month's personal goal
    if (scope === 'personal' && month_key === currentMonthKey()) {
      const basePatch: Record<string, any> = {
        username: targetUser,
        monthly_sales: sales_target,
        monthly_tb: row.tb_target,
        updated_at: row.updated_at,
      };
      if (hasPlannedHours) basePatch.planned_hours = planned_hours;
      await sb
        .from('user_goals')
        .upsert(basePatch, { onConflict: 'username' })
        .then(async (res) => {
          if (res?.error && /planned_hours/i.test(res.error.message || '')) {
            const { planned_hours: _ignored, ...legacyBase } = basePatch;
            await sb.from('user_goals').upsert(legacyBase, { onConflict: 'username' });
          }
        })
        .catch(() => {});
    }

    await sb.from('activity_log').insert({
      author: session.role,
      actor_username: session.username,
      event: scope === 'team' ? 'team_goal_updated' : 'personal_goal_updated',
      payload: { month_key, scope, target: targetUser || 'team', sales_target, tb_target: row.tb_target },
    });

    return NextResponse.json({ ok: true, goal: row }, { headers: privateHeaders });
  } catch (e: any) {
    return err('Serverfel: ' + (e?.message || String(e)), 500);
  }
}
