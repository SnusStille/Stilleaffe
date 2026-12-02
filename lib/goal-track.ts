/**
 * Presentationslogik för målprogression (milstolpar, nästa mål).
 *
 * Ren visning: all input (aktuellt värde & mål) kommer från befintliga,
 * serverberäknade eller redan validerade källor. Ingen affärsregel ändras här —
 * milstolparna är bara visuella markörer längs samma mål.
 */

export const DEFAULT_MILESTONES = [25, 50, 75, 100] as const;

export type GoalMark = {
  /** Milstolpen i procent av målet (t.ex. 50). */
  percent: number;
  /** Antal avtal som krävs för att nå milstolpen (heltal, uppåtavrundat). */
  threshold: number;
  reached: boolean;
};

export type GoalTrackState = {
  /** Aktuell procent av målet, avgränsad till 0–100 för visning. */
  percent: number;
  /** Faktisk procent (kan överstiga 100) — för textuell visning. */
  rawPercent: number;
  /** Antal avtal kvar till målet (0 när målet är nått). */
  remaining: number;
  goalReached: boolean;
  marks: GoalMark[];
  /** Nästa milstolpe som inte är nådd, eller null om alla är nådda. */
  next: { percent: number; threshold: number; remaining: number } | null;
  reachedCount: number;
};

export function buildGoalTrack(params: {
  value: number;
  target: number;
  milestones?: readonly number[];
}): GoalTrackState {
  const milestones = [...(params.milestones ?? DEFAULT_MILESTONES)].sort((a, b) => a - b);
  const value = Number.isFinite(params.value) ? Math.max(0, params.value) : 0;
  const target = Number.isFinite(params.target) ? Math.max(0, params.target) : 0;

  const rawPercent = target > 0 ? (value / target) * 100 : 0;
  const percent = Math.max(0, Math.min(100, rawPercent));
  const goalReached = target > 0 && value >= target;

  const marks: GoalMark[] = milestones.map((m) => {
    const threshold = Math.ceil((target * m) / 100);
    return { percent: m, threshold, reached: target > 0 && value >= threshold };
  });

  const nextMark = marks.find((m) => !m.reached) ?? null;

  return {
    percent,
    rawPercent,
    remaining: Math.max(0, Math.ceil(target - value)),
    goalReached,
    marks,
    next: nextMark
      ? { percent: nextMark.percent, threshold: nextMark.threshold, remaining: Math.max(0, nextMark.threshold - value) }
      : null,
    reachedCount: marks.filter((m) => m.reached).length,
  };
}
