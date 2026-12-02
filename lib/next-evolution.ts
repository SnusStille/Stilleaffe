import { buildHourlyPerformanceMatrix, computeMonthlyForecast } from './analytics';
import { avgTbPerUnit, serviceTotals } from './services';
import {
  addDays,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOf,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from './calc';
import { buildSmartGoalEngine, computeHoursIntegrityLedger } from './evolution-engine';
import { buildWeekdayDna } from './heatmap';
import { resolveMonthGoals } from './monthly-goals';
import type { Entry, Goals, HeroBaseVerificationStatus, MonthlyGoalRow, TeamMember } from './types';

/* ------------------------------------------------------------------ *
 * 1. TEAM DIGITAL TWIN (Non-destructive full-team simulation)
 * ------------------------------------------------------------------ */

export type SellerTwinOverride = {
  username: string;
  /** Additional future work hours per remaining workday OR delta total hours */
  extraHoursTotal: number;
  /** Pace multiplier in %, e.g. 0 = baseline, +15 = +15% sales/hour */
  paceDeltaPct: number;
  /** TB lift per deal in SEK, e.g. +25 kr/deal */
  tbLiftPerDeal: number;
  /** Simulated individual goal overrides */
  goalSales: number;
  goalTb: number;
};

export type SellerTwinResult = {
  username: string;
  displayName: string;
  actualSales: number;
  actualTb: number;
  workedHours: number;
  baselineSalesPerHour: number;
  baselineAvgTbPerSale: number;
  simulatedFutureHours: number;
  simulatedDealsPerHour: number;
  simulatedAvgTbPerSale: number;
  projectedAdditionalSales: number;
  projectedAdditionalTb: number;
  simulatedFinalSales: number;
  simulatedFinalTb: number;
  goalSales: number;
  goalTb: number;
  goalPct: number;
  tbGoalPct: number;
};

export type TeamDigitalTwinOutput = {
  isSimulation: true;
  monthKey: string;
  remainingWorkdays: number;
  teamGoalSales: number;
  teamGoalTb: number;
  actualTeamSales: number;
  actualTeamTb: number;
  baselineForecastSales: number;
  baselineForecastTb: number;
  simulatedFinalSales: number;
  simulatedFinalTb: number;
  salesVsBaseline: number;
  tbVsBaseline: number;
  teamSalesPct: number;
  teamTbPct: number;
  sellers: SellerTwinResult[];
};

export function createDefaultTwinOverrides(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
}): Record<string, SellerTwinOverride> {
  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  const out: Record<string, SellerTwinOverride> = {};
  for (const s of params.sellers) {
    const p = resolved.personal[s.username];
    out[s.username] = {
      username: s.username,
      extraHoursTotal: 0,
      paceDeltaPct: 0,
      tbLiftPerDeal: 0,
      goalSales: p?.sales_target ?? s.goals.monthly_sales,
      goalTb: p?.tb_target ?? s.goals.monthly_tb,
    };
  }
  return out;
}

export function simulateTeamDigitalTwin(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  remainingWorkdays: number;
  globalHoursPerDay: number;
  globalPaceDeltaPct: number;
  globalTbLiftPerDeal: number;
  teamGoalSalesOverride?: number | null;
  teamGoalTbOverride?: number | null;
  sellerOverrides: Record<string, SellerTwinOverride>;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): TeamDigitalTwinOutput {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const remDays = Math.max(0, Math.round(params.remainingWorkdays));

  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  const sellerResults: SellerTwinResult[] = [];
  let actualTeamSales = 0;
  let actualTeamTb = 0;
  let baselineForecastSales = 0;
  let baselineForecastTb = 0;
  let simulatedFinalSales = 0;
  let simulatedFinalTb = 0;

  for (const seller of params.sellers) {
    const ov = params.sellerOverrides[seller.username];
    const p = resolved.personal[seller.username];
    const goalSales = Math.max(1, Math.round(ov?.goalSales ?? p?.sales_target ?? seller.goals.monthly_sales));
    const goalTb = Math.max(100, Math.round(ov?.goalTb ?? p?.tb_target ?? seller.goals.monthly_tb));

    const smart = buildSmartGoalEngine({
      scope: 'personal',
      username: seller.username,
      displayName: seller.display_name,
      monthKey: params.monthKey,
      entries: seller.entries as Entry[],
      targetSales: goalSales,
      targetTb: goalTb,
      explicitPlannedHours: p?.planned_hours ?? seller.goals.planned_hours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });

    const monthRows = (seller.entries as Entry[]).filter((e) => e.entry_date >= start && e.entry_date <= end);
    const fallbackDealsPerHour =
      smart.currentSalesPerHour != null && smart.currentSalesPerHour > 0
        ? smart.currentSalesPerHour
        : smart.currentSalesPerDay != null && smart.currentSalesPerDay > 0
          ? smart.currentSalesPerDay / 7.5
          : goalSales / Math.max(1, workdaysInMonth(params.monthKey)) / 7.5;

    const baselineDealsPerHour = Math.round(Math.max(0.1, fallbackDealsPerHour) * 100) / 100;
    const baselineAvgTb =
      smart.avgTbPerSale != null && smart.avgTbPerSale > 0
        ? smart.avgTbPerSale
        : goalSales > 0
          ? Math.round(goalTb / goalSales)
          : 400;

    // Baseline trajectory using existing hours-per-day pace
    const avgLoggedHoursPerDay =
      monthRows.length > 0 && smart.workedHours > 0
        ? Math.min(10, Math.max(3, smart.workedHours / monthRows.length))
        : 7.5;

    const baseRemainingHours =
      smart.remainingPlannedHours != null
        ? smart.remainingPlannedHours
        : Math.round(remDays * avgLoggedHoursPerDay * 10) / 10;

    const baseAddSales = Math.round(baseRemainingHours * baselineDealsPerHour);
    const baseFinalS = smart.currentSales + baseAddSales;
    const baseFinalT = Math.round(smart.currentTb + baseAddSales * baselineAvgTb);

    // Simulated trajectory (adds global + per-seller tweaks)
    const simHours = Math.max(
      0,
      Math.round((remDays * Math.max(0, params.globalHoursPerDay) + (ov?.extraHoursTotal ?? 0)) * 10) / 10,
    );
    const totalPacePct = (params.globalPaceDeltaPct || 0) + (ov?.paceDeltaPct || 0);
    const simDealsPerHour = Math.max(0.05, Math.round(baselineDealsPerHour * (1 + totalPacePct / 100) * 100) / 100);
    const simAvgTb = Math.max(50, Math.round(baselineAvgTb + (params.globalTbLiftPerDeal || 0) + (ov?.tbLiftPerDeal || 0)));

    const projAddSales = Math.round(simHours * simDealsPerHour);
    const projAddTb = Math.round(projAddSales * simAvgTb);
    const simFinalSales = smart.currentSales + projAddSales;
    const simFinalTb = Math.round(smart.currentTb + projAddTb);

    actualTeamSales += smart.currentSales;
    actualTeamTb += smart.currentTb;
    baselineForecastSales += baseFinalS;
    baselineForecastTb += baseFinalT;
    simulatedFinalSales += simFinalSales;
    simulatedFinalTb += simFinalTb;

    sellerResults.push({
      username: seller.username,
      displayName: seller.display_name,
      actualSales: smart.currentSales,
      actualTb: smart.currentTb,
      workedHours: smart.workedHours,
      baselineSalesPerHour: baselineDealsPerHour,
      baselineAvgTbPerSale: baselineAvgTb,
      simulatedFutureHours: simHours,
      simulatedDealsPerHour: simDealsPerHour,
      simulatedAvgTbPerSale: simAvgTb,
      projectedAdditionalSales: projAddSales,
      projectedAdditionalTb: projAddTb,
      simulatedFinalSales: simFinalSales,
      simulatedFinalTb: simFinalTb,
      goalSales,
      goalTb,
      goalPct: pct(simFinalSales, goalSales),
      tbGoalPct: pct(simFinalTb, goalTb),
    });
  }

  const sumIndividualSales = sellerResults.reduce((s, r) => s + r.goalSales, 0);
  const sumIndividualTb = sellerResults.reduce((s, r) => s + r.goalTb, 0);
  const baseIndividualSales = params.sellers.reduce(
    (s, seller) => s + (resolved.personal[seller.username]?.sales_target ?? seller.goals.monthly_sales),
    0,
  );
  const baseIndividualTb = params.sellers.reduce(
    (s, seller) => s + (resolved.personal[seller.username]?.tb_target ?? seller.goals.monthly_tb),
    0,
  );
  const teamGoalSales =
    params.teamGoalSalesOverride != null && params.teamGoalSalesOverride > 0
      ? Math.round(params.teamGoalSalesOverride)
      : Math.max(1, resolved.team.sales_target + (sumIndividualSales - baseIndividualSales));
  const teamGoalTb =
    params.teamGoalTbOverride != null && params.teamGoalTbOverride > 0
      ? Math.round(params.teamGoalTbOverride)
      : Math.max(100, resolved.team.tb_target + (sumIndividualTb - baseIndividualTb));

  return {
    isSimulation: true,
    monthKey: params.monthKey,
    remainingWorkdays: remDays,
    teamGoalSales,
    teamGoalTb,
    actualTeamSales,
    actualTeamTb,
    baselineForecastSales,
    baselineForecastTb,
    simulatedFinalSales,
    simulatedFinalTb,
    salesVsBaseline: simulatedFinalSales - baselineForecastSales,
    tbVsBaseline: Math.round(simulatedFinalTb - baselineForecastTb),
    teamSalesPct: pct(simulatedFinalSales, teamGoalSales),
    teamTbPct: pct(simulatedFinalTb, teamGoalTb),
    sellers: sellerResults,
  };
}

