import {
  buildHourlyPerformanceMatrix,
  computeAdaptiveFunnel,
  computeMonthlyForecast,
  computeSalesPerHourSummary,
} from './analytics';
import {
  bestWeek,
  compareMonths,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOf,
  pct,
  previousMonthKey,
  todayISO,
  trend,
  workdaysBetween,
  workdaysInMonth,
} from './calc';
import { buildWeekdayDna } from './heatmap';
import { resolveMonthGoals } from './monthly-goals';
import { computeTeamRecords } from './records';
import type { Entry, Goals, HeroBaseVerificationStatus, MonthlyGoalRow, PublicEntry, TeamMember } from './types';

/* ------------------------------------------------------------------ *
 * 1. HEROBASE03 & TIME INTEGRITY LEDGER
 * ------------------------------------------------------------------ */

export type HoursIntegrityLedger = {
  /** Sum of manually reported entry.hours */
  manualHours: number;
  manualHoursDays: number;
  /** Sum of HeroBase Ready-time converted to hours */
  heroBaseReadyHours: number;
  heroBaseReadyDays: number;
  /** Active talk time from HeroBase calls */
  heroBaseTalkHours: number;
  /** Pause time from HeroBase organizationalunits/pauses */
  heroBasePauseHours: number;
  /** Best trusted worked hours without mixing silently */
  effectiveWorkedHours: number;
  sourceKind: 'herobase_ready' | 'manual_hours' | 'mixed' | 'missing';
  sourceLabel: string;
  salesInTimedDays: number;
  salesPerHour: number | null;
  dataQualityNote: string;
};

export function computeHoursIntegrityLedger(
  entries: Pick<
    Entry,
    | 'sales'
    | 'tb_sek'
    | 'hours'
    | 'calls'
    | 'contacts'
    | 'logged_in_minutes'
    | 'active_talk_minutes'
    | 'pause_minutes'
    | 'herobase_synced_at'
  >[],
  heroBaseStatus?: HeroBaseVerificationStatus,
): HoursIntegrityLedger {
  let manualHours = 0;
  let manualHoursDays = 0;
  let heroBaseReadyMinutes = 0;
  let heroBaseReadyDays = 0;
  let heroBaseTalkMinutes = 0;
  let heroBasePauseMinutes = 0;
  let effectiveWorkedHours = 0;
  let salesInTimedDays = 0;

  for (const e of entries) {
    const manual = e.hours != null && Number(e.hours) > 0 ? Number(e.hours) : 0;
    const readyMin = e.logged_in_minutes != null && Number(e.logged_in_minutes) > 0 ? Number(e.logged_in_minutes) : 0;
    const talkMin = e.active_talk_minutes != null && Number(e.active_talk_minutes) > 0 ? Number(e.active_talk_minutes) : 0;
    const pauseMin = e.pause_minutes != null && Number(e.pause_minutes) > 0 ? Number(e.pause_minutes) : 0;

    if (manual > 0) {
      manualHours += manual;
      manualHoursDays += 1;
    }
    if (readyMin > 0) {
      heroBaseReadyMinutes += readyMin;
      heroBaseReadyDays += 1;
    }
    if (talkMin > 0) heroBaseTalkMinutes += talkMin;
    if (pauseMin > 0) heroBasePauseMinutes += pauseMin;

    // Prefer manual hours when user explicitly reported worked shift hours, otherwise HeroBase Ready time
    const dayHours = manual > 0 ? manual : readyMin > 0 ? readyMin / 60 : 0;
    if (dayHours > 0) {
      effectiveWorkedHours += dayHours;
      salesInTimedDays += Number(e.sales || 0);
    }
  }

  const r1 = (n: number) => Math.round(n * 10) / 10;
  const heroBaseReadyHours = r1(heroBaseReadyMinutes / 60);
  const heroBaseTalkHours = r1(heroBaseTalkMinutes / 60);
  const heroBasePauseHours = r1(heroBasePauseMinutes / 60);
  manualHours = r1(manualHours);
  effectiveWorkedHours = r1(effectiveWorkedHours);

  const sourceKind: HoursIntegrityLedger['sourceKind'] =
    manualHoursDays > 0 && heroBaseReadyDays > 0
      ? 'mixed'
      : heroBaseReadyDays > 0
        ? 'herobase_ready'
        : manualHoursDays > 0
          ? 'manual_hours'
          : 'missing';

  const summary = computeSalesPerHourSummary({ entries, heroBaseStatus });
  const salesPerHour =
    effectiveWorkedHours > 0 ? Math.round((salesInTimedDays / effectiveWorkedHours) * 100) / 100 : null;

  let dataQualityNote =
    'Inga arbetade timmar eller HeroBase-loggtid finns registrerade ännu — sälj/timme beräknas inte förrän tid finns.';
  if (sourceKind === 'herobase_ready') {
    dataQualityNote = `Baserat på ${heroBaseReadyDays} dgr HeroBase03 Ready-tid (separerat från ${f1(heroBaseTalkHours)}h aktiv samtalstid och ${f1(heroBasePauseHours)}h paus).`;
  } else if (sourceKind === 'manual_hours') {
    dataQualityNote = heroBaseStatus?.configured
      ? `Baserat på ${manualHoursDays} dgr manuellt loggad arbetstid. Synka HeroBase03 för verifierad Ready-tid.`
      : `Baserat på ${manualHoursDays} dgr manuellt loggad arbetstid.`;
  } else if (sourceKind === 'mixed') {
    dataQualityNote = `Kombinerar ${manualHoursDays} dgr manuella pass med ${heroBaseReadyDays} dgr HeroBase03 Ready-tid (${f1(heroBaseTalkHours)}h samtalstid).`;
  }

  return {
    manualHours,
    manualHoursDays,
    heroBaseReadyHours,
    heroBaseReadyDays,
    heroBaseTalkHours,
    heroBasePauseHours,
    effectiveWorkedHours,
    sourceKind,
    sourceLabel: summary.sourceLabel,
    salesInTimedDays,
    salesPerHour,
    dataQualityNote,
  };
}

/* ------------------------------------------------------------------ *
 * 2. SMART GOAL ENGINE (Capacity / Hours-Adjusted Pacing)
 * ------------------------------------------------------------------ */

export type SmartGoalSnapshot = {
  scope: 'team' | 'personal';
  username: string;
  displayName: string;
  monthKey: string;
  targetSales: number;
  targetTb: number;
  currentSales: number;
  currentTb: number;
  remainingSales: number;
  remainingTb: number;
  salesPct: number;
  tbPct: number;
  /** Worked vs Planned hours */
  workedHours: number;
  plannedHours: number | null;
  plannedHoursSource: 'goal' | 'mission_bridge' | 'estimated_workdays' | 'none';
  remainingPlannedHours: number | null;
  hoursUtilizationPct: number | null;
  /** Capacity-adjusted fair pace: what should be sold given workedHours / plannedHours */
  capacityAdjustedExpectedSales: number | null;
  capacityPaceDeltaSales: number | null;
  capacityAdjustedPct: number | null;
  /** Calendar pace (elapsedWorkdays / totalWorkdays) */
  elapsedWorkdays: number;
  totalWorkdays: number;
  remainingWorkdays: number;
  calendarExpectedPct: number;
  /** Current & required rates */
  currentSalesPerHour: number | null;
  requiredSalesPerHour: number | null;
  currentSalesPerDay: number | null;
  requiredSalesPerDay: number | null;
  avgTbPerSale: number | null;
  /** Forecasts */
  forecastSalesByDays: number | null;
  forecastSalesByHours: number | null;
  forecastTb: number | null;
  status: 'achieved' | 'ahead' | 'on_pace' | 'behind';
  statusLabel: string;
  hoursLedger: HoursIntegrityLedger;
};

