import type { AuthUser, Goals, MonthlyGoalRow, ResolvedMonthGoals, ResolvedMonthlyTarget } from './types';
import { DEFAULT_GOALS } from './calc';
import { TEAM_MONTH_SALES_TARGET } from './team-goal';

export function isValidMonthKey(monthKey: unknown): monthKey is string {
  return typeof monthKey === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey);
}

export function normalizeMonthlyGoalRow(r: any): MonthlyGoalRow | null {
  if (!r || !isValidMonthKey(r.month_key)) return null;
  const scope = r.scope === 'team' ? 'team' : r.scope === 'personal' ? 'personal' : null;
  if (!scope) return null;
  const rawPlanned = r.planned_hours;
  const parsedPlanned =
    rawPlanned === null || rawPlanned === undefined || rawPlanned === ''
      ? null
      : Number(rawPlanned);
  return {
    month_key: r.month_key,
    scope,
    username: scope === 'team' ? '' : String(r.username || '').trim().toLowerCase(),
    sales_target: Math.max(0, Math.round(Number(r.sales_target ?? 0) || 0)),
    tb_target: Math.max(0, Math.round((Number(r.tb_target ?? 0) || 0) * 100) / 100),
    planned_hours:
      parsedPlanned != null && Number.isFinite(parsedPlanned) && parsedPlanned >= 0
        ? Math.round(parsedPlanned * 10) / 10
        : null,
    goal_note: String(r.goal_note ?? '').slice(0, 300),
    updated_by: r.updated_by ? String(r.updated_by) : null,
    updated_at: r.updated_at ? String(r.updated_at) : null,
  };
}

/**
 * Resolves exact Team and Personal targets for a given monthKey without overwriting
 * earlier or later months. Falls back cleanly to a user's baseline Goals only when
 * no explicit monthly_goals row exists for that month yet.
 */
export function resolveMonthGoals(
  rows: MonthlyGoalRow[],
  monthKey: string,
  users: Pick<AuthUser, 'username' | 'role'>[],
  baselineByUser: Record<string, Goals> = {},
): ResolvedMonthGoals {
  const monthRows = rows.filter((r) => r.month_key === monthKey);
  const sellers = users.filter((u) => u.role === 'seller');
  const personal: Record<string, ResolvedMonthlyTarget> = {};

  for (const s of sellers) {
    const exact = monthRows.find((r) => r.scope === 'personal' && r.username === s.username);
    if (exact) {
      personal[s.username] = {
        sales_target: exact.sales_target,
        tb_target: exact.tb_target,
        planned_hours: exact.planned_hours ?? baselineByUser[s.username]?.planned_hours ?? null,
        goal_note: exact.goal_note,
        isExplicit: true,
        updated_by: exact.updated_by ?? null,
        updated_at: exact.updated_at ?? null,
      };
    } else {
      const base = baselineByUser[s.username] || DEFAULT_GOALS;
      personal[s.username] = {
        sales_target: Number(base.monthly_sales || DEFAULT_GOALS.monthly_sales),
        tb_target: Number(base.monthly_tb || DEFAULT_GOALS.monthly_tb),
        planned_hours: base.planned_hours ?? null,
        goal_note: '',
        isExplicit: false,
        updated_by: null,
        updated_at: null,
      };
    }
  }

  const explicitTeam = monthRows.find((r) => r.scope === 'team');
  if (explicitTeam) {
    const sumPlanned = sellers.reduce((acc, s) => acc + (personal[s.username]?.planned_hours ?? 0), 0);
    return {
      month_key: monthKey,
      team: {
        sales_target: explicitTeam.sales_target,
        tb_target: explicitTeam.tb_target,
        planned_hours: explicitTeam.planned_hours ?? (sumPlanned > 0 ? sumPlanned : null),
        goal_note: explicitTeam.goal_note,
        isExplicit: true,
        updated_by: explicitTeam.updated_by ?? null,
        updated_at: explicitTeam.updated_at ?? null,
      },
      personal,
    };
  }

  const sumTb = sellers.reduce((acc, s) => acc + (personal[s.username]?.tb_target ?? 0), 0);
  const hasAnyPlanned = sellers.some((s) => personal[s.username]?.planned_hours != null);
  const sumPlanned = sellers.reduce((acc, s) => acc + (personal[s.username]?.planned_hours ?? 0), 0);
  // Teamets avtalsmål är ett separat gemensamt mått (standard 100 avtal/månad) —
  // det härleds aldrig från personliga mål. Chefer kan alltid sätta en explicit
  // team-rad via Team → Teammål, och den vinner då över standardmålet.
  return {
    month_key: monthKey,
    team: {
      sales_target: TEAM_MONTH_SALES_TARGET,
      tb_target: sumTb || DEFAULT_GOALS.monthly_tb,
      planned_hours: hasAnyPlanned ? Math.round(sumPlanned * 10) / 10 : null,
      goal_note: '',
      isExplicit: false,
      updated_by: null,
      updated_at: null,
    },
    personal,
  };
}
