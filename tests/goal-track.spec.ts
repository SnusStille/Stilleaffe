import { describe, expect, it } from 'vitest';
import { buildGoalTrack } from '@/lib/goal-track';

describe('buildGoalTrack (presentation only)', () => {
  it('computes percent and remaining from the same inputs as the goal', () => {
    const s = buildGoalTrack({ value: 35, target: 140 });
    expect(s.rawPercent).toBeCloseTo(25, 5);
    expect(s.percent).toBeCloseTo(25, 5);
    expect(s.remaining).toBe(105);
    expect(s.goalReached).toBe(false);
  });

  it('marks milestones with rounded-up thresholds and reports the next one', () => {
    const s = buildGoalTrack({ value: 5, target: 5 });
    // 25% av 5 = 1.25 → 2, 50% → 2.5 → 3, 75% → 3.75 → 4, 100% → 5
    expect(s.marks.map((m) => m.threshold)).toEqual([2, 3, 4, 5]);
    expect(s.marks.map((m) => m.reached)).toEqual([true, true, true, true]);
    expect(s.goalReached).toBe(true);
    expect(s.next).toBeNull();
    expect(s.reachedCount).toBe(4);
  });

  it('points at the next unreached milestone with remaining count', () => {
    const s = buildGoalTrack({ value: 60, target: 100 });
    expect(s.reachedCount).toBe(2);
    expect(s.next).toEqual({ percent: 75, threshold: 75, remaining: 15 });
  });

  it('clamps the visual percent but keeps the raw overshoot for text', () => {
    const s = buildGoalTrack({ value: 150, target: 100 });
    expect(s.percent).toBe(100);
    expect(s.rawPercent).toBe(150);
    expect(s.remaining).toBe(0);
  });

  it('is safe with zero, negative and non-finite input', () => {
    expect(buildGoalTrack({ value: 0, target: 0 })).toMatchObject({ percent: 0, rawPercent: 0, goalReached: false });
    expect(buildGoalTrack({ value: -4, target: 100 }).percent).toBe(0);
    expect(buildGoalTrack({ value: Number.NaN, target: 100 }).percent).toBe(0);
    expect(buildGoalTrack({ value: 10, target: Number.POSITIVE_INFINITY }).percent).toBe(0);
  });
});