/* ------------------------------------------------------------------ *
 * 2. DAY REPLAY (Honest Hour-by-Hour Historical Timeline)
 * ------------------------------------------------------------------ */

export type DayReplayHourPoint = {
  hour: number;
  hourLabel: string;
  teamSales: number;
  teamCumSales: number;
  teamEstTb: number;
  teamCumTb: number;
  teamCalls: number;
  teamContacts: number;
  bySeller: Record<string, { sales: number; cumSales: number; estTb: number; calls: number; contacts: number }>;
};

export type DayReplaySellerSummary = {
  username: string;
  displayName: string;
  sales: number;
  tb: number;
  avgTbPerSale: number | null;
  calls: number;
  contacts: number;
  hours: number | null;
  hasHourlyTimestamps: boolean;
  peakHour: string | null;
  peakHourSales: number;
  slowestActiveHour: string | null;
  slowestHourSales: number;
};

export type DayReplayReport = {
  dateIso: string;
  dateLabel: string;
  availableDates: string[];
  hasAnyEntries: boolean;
  hasHourlyTimestamps: boolean;
  hourlyCoverageSellers: number;
  totalSales: number;
  totalTb: number;
  totalCalls: number;
  totalContacts: number;
  hoursTimeline: DayReplayHourPoint[];
  strongestPeriod: { hourLabel: string; sales: number; calls: number; estTb: number } | null;
  weakestActivePeriod: { hourLabel: string; sales: number; calls: number } | null;
  sellerSummaries: DayReplaySellerSummary[];
  honestyNote: string;
};

export function listReplayCandidateDates(sellers: TeamMember[]): string[] {
  const withHourly = new Set<string>();
  const allDates = new Set<string>();
  for (const s of sellers) {
    for (const e of s.entries) {
      allDates.add(e.entry_date);
      if (e.hourly_sales && Object.keys(e.hourly_sales).length > 0) {
        withHourly.add(e.entry_date);
      }
    }
  }
  return [...allDates].sort((a, b) => {
    // Sort strictly newest-first so latest workday is immediately accessible
    const d = b.localeCompare(a);
    if (d !== 0) return d;
    return (withHourly.has(b) ? 1 : 0) - (withHourly.has(a) ? 1 : 0);
  });
}

export function pickDefaultReplayDate(sellers: TeamMember[], fallbackToday?: string): string {
  const all = listReplayCandidateDates(sellers);
  for (const d of all) {
    const hasHourly = sellers.some((s) =>
      s.entries.some((e) => e.entry_date === d && e.hourly_sales && Object.keys(e.hourly_sales).length > 0),
    );
    if (hasHourly) return d;
  }
  return all[0] || fallbackToday || todayISO();
}

