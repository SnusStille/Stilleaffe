/**
 * Team Momentum — en läsbar nivå ovanpå teamets befintliga måluppföljning.
 *
 * Ren vy-logik: nivån härleds ENBART från fält som redan beräknas i
 * `buildTeamGoalStatus` (pace, deltaDeals, expectedByToday, requiredPerDay).
 * Ingen ny beräkning av mål, pace eller affärsregler görs här.
 *
 * Nivåer:
 *  - goal_reached   → månadsmålet är uppnått
 *  - not_started    → inga passerade arbetsdagar i månaden än
 *  - ahead          → pace 'ahead' (≥ 1,5 avtal före plan)
 *  - on_track       → pace 'ontrack' (inom ±1,5 avtal av plan)
 *  - falling_behind → pace 'behind' men gapet är under kritisk nivå
 *  - critical_gap   → pace 'behind' och gapet är stort: minst
 *                     CRITICAL_MIN_DEALS avtal OCH minst CRITICAL_SHARE av
 *                     det planerade hittills, och minst
 *                     CRITICAL_MIN_ELAPSED_DAYS passerade arbetsdagar
 */
import type { TeamGoalStatus } from './types';

export const CRITICAL_MIN_DEALS = 3;
export const CRITICAL_SHARE = 0.25;
/** Minsta antal passerade arbetsdagar innan kritisk nivå visas (undviker brus i början av månaden). */
export const CRITICAL_MIN_ELAPSED_DAYS = 5;

export type MomentumLevel = 'goal_reached' | 'not_started' | 'ahead' | 'on_track' | 'falling_behind' | 'critical_gap';

export type TeamMomentum = {
  level: MomentumLevel;
  label: string;
  /** Kort, datadriven rad som förklarar nivån. */
  detail: string;
  tone: 'mint' | 'aqua' | 'gold' | 'red';
};

type MomentumInput = Pick<
  TeamGoalStatus,
  'pace' | 'deltaDeals' | 'expectedByToday' | 'elapsedWorkdays' | 'remainingWorkdays' | 'requiredPerDay' | 'goalReached'
>;

function f1(n: number): string {
  return Math.abs(n).toLocaleString('sv-SE', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/** Andel av planen som hittills är uppnådd, t.ex. 56 (%). Null om inget var planerat ännu. */
function shareOfPlan(goal: Pick<MomentumInput, 'deltaDeals' | 'expectedByToday'>): number | null {
  if (!(goal.expectedByToday > 0)) return null;
  return Math.max(0, Math.round(((goal.expectedByToday + goal.deltaDeals) / goal.expectedByToday) * 100));
}

export function deriveTeamMomentum(goal: MomentumInput): TeamMomentum {
  if (goal.goalReached) {
    return { level: 'goal_reached', label: 'Målet nått', detail: 'Teamets månadsmål är uppnått.', tone: 'mint' };
  }
  if (goal.elapsedWorkdays === 0) {
    return { level: 'not_started', label: 'Inväntar start', detail: 'Första arbetsdagen är inte registrerad än.', tone: 'aqua' };
  }

  const share = shareOfPlan(goal);
  const kvar = `${goal.remainingWorkdays} arbetsdagar kvar`;
  const basis = share != null ? `${share}% av planen hittills · ${kvar}` : kvar;

  if (goal.pace === 'ahead') {
    return { level: 'ahead', label: 'Före takt', detail: basis, tone: 'mint' };
  }
  if (goal.pace === 'ontrack') {
    return { level: 'on_track', label: 'I takt', detail: basis, tone: 'aqua' };
  }

  const gap = Math.abs(goal.deltaDeals);
  const enoughData = goal.elapsedWorkdays >= CRITICAL_MIN_ELAPSED_DAYS;
  const isCritical = enoughData && gap >= CRITICAL_MIN_DEALS && gap >= CRITICAL_SHARE * goal.expectedByToday;
  // Samma bas i alla nivåer. Avtal/dag står redan i rubrikraden ovanför, så
  // siffran upprepas inte här.
  const detail = basis;

  if (isCritical) {
    return { level: 'critical_gap', label: 'Kritiskt gap', detail, tone: 'red' };
  }
  return { level: 'falling_behind', label: 'Halkar efter', detail, tone: 'gold' };
}
