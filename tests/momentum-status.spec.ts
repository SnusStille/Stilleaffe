import { describe, expect, it } from 'vitest';
import { deriveTeamMomentum } from '@/lib/momentum-status';

const base = {
  pace: 'ontrack' as const,
  deltaDeals: 0,
  expectedByToday: 40,
  elapsedWorkdays: 10,
  remainingWorkdays: 12,
  requiredPerDay: 4,
  goalReached: false,
};

describe('deriveTeamMomentum', () => {
  it('goal reached wins over everything', () => {
    expect(deriveTeamMomentum({ ...base, goalReached: true, pace: 'behind', deltaDeals: -20 }).level).toBe('goal_reached');
  });

  it('no elapsed workdays → not started', () => {
    expect(deriveTeamMomentum({ ...base, elapsedWorkdays: 0, expectedByToday: 0 }).level).toBe('not_started');
  });

  it('ahead and on track follow pace directly', () => {
    expect(deriveTeamMomentum({ ...base, pace: 'ahead', deltaDeals: 3 })).toMatchObject({ level: 'ahead', tone: 'mint' });
    expect(deriveTeamMomentum({ ...base, pace: 'ontrack', deltaDeals: 1 })).toMatchObject({ level: 'on_track', tone: 'aqua' });
  });

  it('behind with a small gap is falling behind', () => {
    const m = deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -2, expectedByToday: 40 });
    expect(m.level).toBe('falling_behind');
    expect(m.detail).toContain('95% av planen hittills');
    expect(m.detail).toContain('12 arbetsdagar kvar');
  });

  it('gap of at least 3 deals and 25% of planned-by-now is critical', () => {
    expect(deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -10, expectedByToday: 40 }).level).toBe('critical_gap');
  });

  it('early in the month (under 5 elapsed workdays) is never critical', () => {
    expect(deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -4, expectedByToday: 9, elapsedWorkdays: 2 }).level).toBe('falling_behind');
  });

  it('gap below 3 deals is never critical even if share is high', () => {
    expect(deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -2.5, expectedByToday: 4 }).level).toBe('falling_behind');
  });

  it('gap of 3+ deals but under 25% of planned-by-now is falling behind', () => {
    expect(deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -3, expectedByToday: 40 }).level).toBe('falling_behind');
  });

  it('detail never repeats the required per-day figure from the headline', () => {
    const m = deriveTeamMomentum({ ...base, pace: 'behind', deltaDeals: -2, requiredPerDay: 4.9 });
    expect(m.detail).not.toContain('avtal/dag');
    expect(m.detail).toContain('95% av planen hittills');
  });

  it('no planned sales yet → detail falls back to remaining workdays only', () => {
    const m = deriveTeamMomentum({ ...base, pace: 'ontrack', deltaDeals: 0, expectedByToday: 0, elapsedWorkdays: 1 });
    expect(m.detail).toBe('12 arbetsdagar kvar');
  });
});