export function buildDayReplay(params: {
  sellers: TeamMember[];
  dateIso: string;
}): DayReplayReport {
  const { sellers, dateIso } = params;
  const availableDates = listReplayCandidateDates(sellers);

  const dayRows: { seller: TeamMember; entry: Entry }[] = [];
  for (const s of sellers) {
    const row = (s.entries as Entry[]).find((e) => e.entry_date === dateIso);
    if (row) dayRows.push({ seller: s, entry: row });
  }

  const totalSales = dayRows.reduce((s, x) => s + Number(x.entry.sales || 0), 0);
  const totalTb = dayRows.reduce((s, x) => s + Number(x.entry.tb_sek || 0), 0);
  const totalCalls = dayRows.reduce((s, x) => s + Number(x.entry.calls || 0), 0);
  const totalContacts = dayRows.reduce((s, x) => s + Number(x.entry.contacts || 0), 0);

  // Discover real recorded hour keys across sellers for this date ONLY
  const activeHourNums = new Set<number>();
  let hourlyCoverageSellers = 0;

  for (const { entry } of dayRows) {
    if (entry.hourly_sales && typeof entry.hourly_sales === 'object') {
      const keys = Object.keys(entry.hourly_sales).filter((k) => {
        const b = entry.hourly_sales?.[k];
        return b && (Number(b.sales || 0) > 0 || Number(b.calls || 0) > 0 || Number(b.contacts || 0) > 0);
      });
      if (keys.length > 0) {
        hourlyCoverageSellers += 1;
        for (const k of keys) {
          const hr = Number(k);
          if (Number.isInteger(hr) && hr >= 0 && hr <= 23) activeHourNums.add(hr);
        }
      }
    }
  }

  const hasHourlyTimestamps = hourlyCoverageSellers > 0 && activeHourNums.size > 0;
  const minHour = hasHourlyTimestamps ? Math.min(8, ...activeHourNums) : 8;
  const maxHour = hasHourlyTimestamps ? Math.max(17, ...activeHourNums) : 17;

  const hoursTimeline: DayReplayHourPoint[] = [];
  const cumBySeller: Record<string, number> = {};
  for (const s of sellers) cumBySeller[s.username] = 0;

  let teamCumSales = 0;
  let teamCumTb = 0;

  if (hasHourlyTimestamps) {
    for (let h = minHour; h <= maxHour; h++) {
      const key2 = String(h).padStart(2, '0');
      const key1 = String(h);
      let hourSales = 0;
      let hourTb = 0;
      let hourCalls = 0;
      let hourContacts = 0;
      const bySeller: DayReplayHourPoint['bySeller'] = {};

      for (const { seller, entry } of dayRows) {
        const map = entry.hourly_sales || {};
        const bucket = map[key2] || map[key1] || null;
        const sSales = Number(bucket?.sales || 0);
        const sCalls = Number(bucket?.calls || 0);
        const sContacts = Number(bucket?.contacts || 0);
        const sellerAvgTb = Number(entry.sales || 0) > 0 ? Number(entry.tb_sek || 0) / Number(entry.sales) : 0;
        const sEstTb = Math.round(sSales * sellerAvgTb);

        cumBySeller[seller.username] = (cumBySeller[seller.username] || 0) + sSales;
        hourSales += sSales;
        hourTb += sEstTb;
        hourCalls += sCalls;
        hourContacts += sContacts;

        bySeller[seller.username] = {
          sales: sSales,
          cumSales: cumBySeller[seller.username],
          estTb: sEstTb,
          calls: sCalls,
          contacts: sContacts,
        };
      }

      teamCumSales += hourSales;
      teamCumTb += hourTb;
      hoursTimeline.push({
        hour: h,
        hourLabel: `${key2}:00`,
        teamSales: hourSales,
        teamCumSales,
        teamEstTb: hourTb,
        teamCumTb,
        teamCalls: hourCalls,
        teamContacts: hourContacts,
        bySeller,
      });
    }
  }

  const activePoints = hoursTimeline.filter((p) => p.teamCalls > 0 || p.teamSales > 0 || p.teamContacts > 0);
  const strongestPoint =
    activePoints.length > 0
      ? [...activePoints].sort((a, b) => b.teamSales - a.teamSales || b.teamCalls - a.teamCalls)[0]
      : null;
  const weakestPoint =
    activePoints.length > 1
      ? [...activePoints].sort((a, b) => a.teamSales - b.teamSales || b.teamCalls - a.teamCalls)[0]
      : null;

  const sellerSummaries: DayReplaySellerSummary[] = dayRows.map(({ seller, entry }) => {
    const map = entry.hourly_sales || {};
    const buckets = Object.entries(map)
      .map(([k, v]) => ({
        hour: Number(k),
        label: `${String(Number(k)).padStart(2, '0')}:00`,
        sales: Number(v?.sales || 0),
        calls: Number(v?.calls || 0),
      }))
      .filter((b) => Number.isInteger(b.hour) && (b.sales > 0 || b.calls > 0));

    const peak = buckets.length > 0 ? [...buckets].sort((a, b) => b.sales - a.sales || b.calls - a.calls)[0] : null;
    const weak = buckets.length > 1 ? [...buckets].sort((a, b) => a.sales - b.sales || b.calls - a.calls)[0] : null;
    const sales = Number(entry.sales || 0);
    const tb = Number(entry.tb_sek || 0);
    const readyH = entry.logged_in_minutes ? Math.round((Number(entry.logged_in_minutes) / 60) * 10) / 10 : null;
    const hours = entry.hours != null && Number(entry.hours) > 0 ? Number(entry.hours) : readyH;

    return {
      username: seller.username,
      displayName: seller.display_name,
      sales,
      tb,
      avgTbPerSale: sales > 0 ? Math.round(tb / sales) : null,
      calls: Number(entry.calls || 0),
      contacts: Number(entry.contacts || 0),
      hours,
      hasHourlyTimestamps: buckets.length > 0,
      peakHour: peak ? peak.label : null,
      peakHourSales: peak ? peak.sales : 0,
      slowestActiveHour: weak ? weak.label : null,
      slowestHourSales: weak ? weak.sales : 0,
    };
  });

  const honestyNote = !dayRows.length
    ? `Inga registreringar finns sparade för ${dateLabel(dateIso)}.`
    : hasHourlyTimestamps
      ? `Timlinjen bygger på ${hourlyCoverageSellers} säljares verifierade HeroBase03-tidsstämplar. Ackumulerat tim-TB är beräknat från dagens verifierade snitt-TB/avtal.`
      : 'Dagsregistrering finns, men timstämplad HeroBase03-data saknas för detta datum. Vi ritar ingen påhittad timkurva — endast verifierade dagssummor visas.';

  return {
    dateIso,
    dateLabel: dateLabel(dateIso),
    availableDates,
    hasAnyEntries: dayRows.length > 0,
    hasHourlyTimestamps,
    hourlyCoverageSellers,
    totalSales,
    totalTb,
    totalCalls,
    totalContacts,
    hoursTimeline,
    strongestPeriod: strongestPoint
      ? {
          hourLabel: strongestPoint.hourLabel,
          sales: strongestPoint.teamSales,
          calls: strongestPoint.teamCalls,
          estTb: strongestPoint.teamEstTb,
        }
      : null,
    weakestActivePeriod: weakestPoint
      ? {
          hourLabel: weakestPoint.hourLabel,
          sales: weakestPoint.teamSales,
          calls: weakestPoint.teamCalls,
        }
      : null,
    sellerSummaries,
    honestyNote,
  };
}

/* ------------------------------------------------------------------ *
 * 3. ANOMALY DETECTOR (Distinguishes Statistical Variance vs Real Issues)
 * ------------------------------------------------------------------ */

export type AnomalySeverityClass = 'actual_issue' | 'positive_surge' | 'statistical_variance';

export type SalesAnomaly = {
  id: string;
  scope: 'team' | string;
  actorName: string;
  classification: AnomalySeverityClass;
  classificationLabel: string;
  metric: string;
  title: string;
  whyDetected: string;
  baselineDisplay: string;
  observedDisplay: string;
  deltaPct: number | null;
  zScore: number | null;
  sampleNote: string;
  actionTip: string;
  dateIso: string;
};

function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((s, n) => s + n, 0) / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const v = arr.reduce((s, n) => s + (n - m) ** 2, 0) / arr.length;
  return Math.sqrt(v);
}

