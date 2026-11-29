import { describe, expect, it } from 'vitest';
import { ADVENT_DOORS, isDoorUnlocked, stockholmTodayISO } from '@/lib/advent';

describe('StilleAffe December Advent Calendar', () => {
  it('has all 24 doors with complete non-empty content', () => {
    expect(ADVENT_DOORS).toHaveLength(24);
    for (let i = 0; i < 24; i++) {
      const d = ADVENT_DOORS[i];
      expect(d.day).toBe(i + 1);
      expect(d.title.length).toBeGreaterThan(2);
      expect(d.prompt.length).toBeGreaterThan(5);
      expect(d.rewardText.length).toBeGreaterThan(3);
      expect(d.points).toBeGreaterThan(0);
    }
  });

  it('locks future doors and unlocks past/current doors based on Stockholm date', () => {
    expect(isDoorUnlocked(1, '2026-11-30')).toBe(false);
    expect(isDoorUnlocked(1, '2026-12-01')).toBe(true);
    expect(isDoorUnlocked(5, '2026-12-10')).toBe(true); // catch-up allowed
    expect(isDoorUnlocked(11, '2026-12-10')).toBe(false); // future locked
    expect(isDoorUnlocked(24, '2026-12-24')).toBe(true);
  });

  it('formats Stockholm date as YYYY-MM-DD', () => {
    const iso = stockholmTodayISO(new Date('2026-12-05T12:00:00Z'));
    expect(iso).toBe('2026-12-05');
  });
});
