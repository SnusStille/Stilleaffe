import { describe, expect, it } from 'vitest';
import { buildActivityMatrix, buildWeekdayDna, projectMonthOutcome } from '@/lib/heatmap';

describe('heatmap analytics', () => {
  it('builds a 20-week activity matrix with levels, streaks, and best day', () => {
    const entries = [
      { entry_date: '2026-11-25', sales: 6, tb_sek: 2600, hours: 7, calls: 40 },
      { entry_date: '2026-11-26', sales: 8, tb_sek: 3600, hours: 7.5, calls: 50 },
      { entry_date: '2026-11-27', sales: 12, tb_sek: 5400, hours: 8, calls: 60 },
    ];
    const m = buildActivityMatrix({ entries, today: '2026-11-29', dailyGoalSales: 7, weeksCount: 20 });
    expect(m.weeks).toHaveLength(20);
    expect(m.weeks[0]).toHaveLength(7);
    expect(m.activeDays).toBe(3);
    expect(m.goalDays).toBe(2); // 8 (>=7) and 12 (>=1.45*7)
    expect(m.currentStreak).toBe(3);
    expect(m.bestStreak).toBe(3);
    expect(m.bestDay).toEqual({ iso: '2026-11-27', sales: 12, tb: 5400 });

    const flat = m.weeks.flat();
    expect(flat.find((c) => c.iso === '2026-11-25')?.level).toBe(2);
    expect(flat.find((c) => c.iso === '2026-11-26')?.level).toBe(3);
    expect(flat.find((c) => c.iso === '2026-11-27')?.level).toBe(4);
    expect(flat.find((c) => c.iso === '2026-11-29')?.isToday).toBe(true);
  });

  it('computes weekday DNA across Mon-Fri and highlights best weekday', () => {
    const entries = [
      { entry_date: '2026-11-23', sales: 4, tb_sek: 1600 }, // Mon
      { entry_date: '2026-11-26', sales: 9, tb_sek: 4200 }, // Thu
      { entry_date: '2026-11-19', sales: 11, tb_sek: 4800 }, // Thu
      { entry_date: '2026-11-27', sales: 5, tb_sek: 2100 }, // Fri
    ];
    const dna = buildWeekdayDna(entries);
    expect(dna).toHaveLength(5);
    const thu = dna.find((d) => d.weekday === 3);
    expect(thu?.label).toBe('Torsdag');
    expect(thu?.avgSales).toBe(10);
    expect(thu?.isBest).toBe(true);
    expect(dna.filter((d) => d.isBest)).toHaveLength(1);
  });

  it('projects linear end-of-month sales and TB', () => {
    const p = projectMonthOutcome({
      currentSales: 70,
      currentTb: 30000,
      elapsedWorkdays: 10,
      totalWorkdays: 20,
    });
    expect(p).toEqual({ projectedSales: 140, projectedTb: 60000 });
    expect(
      projectMonthOutcome({ currentSales: 10, currentTb: 4000, elapsedWorkdays: 0, totalWorkdays: 20 }),
    ).toBeNull();
  });
});