export function detectSalesAnomalies(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): SalesAnomaly[] {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const anomalies: SalesAnomaly[] = [];

  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  // Team aggregate by day
  const allEntries = params.sellers.flatMap((s) => s.entries as Entry[]);
  const teamByDay = new Map<string, { sales: number; tb: number }>();
  for (const e of allEntries) {
    const prev = teamByDay.get(e.entry_date) || { sales: 0, tb: 0 };
    prev.sales += Number(e.sales || 0);
    prev.tb += Number(e.tb_sek || 0);
    teamByDay.set(e.entry_date, prev);
  }
  const sortedTeamDays = [...teamByDay.entries()]
    .filter(([d]) => d <= today)
    .sort((a, b) => a[0].localeCompare(b[0]));

  if (sortedTeamDays.length >= 6) {
    const recent3 = sortedTeamDays.slice(-3);
    const prior = sortedTeamDays.slice(-17, -3);
    if (prior.length >= 3) {
      const priorSalesAvg = mean(prior.map(([, v]) => v.sales));
      const priorStd = stdDev(prior.map(([, v]) => v.sales));
      const recentAvg = mean(recent3.map(([, v]) => v.sales));
      const diffPct = priorSalesAvg > 0 ? Math.round(((recentAvg - priorSalesAvg) / priorSalesAvg) * 100) : null;
      const z = priorStd > 0.2 ? Math.round(((recentAvg - priorSalesAvg) / priorStd) * 10) / 10 : null;

      if (diffPct != null && Math.abs(diffPct) >= 18) {
        const smartTeam = buildSmartGoalEngine({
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
        const isDrop = diffPct < 0;
        const hitsGoalRisk = isDrop && (smartTeam.status === 'behind' || diffPct <= -25);
        anomalies.push({
          id: `team-pace-anom-${today}`,
          scope: 'team',
          actorName: 'Hela teamet',
          classification: !isDrop ? 'positive_surge' : hitsGoalRisk ? 'actual_issue' : 'statistical_variance',
          classificationLabel: !isDrop
            ? 'Stark positiv avvikelse'
            : hitsGoalRisk
              ? 'Faktiskt problem · Risk mot mål'
              : 'Statistisk avvikelse',
          metric: 'Teamets säljtempo',
          title: isDrop
            ? `Teamets försäljningstakt föll ${Math.abs(diffPct)}% senaste 3 dagarna`
            : `Teamets säljtempo steg +${diffPct}% senaste 3 dagarna`,
          whyDetected: `Senaste 3 loggade dagarna snittade ${f1(recentAvg)} sälj/dag jämfört med ${f1(priorSalesAvg)} sälj/dag under föregående ${prior.length} dagar${z != null ? ` (z = ${z})` : ''}.`,
          baselineDisplay: `${f1(priorSalesAvg)} sälj/dag`,
          observedDisplay: `${f1(recentAvg)} sälj/dag`,
          deltaPct: diffPct,
          zScore: z,
          sampleNote: `${prior.length} referensdagar vs ${recent3.length} senaste dagar`,
          actionTip: isDrop
            ? hitsGoalRisk
              ? 'Kräver direkt avstämning kring samtalsvolym och öppningar för att inte halka efter månadsmålet.'
              : 'Kort 3-dagarsfönster — följ upp imorgon innan det ses som strukturell trend.'
            : 'Analysera i Day Replay vilka timmar och öppningar som drev uppgången.',
          dateIso: recent3[recent3.length - 1][0],
        });
      }
    }
  }

  // Per-seller anomalies: TB drop, performance surge, strong hourly peak
  for (const seller of params.sellers) {
    const entries = [...(seller.entries as Entry[])]
      .filter((e) => e.entry_date <= today)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));

    if (entries.length >= 5) {
      // 1. Average TB per deal check (last 3 deals-days vs prior baseline)
      const withDeals = entries.filter((e) => Number(e.sales || 0) > 0);
      if (withDeals.length >= 5) {
        const recent = withDeals.slice(-3);
        const prior = withDeals.slice(-15, -3);
        if (prior.length >= 2) {
          const priorTotalSales = prior.reduce((s, e) => s + Number(e.sales), 0);
          const priorTotalTb = prior.reduce((s, e) => s + Number(e.tb_sek), 0);
          const recentTotalSales = recent.reduce((s, e) => s + Number(e.sales), 0);
          const recentTotalTb = recent.reduce((s, e) => s + Number(e.tb_sek), 0);

          const baseAvgTb = priorTotalSales > 0 ? priorTotalTb / priorTotalSales : 0;
          const recAvgTb = recentTotalSales > 0 ? recentTotalTb / recentTotalSales : 0;
          const tbPerDayArr = prior.map((e) => Number(e.tb_sek) / Math.max(1, Number(e.sales)));
          const sd = stdDev(tbPerDayArr);
          const z = sd > 10 ? Math.round(((recAvgTb - baseAvgTb) / sd) * 10) / 10 : null;
          const tbDiffPct = baseAvgTb > 0 ? Math.round(((recAvgTb - baseAvgTb) / baseAvgTb) * 100) : null;

          if (tbDiffPct != null && tbDiffPct <= -14) {
            const sustained = recentTotalSales >= 6 && tbDiffPct <= -18;
            anomalies.push({
              id: `tb-drop-${seller.username}-${today}`,
              scope: seller.username,
              actorName: seller.display_name,
              classification: sustained ? 'actual_issue' : 'statistical_variance',
              classificationLabel: sustained ? 'Faktiskt problem · TB-erosion' : 'Statistisk avvikelse',
              metric: 'Snitt-TB per avtal',
              title: `${seller.display_name}s snitt-TB sjönk ${Math.abs(tbDiffPct)}% senaste 3 dagarna`,
              whyDetected: `Snitt-TB föll från ${fmtMoney(Math.round(baseAvgTb))} till ${fmtMoney(Math.round(recAvgTb))} över ${fmt(recentTotalSales)} affärer${z != null ? ` (z = ${z})` : ''}.`,
              baselineDisplay: `${fmtMoney(Math.round(baseAvgTb))}/avtal`,
              observedDisplay: `${fmtMoney(Math.round(recAvgTb))}/avtal`,
              deltaPct: tbDiffPct,
              zScore: z,
              sampleNote: `${fmt(priorTotalSales)} baslinjeaffärer vs ${fmt(recentTotalSales)} senaste affärer`,
              actionTip: sustained
                ? 'Granska produktmix (Brandkollen, Konsumentkollen, Bolagskollen) och prisnivå — lågt TB urholkar månadsmålet trots god volym.'
                : 'Få affärer i urvalet; övervaka nästa 2 dagar innan produktmixjustering.',
              dateIso: recent[recent.length - 1].entry_date,
            });
          } else if (tbDiffPct != null && tbDiffPct >= 18) {
            anomalies.push({
              id: `tb-surge-${seller.username}-${today}`,
              scope: seller.username,
              actorName: seller.display_name,
              classification: 'positive_surge',
              classificationLabel: 'Positiv prestationstopp',
              metric: 'Snitt-TB per avtal',
              title: `${seller.display_name} lyfte snitt-TB med +${tbDiffPct}%`,
              whyDetected: `Snitt-TB ökade från ${fmtMoney(Math.round(baseAvgTb))} till ${fmtMoney(Math.round(recAvgTb))} över ${fmt(recentTotalSales)} avtal.`,
              baselineDisplay: `${fmtMoney(Math.round(baseAvgTb))}/avtal`,
              observedDisplay: `${fmtMoney(Math.round(recAvgTb))}/avtal`,
              deltaPct: tbDiffPct,
              zScore: z,
              sampleNote: `${prior.length} baslinjedagar vs ${recent.length} senaste dagar`,
              actionTip: 'Lyft detta som gott exempel på teammötet — vilket mervärde/paket såldes här?',
              dateIso: recent[recent.length - 1].entry_date,
            });
          }
        }
      }

      // 2. Seller sales volume surge or slowdown (last 3 days vs prior 14 days)
      const recentS = entries.slice(-3);
      const priorS = entries.slice(-17, -3);
      if (priorS.length >= 3) {
        const baseSales = mean(priorS.map((e) => Number(e.sales || 0)));
        const recSales = mean(recentS.map((e) => Number(e.sales || 0)));
        const sd = stdDev(priorS.map((e) => Number(e.sales || 0)));
        const z = sd > 0.25 ? Math.round(((recSales - baseSales) / sd) * 10) / 10 : null;
        const sPct = baseSales > 0 ? Math.round(((recSales - baseSales) / baseSales) * 100) : null;

        if (sPct != null && sPct >= 22) {
          anomalies.push({
            id: `seller-surge-${seller.username}-${today}`,
            scope: seller.username,
            actorName: seller.display_name,
            classification: 'positive_surge',
            classificationLabel: 'Positiv prestationstopp',
            metric: 'Sälj per dag',
            title: `${seller.display_name} ökar prestationen (+${sPct}%)`,
            whyDetected: `Snittar ${f1(recSales)} sälj/dag senaste 3 dagarna mot eget snitt på ${f1(baseSales)} sälj/dag.`,
            baselineDisplay: `${f1(baseSales)} sälj/dag`,
            observedDisplay: `${f1(recSales)} sälj/dag`,
            deltaPct: sPct,
            zScore: z,
            sampleNote: `${priorS.length} historiska dagar vs 3 senaste dagar`,
            actionTip: 'Behåll nuvarande samtalsrytm och dela öppningarna i Gruppchatten.',
            dateIso: recentS[recentS.length - 1].entry_date,
          });
        } else if (sPct != null && sPct <= -28) {
          const isSmallSample = recentS.length < 3 || entries.filter((e) => e.entry_date >= start && e.entry_date <= end).length < 4;
          anomalies.push({
            id: `seller-dip-${seller.username}-${today}`,
            scope: seller.username,
            actorName: seller.display_name,
            classification: isSmallSample ? 'statistical_variance' : 'actual_issue',
            classificationLabel: isSmallSample ? 'Statistisk avvikelse' : 'Faktiskt problem · Volymtapp',
            metric: 'Sälj per dag',
            title: `${seller.display_name} tappar ${Math.abs(sPct)}% mot egen baslinje`,
            whyDetected: `Senaste ${recentS.length} dagarna gav ${f1(recSales)} sälj/dag jämfört med normala ${f1(baseSales)} sälj/dag.`,
            baselineDisplay: `${f1(baseSales)} sälj/dag`,
            observedDisplay: `${f1(recSales)} sälj/dag`,
            deltaPct: sPct,
            zScore: z,
            sampleNote: `${priorS.length} baslinjedagar vs ${recentS.length} senaste dagar`,
            actionTip: isSmallSample
              ? 'Litet urval just nu — kontrollera först om timmar/dagar saknas i loggen.'
              : 'Kör en snabb 10-minuters genomgång av kontaktfrekvens och invändningshantering.',
            dateIso: recentS[recentS.length - 1].entry_date,
          });
        }
      }
    }

    // 3. Unusually strong hourly window from HeroBase
    const hourly = buildHourlyPerformanceMatrix({ entries: seller.entries as Entry[] });
    if (hourly.hasHourlyData && hourly.peakSlot && hourly.peakSlot.sales >= 2) {
      const slot = hourly.peakSlot;
      anomalies.push({
        id: `hourly-surge-${seller.username}-${slot.weekdayLabel}-${slot.hourLabel}`,
        scope: seller.username,
        actorName: seller.display_name,
        classification: 'positive_surge',
        classificationLabel: 'Stark säljperiod',
        metric: 'Timfönster (HeroBase03)',
        title: `Ovanligt starkt säljpass: ${seller.display_name} (${slot.weekdayLabel} ${slot.hourLabel})`,
        whyDetected: `Verifierad timdata visar ${fmt(slot.sales)} avslut på ${fmt(slot.calls)} samtal i timmen kl ${slot.hourLabel} på ${slot.weekdayLabel.toLowerCase()}ar.`,
        baselineDisplay: 'Normalt timfönster',
        observedDisplay: `${fmt(slot.sales)} avslut (${fmt(slot.calls)} samtal)`,
        deltaPct: null,
        zScore: null,
        sampleNote: 'Verifierad HeroBase03-tidsstämpel',
        actionTip: `Skydda ${slot.weekdayLabel.toLowerCase()}ar kl ${slot.hourLabel} från möten och admin så fönstret används till max.`,
        dateIso: today,
      });
    }
  }

  const order: Record<AnomalySeverityClass, number> = {
    actual_issue: 0,
    positive_surge: 1,
    statistical_variance: 2,
  };
  return anomalies.sort((a, b) => order[a.classification] - order[b.classification]);
}