export function buildSmartGoalEngine(params: {
  scope: 'team' | 'personal';
  username: string;
  displayName: string;
  monthKey: string;
  entries: Pick<
    Entry,
    | 'entry_date'
    | 'sales'
    | 'tb_sek'
    | 'hours'
    | 'calls'
    | 'contacts'
    | 'logged_in_minutes'
    | 'active_talk_minutes'
    | 'pause_minutes'
    | 'herobase_synced_at'
  >[];
  targetSales: number;
  targetTb: number;
  explicitPlannedHours?: number | null;
  defaultHoursPerWorkday?: number | null;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): SmartGoalSnapshot {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const curMonth = monthOf(today);
  const monthRows = params.entries.filter((e) => e.entry_date >= start && e.entry_date <= end);

  const currentSales = monthRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const currentTb = monthRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const remainingSales = Math.max(0, Math.round(params.targetSales - currentSales));
  const remainingTb = Math.max(0, Math.round(params.targetTb - currentTb));

  const totalWorkdays = Math.max(1, workdaysInMonth(params.monthKey));
  const elapsedWorkdays =
    params.monthKey === curMonth
      ? Math.max(0, today < start ? 0 : workdaysBetween(start, today > end ? end : today))
      : params.monthKey < curMonth
        ? totalWorkdays
        : 0;
  const remainingWorkdays =
    params.monthKey === curMonth
      ? Math.max(0, totalWorkdays - elapsedWorkdays + (isWorkday(today) && today <= end ? 1 : 0))
      : params.monthKey > curMonth
        ? totalWorkdays
        : 0;

  const calendarExpectedPct = pct(elapsedWorkdays, totalWorkdays);
  const salesPct = pct(currentSales, params.targetSales);
  const tbPct = pct(currentTb, params.targetTb);

  const hoursLedger = computeHoursIntegrityLedger(monthRows, params.heroBaseStatus);
  const workedHours = hoursLedger.effectiveWorkedHours;

  let plannedHours: number | null = null;
  let plannedHoursSource: SmartGoalSnapshot['plannedHoursSource'] = 'none';

  if (params.explicitPlannedHours != null && params.explicitPlannedHours > 0) {
    plannedHours = Math.round(params.explicitPlannedHours * 10) / 10;
    plannedHoursSource = 'goal';
  } else if (params.defaultHoursPerWorkday != null && params.defaultHoursPerWorkday > 0) {
    plannedHours = Math.round(params.defaultHoursPerWorkday * totalWorkdays * 10) / 10;
    plannedHoursSource = 'mission_bridge';
  }

  const remainingPlannedHours =
    plannedHours != null ? Math.max(0, Math.round((plannedHours - workedHours) * 10) / 10) : null;
  const hoursUtilizationPct =
    plannedHours != null && plannedHours > 0 ? Math.min(999, Math.round((workedHours / plannedHours) * 100)) : null;

  const capacityAdjustedExpectedSales =
    plannedHours != null && plannedHours > 0 && workedHours > 0
      ? Math.round(params.targetSales * (workedHours / plannedHours) * 10) / 10
      : null;

  const capacityPaceDeltaSales =
    capacityAdjustedExpectedSales != null
      ? Math.round((currentSales - capacityAdjustedExpectedSales) * 10) / 10
      : null;

  const capacityAdjustedPct =
    capacityAdjustedExpectedSales != null && capacityAdjustedExpectedSales > 0
      ? Math.min(999, Math.round((currentSales / capacityAdjustedExpectedSales) * 100))
      : null;

  const currentSalesPerHour = hoursLedger.salesPerHour;
  const requiredSalesPerHour =
    remainingSales === 0
      ? 0
      : remainingPlannedHours != null && remainingPlannedHours > 0
        ? Math.round((remainingSales / remainingPlannedHours) * 100) / 100
        : null;

  const currentSalesPerDay = elapsedWorkdays > 0 ? Math.round((currentSales / elapsedWorkdays) * 10) / 10 : null;
  const requiredSalesPerDay =
    remainingSales === 0
      ? 0
      : remainingWorkdays > 0
        ? Math.round((remainingSales / remainingWorkdays) * 10) / 10
        : null;

  const avgTbPerSale = currentSales > 0 ? Math.round(currentTb / currentSales) : null;

  const dayForecast = computeMonthlyForecast({
    entries: monthRows,
    currentSales,
    currentTb,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    elapsedWorkdays,
    totalWorkdays,
    remainingWorkdays,
  });

  const forecastSalesByDays = dayForecast?.projectedSales ?? null;
  const forecastSalesByHours =
    currentSalesPerHour != null && plannedHours != null && plannedHours > 0
      ? Math.round(currentSales + currentSalesPerHour * (remainingPlannedHours ?? 0))
      : null;

  const effectiveForecastSales = forecastSalesByHours ?? forecastSalesByDays;
  const forecastTb =
    effectiveForecastSales != null && avgTbPerSale != null
      ? Math.round(effectiveForecastSales * avgTbPerSale)
      : dayForecast?.projectedTb ?? null;

  let status: SmartGoalSnapshot['status'] = 'on_pace';
  let statusLabel = 'I fas';
  if (params.targetSales > 0 && currentSales >= params.targetSales) {
    status = 'achieved';
    statusLabel = 'Mål nått';
  } else if (capacityAdjustedPct != null && workedHours >= 4) {
    if (capacityAdjustedPct >= 108) {
      status = 'ahead';
      statusLabel = 'Före timtakt';
    } else if (capacityAdjustedPct >= 92) {
      status = 'on_pace';
      statusLabel = 'I fas med timmar';
    } else {
      status = 'behind';
      statusLabel = 'Efter timtakt';
    }
  } else if (elapsedWorkdays > 0) {
    const deltaPct = salesPct - calendarExpectedPct;
    if (deltaPct >= 5) {
      status = 'ahead';
      statusLabel = 'Före kalendertakt';
    } else if (deltaPct >= -7) {
      status = 'on_pace';
      statusLabel = 'I fas';
    } else {
      status = 'behind';
      statusLabel = 'Behöver öka takt';
    }
  }

  return {
    scope: params.scope,
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    currentSales,
    currentTb,
    remainingSales,
    remainingTb,
    salesPct,
    tbPct,
    workedHours,
    plannedHours,
    plannedHoursSource,
    remainingPlannedHours,
    hoursUtilizationPct,
    capacityAdjustedExpectedSales,
    capacityPaceDeltaSales,
    capacityAdjustedPct,
    elapsedWorkdays,
    totalWorkdays,
    remainingWorkdays,
    calendarExpectedPct,
    currentSalesPerHour,
    requiredSalesPerHour,
    currentSalesPerDay,
    requiredSalesPerDay,
    avgTbPerSale,
    forecastSalesByDays,
    forecastSalesByHours,
    forecastTb,
    status,
    statusLabel,
    hoursLedger,
  };
}

/* ------------------------------------------------------------------ *
 * 3. SALES RADAR (6-Axis Interactive Polar Model)
 * ------------------------------------------------------------------ */

export type RadarAxisKey =
  | 'pace'
  | 'goal'
  | 'tb_quality'
  | 'hourly_yield'
  | 'activity'
  | 'momentum';

export type RadarAxisPoint = {
  key: RadarAxisKey;
  label: string;
  shortLabel: string;
  /** 0–100 normalized score for geometry; null => rendered cautiously as minimal ring with "Saknas" tag */
  score: number;
  /** Baseline / previous period score for comparison overlay (0–100) */
  baselineScore: number;
  available: boolean;
  rawDisplay: string;
  targetDisplay: string;
  deltaDisplay: string | null;
  detailText: string;
  /** Whether metric is verified fact or calculated benchmark */
  kind: 'fact' | 'calculation' | 'missing';
};

export type SalesRadarResult = {
  scope: 'team' | 'personal';
  username: string;
  displayName: string;
  monthKey: string;
  overallScore: number;
  axes: RadarAxisPoint[];
  availableAxesCount: number;
  smartGoal: SmartGoalSnapshot;
};

export function buildSalesRadarData(params: {
  scope: 'team' | 'personal';
  username: string;
  displayName: string;
  monthKey: string;
  allSellerEntries: Entry[];
  subjectEntries: Entry[];
  targetSales: number;
  targetTb: number;
  plannedHours?: number | null;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): SalesRadarResult {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const monthRows = params.subjectEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);

  const smartGoal = buildSmartGoalEngine({
    scope: params.scope,
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    entries: params.subjectEntries,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    explicitPlannedHours: params.plannedHours,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  // Previous month reference on same subject
  const prevKey = previousMonthKey(params.monthKey);
  const prevBounds = monthBounds(prevKey);
  const prevRows = params.subjectEntries.filter(
    (e) => e.entry_date >= prevBounds.start && e.entry_date <= prevBounds.end,
  );
  const prevSales = prevRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const prevTb = prevRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  // 1. Försäljningstakt (sales/workday vs required pace to hit monthly target)
  const targetDailyRate = params.targetSales > 0 ? params.targetSales / Math.max(1, smartGoal.totalWorkdays) : 0;
  const paceScore =
    smartGoal.currentSalesPerDay != null && targetDailyRate > 0
      ? Math.max(0, Math.min(100, Math.round((smartGoal.currentSalesPerDay / targetDailyRate) * 78)))
      : 0;
  const prevDailyRate = prevRows.length > 0 ? prevSales / prevRows.length : null;
  const prevPaceScore =
    prevDailyRate != null && targetDailyRate > 0
      ? Math.max(0, Math.min(100, Math.round((prevDailyRate / targetDailyRate) * 78)))
      : 65;

  // 2. Måluppfyllelse (capacity-adjusted if plannedHours exists, else vs expected calendar pace)
  const expectedPct = smartGoal.capacityAdjustedExpectedSales != null && params.targetSales > 0
    ? Math.max(1, Math.round((smartGoal.capacityAdjustedExpectedSales / params.targetSales) * 100))
    : Math.max(1, smartGoal.calendarExpectedPct);
  const goalRatio = expectedPct > 0 ? smartGoal.salesPct / expectedPct : 0;
  const goalScore =
    monthRows.length > 0
      ? Math.max(0, Math.min(100, Math.round(goalRatio * 75)))
      : 0;

  // 3. TB-kvalitet (avg TB/sale vs goal implied avg TB/sale)
  const targetAvgTb = params.targetSales > 0 && params.targetTb > 0 ? params.targetTb / params.targetSales : 430;
  const curAvgTb = smartGoal.avgTbPerSale;
  const prevAvgTb = prevSales > 0 ? prevTb / prevSales : null;
  const tbScore =
    curAvgTb != null && targetAvgTb > 0
      ? Math.max(0, Math.min(100, Math.round((curAvgTb / targetAvgTb) * 75)))
      : 0;
  const prevTbScore =
    prevAvgTb != null && targetAvgTb > 0
      ? Math.max(0, Math.min(100, Math.round((prevAvgTb / targetAvgTb) * 75)))
      : 68;

  // 4. Timproduktivitet (sales/hour vs target rate or 1.0 deals/h benchmark)
  const targetSph =
    smartGoal.plannedHours != null && smartGoal.plannedHours > 0
      ? params.targetSales / smartGoal.plannedHours
      : 1.0;
  const sph = smartGoal.currentSalesPerHour;
  const sphAvailable = sph != null && smartGoal.workedHours > 0;
  const sphScore =
    sphAvailable && sph != null && targetSph > 0
      ? Math.max(0, Math.min(100, Math.round((sph / targetSph) * 76)))
      : 0;

  // 5. Aktivitet & Samtalstempo (logged calls/contacts/workday coverage)
  const totalCalls = monthRows.reduce((s, e) => s + Number(e.calls || 0), 0);
  const callDays = monthRows.filter((e) => Number(e.calls || 0) > 0).length;
  const coveragePct =
    smartGoal.elapsedWorkdays > 0
      ? Math.min(100, Math.round((monthRows.length / smartGoal.elapsedWorkdays) * 100))
      : monthRows.length > 0
        ? 100
        : 0;
  const callsPerCallDay = callDays > 0 ? totalCalls / callDays : null;
  const activityScore =
    callsPerCallDay != null
      ? Math.max(0, Math.min(100, Math.round(coveragePct * 0.4 + Math.min(1, callsPerCallDay / 95) * 60)))
      : Math.max(0, Math.min(100, Math.round(coveragePct * 0.85)));

  // 6. Periodmomentum (7d vs previous 7d OR month comparison)
  const tr7 = trend(params.subjectEntries, 7, today);
  const tr30 = trend(params.subjectEntries, 30, today);
  const mom = compareMonths(params.subjectEntries, params.monthKey, today);
  const momentumPct = tr7.pct ?? tr30.pct ?? mom?.salesPct ?? null;
  const momentumScore =
    momentumPct != null
      ? Math.max(12, Math.min(100, Math.round(68 + momentumPct * 0.75)))
      : monthRows.length >= 2
        ? 60
        : 0;

  const axes: RadarAxisPoint[] = [
    {
      key: 'pace',
      label: 'Försäljningstakt',
      shortLabel: 'Säljtakt',
      score: paceScore,
      baselineScore: prevPaceScore,
      available: monthRows.length > 0 && smartGoal.elapsedWorkdays > 0,
      rawDisplay: smartGoal.currentSalesPerDay != null ? `${f1(smartGoal.currentSalesPerDay)} sälj/dag` : '—',
      targetDisplay: `${f1(targetDailyRate)}/dag`,
      deltaDisplay:
        prevDailyRate != null && smartGoal.currentSalesPerDay != null && prevDailyRate > 0
          ? `${smartGoal.currentSalesPerDay >= prevDailyRate ? '+' : ''}${Math.round(((smartGoal.currentSalesPerDay - prevDailyRate) / prevDailyRate) * 100)}% vs f.m.`
          : null,
      detailText:
        smartGoal.currentSalesPerDay != null
          ? `Snitt ${f1(smartGoal.currentSalesPerDay)} avtal per passerad arbetsdag mot måltakten ${f1(targetDailyRate)}/dag.`
          : 'Registrera minst en arbetsdag i månaden för att mäta säljtakt.',
      kind: monthRows.length > 0 ? 'calculation' : 'missing',
    },
    {
      key: 'goal',
      label: 'Måluppfyllelse',
      shortLabel: 'Mål %',
      score: goalScore,
      baselineScore: 75,
      available: params.targetSales > 0 && monthRows.length > 0,
      rawDisplay: `${smartGoal.salesPct}% (${fmt(smartGoal.currentSales)}/${fmt(params.targetSales)})`,
      targetDisplay:
        smartGoal.capacityAdjustedPct != null
          ? `${smartGoal.capacityAdjustedPct}% timjusterad`
          : `Idealtakt ${expectedPct}%`,
      deltaDisplay:
        smartGoal.capacityAdjustedPct != null
          ? `${smartGoal.capacityAdjustedPct >= 100 ? '+' : ''}${smartGoal.capacityAdjustedPct - 100}% mot timplan`
          : `${smartGoal.salesPct - expectedPct >= 0 ? '+' : ''}${smartGoal.salesPct - expectedPct}% vs dag`,
      detailText:
        smartGoal.capacityAdjustedExpectedSales != null
          ? `Kapacitetsjusterat mot ${f1(smartGoal.workedHours)}h arbetat av ${f1(smartGoal.plannedHours || 0)}h planerat (förväntat ${f1(smartGoal.capacityAdjustedExpectedSales)} sälj).`
          : `${fmt(smartGoal.currentSales)} av ${fmt(params.targetSales)} avtal (${smartGoal.salesPct}% vs kalendertakt ${expectedPct}%).`,
      kind: 'fact',
    },
    {
      key: 'tb_quality',
      label: 'TB-kvalitet',
      shortLabel: 'Snitt-TB',
      score: tbScore,
      baselineScore: prevTbScore,
      available: curAvgTb != null,
      rawDisplay: curAvgTb != null ? fmtMoney(curAvgTb) : '—',
      targetDisplay: `${fmtMoney(targetAvgTb)}/avtal`,
      deltaDisplay:
        curAvgTb != null && prevAvgTb != null && prevAvgTb > 0
          ? `${curAvgTb >= prevAvgTb ? '+' : ''}${Math.round(((curAvgTb - prevAvgTb) / prevAvgTb) * 100)}% vs f.m.`
          : null,
      detailText:
        curAvgTb != null
          ? `Snitt täckningsbidrag per affär är ${fmtMoney(curAvgTb)} jämfört med målsnitt ${fmtMoney(targetAvgTb)}.`
          : 'Inga avslut med TB loggade i perioden ännu.',
      kind: curAvgTb != null ? 'calculation' : 'missing',
    },
    {
      key: 'hourly_yield',
      label: 'Timproduktivitet',
      shortLabel: 'Sälj/h',
      score: sphScore,
      baselineScore: 76,
      available: sphAvailable,
      rawDisplay: sph != null ? `${f1(sph)} sälj/h` : 'Saknar timmar',
      targetDisplay: `${f1(targetSph)} sälj/h`,
      deltaDisplay:
        sphAvailable && sph != null && targetSph > 0
          ? `${sph >= targetSph ? '+' : ''}${Math.round(((sph - targetSph) / targetSph) * 100)}% vs mål`
          : null,
      detailText: smartGoal.hoursLedger.dataQualityNote,
      kind: sphAvailable ? 'calculation' : 'missing',
    },
    {
      key: 'activity',
      label: 'Aktivitet & Samtal',
      shortLabel: 'Aktivitet',
      score: activityScore,
      baselineScore: 72,
      available: monthRows.length > 0,
      rawDisplay: callsPerCallDay != null ? `${fmt(Math.round(callsPerCallDay))} samtal/dag` : `${coveragePct}% dagstäckning`,
      targetDisplay: '95 samtal · 100% dgr',
      deltaDisplay: totalCalls > 0 ? `${fmt(totalCalls)} totalt` : null,
      detailText:
        totalCalls > 0
          ? `${fmt(totalCalls)} loggade/synkade samtal över ${callDays} dgr samt ${monthRows.length} av ${smartGoal.elapsedWorkdays} arbetsdagar loggade.`
          : `${monthRows.length} av ${smartGoal.elapsedWorkdays} arbetsdagar loggade. Saknar samtalsvolym för djupare samtalsanalys.`,
      kind: totalCalls > 0 || monthRows.length > 0 ? 'fact' : 'missing',
    },
    {
      key: 'momentum',
      label: 'Periodmomentum',
      shortLabel: 'Momentum',
      score: momentumScore,
      baselineScore: 68,
      available: momentumPct != null,
      rawDisplay: momentumPct != null ? `${momentumPct >= 0 ? '+' : ''}${momentumPct}%` : 'För lite historik',
      targetDisplay: '0% stabilt / +%',
      deltaDisplay: tr7.pct != null ? '7 dgr vs föreg. 7 dgr' : mom?.salesPct != null ? 'MoM samma dag' : null,
      detailText:
        momentumPct != null
          ? `Rullande förändring ligger på ${momentumPct >= 0 ? '+' : ''}${momentumPct}% mot närmast föregående jämförelseperiod.`
          : 'Behöver fler jämförbara registrerade dagar för att beräkna periodtrend.',
      kind: momentumPct != null ? 'calculation' : 'missing',
    },
  ];

  const availableAxes = axes.filter((a) => a.available);
  const overallScore =
    availableAxes.length > 0
      ? Math.round(availableAxes.reduce((s, a) => s + a.score, 0) / availableAxes.length)
      : 0;

  return {
    scope: params.scope,
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    overallScore,
    axes,
    availableAxesCount: availableAxes.length,
    smartGoal,
  };
}

/* ------------------------------------------------------------------ *
 * 4. AI SALES INTELLIGENCE (3–5 Structured Insights, Zero Fabrication)
 * ------------------------------------------------------------------ */

export type AiIntelligenceDataKind = 'FAKTISK DATA' | 'BERÄKNING' | 'PROGNOS' | 'DATATÄCKNING';

export type AiSalesInsight = {
  id: string;
  priority: 'high' | 'medium' | 'positive';
  category: 'pace' | 'capacity' | 'pattern' | 'forecast' | 'quality' | 'gap';
  dataKind: AiIntelligenceDataKind;
  title: string;
  /** 1. Vad AI:n upptäckte */
  detected: string;
  /** 2. Stödjande data (exakta verifierade siffror) */
  evidence: string;
  /** 3. Varför det är relevant */
  relevance: string;
  /** 4. Konkret rekommendation */
  recommendation: string;
  affectedUsername?: string;
};

export function buildAiSalesIntelligence(params: {
  scope: 'team' | 'personal';
  username: string;
  displayName: string;
  monthKey: string;
  entries: Entry[];
  smartGoal: SmartGoalSnapshot;
  today?: string;
}): AiSalesInsight[] {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const monthRows = params.entries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const g = params.smartGoal;
  const insights: AiSalesInsight[] = [];

  // Insight 1: Monthly Pace / Capacity-Adjusted Target Health
  if (g.targetSales > 0) {
    if (g.status === 'achieved') {
      insights.push({
        id: 'pace-achieved',
        priority: 'positive',
        category: 'pace',
        dataKind: 'FAKTISK DATA',
        title: `${params.displayName} har redan uppnått månadsmålet`,
        detected: `Målet på ${fmt(g.targetSales)} sälj är passerat med ${fmt(g.currentSales)} registrerade avtal.`,
        evidence: `${fmt(g.currentSales)} sälj och ${fmtMoney(g.currentTb)} TB registrerat (${g.salesPct}% av sälj-mål, ${g.tbPct}% av TB-mål).`,
        relevance: 'Fokus kan skiftas från ren volym till snitt-TB per affär och extra marginal för månaden.',
        recommendation: `Sikta på att avsluta resterande ${fmt(g.remainingWorkdays)} arbetsdagar med hög TB-kvalitet över ${fmtMoney(g.avgTbPerSale ?? 450)}/affär.`,
      });
    } else if (g.capacityAdjustedExpectedSales != null && g.capacityAdjustedPct != null && g.workedHours >= 3) {
      const ahead = g.capacityAdjustedPct >= 100;
      insights.push({
        id: 'capacity-pace',
        priority: ahead ? 'positive' : 'high',
        category: 'capacity',
        dataKind: 'BERÄKNING',
        title: ahead
          ? `Före timjusterad måltakt (${g.capacityAdjustedPct}%)`
          : `Efter timjusterad måltakt (${g.capacityAdjustedPct}%)`,
        detected: `${params.displayName} ligger på ${fmt(g.currentSales)} sälj mot timjusterat mål ${f1(g.capacityAdjustedExpectedSales)} sälj vid ${f1(g.workedHours)} arbetade timmar.`,
        evidence: `Arbetat ${f1(g.workedHours)}h av ${f1(g.plannedHours || 0)}h planerat · Aktuell takt ${f1(g.currentSalesPerHour || 0)} sälj/h vs krävd ${g.requiredSalesPerHour != null ? f1(g.requiredSalesPerHour) : '—'} sälj/h.`,
        relevance:
          'Timnormalisering visar om avvikelsen beror på arbetade timmar eller säljeffektivitet per timme.',
        recommendation: ahead
          ? `Behåll nuvarande arbetstakt (${f1(g.currentSalesPerHour || 0)} sälj/h) över resterande ${f1(g.remainingPlannedHours || 0)} planerade timmar.`
          : g.requiredSalesPerHour != null
            ? `Öka takten från ${f1(g.currentSalesPerHour || 0)} till ${f1(g.requiredSalesPerHour)} sälj/h eller säkerställ fulla ${f1(g.remainingPlannedHours || 0)}h resterande skift.`
            : 'Säkra upp planerade timmar i månaden så att arbetsvolymen räcker hela vägen.',
      });
    } else if (g.elapsedWorkdays > 0) {
      const ahead = g.salesPct >= g.calendarExpectedPct;
      insights.push({
        id: 'calendar-pace',
        priority: ahead ? 'positive' : 'high',
        category: 'pace',
        dataKind: 'PROGNOS',
        title: ahead
          ? `Före kalendertakten (${g.salesPct}% vs ${g.calendarExpectedPct}%)`
          : `Behöver högre dagstakt (${g.requiredSalesPerDay != null ? f1(g.requiredSalesPerDay) : '—'} sälj/dag)`,
        detected: `Nuvarande dagstakt pekar mot ${g.forecastSalesByDays != null ? `~${fmt(g.forecastSalesByDays)} sälj` : 'osäker slutnivå'} vid månadens slut.`,
        evidence: `FAKTISK DATA: ${fmt(g.currentSales)} sälj på ${g.elapsedWorkdays} av ${g.totalWorkdays} arbetsdagar (${g.calendarExpectedPct}% gångna). Återstår ${fmt(g.remainingSales)} sälj.`,
        relevance: `Skillnaden mot månadsmålet (${fmt(g.targetSales)} sälj) avgör om dagstempot behöver justeras redan denna vecka.`,
        recommendation: ahead
          ? `Fortsätt på samma blockdisciplin — varje dag över ${f1(g.currentSalesPerDay || 0)} sälj bygger trygg buffert.`
          : `Prioritera ${g.requiredSalesPerDay != null ? `${f1(g.requiredSalesPerDay)} avtal per kvarvarande arbetsdag` : 'hög samtalsvolym idag'} för att täppa gapet.`,
      });
    }
  }

  // Insight 2: Recent 7-day shift vs 30-day baseline or previous month
  const tr7 = trend(params.entries, 7, today);
  const tr30 = trend(params.entries, 30, today);
  if (tr7.pct != null && Math.abs(tr7.pct) >= 12) {
    const up = tr7.pct > 0;
    insights.push({
      id: 'recent-shift',
      priority: up ? 'positive' : 'medium',
      category: 'pace',
      dataKind: 'BERÄKNING',
      title: up ? `Positivt 7-dagarslyft (+${tr7.pct}%)` : `Tydlig tempominskning senaste 7 dagarna (${tr7.pct}%)`,
      detected: `Senaste 7 dagarna gav ${fmt(tr7.current)} sälj jämfört med ${fmt(tr7.previous)} sälj föregående 7-dagarsperiod.`,
      evidence: `${tr7.currentDays} registrerade dagar senaste 7d mot ${tr7.previousDays} dagar perioden innan.`,
      relevance: up
        ? 'Ett kortsiktigt momentumskifte håller i sig när öppningar och uppföljningsrutiner sitter.'
        : 'En tidig 7-dagarssvacka hinner korrigeras innan den slår igenom på månadsprognosen.',
      recommendation: up
        ? 'Dokumentera i anteckningar eller AI Coach vilket argument/tidsslot som gav mest utfall senaste veckan.'
        : 'Granska samtalsvolym och konvertering per timme i värmekartan för att se var bortfallet sker.',
    });
  } else if (tr30.pct != null) {
    insights.push({
      id: '30d-momentum',
      priority: tr30.pct >= 0 ? 'positive' : 'medium',
      category: 'pace',
      dataKind: 'BERÄKNING',
      title: `30-dagars trend ${tr30.pct >= 0 ? `+${tr30.pct}%` : `${tr30.pct}%`}`,
      detected: `Rullande 30 dagar visar ${fmt(tr30.current)} sälj mot ${fmt(tr30.previous)} sälj under föregående 30 dagar.`,
      evidence: `${tr30.currentDays} registrerade dagar senaste 30d vs ${tr30.previousDays} dagar före det.`,
      relevance: '30-dagarsfönstret jämnar ut enskilda dagar och visar den långsiktiga formkurvan.',
      recommendation:
        tr30.pct >= 0
          ? 'Bygg vidare på stabiliteten och höj snitt-TB per affär utan att tappa volym.'
          : 'Bryt ner dagarna med lägst utfall i Historik och jämför antal ringda samtal.',
    });
  }

  // Insight 3: Recurring Peak Pattern (Weekday & Hourly HeroBase slots)
  const weekdayStats = buildWeekdayDna(params.entries);
  const bestWd = weekdayStats.find((w) => w.isBest && w.days >= 2);
  const hourlyMatrix = buildHourlyPerformanceMatrix({ entries: params.entries });
  if (hourlyMatrix.hasHourlyData && hourlyMatrix.peakSlot) {
    const slot = hourlyMatrix.peakSlot;
    insights.push({
      id: 'hourly-peak',
      priority: 'positive',
      category: 'pattern',
      dataKind: 'FAKTISK DATA',
      title: `Bästa fönster: ${slot.weekdayLabel} ${slot.hourLabel}`,
      detected: `Verifierade HeroBase03-tidsstämplar visar tydlig topp i avtal/samtal runt ${slot.weekdayLabel.toLowerCase()}ar kl ${slot.hourLabel}.`,
      evidence: `${fmt(slot.sales)} verifierade sälj och ${fmt(slot.calls)} samtal registrerade i det tidsspannet.`,
      relevance: 'Ringblock under bevisat starka fönster maximerar utdelning per arbetad timme.',
      recommendation: `Lägg tyngsta utgående ringpass och heta återkopplingar på ${slot.weekdayLabel.toLowerCase()} kl ${slot.hourLabel}.`,
    });
  } else if (bestWd) {
    const lowestWd = weekdayStats
      .filter((w) => w.days >= 2)
      .sort((a, b) => a.avgSales - b.avgSales)[0];
    insights.push({
      id: 'weekday-pattern',
      priority: 'medium',
      category: 'pattern',
      dataKind: 'FAKTISK DATA',
      title: `Starkaste veckodag: ${bestWd.label}`,
      detected: `${bestWd.label}ar levererar högst historiskt dagsnitt med ${f1(bestWd.avgSales)} sälj/dag.`,
      evidence: `Baserat på ${bestWd.days} registrerade ${bestWd.label.toLowerCase()}ar (snitt ${fmtMoney(bestWd.avgTb)} TB/dag)${lowestWd && lowestWd.weekday !== bestWd.weekday ? `, jämfört med ${f1(lowestWd.avgSales)} sälj/dag på ${lowestWd.label.toLowerCase()}ar` : ''}.`,
      relevance: 'Att planera tuffare mål och följa upp svagare veckodagar jämnar ut hela månadskurvan.',
      recommendation:
        lowestWd && lowestWd.weekday !== bestWd.weekday
          ? `Fokusera på extra skarp öppning på ${lowestWd.label.toLowerCase()}ar där snittet idag är lägre.`
          : 'Säkra obruten ringtid under dina starkaste förmiddags- och eftermiddagspass.',
    });
  }

  // Insight 4: TB Quality & Average Deal Value
  const funnel = computeAdaptiveFunnel(monthRows);
  const targetAvgTb = g.targetSales > 0 && g.targetTb > 0 ? g.targetTb / g.targetSales : null;
  if (g.avgTbPerSale != null && targetAvgTb != null && g.currentSales >= 3) {
    const tbDiffPct = Math.round(((g.avgTbPerSale - targetAvgTb) / targetAvgTb) * 100);
    insights.push({
      id: 'tb-quality',
      priority: tbDiffPct >= 0 ? 'positive' : 'medium',
      category: 'forecast',
      dataKind: 'BERÄKNING',
      title: tbDiffPct >= 0 ? `Stark TB-nivå (+${tbDiffPct}% över målsnitt)` : `Lågt snitt-TB (${tbDiffPct}% under målsnitt)`,
      detected: `Nuvarande snitt-TB per avtal är ${fmtMoney(g.avgTbPerSale)} mot målets implicita ${fmtMoney(targetAvgTb)}.`,
        evidence: `${fmtMoney(g.currentTb)} ackumulerat TB över ${fmt(g.currentSales)} sälj${funnel.overallCloseRatePct != null ? ` (${f1(funnel.overallCloseRatePct)}% avslutskvot)` : ''}.`,
      relevance: 'Om snitt-TB ligger lägre än plan krävs fler avtal än antalsmålet för att klara månadens TB-budget.',
      recommendation:
        tbDiffPct >= 0
          ? 'Fortsätt hålla samma marginalnivå per affär.'
          : `Presentera mervärde / högre paket där det passar för att lyfta snitt-TB mot ${fmtMoney(targetAvgTb)}.`,
    });
  }

  // Insight 5: Honest Data Coverage & Missing Telemetry
  if (g.hoursLedger.sourceKind === 'missing' || (g.plannedHours == null && monthRows.length > 0)) {
    insights.push({
      id: 'data-gap',
      priority: 'medium',
      category: 'gap',
      dataKind: 'DATATÄCKNING',
      title: 'Saknad tidsdata begränsar timanalys',
      detected:
        g.hoursLedger.sourceKind === 'missing'
          ? 'Inga arbetade timmar eller HeroBase Ready-tider finns loggade för vald månad.'
          : 'Planerade månadstimmar saknas — Smart Goal Engine visar kalendertakt i stället för timkapacitet.',
      evidence: g.hoursLedger.dataQualityNote,
      relevance: 'Utan både arbetade och planerade timmar blandas deltidsveckor med heltidsmånader i prognosen.',
      recommendation:
        g.hoursLedger.sourceKind === 'missing'
          ? 'Synka HeroBase03 i Inställningar eller fyll i arbetade timmar vid dagsregistrering.'
          : 'Ange planerade timmar i Mina mål / Smart måltakt för helt rättvis timtakt.',
    });
  }

  return insights.slice(0, 5);
}

/* ------------------------------------------------------------------ *
 * 5. SELLER DNA (Individual Performance Profile)
 * ------------------------------------------------------------------ */

export type SellerDnaProfile = {
  username: string;
  displayName: string;
  monthKey: string;
  smartGoal: SmartGoalSnapshot;
  lifetimeSales: number;
  lifetimeTb: number;
  lifetimeDays: number;
  lifetimeAvgTbPerSale: number | null;
  lifetimeSalesPerHour: number | null;
  hoursLedgerLifetime: HoursIntegrityLedger;
  goalMonthsCount: number;
  hitGoalMonthsCount: number;
  bestDay: { date: string; sales: number; tb: number } | null;
  bestWeek: { key: string; sales: number; tb: number } | null;
  bestMonth: { monthKey: string; sales: number; tb: number } | null;
  momSalesPct: number | null;
  momTbPct: number | null;
  momSamePeriod: boolean;
  monthlyHistory: { monthKey: string; label: string; sales: number; tb: number; targetSales: number; goalPct: number }[];
  strongestWeekday: string | null;
  peakHourWindow: string | null;
  strengths: string[];
  improvementAreas: string[];
};

export function buildSellerDnaProfile(params: {
  username: string;
  displayName: string;
  monthKey: string;
  entries: Entry[];
  monthlyGoals: MonthlyGoalRow[];
  baselineGoals: Goals;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): SellerDnaProfile {
  const today = params.today || todayISO();
  const entries = [...params.entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const resolved = resolveMonthGoals(
    params.monthlyGoals,
    params.monthKey,
    [{ username: params.username, role: 'seller' }],
    { [params.username]: params.baselineGoals },
  );
  const target = resolved.personal[params.username] || {
    sales_target: params.baselineGoals.monthly_sales,
    tb_target: params.baselineGoals.monthly_tb,
    planned_hours: params.baselineGoals.planned_hours ?? null,
    goal_note: '',
    isExplicit: false,
    updated_by: null,
    updated_at: null,
  };

  const smartGoal = buildSmartGoalEngine({
    scope: 'personal',
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    entries,
    targetSales: target.sales_target,
    targetTb: target.tb_target,
    explicitPlannedHours: target.planned_hours,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  const lifetimeSales = entries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const lifetimeTb = entries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const lifetimeDays = entries.length;
  const lifetimeAvgTbPerSale = lifetimeSales > 0 ? Math.round(lifetimeTb / lifetimeSales) : null;
  const hoursLedgerLifetime = computeHoursIntegrityLedger(entries, params.heroBaseStatus);
  const lifetimeSalesPerHour = hoursLedgerLifetime.salesPerHour;

  // Group history by month
  const byMonth = new Map<string, { sales: number; tb: number }>();
  for (const e of entries) {
    const mk = monthOf(e.entry_date);
    const cur = byMonth.get(mk) || { sales: 0, tb: 0 };
    cur.sales += Number(e.sales || 0);
    cur.tb += Number(e.tb_sek || 0);
    byMonth.set(mk, cur);
  }
  const monthKeys = [...byMonth.keys()].sort().slice(-6);
  const monthlyHistory = monthKeys.map((mk) => {
    const agg = byMonth.get(mk)!;
    const res = resolveMonthGoals(
      params.monthlyGoals,
      mk,
      [{ username: params.username, role: 'seller' }],
      { [params.username]: params.baselineGoals },
    );
    const tSales = res.personal[params.username]?.sales_target ?? params.baselineGoals.monthly_sales;
    return {
      monthKey: mk,
      label: monthLabel(mk, 'short'),
      sales: agg.sales,
      tb: agg.tb,
      targetSales: tSales,
      goalPct: pct(agg.sales, tSales),
    };
  });

  const allMonthsStats = [...byMonth.entries()].map(([mk, agg]) => {
    const res = resolveMonthGoals(
      params.monthlyGoals,
      mk,
      [{ username: params.username, role: 'seller' }],
      { [params.username]: params.baselineGoals },
    );
    const tSales = res.personal[params.username]?.sales_target ?? params.baselineGoals.monthly_sales;
    return { mk, ...agg, hit: tSales > 0 && agg.sales >= tSales };
  });

  const bestDayRow = entries.reduce<Entry | null>(
    (b, e) => (!b || Number(e.sales) > Number(b.sales) || (Number(e.sales) === Number(b.sales) && Number(e.tb_sek) > Number(b.tb_sek)) ? e : b),
    null,
  );
  const bestWeekRow = bestWeek(entries);
  const bestMonthRow = allMonthsStats
    .slice()
    .sort((a, b) => b.sales - a.sales || b.tb - a.tb)[0] || null;

  const mom = compareMonths(entries, params.monthKey, today);
  const wdDna = buildWeekdayDna(entries);
  const bestWd = wdDna.find((w) => w.isBest && w.days >= 1);
  const hourly = buildHourlyPerformanceMatrix({ entries });

  const strengths: string[] = [];
  const improvementAreas: string[] = [];

  if (smartGoal.status === 'ahead' || smartGoal.status === 'achieved') {
    strengths.push(`Håller stark månadstakt (${smartGoal.salesPct}% av målet med ${smartGoal.statusLabel.toLowerCase()}).`);
  }
  if (smartGoal.avgTbPerSale != null && target.sales_target > 0 && target.tb_target > 0) {
    const targetAvgTb = target.tb_target / target.sales_target;
    if (smartGoal.avgTbPerSale >= targetAvgTb) {
      strengths.push(`Hög TB-kvalitet per avtal (${fmtMoney(smartGoal.avgTbPerSale)} mot målsnitt ${fmtMoney(targetAvgTb)}).`);
    } else {
      improvementAreas.push(`Lyft snitt-TB per affär från ${fmtMoney(smartGoal.avgTbPerSale)} mot ${fmtMoney(targetAvgTb)}.`);
    }
  }
  if (bestWd) {
    strengths.push(`Starkast utfall på ${bestWd.label.toLowerCase()}ar (${f1(bestWd.avgSales)} sälj/dag över ${bestWd.days} dgr).`);
  }
  if (hourly.hasHourlyData && hourly.peakSlot) {
    strengths.push(`Högst timutväxling ${hourly.peakSlot.weekdayLabel.toLowerCase()} kl ${hourly.peakSlot.hourLabel} (${fmt(hourly.peakSlot.sales)} verifierade avtal).`);
  }

  if (smartGoal.status === 'behind') {
    improvementAreas.push(
      smartGoal.requiredSalesPerDay != null
        ? `Öka takten till ${f1(smartGoal.requiredSalesPerDay)} sälj/dag för att stänga månadsprognosen i fas.`
        : 'Öka volymen under resterande arbetsdagar för att nå månadsmålet.',
    );
  }
  if (hoursLedgerLifetime.sourceKind === 'missing') {
    improvementAreas.push('Logga arbetade timmar eller synka HeroBase03 för att låsa upp exakt sälj/timme.');
  }
  const hasCallsTelemetry = entries.some((e) => Number(e.calls || 0) > 0);
  if (!hasCallsTelemetry) {
    improvementAreas.push('Registrera ringda samtal (eller synka HeroBase) för skarpare konverteringsanalys.');
  }
  if (strengths.length === 0) {
    strengths.push(
      lifetimeDays > 0
        ? `${fmt(lifetimeDays)} registrerade arbetsdagar och ${fmt(lifetimeSales)} totala sälj i historiken.`
        : 'Redo att bygga historik — börja registrera arbetsdagar för att forma Seller DNA.',
    );
  }
  if (improvementAreas.length === 0) {
    improvementAreas.push('Fortsätt hålla jämn aktivitetsnivå på både starkare och lugnare veckodagar.');
  }

  return {
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    smartGoal,
    lifetimeSales,
    lifetimeTb,
    lifetimeDays,
    lifetimeAvgTbPerSale,
    lifetimeSalesPerHour,
    hoursLedgerLifetime,
    goalMonthsCount: allMonthsStats.length,
    hitGoalMonthsCount: allMonthsStats.filter((m) => m.hit).length,
    bestDay: bestDayRow ? { date: bestDayRow.entry_date, sales: Number(bestDayRow.sales), tb: Number(bestDayRow.tb_sek) } : null,
    bestWeek: bestWeekRow ? { key: bestWeekRow.key, sales: bestWeekRow.sales, tb: bestWeekRow.tb } : null,
    bestMonth: bestMonthRow ? { monthKey: bestMonthRow.mk, sales: bestMonthRow.sales, tb: bestMonthRow.tb } : null,
    momSalesPct: mom?.salesPct ?? null,
    momTbPct: mom?.tbPct ?? null,
    momSamePeriod: mom?.samePeriod ?? false,
    monthlyHistory,
    strongestWeekday: bestWd ? `${bestWd.label} (${f1(bestWd.avgSales)}/dag)` : null,
    peakHourWindow: hourly.hasHourlyData && hourly.peakSlot ? `${hourly.peakSlot.weekdayLabel} ${hourly.peakSlot.hourLabel}` : null,
    strengths: strengths.slice(0, 4),
    improvementAreas: improvementAreas.slice(0, 4),
  };
}

/* ------------------------------------------------------------------ *
 * 6. COMMAND CENTER FEED (Noise-Free Intelligent Signal Events)
 * ------------------------------------------------------------------ */

export type CommandEventCategory = 'milestone' | 'record' | 'pace' | 'shift' | 'forecast';

export type CommandCenterEvent = {
  id: string;
  category: CommandEventCategory;
  categoryLabel: string;
  tone: 'mint' | 'aqua' | 'gold' | 'red';
  scope: 'team' | string; // 'team' or seller username
  actorName: string;
  title: string;
  detail: string;
  metricBadge: string;
  dateIso: string;
};

export function buildCommandCenterFeed(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): CommandCenterEvent[] {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const events: CommandCenterEvent[] = [];

  const baselineByUser: Record<string, Goals> = {};
  for (const m of params.sellers) baselineByUser[m.username] = m.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  const allEntries = params.sellers.flatMap((s) => s.entries as Entry[]);
  const teamMonthEntries = allEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const teamSmart = buildSmartGoalEngine({
    scope: 'team',
    username: 'team',
    displayName: 'Hela teamet',
    monthKey: params.monthKey,
    entries: allEntries,
    targetSales: resolved.team.sales_target,
    targetTb: resolved.team.tb_target,
    explicitPlannedHours: resolved.team.planned_hours,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  // Team milestones & forecast
  if (teamSmart.salesPct >= 100) {
    events.push({
      id: `team-goal-hit-${params.monthKey}`,
      category: 'milestone',
      categoryLabel: 'Måluppfyllelse',
      tone: 'mint',
      scope: 'team',
      actorName: 'Hela teamet',
      title: `Teammålet för ${monthLabel(params.monthKey, 'short')} är uppnått`,
      detail: `${fmt(teamSmart.currentSales)} av ${fmt(teamSmart.targetSales)} sälj och ${fmtMoney(teamSmart.currentTb)} TB registrerat.`,
      metricBadge: `${teamSmart.salesPct}%`,
      dateIso: today,
    });
  } else if (teamSmart.forecastSalesByDays != null && teamSmart.targetSales > 0) {
    const forecastPct = Math.round((teamSmart.forecastSalesByDays / teamSmart.targetSales) * 100);
    events.push({
      id: `team-forecast-${params.monthKey}`,
      category: 'forecast',
      categoryLabel: 'Prognosuppdatering',
      tone: forecastPct >= 100 ? 'aqua' : 'gold',
      scope: 'team',
      actorName: 'Hela teamet',
      title:
        forecastPct >= 100
          ? `Teamprognosen pekar på ~${fmt(teamSmart.forecastSalesByDays)} sälj (${forecastPct}% av mål)`
          : `Teamprognosen ligger ${100 - forecastPct}% under månadsmålet`,
      detail: `Baserat på ${teamSmart.elapsedWorkdays} gångna arbetsdagar · Behöver ${teamSmart.requiredSalesPerDay != null ? f1(teamSmart.requiredSalesPerDay) : '—'} sälj/arbetsdag.`,
      metricBadge: `${forecastPct}% prognos`,
      dateIso: today,
    });
  }

  if (teamSmart.capacityAdjustedPct != null && teamSmart.workedHours >= 5) {
    if (teamSmart.capacityAdjustedPct >= 108 || teamSmart.capacityAdjustedPct < 88) {
      events.push({
        id: `team-pace-${params.monthKey}`,
        category: 'pace',
        categoryLabel: 'Teamtakt',
        tone: teamSmart.capacityAdjustedPct >= 108 ? 'aqua' : 'gold',
        scope: 'team',
        actorName: 'Hela teamet',
        title:
          teamSmart.capacityAdjustedPct >= 108
            ? `Teamet håller ${teamSmart.capacityAdjustedPct}% av timjusterad måltakt`
            : `Timjusterad teamtakt ligger på ${teamSmart.capacityAdjustedPct}%`,
        detail: `${f1(teamSmart.workedHours)} arbetade timmar av ${f1(teamSmart.plannedHours || 0)}h planerat.`,
        metricBadge: `${teamSmart.currentSalesPerHour != null ? f1(teamSmart.currentSalesPerHour) : '—'} sälj/h`,
        dateIso: today,
      });
    }
  }

  // Team records in current month
  const nameByUser: Record<string, string> = {};
  for (const s of params.sellers) nameByUser[s.username] = s.display_name;
  const records = computeTeamRecords(allEntries, nameByUser);
  if (records.bestDay && records.bestDay.entry_date >= start && records.bestDay.entry_date <= end) {
    events.push({
      id: `team-record-day-${records.bestDay.entry_date}`,
      category: 'record',
      categoryLabel: 'Nytt teamrekord',
      tone: 'mint',
      scope: 'team',
      actorName: records.bestDay.display_name,
      title: `Nytt dagsrekord i teamet: ${fmt(records.bestDay.sales)} sälj`,
      detail: `Satt ${dateLabel(records.bestDay.entry_date)} med ${fmtMoney(records.bestDay.tb_sek)} TB.`,
      metricBadge: `${fmt(records.bestDay.sales)} st`,
      dateIso: records.bestDay.entry_date,
    });
  }

  // Per-seller high-signal events only (zero trivial noise)
  for (const seller of params.sellers) {
    const entries = seller.entries as Entry[];
    const monthEntries = entries.filter((e) => e.entry_date >= start && e.entry_date <= end);
    const target = resolved.personal[seller.username];
    const smart = buildSmartGoalEngine({
      scope: 'personal',
      username: seller.username,
      displayName: seller.display_name,
      monthKey: params.monthKey,
      entries,
      targetSales: target?.sales_target ?? seller.goals.monthly_sales,
      targetTb: target?.tb_target ?? seller.goals.monthly_tb,
      explicitPlannedHours: target?.planned_hours ?? seller.goals.planned_hours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });

    if (smart.salesPct >= 100) {
      events.push({
        id: `goal-hit-${seller.username}-${params.monthKey}`,
        category: 'milestone',
        categoryLabel: 'Personligt mål',
        tone: 'mint',
        scope: seller.username,
        actorName: seller.display_name,
        title: `${seller.display_name} klarade månadsmålet (${smart.salesPct}%)`,
        detail: `${fmt(smart.currentSales)} sälj och ${fmtMoney(smart.currentTb)} TB i ${monthLabel(params.monthKey, 'short')}.`,
        metricBadge: `${fmt(smart.currentSales)}/${fmt(smart.targetSales)}`,
        dateIso: monthEntries[monthEntries.length - 1]?.entry_date || today,
      });
    }

    // Personal best day achieved inside selected month
    const bestAllTime = entries.reduce<Entry | null>(
      (b, e) => (!b || Number(e.sales) > Number(b.sales) ? e : b),
      null,
    );
    if (bestAllTime && bestAllTime.entry_date >= start && bestAllTime.entry_date <= end && Number(bestAllTime.sales) > 0) {
      events.push({
        id: `record-${seller.username}-${bestAllTime.entry_date}`,
        category: 'record',
        categoryLabel: 'Personbästa',
        tone: 'aqua',
        scope: seller.username,
        actorName: seller.display_name,
        title: `${seller.display_name} slog personbästa på en dag`,
        detail: `${fmt(bestAllTime.sales)} avtal och ${fmtMoney(bestAllTime.tb_sek)} TB (${dateLabel(bestAllTime.entry_date)}).`,
        metricBadge: `${fmt(bestAllTime.sales)} st`,
        dateIso: bestAllTime.entry_date,
      });
    }

    // Significant 7d pace shift >= +/-18%
    const tr7 = trend(entries, 7, today);
    if (tr7.pct != null && Math.abs(tr7.pct) >= 18) {
      const up = tr7.pct > 0;
      events.push({
        id: `shift-${seller.username}-${today}`,
        category: 'shift',
        categoryLabel: 'Taktskifte',
        tone: up ? 'aqua' : 'gold',
        scope: seller.username,
        actorName: seller.display_name,
        title: `${seller.display_name}: ${up ? '+' : ''}${tr7.pct}% skifte senaste 7 dagarna`,
        detail: `${fmt(tr7.current)} sälj senaste 7d mot ${fmt(tr7.previous)} sälj föregående vecka.`,
        metricBadge: `${up ? '+' : ''}${tr7.pct}%`,
        dateIso: today,
      });
    }

    // Meaningful forecast shift
    if (smart.salesPct < 100 && smart.forecastSalesByDays != null && smart.targetSales > 0) {
      const fPct = Math.round((smart.forecastSalesByDays / smart.targetSales) * 100);
      if (fPct >= 105 || fPct < 88) {
        events.push({
          id: `forecast-${seller.username}-${params.monthKey}`,
          category: 'forecast',
          categoryLabel: 'Prognos',
          tone: fPct >= 105 ? 'aqua' : 'gold',
          scope: seller.username,
          actorName: seller.display_name,
          title:
            fPct >= 105
              ? `${seller.display_name}s prognos ligger ${fPct - 100}% över mål`
              : `${seller.display_name} behöver öka takten mot prognos`,
          detail: `Prognos ~${fmt(smart.forecastSalesByDays)} sälj (mål ${fmt(smart.targetSales)}).`,
          metricBadge: `${fPct}%`,
          dateIso: today,
        });
      }
    }
  }

  // Deduplicate / order by date desc then tone priority
  const priorityOrder: Record<CommandEventCategory, number> = {
    milestone: 0,
    record: 1,
    shift: 2,
    forecast: 3,
    pace: 4,
  };
  return events.sort((a, b) => {
    const d = b.dateIso.localeCompare(a.dateIso);
    if (d !== 0) return d;
    return priorityOrder[a.category] - priorityOrder[b.category];
  });
}

/* ------------------------------------------------------------------ *
 * 7. MANAGER LENS (Executive View for Andreen & Fredland)
 * ------------------------------------------------------------------ */

export type ManagerLensSellerRow = {
  username: string;
  displayName: string;
  smartGoal: SmartGoalSnapshot;
  momDeltaPct: number | null;
  lastLoggedDate: string | null;
  focusFlag: 'support' | 'opportunity' | 'on_track' | 'achieved';
  focusFlagLabel: string;
  actionHint: string;
};

export function buildManagerLensRows(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): ManagerLensSellerRow[] {
  const today = params.today || todayISO();
  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  return params.sellers
    .map((seller) => {
      const entries = seller.entries as Entry[];
      const target = resolved.personal[seller.username];
      const smartGoal = buildSmartGoalEngine({
        scope: 'personal',
        username: seller.username,
        displayName: seller.display_name,
        monthKey: params.monthKey,
        entries,
        targetSales: target?.sales_target ?? seller.goals.monthly_sales,
        targetTb: target?.tb_target ?? seller.goals.monthly_tb,
        explicitPlannedHours: target?.planned_hours ?? seller.goals.planned_hours,
        heroBaseStatus: params.heroBaseStatus,
        today,
      });

      const mom = compareMonths(entries, params.monthKey, today);
      const lastLoggedDate =
        entries.length > 0 ? [...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date))[0].entry_date : null;

      let focusFlag: ManagerLensSellerRow['focusFlag'] = 'on_track';
      let focusFlagLabel = 'I fas';
      let actionHint = 'Håller planerad månadstakt.';

      if (smartGoal.status === 'achieved') {
        focusFlag = 'achieved';
        focusFlagLabel = 'Mål nått';
        actionHint = 'Fokusera på snitt-TB och nytt månadsrekord.';
      } else if (smartGoal.status === 'behind') {
        focusFlag = 'support';
        focusFlagLabel = 'Behöver stöd';
        actionHint =
          smartGoal.requiredSalesPerHour != null
            ? `Kräver ${f1(smartGoal.requiredSalesPerHour)} sälj/h (${fmt(smartGoal.remainingSales)} sälj kvar).`
            : smartGoal.requiredSalesPerDay != null
              ? `Kräver ${f1(smartGoal.requiredSalesPerDay)} sälj/dag för målgång.`
              : 'Kort 1:1 kring aktivitet och timmar.';
      } else if (smartGoal.status === 'ahead') {
        focusFlag = 'opportunity';
        focusFlagLabel = 'Stark medvind';
        actionHint = 'Före takt — möjlighet att sträcka ut TB-resultatet.';
      }

      return {
        username: seller.username,
        displayName: seller.display_name,
        smartGoal,
        momDeltaPct: mom?.salesPct ?? null,
        lastLoggedDate,
        focusFlag,
        focusFlagLabel,
        actionHint,
      };
    })
    .sort((a, b) => b.smartGoal.salesPct - a.smartGoal.salesPct || b.smartGoal.currentSales - a.smartGoal.currentSales);
}

/* ------------------------------------------------------------------ *
 * 8. COMPACT AGGREGATED AI DEEP-DIVE PAYLOAD (Zero Raw DB Dump)
 * ------------------------------------------------------------------ */

export function buildSafeIntelligenceSummaryPrompt(params: {
  radar: SalesRadarResult;
  insights: AiSalesInsight[];
}): string {
  const { radar, insights } = params;
  const g = radar.smartGoal;
  return [
    `Analysera följande aggregerade KPI-ögonblicksbild för ${radar.displayName} (${radar.monthKey}) på strikt faktabasis — hitta INTE på några siffror:`,
    `- Resultat: ${g.currentSales}/${g.targetSales} sälj (${g.salesPct}%), TB ${Math.round(g.currentTb)}/${Math.round(g.targetTb)} kr (${g.tbPct}%)`,
    `- Tid & kapacitet: ${g.workedHours}h arbetat${g.plannedHours != null ? ` av ${g.plannedHours}h planerat` : ' (planerade timmar saknas)'}, sälj/h: ${g.currentSalesPerHour ?? 'saknas'}`,
    `- Kalender: ${g.elapsedWorkdays}/${g.totalWorkdays} arbetsdagar gångna, återstår ${g.remainingSales} sälj`,
    `- Radaraxlar: ${radar.axes.map((a) => `${a.shortLabel}=${a.available ? `${a.score}/100 (${a.rawDisplay})` : 'saknas'}`).join(', ')}`,
    `- Identifierade signaler:\n${insights.map((i, idx) => `${idx + 1}. [${i.dataKind}] ${i.title}: ${i.detected}`).join('\n')}`,
    'Ge exakt 3 konkreta taktiska nästa steg för resten av veckan baserat ENBART på siffrorna ovan.',
  ].join('\n');
}

export type { PublicEntry };
