import { describe, expect, it } from 'vitest';
import {
  TEAM_MONTH_SALES_TARGET,
  buildTeamGoalStatus,
  distributeTeamGoal,
  listTeamWorkdays,
} from '@/lib/team-goal';
import type { Entry } from '@/lib/types';

const E = (seller_username: string, entry_date: string, sales: number): Pick<Entry, 'entry_date' | 'sales'> => ({
  entry_date,
  sales,
});

describe('Team 100-avtal — exakt fördelning & takt', () => {
  it('standardmålet är 100 avtal per månad', () => {
    expect(TEAM_MONTH_SALES_TARGET).toBe(100);
  });

  it('december 2026: 20 arbetsdagar (helger + jul/nyår utelämnas)', () => {
    const days = listTeamWorkdays('2026-12');
    expect(days).toHaveLength(20);
    expect(days).not.toContain('2026-12-24');
    expect(days).not.toContain('2026-12-25');
    expect(days).not.toContain('2026-12-26');
    expect(days).not.toContain('2026-12-31');
    expect(days).not.toContain('2026-12-05'); // lördag
    expect(days).not.toContain('2026-12-06'); // söndag
  });

  it('100 avtal fördelat på 20 arbetsdagar = exakt 5/dag, aldrig 99 eller 101', () => {
    const dist = distributeTeamGoal(100, listTeamWorkdays('2026-12'));
    const sum = dist.reduce((s, d) => s + d.target, 0);
    expect(sum).toBe(100);
    expect(dist.every((d) => d.target === 5)).toBe(true);
  });

  it('ojämna mål fördelas exakt (t.ex. 103 → exakt 103, aldrig 102/104)', () => {
    for (const target of [1, 17, 99, 101, 103, 137, 250]) {
      const dist = distributeTeamGoal(target, listTeamWorkdays('2026-12'));
      const sum = dist.reduce((s, d) => s + d.target, 0);
      expect(sum).toBe(target);
      // fördelningen är jämn: max 1 avtal skillnad mellan dagar
      const targets = dist.map((d) => d.target);
      expect(Math.max(...targets) - Math.min(...targets)).toBeLessThanOrEqual(1);
    }
  });

  it('veckomål summerar exakt mot månadsmålet', () => {
    const status = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries: [], today: '2026-12-01' });
    expect(status.target).toBe(100);
    expect(status.daySumMatches).toBe(true);
    expect(status.weeks.length).toBeGreaterThanOrEqual(4);
    const weekSum = status.weeks.reduce((s, w) => s + w.target, 0);
    expect(weekSum).toBe(100);
    // första hela arbetsveckan (30 nov–4 dec) = 20 avtal (5 dagar × 5)
    expect(status.weeks[0].target).toBe(20);
    // vecka 7–11 dec = 25 avtal
    expect(status.weeks[1].target).toBe(25);
  });

  it('lägger man till en arbetsdag fördelas resten om (fortfarande exakt 100)', () => {
    const a = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries: [], today: '2026-12-01' });
    const b = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries: [], today: '2026-12-10' });
    expect(a.daySumMatches && b.daySumMatches).toBe(true);
    expect(a.days.reduce((s, d) => s + d.target, 0)).toBe(100);
    expect(b.days.reduce((s, d) => s + d.target, 0)).toBe(100);
  });

  it('rapporterar faktiskt/återstående/krävs per dag korrekt', () => {
    const entries = [
      E('stille', '2026-12-01', 6),
      E('stille', '2026-12-02', 4),
      E('stille', '2026-12-03', 7),
    ];
    const status = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries, today: '2026-12-03' });
    expect(status.actualSales).toBe(17);
    expect(status.remaining).toBe(83);
    expect(status.elapsedWorkdays).toBe(3);
    // 17 avtal vs förväntat 15 (3 dagar × 5) → före plan
    expect(status.pace).toBe('ahead');
    expect(status.deltaDeals).toBeGreaterThan(0);
    expect(status.goalReached).toBe(false);
  });

  it('goalReached när teamet når exakt målet', () => {
    const entries = Array.from({ length: 20 }, (_, i) => {
      const day = i + 1;
      return E('stille', `2026-12-${String(day).padStart(2, '0')}`, 5);
    }).filter((e) => {
      const dow = new Date(e.entry_date + 'T12:00:00Z').getUTCDay();
      return dow >= 1 && dow <= 5 && !['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31'].includes(e.entry_date);
    });
    // justera så att summan blir exakt 100
    const sum = entries.reduce((s, e) => s + e.sales, 0);
    entries[entries.length - 1] = { ...entries[entries.length - 1], sales: entries[entries.length - 1].sales + (100 - sum) };
    const status = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries, today: '2026-12-30' });
    expect(status.actualSales).toBe(100);
    expect(status.goalReached).toBe(true);
    expect(status.pace).toBe('ahead');
  });

  it('exponerar alltid samma status oavsett beräkningspunk (delad datakälla)', () => {
    const entries = [E('stille', '2026-12-01', 5)];
    const a = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries, today: '2026-12-01' });
    const b = buildTeamGoalStatus({ monthKey: '2026-12', target: 100, entries, today: '2026-12-01' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