/* ------------------------------------------------------------------ *
 * 4. REVENUE IMPACT CALCULATOR (Small Habits Compounded)
 * ------------------------------------------------------------------ */

export type RevenueImpactInput = {
  baselineDailySales: number;
  baselineAvgTbPerSale: number;
  baselineDailyHours: number;
  baselineSalesPerHour: number;
  workdaysInMonth: number;
  extraDealsPerDay: number;
  extraTbPerDeal: number;
  extraHoursPerDay: number;
  paceLiftPct: number;
};

export type RevenueImpactOutput = {
  baselineWeeklySales: number;
  baselineWeeklyTb: number;
  improvedWeeklySales: number;
  improvedWeeklyTb: number;
  weeklyDeltaSales: number;
  weeklyDeltaTb: number;

  baselineMonthlySales: number;
  baselineMonthlyTb: number;
  improvedMonthlySales: number;
  improvedMonthlyTb: number;
  monthlyDeltaSales: number;
  monthlyDeltaTb: number;

  breakdown: {
    label: string;
    weeklySalesDelta: number;
    weeklyTbDelta: number;
    monthlySalesDelta: number;
    monthlyTbDelta: number;
  }[];
};

export function computeRevenueImpact(input: RevenueImpactInput): RevenueImpactOutput {
  const baseDailySales = Math.max(0.1, Number(input.baselineDailySales) || 7);
  const baseAvgTb = Math.max(50, Number(input.baselineAvgTbPerSale) || 400);
  const baseRate = Math.max(0.1, Number(input.baselineSalesPerHour) || baseDailySales / Math.max(1, input.baselineDailyHours || 7.5));
  const workdays = Math.max(1, Math.round(Number(input.workdaysInMonth) || 21));

  const extraDeals = Math.max(0, Number(input.extraDealsPerDay) || 0);
  const extraTb = Math.max(0, Number(input.extraTbPerDeal) || 0);
  const extraHours = Math.max(0, Number(input.extraHoursPerDay) || 0);
  const paceLift = Math.max(0, Number(input.paceLiftPct) || 0);

  const baselineWeeklySales = Math.round(baseDailySales * 5);
  const baselineWeeklyTb = Math.round(baselineWeeklySales * baseAvgTb);
  const baselineMonthlySales = Math.round(baseDailySales * workdays);
  const baselineMonthlyTb = Math.round(baselineMonthlySales * baseAvgTb);

  const dealsFromPaceDaily = baseDailySales * (paceLift / 100);
  const dealsFromHoursDaily = extraHours * baseRate * (1 + paceLift / 100);
  const improvedDailySales = baseDailySales + extraDeals + dealsFromPaceDaily + dealsFromHoursDaily;
  const improvedAvgTb = baseAvgTb + extraTb;

  const improvedWeeklySales = Math.round(improvedDailySales * 5);
  const improvedWeeklyTb = Math.round(improvedWeeklySales * improvedAvgTb);
  const improvedMonthlySales = Math.round(improvedDailySales * workdays);
  const improvedMonthlyTb = Math.round(improvedMonthlySales * improvedAvgTb);

  const weeklyDealsOnlyS = Math.round(extraDeals * 5);
  const monthlyDealsOnlyS = Math.round(extraDeals * workdays);

  const weeklyHoursOnlyS = Math.round(extraHours * baseRate * 5);
  const monthlyHoursOnlyS = Math.round(extraHours * baseRate * workdays);

  const weeklyPaceOnlyS = Math.round(dealsFromPaceDaily * 5);
  const monthlyPaceOnlyS = Math.round(dealsFromPaceDaily * workdays);

  return {
    baselineWeeklySales,
    baselineWeeklyTb,
    improvedWeeklySales,
    improvedWeeklyTb,
    weeklyDeltaSales: improvedWeeklySales - baselineWeeklySales,
    weeklyDeltaTb: improvedWeeklyTb - baselineWeeklyTb,
    baselineMonthlySales,
    baselineMonthlyTb,
    improvedMonthlySales,
    improvedMonthlyTb,
    monthlyDeltaSales: improvedMonthlySales - baselineMonthlySales,
    monthlyDeltaTb: improvedMonthlyTb - baselineMonthlyTb,
    breakdown: [
      {
        label: `+${extraDeals} avtal/dag`,
        weeklySalesDelta: weeklyDealsOnlyS,
        weeklyTbDelta: Math.round(weeklyDealsOnlyS * baseAvgTb),
        monthlySalesDelta: monthlyDealsOnlyS,
        monthlyTbDelta: Math.round(monthlyDealsOnlyS * baseAvgTb),
      },
      {
        label: `+${fmtMoney(extraTb)} snitt-TB`,
        weeklySalesDelta: 0,
        weeklyTbDelta: Math.round(baselineWeeklySales * extraTb),
        monthlySalesDelta: 0,
        monthlyTbDelta: Math.round(baselineMonthlySales * extraTb),
      },
      {
        label: `+${f1(extraHours)} tim/dag`,
        weeklySalesDelta: weeklyHoursOnlyS,
        weeklyTbDelta: Math.round(weeklyHoursOnlyS * baseAvgTb),
        monthlySalesDelta: monthlyHoursOnlyS,
        monthlyTbDelta: Math.round(monthlyHoursOnlyS * baseAvgTb),
      },
      {
        label: `+${paceLift}% försäljningstakt`,
        weeklySalesDelta: weeklyPaceOnlyS,
        weeklyTbDelta: Math.round(weeklyPaceOnlyS * baseAvgTb),
        monthlySalesDelta: monthlyPaceOnlyS,
        monthlyTbDelta: Math.round(monthlyPaceOnlyS * baseAvgTb),
      },
    ],
  };
}

