import { describe, expect, it } from 'vitest';
import { isValidMonthKey, normalizeMonthlyGoalRow, resolveMonthGoals } from '@/lib/monthly-goals';
import type { AuthUser, MonthlyGoalRow } from '@/lib/types';

const USERS: AuthUser[] = [
  { username: 'stille', display_name: 'Stille', role: 'seller' },
  { username: 'affe', display_name: 'Affe', role: 'manager' },
];

describe('monthly_goals persistence and resolution', () => {
  it('validates month keys strictly', () => {
    expect(isValidMonthKey('2026-11')).toBe(true);
    expect(isValidMonthKey('2026-01')).toBe(true);
    expect(isValidMonthKey('2026-13')).toBe(false);
    expect(isValidMonthKey('2026-00')).toBe(false);
    expect(isValidMonthKey('2026-11-01')).toBe(false);
  });

  it('keeps historical months isolated when new months are created', () => {
    const rows: MonthlyGoalRow[] = [
      { month_key: '2026-10', scope: 'team', username: '', sales_target: 120, tb_target: 50000, goal_note: 'Okt' },
      { month_key: '2026-10', scope: 'personal', username: 'stille', sales_target: 120, tb_target: 50000, goal_note: '' },
      { month_key: '2026-11', scope: 'team', username: '', sales_target: 160, tb_target: 70000, goal_note: 'Nov' },
      { month_key: '2026-11', scope: 'personal', username: 'stille', sales_target: 150, tb_target: 65000, goal_note: 'Eget mål' },
      { month_key: '2026-12', scope: 'team', username: '', sales_target: 200, tb_target: 100000, goal_note: 'Dec' },
    ];

    const oct = resolveMonthGoals(rows, '2026-10', USERS);
    const nov = resolveMonthGoals(rows, '2026-11', USERS);
    const dec = resolveMonthGoals(rows, '2026-12', USERS);

    expect(oct.team.sales_target).toBe(120);
    expect(oct.personal.stille.sales_target).toBe(120);
    expect(nov.team.sales_target).toBe(160);
    expect(nov.personal.stille.sales_target).toBe(150);
    expect(dec.team.sales_target).toBe(200);
    expect(dec.team.tb_target).toBe(100000);
  });

  it('team avtalsmål är ett separat gemensamt mått (100/mån) som aldrig härleds från personliga mål', () => {
    const rows: MonthlyGoalRow[] = [
      { month_key: '2026-09', scope: 'personal', username: 'stille', sales_target: 115, tb_target: 45000, goal_note: '' },
    ];
    const sep = resolveMonthGoals(rows, '2026-09', USERS);
    expect(sep.team.isExplicit).toBe(false);
    // Separat gemensamt mått — aldrig summan av personliga mål
    expect(sep.team.sales_target).toBe(100);
    expect(sep.team.tb_target).toBe(45000);
  });

  it('normalizes incoming rows safely', () => {
    expect(normalizeMonthlyGoalRow({ month_key: 'bad', scope: 'team' })).toBeNull();
    expect(
      normalizeMonthlyGoalRow({
        month_key: '2026-11',
        scope: 'team',
        username: 'ignored',
        sales_target: 180.4,
        tb_target: 75000,
        goal_note: 'Fokus',
      }),
    ).toMatchObject({ month_key: '2026-11', scope: 'team', username: '', sales_target: 180, tb_target: 75000 });
  });
});
