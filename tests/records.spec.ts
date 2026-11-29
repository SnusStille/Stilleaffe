import { describe, expect, it } from 'vitest';
import { computeTeamRecords } from '@/lib/records';

describe('team all-time records', () => {
  it('computes best day, best month, longest streak, and lifetime totals', () => {
    const records = computeTeamRecords(
      [
        { entry_date: '2026-10-14', sales: 9, tb_sek: 4200, seller_username: 'stille' },
        { entry_date: '2026-11-26', sales: 8, tb_sek: 3600, seller_username: 'stille' },
        { entry_date: '2026-11-27', sales: 12, tb_sek: 5400, seller_username: 'stille' },
        { entry_date: '2026-11-30', sales: 6, tb_sek: 2800, seller_username: 'stille' }, // skips weekend 28-29 cleanly
      ],
      { stille: 'Stille' },
    );

    expect(records.bestDay).toEqual({
      entry_date: '2026-11-27',
      sales: 12,
      tb_sek: 5400,
      seller_username: 'stille',
      display_name: 'Stille',
    });
    expect(records.bestMonth).toEqual({
      month_key: '2026-11',
      sales: 26,
      tb_sek: 11800,
    });
    expect(records.longestStreak).toBe(3); // Thu 26, Fri 27, Mon 30
    expect(records.lifetime).toEqual({ sales: 35, tb: 16000, days: 4 });
  });

  it('handles empty entries and breaks streaks when a workday is missed', () => {
    expect(computeTeamRecords([], {})).toEqual({
      bestDay: null,
      bestMonth: null,
      longestStreak: 0,
      lifetime: { sales: 0, tb: 0, days: 0 },
    });

    const broken = computeTeamRecords(
      [
        { entry_date: '2026-11-23', sales: 4, tb_sek: 1500, seller_username: 'affe' }, // Mon
        { entry_date: '2026-11-24', sales: 5, tb_sek: 2000, seller_username: 'affe' }, // Tue
        // Wed Nov 25 missed!
        { entry_date: '2026-11-26', sales: 5, tb_sek: 2500, seller_username: 'fredland' }, // Thu (higher TB wins tie!)
      ],
      { affe: 'Affe', fredland: 'Fredland' },
    );

    expect(broken.longestStreak).toBe(2);
    expect(broken.bestDay?.seller_username).toBe('fredland');
    expect(broken.bestDay?.display_name).toBe('Fredland');
  });
});