/* ------------------------------------------------------------------ *
 * 5. OPERATIONS HUB & CRM INTELLIGENCE (12 Value-Adding Tools)
 * ------------------------------------------------------------------ */

export type OperationsIntelligencePack = {
  morningStandupText: string;
  eodRecapText: string;
  missingWorkdaysBySeller: { username: string; displayName: string; missingDates: string[] }[];
  productMixReport: {
    hasSplitData: boolean;
    brandSales: number;
    brandTb: number;
    brandAvgTb: number | null;
    konsSales: number;
    konsTb: number;
    konsAvgTb: number | null;
    bolagSales: number;
    bolagTb: number;
    bolagAvgTb: number | null;
    marginLeader: string | null;
    driftNote: string;
  };
  topFormBlueprint: {
    sampleDays: number;
    avgSales: number;
    avgTb: number;
    avgHours: number | null;
    avgCalls: number | null;
    avgContacts: number | null;
    avgCallMinutes: number | null;
  } | null;
  sensitivityMatrix: {
    dealsPerDay: number;
    cells: { avgTb: number; monthlyTb: number; hitsTbGoal: boolean }[];
  }[];
  optimalPowerHours: { slot: string; sales: number; calls: number; closeNote: string }[];
  consistencyScore: {
    score: number;
    label: string;
    activeWorkdayRatePct: number;
    volatilityNote: string;
  };
  executiveScorecard: {
    overallHealth: 'Grön' | 'Bevaka' | 'Åtgärd';
    quotaCliffDateNote: string;
    forecastRiskRatioPct: number | null;
  };
};

export function buildOperationsIntelligencePack(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  subjectUsername: string | 'team';
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): OperationsIntelligencePack {
  const today = params.today || todayISO();
  const { start, end } = monthBounds(params.monthKey);
  const curMonth = monthOf(today);
  const upToDate = params.monthKey === curMonth ? today : end;

  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  const subjectSeller = params.sellers.find((s) => s.username === params.subjectUsername) || null;
  const scopedEntries = (
    subjectSeller ? subjectSeller.entries : params.sellers.flatMap((s) => s.entries)
  ) as Entry[];
  const monthRows = scopedEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);

  const targetSales = subjectSeller
    ? resolved.personal[subjectSeller.username]?.sales_target ?? subjectSeller.goals.monthly_sales
    : resolved.team.sales_target;
  const targetTb = subjectSeller
    ? resolved.personal[subjectSeller.username]?.tb_target ?? subjectSeller.goals.monthly_tb
    : resolved.team.tb_target;

  const teamSmart = buildSmartGoalEngine({
    scope: subjectSeller ? 'personal' : 'team',
    username: subjectSeller ? subjectSeller.username : 'team',
    displayName: subjectSeller ? subjectSeller.display_name : 'Hela teamet',
    monthKey: params.monthKey,
    entries: scopedEntries,
    targetSales,
    targetTb,
    explicitPlannedHours: subjectSeller
      ? resolved.personal[subjectSeller.username]?.planned_hours ?? subjectSeller.goals.planned_hours
      : resolved.team.planned_hours,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  // 1. Missing workday detector
  const workdaysElapsedList: string[] = [];
  let cursor = start;
  const limitDay = upToDate < today ? upToDate : addDays(today, -1); // exclude today since current shift might still be ongoing
  while (cursor <= limitDay && cursor <= end) {
    if (isWorkday(cursor)) workdaysElapsedList.push(cursor);
    cursor = addDays(cursor, 1);
  }
  const missingWorkdaysBySeller = params.sellers.map((s) => {
    const logged = new Set(s.entries.map((e) => e.entry_date));
    const missingDates = workdaysElapsedList.filter((d) => !logged.has(d));
    return { username: s.username, displayName: s.display_name, missingDates };
  });

  // 2. Product Mix Margin Drift (Brandkollen, Konsumentkollen, Bolagskollen)
  const svc = serviceTotals(monthRows);
  const brandSales = svc.brandkollen.sales;
  const brandTb = svc.brandkollen.tb;
  const konsSales = svc.konsumentkollen.sales;
  const konsTb = svc.konsumentkollen.tb;
  const bolagSales = svc.bolagskollen.sales;
  const bolagTb = svc.bolagskollen.tb;
  const hasSplitData = brandSales > 0 || konsSales > 0 || bolagSales > 0;
  const brandAvgTb = avgTbPerUnit(brandSales, brandTb);
  const konsAvgTb = avgTbPerUnit(konsSales, konsTb);
  const bolagAvgTb = avgTbPerUnit(bolagSales, bolagTb);
  // Ledare = högst snitt-TB bland tjänster med sälj. Lika snitt → första i ordningen Brand, Kons, Bolag.
  const avgRanked = [
    { name: 'Brandkollen', avg: brandAvgTb },
    { name: 'Konsumentkollen', avg: konsAvgTb },
    { name: 'Bolagskollen', avg: bolagAvgTb },
  ].filter((r): r is { name: string; avg: number } => r.avg != null);
  const marginLeader = avgRanked.length
    ? avgRanked.reduce((best, r) => (r.avg > best.avg ? r : best)).name
    : null;
  const avgValues = avgRanked.map((r) => r.avg);
  const driftNote = !hasSplitData
    ? 'Produktmix (Brandkollen / Konsumentkollen / Bolagskollen) saknas i denna periods registreringar.'
    : avgValues.length >= 2
      ? `${marginLeader} ger högst snitt-TB (${fmtMoney(Math.max(...avgValues))} vs ${fmtMoney(Math.min(...avgValues))} per avtal — ${fmtMoney(Math.max(...avgValues) - Math.min(...avgValues))} kr skillnad/affär).`
      : `Brandkollen: ${fmt(brandSales)} st · Konsumentkollen: ${fmt(konsSales)} st${bolagSales > 0 ? ` · Bolagskollen: ${fmt(bolagSales)} st` : ''}.`;

  // 3. Top-25% Form Blueprint
  const positiveDays = scopedEntries.filter((e) => Number(e.sales || 0) > 0);
  let topFormBlueprint: OperationsIntelligencePack['topFormBlueprint'] = null;
  if (positiveDays.length >= 4) {
    const topCount = Math.max(2, Math.ceil(positiveDays.length * 0.25));
    const topDays = [...positiveDays].sort((a, b) => Number(b.sales) - Number(a.sales) || Number(b.tb_sek) - Number(a.tb_sek)).slice(0, topCount);
    const ledger = computeHoursIntegrityLedger(topDays, params.heroBaseStatus);
    const callDays = topDays.filter((d) => Number(d.calls || 0) > 0);
    const contactDays = topDays.filter((d) => Number(d.contacts || 0) > 0);
    const minsDays = topDays.filter((d) => Number(d.avg_call_minutes || 0) > 0);
    topFormBlueprint = {
      sampleDays: topDays.length,
      avgSales: Math.round((topDays.reduce((s, d) => s + Number(d.sales), 0) / topDays.length) * 10) / 10,
      avgTb: Math.round(topDays.reduce((s, d) => s + Number(d.tb_sek), 0) / topDays.length),
      avgHours: ledger.effectiveWorkedHours > 0 ? Math.round((ledger.effectiveWorkedHours / topDays.length) * 10) / 10 : null,
      avgCalls: callDays.length > 0 ? Math.round(callDays.reduce((s, d) => s + Number(d.calls), 0) / callDays.length) : null,
      avgContacts: contactDays.length > 0 ? Math.round(contactDays.reduce((s, d) => s + Number(d.contacts), 0) / contactDays.length) : null,
      avgCallMinutes: minsDays.length > 0 ? Math.round((minsDays.reduce((s, d) => s + Number(d.avg_call_minutes), 0) / minsDays.length) * 10) / 10 : null,
    };
  }

  // 4. Goal Sensitivity Matrix (Deals/day x Avg TB)
  const totalWd = Math.max(1, workdaysInMonth(params.monthKey));
  const baseDealsDay = Math.max(2, Math.round(teamSmart.currentSalesPerDay || targetSales / totalWd || 7));
  const baseAvgTb = Math.max(150, Math.round(teamSmart.avgTbPerSale || (targetSales > 0 ? targetTb / targetSales : 420)));
  const dealLevels = [Math.max(1, baseDealsDay - 1), baseDealsDay, baseDealsDay + 1, baseDealsDay + 2];
  const tbLevels = [Math.max(100, baseAvgTb - 30), baseAvgTb, baseAvgTb + 30, baseAvgTb + 60];
  const sensitivityMatrix = dealLevels.map((dpd) => ({
    dealsPerDay: dpd,
    cells: tbLevels.map((avgTb) => {
      const monthlyTb = Math.round(dpd * totalWd * avgTb);
      return { avgTb, monthlyTb, hitsTbGoal: monthlyTb >= targetTb };
    }),
  }));

  // 5. Best-Hour Scheduler
  const hourlyMatrix = buildHourlyPerformanceMatrix({ entries: scopedEntries });
  const optimalPowerHours: OperationsIntelligencePack['optimalPowerHours'] = [];
  if (hourlyMatrix.hasHourlyData) {
    const slotMap = new Map<string, { sales: number; calls: number; contacts: number }>();
    for (const row of hourlyMatrix.rows) {
      for (const c of row.cells) {
        if (!c.observed) continue;
        const cur = slotMap.get(c.hourLabel) || { sales: 0, calls: 0, contacts: 0 };
        cur.sales += c.sales;
        cur.calls += c.calls;
        cur.contacts += c.contacts;
        slotMap.set(c.hourLabel, cur);
      }
    }
    const ranked = [...slotMap.entries()]
      .sort((a, b) => b[1].sales - a[1].sales || b[1].calls - a[1].calls)
      .slice(0, 4);
    for (const [slot, val] of ranked) {
      const conv = val.calls > 0 ? Math.round((val.sales / val.calls) * 1000) / 10 : null;
      optimalPowerHours.push({
        slot,
        sales: val.sales,
        calls: val.calls,
        closeNote: conv != null ? `${f1(conv)}% avslut/samtal` : `${fmt(val.sales)} sälj`,
      });
    }
  }

  // 6. Consistency Score & Volatility
  const wdElapsed = Math.max(1, workdaysElapsedList.length);
  const activeLoggedElapsed = monthRows.filter((e) => e.entry_date <= limitDay && Number(e.sales || 0) >= 0).length;
  const activeRate = Math.min(100, pct(activeLoggedElapsed, wdElapsed));
  const dailySalesArr = monthRows.map((e) => Number(e.sales || 0));
  const avgD = mean(dailySalesArr);
  const sdD = stdDev(dailySalesArr);
  const cv = avgD > 0 ? sdD / avgD : 1;
  const cScore = Math.max(10, Math.min(100, Math.round(activeRate * 0.55 + Math.max(0, (1 - Math.min(1, cv)) * 45))));
  const cLabel = cScore >= 82 ? 'Mycket stabil rytm' : cScore >= 62 ? 'Stabil med viss variation' : 'Ojämn rytm / luckor';

  // 7. Executive Quota Cliff & Scorecard
  const forecast = computeMonthlyForecast({
    entries: monthRows,
    currentSales: teamSmart.currentSales,
    currentTb: teamSmart.currentTb,
    targetSales,
    targetTb,
    elapsedWorkdays: teamSmart.elapsedWorkdays,
    totalWorkdays: teamSmart.totalWorkdays,
    remainingWorkdays: teamSmart.remainingWorkdays,
  });
  const forecastRiskRatioPct = forecast.projectedSales != null && targetSales > 0 ? pct(forecast.projectedSales, targetSales) : null;
  const overallHealth: 'Grön' | 'Bevaka' | 'Åtgärd' =
    teamSmart.status === 'achieved' || teamSmart.status === 'ahead' || (forecastRiskRatioPct != null && forecastRiskRatioPct >= 98)
      ? 'Grön'
      : forecastRiskRatioPct != null && forecastRiskRatioPct < 85
        ? 'Åtgärd'
        : 'Bevaka';

  const quotaCliffDateNote =
    teamSmart.remainingSales === 0
      ? 'Månadsmålet är redan nått!'
      : teamSmart.currentSalesPerDay != null && teamSmart.currentSalesPerDay > 0
        ? `Med nuvarande snitt (${f1(teamSmart.currentSalesPerDay)} sälj/dag) tar återstående ${fmt(teamSmart.remainingSales)} avtal ca ${Math.ceil(teamSmart.remainingSales / teamSmart.currentSalesPerDay)} arbetsdagar (${fmt(teamSmart.remainingWorkdays)} arbetsdagar kvar i ${monthLabel(params.monthKey, 'short')}).`
        : `${fmt(teamSmart.remainingSales)} sälj kvar på ${fmt(teamSmart.remainingWorkdays)} återstående arbetsdagar.`;

  // 8. 1-Click Standup Brief & EOD Recap
  const wdDna = buildWeekdayDna(scopedEntries);
  const bestWd = wdDna.find((w) => w.isBest);
  const sellerBullets = params.sellers.map((s) => {
    const p = resolved.personal[s.username];
    const sm = buildSmartGoalEngine({
      scope: 'personal',
      username: s.username,
      displayName: s.display_name,
      monthKey: params.monthKey,
      entries: s.entries as Entry[],
      targetSales: p?.sales_target ?? s.goals.monthly_sales,
      targetTb: p?.tb_target ?? s.goals.monthly_tb,
      explicitPlannedHours: p?.planned_hours ?? s.goals.planned_hours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
    return `• ${s.display_name}: ${fmt(sm.currentSales)}/${fmt(sm.targetSales)} sälj (${sm.salesPct}%) · ${fmtMoney(sm.currentTb)} TB · Behov ${sm.requiredSalesPerDay != null ? `${f1(sm.requiredSalesPerDay)}/dag` : 'klart'}`;
  });

  const morningStandupText = [
    `MORNING BRIEF · ${monthLabel(params.monthKey)} (${today})`,
    `Läge: ${fmt(teamSmart.currentSales)}/${fmt(targetSales)} sälj (${teamSmart.salesPct}%) · ${fmtMoney(teamSmart.currentTb)} TB (${teamSmart.tbPct}%)`,
    `Takt: ${teamSmart.statusLabel} · ${quotaCliffDateNote}`,
    ...sellerBullets,
    bestWd ? `Mönster: Starkaste historiska veckodag är ${bestWd.label} (${f1(bestWd.avgSales)} sälj/dag).` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const todayRows = monthRows.filter((e) => e.entry_date === today);
  const todaySales = todayRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const todayTb = todayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const eodRecapText = [
    `DAGSAVSTÄMNING · ${today}`,
    `Idag: ${fmt(todaySales)} avtal · ${fmtMoney(todayTb)} TB`,
    `Månad totalt: ${fmt(teamSmart.currentSales)}/${fmt(targetSales)} sälj (${teamSmart.salesPct}%) · ${fmtMoney(teamSmart.currentTb)} TB`,
    `Återstår: ${fmt(teamSmart.remainingSales)} sälj på ${fmt(teamSmart.remainingWorkdays)} arbetsdagar`,
  ].join('\n');

  return {
    morningStandupText,
    eodRecapText,
    missingWorkdaysBySeller,
    productMixReport: {
      hasSplitData,
      brandSales,
      brandTb,
      brandAvgTb,
      konsSales,
      konsTb,
      konsAvgTb,
      bolagSales,
      bolagTb,
      bolagAvgTb,
      marginLeader,
      driftNote,
    },
    topFormBlueprint,
    sensitivityMatrix,
    optimalPowerHours,
    consistencyScore: {
      score: cScore,
      label: cLabel,
      activeWorkdayRatePct: activeRate,
      volatilityNote:
        dailySalesArr.length >= 3
          ? `Daglig spridning (σ) ${f1(sdD)} sälj runt snittet ${f1(avgD)} sälj/dag.`
          : 'Fler dagar behövs för spridningsanalys.',
    },
    executiveScorecard: {
      overallHealth,
      quotaCliffDateNote,
      forecastRiskRatioPct,
    },
  };
}

export { workdaysBetween };
