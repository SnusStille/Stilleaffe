import { computeMonthlyForecast } from './analytics';
import {
  addDays,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  pct,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from './calc';
import { buildSmartGoalEngine, computeHoursIntegrityLedger } from './evolution-engine';
import { resolveMonthGoals } from './monthly-goals';
import type {
  Entry,
  Goals,
  HeroBaseVerificationStatus,
  MonthlyGoalRow,
  TeamMember,
} from './types';

/* ------------------------------------------------------------------ *
 * 1. THE DAILY BRAIN — Prioriterade dagliga insikter med datapunkter
 * ------------------------------------------------------------------ */

export type BrainDataPoint = {
  label: string;
  value: string;
  period: string;
};

export type BrainInsight = {
  id: string;
  priority: number;
  tone: 'mint' | 'aqua' | 'gold' | 'ice';
  category: 'takt' | 'säljare' | 'marginal' | 'trend' | 'dag';
  headline: string;
  summary: string;
  actionHint: string;
  dataPoints: BrainDataPoint[];
};

export type DailyBrainReport = {
  generatedForDate: string;
  monthKey: string;
  /** Up to 3 top insights shown by default to keep UI calm */
  topInsights: BrainInsight[];
  /** Additional verified insights available behind "Visa fler insikter" */
  extraInsights: BrainInsight[];
  totalCount: number;
};

function meanNum(vals: number[]): number {
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function buildDailyBrain(params: {
  viewerRole: 'seller' | 'manager';
  viewerUsername: string;
  sellers: TeamMember[];
  myEntries?: Entry[];
  monthlyGoals: MonthlyGoalRow[];
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): DailyBrainReport {
  const today = params.today || todayISO();
  const monthKey = today.slice(0, 7);
  const { start, end } = monthBounds(monthKey);
  const totalWorkdays = Math.max(1, workdaysInMonth(monthKey));
  const elapsed = Math.max(
    1,
    today < start ? 0 : workdaysBetween(start, today > end ? end : today),
  );
  const remainingDays = Math.max(
    0,
    totalWorkdays - elapsed + (isWorkday(today) && today <= end ? 1 : 0),
  );

  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, monthKey, params.sellers, baselineByUser);

  const getSellerEntries = (s: TeamMember): Entry[] => {
    if (params.viewerRole === 'seller' && s.username === params.viewerUsername && params.myEntries) {
      return params.myEntries;
    }
    return (s.entries || []) as Entry[];
  };

  const allTeamMonthEntries = params.sellers.flatMap((s) =>
    getSellerEntries(s).filter((e) => e.entry_date >= start && e.entry_date <= end),
  );

  const candidates: BrainInsight[] = [];

  // 1. Team pacing vs monthly target
  const teamSales = allTeamMonthEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
  const teamTb = allTeamMonthEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
  const teamTarget = Math.max(1, resolved.team.sales_target);
  const expectedPaceSales = (elapsed / totalWorkdays) * teamTarget;
  const paceDiffSales = Math.round((teamSales - expectedPaceSales) * 10) / 10;
  const pacePctDiff = expectedPaceSales > 0 ? Math.round(((teamSales - expectedPaceSales) / expectedPaceSales) * 100) : 0;

  if (teamSales >= teamTarget) {
    candidates.push({
      id: 'team-goal-hit',
      priority: 95,
      tone: 'mint',
      category: 'takt',
      headline: `Teammålet i ${monthLabel(monthKey, 'short')} är redan uppnått`,
      summary: `${fmt(teamSales)} av ${fmt(teamTarget)} avtal är klara (${pct(teamSales, teamTarget)}%).`,
      actionHint: 'Fokusera på snitt-TB per affär resten av månaden.',
      dataPoints: [
        { label: 'Teamets sälj', value: `${fmt(teamSales)} / ${fmt(teamTarget)}`, period: monthLabel(monthKey) },
        { label: 'Teamets TB', value: fmtMoney(teamTb), period: monthLabel(monthKey) },
      ],
    });
  } else if (pacePctDiff >= 6) {
    candidates.push({
      id: 'team-ahead',
      priority: 90,
      tone: 'mint',
      category: 'takt',
      headline: `Teamet ligger +${pacePctDiff}% före måltakten`,
      summary: `Just nu ${fmt(teamSales)} sälj mot förväntade ${f1(expectedPaceSales)} vid dag ${elapsed} av ${totalWorkdays}.`,
      actionHint: 'Håll samma ringrytm och dela vad som fungerar i chatten.',
      dataPoints: [
        { label: 'Uppnått hittills', value: `${fmt(teamSales)} avtal`, period: `${start}–${today}` },
        { label: 'Kalenderriktmärke', value: `${f1(expectedPaceSales)} avtal`, period: `Dag ${elapsed}/${totalWorkdays}` },
        { label: 'Försprång', value: `+${f1(paceDiffSales)} avtal`, period: monthLabel(monthKey, 'short') },
      ],
    });
  } else if (pacePctDiff <= -8 && remainingDays > 0) {
    const needPerDay = Math.round(((teamTarget - teamSales) / remainingDays) * 10) / 10;
    candidates.push({
      id: 'team-pace-up',
      priority: 92,
      tone: 'gold',
      category: 'takt',
      headline: `Teamtakten behöver upp till ${f1(needPerDay)} sälj/arbetsdag`,
      summary: `Ligger ${Math.abs(pacePctDiff)}% under planerad takt (${fmt(teamSales)} av ${fmt(teamTarget)} sälj på ${elapsed} dagar).`,
      actionHint: `Prioritera dagens starkaste ringtider för att hämta in ${f1(Math.abs(paceDiffSales))} avtal.`,
      dataPoints: [
        { label: 'Nuvarande snitt', value: `${f1(teamSales / elapsed)} sälj/dag`, period: `${elapsed} arbetsdagar` },
        { label: 'Krävs framåt', value: `${f1(needPerDay)} sälj/dag`, period: `${remainingDays} dagar kvar` },
        { label: 'Återstår', value: `${fmt(teamTarget - teamSales)} avtal`, period: monthLabel(monthKey, 'short') },
      ],
    });
  }

  // 2. Per-seller momentum & TB changes
  for (const seller of params.sellers) {
    const entries = getSellerEntries(seller)
      .slice()
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const mom = computeMomentumProfile({
      username: seller.username,
      displayName: seller.display_name,
      entries,
      today,
    });

    if (mom.direction === 'improving' && mom.salesPerDayDeltaPct != null) {
      candidates.push({
        id: `seller-momentum-${seller.username}`,
        priority: 86,
        tone: 'mint',
        category: 'säljare',
        headline: `${seller.display_name} har lyft sitt tempo med +${mom.salesPerDayDeltaPct}%`,
        summary: `Snittar ${f1(mom.recentSalesPerDay || 0)} sälj/dag senaste perioden jämfört med ${f1(mom.baselineSalesPerDay || 0)} tidigare.`,
        actionHint: 'Fortsätt bygga vidare på de pass som gett högst avslut.',
        dataPoints: [
          { label: 'Senaste period', value: `${f1(mom.recentSalesPerDay || 0)} sälj/dag`, period: mom.recentWindowLabel },
          { label: 'Tidigare baslinje', value: `${f1(mom.baselineSalesPerDay || 0)} sälj/dag`, period: mom.baselineWindowLabel },
          { label: 'Underlag', value: `${mom.recentDays} vs ${mom.baselineDays} dgr`, period: 'Egen historik' },
        ],
      });
    } else if (mom.direction === 'declining' && mom.salesPerDayDeltaPct != null) {
      candidates.push({
        id: `seller-dip-${seller.username}`,
        priority: 82,
        tone: 'gold',
        category: 'säljare',
        headline: `${seller.display_name} ligger ${mom.salesPerDayDeltaPct}% under eget snitt`,
        summary: `Senaste dagarna ger ${f1(mom.recentSalesPerDay || 0)} sälj/dag mot egen historisk nivå ${f1(mom.baselineSalesPerDay || 0)}.`,
        actionHint: 'Granska kontaktfrekvens och arbetade timmar i Smart Day Planner.',
        dataPoints: [
          { label: 'Senaste takt', value: `${f1(mom.recentSalesPerDay || 0)} sälj/dag`, period: mom.recentWindowLabel },
          { label: 'Historiskt snitt', value: `${f1(mom.baselineSalesPerDay || 0)} sälj/dag`, period: mom.baselineWindowLabel },
        ],
      });
    }

    if (mom.avgTbDeltaPct != null && Math.abs(mom.avgTbDeltaPct) >= 8 && mom.recentAvgTb != null && mom.baselineAvgTb != null) {
      const up = mom.avgTbDeltaPct > 0;
      candidates.push({
        id: `seller-tb-shift-${seller.username}`,
        priority: up ? 79 : 84,
        tone: up ? 'aqua' : 'gold',
        category: 'marginal',
        headline: `Snitt-TB per avtal ${up ? 'ökade' : 'sjönk'} ${up ? '+' : ''}${mom.avgTbDeltaPct}% (${seller.display_name})`,
        summary: `Ligger nu på ${fmtMoney(mom.recentAvgTb)}/avtal mot tidigare ${fmtMoney(mom.baselineAvgTb)}/avtal.`,
        actionHint: up
          ? 'Hög marginal innebär att färre avtal krävs för att nå TB-budgeten.'
          : 'Kolla produktmix och prisnivå per avtal för att säkra TB-målet.',
        dataPoints: [
          { label: 'Nytt snitt-TB', value: fmtMoney(mom.recentAvgTb), period: mom.recentWindowLabel },
          { label: 'Tidigare TB', value: fmtMoney(mom.baselineAvgTb), period: mom.baselineWindowLabel },
        ],
      });
    }
  }

  // 3. Today's personal/team rhythm check
  const activeSubject =
    params.viewerRole === 'seller'
      ? params.sellers.find((s) => s.username === params.viewerUsername) || params.sellers[0]
      : null;

  if (activeSubject) {
    const subEntries = getSellerEntries(activeSubject);
    const todayRows = subEntries.filter((e) => e.entry_date === today);
    const todaySales = todayRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    const dailyGoal = Math.max(1, activeSubject.goals.daily_sales || 7);

    if (todaySales >= dailyGoal) {
      candidates.push({
        id: 'today-goal-reached',
        priority: 88,
        tone: 'mint',
        category: 'dag',
        headline: `Dagens mål på ${fmt(dailyGoal)} avtal är redan nått`,
        summary: `Du har loggat ${fmt(todaySales)} avtal idag (${fmtMoney(todayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0))}).`,
        actionHint: 'Varje extra avtal idag bygger buffert för hela månadsmålet.',
        dataPoints: [
          { label: 'Idag', value: `${fmt(todaySales)} / ${fmt(dailyGoal)} avtal`, period: today },
        ],
      });
    } else if (isWorkday(today)) {
      const left = dailyGoal - todaySales;
      candidates.push({
        id: 'today-remaining',
        priority: 75,
        tone: 'ice',
        category: 'dag',
        headline: `${fmt(left)} avtal kvar till dagens mål (${fmt(dailyGoal)} st)`,
        summary:
          todaySales > 0
            ? `Du har ${fmt(todaySales)} avtal klara idag. Använd Smart Day Planner för ett tydligt passmål.`
            : 'Inget loggat idag ännu — planera dina ringtimmar för ett starkt första block.',
        actionHint: 'Öppna Smart Day Planner för att anpassa takten efter kvarvarande timmar.',
        dataPoints: [
          { label: 'Uppnått idag', value: `${fmt(todaySales)} avtal`, period: today },
          { label: 'Dagsmål', value: `${fmt(dailyGoal)} avtal`, period: today },
        ],
      });
    }
  }

  // 4. Honest data coverage / baseline fallback if fewer than 3 insights
  if (candidates.length === 0) {
    candidates.push({
      id: 'steady-baseline',
      priority: 50,
      tone: 'aqua',
      category: 'trend',
      headline: `Stabil start i ${monthLabel(monthKey, 'short')}`,
      summary: `${fmt(teamSales)} av ${fmt(teamTarget)} sälj loggade hittills (${allTeamMonthEntries.length} registreringar).`,
      actionHint: 'Fortsätt logga varje arbetsdag — djupare trender aktiveras automatiskt med fler datapunkter.',
      dataPoints: [
        { label: 'Teamets sälj', value: `${fmt(teamSales)} st`, period: monthLabel(monthKey) },
        { label: 'Loggade dagar', value: `${allTeamMonthEntries.length} st`, period: monthLabel(monthKey) },
      ],
    });
  }

  const sorted = candidates.sort((a, b) => b.priority - a.priority);
  return {
    generatedForDate: today,
    monthKey,
    topInsights: sorted.slice(0, 3),
    extraInsights: sorted.slice(3),
    totalCount: sorted.length,
  };
}

/* ------------------------------------------------------------------ *
 * 2. PREDICTIVE PERFORMANCE — Prognos med osäkerhet & timkapacitet
 * ------------------------------------------------------------------ */

export type PredictiveRow = {
  username: string;
  displayName: string;
  actualSales: number;
  actualTb: number;
  targetSales: number;
  targetTb: number;
  projectedSales: number | null;
  projectedTb: number | null;
  rangeLowSales: number | null;
  rangeHighSales: number | null;
  confidence: 'insufficient' | 'medium' | 'high';
  hoursModeUsed: 'hours_capacity' | 'calendar_pace' | 'insufficient';
  note: string;
};

export type PredictivePerformanceReport = {
  monthKey: string;
  disclaimer: string;
  dataQualityLabel: string;
  team: PredictiveRow;
  individuals: PredictiveRow[];
};

function predictOne(params: {
  username: string;
  displayName: string;
  entries: Entry[];
  monthKey: string;
  targetSales: number;
  targetTb: number;
  plannedHours: number | null;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today: string;
}): PredictiveRow {
  const { start, end } = monthBounds(params.monthKey);
  const monthRows = params.entries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const smart = buildSmartGoalEngine({
    scope: params.username === 'team' ? 'team' : 'personal',
    username: params.username,
    displayName: params.displayName,
    monthKey: params.monthKey,
    entries: params.entries,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    explicitPlannedHours: params.plannedHours,
    heroBaseStatus: params.heroBaseStatus,
    today: params.today,
  });

  const calForecast = computeMonthlyForecast({
    entries: monthRows,
    currentSales: smart.currentSales,
    currentTb: smart.currentTb,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    elapsedWorkdays: smart.elapsedWorkdays,
    totalWorkdays: smart.totalWorkdays,
    remainingWorkdays: smart.remainingWorkdays,
  });

  const distinctDays = new Set(monthRows.map((e) => e.entry_date)).size;
  if (distinctDays < 2) {
    return {
      username: params.username,
      displayName: params.displayName,
      actualSales: smart.currentSales,
      actualTb: smart.currentTb,
      targetSales: params.targetSales,
      targetTb: params.targetTb,
      projectedSales: null,
      projectedTb: null,
      rangeLowSales: null,
      rangeHighSales: null,
      confidence: 'insufficient',
      hoursModeUsed: 'insufficient',
      note: 'Minst 2 loggade arbetsdagar krävs för en ärlig prognos.',
    };
  }

  // Prefer hours-capacity projection when worked + planned hours exist
  const useHours =
    smart.forecastSalesByHours != null &&
    smart.workedHours > 0 &&
    smart.plannedHours != null;

  const projectedSales = useHours ? smart.forecastSalesByHours! : calForecast.projectedSales;
  const projectedTb = smart.forecastTb ?? calForecast.projectedTb;
  const uncertaintySpread = distinctDays >= 8 ? 0.08 : distinctDays >= 5 ? 0.13 : 0.2;

  const rangeLowSales =
    projectedSales != null
      ? Math.max(smart.currentSales, Math.round(projectedSales * (1 - uncertaintySpread)))
      : null;
  const rangeHighSales =
    projectedSales != null
      ? Math.max(smart.currentSales, Math.round(projectedSales * (1 + uncertaintySpread)))
      : null;

  const confidence: PredictiveRow['confidence'] = distinctDays >= 6 ? 'high' : 'medium';
  const note = useHours
    ? `Baserat på ${f1(smart.currentSalesPerHour || 0)} sälj/h över ${f1(smart.workedHours)}h samt ${f1(smart.remainingPlannedHours || 0)}h kvar planerat.`
    : calForecast.note;

  return {
    username: params.username,
    displayName: params.displayName,
    actualSales: smart.currentSales,
    actualTb: smart.currentTb,
    targetSales: params.targetSales,
    targetTb: params.targetTb,
    projectedSales,
    projectedTb,
    rangeLowSales,
    rangeHighSales,
    confidence,
    hoursModeUsed: useHours ? 'hours_capacity' : 'calendar_pace',
    note,
  };
}

export function buildPredictivePerformance(params: {
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): PredictivePerformanceReport {
  const today = params.today || todayISO();
  const baselineByUser: Record<string, Goals> = {};
  for (const s of params.sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, params.monthKey, params.sellers, baselineByUser);

  const individuals = params.sellers.map((s) => {
    const p = resolved.personal[s.username];
    return predictOne({
      username: s.username,
      displayName: s.display_name,
      entries: s.entries as Entry[],
      monthKey: params.monthKey,
      targetSales: p?.sales_target ?? s.goals.monthly_sales,
      targetTb: p?.tb_target ?? s.goals.monthly_tb,
      plannedHours: p?.planned_hours ?? s.goals.planned_hours ?? null,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
  });

  const allEntries = params.sellers.flatMap((s) => s.entries as Entry[]);
  const team = predictOne({
    username: 'team',
    displayName: 'Hela teamet',
    entries: allEntries,
    monthKey: params.monthKey,
    targetSales: resolved.team.sales_target,
    targetTb: resolved.team.tb_target,
    plannedHours: resolved.team.planned_hours ?? null,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  const quality =
    team.confidence === 'high'
      ? 'Hög datatäckning (≥ 6 dagar)'
      : team.confidence === 'medium'
        ? 'Preliminär datatäckning (2–5 dagar)'
        : 'Otillräcklig datamängd (< 2 dagar)';

  return {
    monthKey: params.monthKey,
    disclaimer: 'Prognosen bygger på nuvarande takt och återstående arbetstid — aldrig ett garanterat utfall.',
    dataQualityLabel: quality,
    team,
    individuals,
  };
}

/* ------------------------------------------------------------------ *
 * 3. THE GAP ANALYZER — Skillnad mellan resultat och mål i en vy
 * ------------------------------------------------------------------ */

export type GapAnalysis = {
  actualSales: number;
  targetSales: number;
  remainingSales: number;
  salesPct: number;
  actualTb: number;
  targetTb: number;
  remainingTb: number;
  tbPct: number;
  neededSalesPerDay: number | null;
  neededTbPerDay: number | null;
  neededSalesPerHour: number | null;
  remainingWorkdays: number;
  remainingPlannedHours: number | null;
  workedHours: number;
  plannedHours: number | null;
  statusText: string;
};

export function buildGapAnalysis(params: {
  actualSales: number;
  targetSales: number;
  actualTb: number;
  targetTb: number;
  remainingWorkdays: number;
  workedHours: number;
  plannedHours: number | null;
}): GapAnalysis {
  const remainingSales = Math.max(0, params.targetSales - params.actualSales);
  const remainingTb = Math.max(0, params.targetTb - params.actualTb);
  const salesPct = pct(params.actualSales, Math.max(1, params.targetSales));
  const tbPct = pct(params.actualTb, Math.max(1, params.targetTb));

  const remDays = Math.max(0, params.remainingWorkdays);
  const remainingPlannedHours =
    params.plannedHours != null
      ? Math.max(0, Math.round((params.plannedHours - params.workedHours) * 10) / 10)
      : null;

  const neededSalesPerDay =
    remainingSales === 0 ? 0 : remDays > 0 ? Math.round((remainingSales / remDays) * 10) / 10 : null;
  const neededTbPerDay =
    remainingTb === 0 ? 0 : remDays > 0 ? Math.round(remainingTb / remDays) : null;
  const neededSalesPerHour =
    remainingSales === 0
      ? 0
      : remainingPlannedHours != null && remainingPlannedHours > 0.25
        ? Math.round((remainingSales / remainingPlannedHours) * 100) / 100
        : null;

  const statusText =
    remainingSales === 0 && remainingTb === 0
      ? 'Både säljmål och TB-mål är uppnådda.'
      : neededSalesPerHour != null
        ? `Behöver ${f1(neededSalesPerHour)} sälj/h över ${f1(remainingPlannedHours!)} planerade timmar.`
        : neededSalesPerDay != null
          ? `Behöver ${f1(neededSalesPerDay)} sälj/dag (${fmtMoney(neededTbPerDay || 0)}/dag) i ${remDays} dagar.`
          : `${fmt(remainingSales)} avtal och ${fmtMoney(remainingTb)} kvar till mål.`;

  return {
    actualSales: params.actualSales,
    targetSales: params.targetSales,
    remainingSales,
    salesPct,
    actualTb: params.actualTb,
    targetTb: params.targetTb,
    remainingTb,
    tbPct,
    neededSalesPerDay,
    neededTbPerDay,
    neededSalesPerHour,
    remainingWorkdays: remDays,
    remainingPlannedHours,
    workedHours: Math.round(params.workedHours * 10) / 10,
    plannedHours: params.plannedHours,
    statusText,
  };
}

/* ------------------------------------------------------------------ *
 * 4. SMART DAY PLANNER — Stödjande arbetsdagsplanerare
 * ------------------------------------------------------------------ */

export type DayPlannerInput = {
  dailySalesGoal: number;
  dailyTbGoal: number;
  todaySales: number;
  todayTb: number;
  remainingHoursToday: number;
  historicalSalesPerHour: number | null;
  historicalCallsPerSale: number | null;
  historicalAvgTb: number | null;
};

export type DayPlannerPlan = {
  remainingSales: number;
  remainingTb: number;
  neededSalesPerHour: number | null;
  suggestedCallTarget: number | null;
  expectedDealsAtCurrentRate: number;
  expectedEndOfDaySales: number;
  expectedEndOfDayTb: number;
  guidanceTone: 'mint' | 'aqua' | 'gold';
  guidanceHeadline: string;
  guidanceDetail: string;
};

export function computeDayPlan(input: DayPlannerInput): DayPlannerPlan {
  const goalSales = Math.max(1, Math.round(input.dailySalesGoal));
  const goalTb = Math.max(100, Math.round(input.dailyTbGoal));
  const todaySales = Math.max(0, Math.round(input.todaySales));
  const todayTb = Math.max(0, Math.round(input.todayTb));
  const remHours = Math.max(0, Math.min(14, Number(input.remainingHoursToday) || 0));

  const remainingSales = Math.max(0, goalSales - todaySales);
  const remainingTb = Math.max(0, goalTb - todayTb);
  const rate =
    input.historicalSalesPerHour != null && input.historicalSalesPerHour > 0
      ? input.historicalSalesPerHour
      : 0.9;
  const avgTb =
    input.historicalAvgTb != null && input.historicalAvgTb > 0
      ? input.historicalAvgTb
      : Math.round(goalTb / goalSales);

  const expectedAdditional = Math.round(remHours * rate * 10) / 10;
  const expectedEndOfDaySales = Math.round((todaySales + expectedAdditional) * 10) / 10;
  const expectedEndOfDayTb = Math.round(todayTb + expectedAdditional * avgTb);

  const neededSalesPerHour =
    remainingSales === 0
      ? 0
      : remHours >= 0.25
        ? Math.round((remainingSales / remHours) * 10) / 10
        : null;

  const suggestedCallTarget =
    remainingSales > 0 && input.historicalCallsPerSale != null && input.historicalCallsPerSale > 0
      ? Math.round(remainingSales * input.historicalCallsPerSale)
      : remainingSales > 0
        ? Math.round(remainingSales * 8)
        : 0;

  let guidanceTone: DayPlannerPlan['guidanceTone'] = 'aqua';
  let guidanceHeadline = '';
  let guidanceDetail = '';

  if (remainingSales === 0) {
    guidanceTone = 'mint';
    guidanceHeadline = 'Dagens mål är klart — kör ett lugnt bonusblock eller fokus på TB-kvalitet';
    guidanceDetail = `Med ${f1(remHours)}h kvar kan du landa runt ${f1(expectedEndOfDaySales)} avtal (${fmtMoney(expectedEndOfDayTb)}).`;
  } else if (remHours < 0.25) {
    guidanceTone = 'gold';
    guidanceHeadline = `${fmt(remainingSales)} avtal kvar för dagen — kort arbetstid kvar`;
    guidanceDetail = 'Säkra pågående offerter eller stäng dagen starkt inför nästa pass.';
  } else if (neededSalesPerHour != null && neededSalesPerHour <= rate * 1.15) {
    guidanceTone = 'mint';
    guidanceHeadline = `Du är i fas: håll ca ${f1(neededSalesPerHour)} avtal/h under ${f1(remHours)}h`;
    guidanceDetail = `Riktvärde: sikta på ca ${fmt(suggestedCallTarget || 0)} fokuserade samtal för att stänga återstående ${fmt(remainingSales)} avtal.`;
  } else {
    guidanceTone = 'aqua';
    guidanceHeadline = `Fokuserat tempo: ${f1(neededSalesPerHour || 0)} avtal/h över ${f1(remHours)}h`;
    guidanceDetail = `Dela upp tiden i 45-minuters samtalsblock (~${fmt(suggestedCallTarget || 0)} samtal totalt) eller justera timmar nedan.`;
  }

  return {
    remainingSales,
    remainingTb,
    neededSalesPerHour,
    suggestedCallTarget,
    expectedDealsAtCurrentRate: Math.round(expectedAdditional),
    expectedEndOfDaySales: Math.round(expectedEndOfDaySales),
    expectedEndOfDayTb,
    guidanceTone,
    guidanceHeadline,
    guidanceDetail,
  };
}

/* ------------------------------------------------------------------ *
 * 5. TEAM CONNECTIONS — Korrelationer med försiktighet vid små n
 * ------------------------------------------------------------------ */

export type ConnectionSignal = {
  id: string;
  pairLabel: string;
  sampleSize: number;
  correlationR: number | null;
  strengthLabel: 'Tydligt samband' | 'Måttligt samband' | 'Svagt / otydligt' | 'För lite data';
  reliable: boolean;
  summary: string;
  cautionNote: string;
};

export type TeamConnectionsReport = {
  disclaimer: string;
  signals: ConnectionSignal[];
};

function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 5) return null;
  const mx = meanNum(xs);
  const my = meanNum(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const den = Math.sqrt(dx * dy);
  if (den <= 1e-6) return null;
  return Math.round((num / den) * 100) / 100;
}

function classifyR(r: number | null, n: number): ConnectionSignal['strengthLabel'] {
  if (n < 5 || r == null) return 'För lite data';
  const a = Math.abs(r);
  if (a >= 0.55) return 'Tydligt samband';
  if (a >= 0.3) return 'Måttligt samband';
  return 'Svagt / otydligt';
}

export function analyzeTeamConnections(params: {
  sellers: TeamMember[];
  myEntries?: Entry[];
  viewerRole: 'seller' | 'manager';
  viewerUsername: string;
}): TeamConnectionsReport {
  const entries = params.sellers.flatMap((s) =>
    params.viewerRole === 'seller' && s.username === params.viewerUsername && params.myEntries
      ? params.myEntries
      : ((s.entries || []) as Entry[]),
  );

  const cautionSmall = 'Litet underlag — bör tolkas försiktigt och visar inte orsakssamband.';
  const cautionNormal = 'Statistisk samvariation i historiken — korrelation innebär inte orsakssamband.';

  // 1. Arbetstid vs Antal avtal
  const hourRows = entries.filter((e) => e.hours != null && Number(e.hours) > 0);
  const rHours = pearson(
    hourRows.map((e) => Number(e.hours)),
    hourRows.map((e) => Number(e.sales || 0)),
  );
  const labelHours = classifyR(rHours, hourRows.length);

  // 2. Samtalsvolym vs Antal avtal
  const callRows = entries.filter((e) => e.calls != null && Number(e.calls) > 0);
  const rCalls = pearson(
    callRows.map((e) => Number(e.calls)),
    callRows.map((e) => Number(e.sales || 0)),
  );
  const labelCalls = classifyR(rCalls, callRows.length);

  // 3. Antal avtal vs Snitt-TB per avtal (kvalitet vs volym)
  const dealRows = entries.filter((e) => Number(e.sales || 0) > 0 && Number(e.tb_sek || 0) > 0);
  const rQuality = pearson(
    dealRows.map((e) => Number(e.sales)),
    dealRows.map((e) => Number(e.tb_sek) / Number(e.sales)),
  );
  const labelQuality = classifyR(rQuality, dealRows.length);

  const signals: ConnectionSignal[] = [
    {
      id: 'conn-hours-sales',
      pairLabel: 'Arbetstid ↔ Antal avtal',
      sampleSize: hourRows.length,
      correlationR: rHours,
      strengthLabel: labelHours,
      reliable: hourRows.length >= 6 && rHours != null,
      summary:
        hourRows.length < 5
          ? `Behöver minst 5 dagar med arbetstid (har ${hourRows.length} just nu).`
          : rHours != null && rHours >= 0.3
            ? `Fler arbetstimmar sammanfaller med fler avtal (r = ${rHours}) över ${hourRows.length} dagar.`
            : `Svag linjär koppling mellan passlängd och avtal (r = ${rHours ?? 0}) över ${hourRows.length} dagar — fokus och ringtimme verkar spela större roll.`,
      cautionNote: hourRows.length < 8 ? cautionSmall : cautionNormal,
    },
    {
      id: 'conn-calls-sales',
      pairLabel: 'Samtal ↔ Antal avtal',
      sampleSize: callRows.length,
      correlationR: rCalls,
      strengthLabel: labelCalls,
      reliable: callRows.length >= 6 && rCalls != null,
      summary:
        callRows.length < 5
          ? `Behöver minst 5 dagar med loggade samtal (har ${callRows.length} just nu).`
          : rCalls != null && rCalls >= 0.3
            ? `Högre samtalsvolym har samvarierat med fler avslut (r = ${rCalls}) över ${callRows.length} dagar.`
            : `Antal samtal ensamt förklarar inte avsluten fullt ut (r = ${rCalls ?? 0}) — träffsäkerhet per kontakt väger tungt.`,
      cautionNote: callRows.length < 8 ? cautionSmall : cautionNormal,
    },
    {
      id: 'conn-volume-tb',
      pairLabel: 'Volym ↔ Snitt-TB per avtal',
      sampleSize: dealRows.length,
      correlationR: rQuality,
      strengthLabel: labelQuality,
      reliable: dealRows.length >= 6 && rQuality != null,
      summary:
        dealRows.length < 5
          ? `Behöver minst 5 dagar med avslut (har ${dealRows.length} just nu).`
          : rQuality != null && rQuality < -0.3
            ? `Dagar med mycket hög volym har haft något lägre snitt-TB per affär (r = ${rQuality}).`
            : `Snitt-TB per affär håller sig stabilt även på dagar med högre säljvolym (r = ${rQuality ?? 0}).`,
      cautionNote: dealRows.length < 8 ? cautionSmall : cautionNormal,
    },
  ];

  return {
    disclaimer: 'Visar uppmätta historiska samband. Korrelation är aldrig bevis för orsakssamband — små urval kan svänga snabbt.',
    signals,
  };
}

/* ------------------------------------------------------------------ *
 * 6. MOMENTUM ENGINE — Individuell utveckling mot egen historik
 *    Inga godtyckliga poäng — bara verkliga procent & enhetsförändringar
 * ------------------------------------------------------------------ */

export type MomentumDirection = 'improving' | 'stable' | 'declining' | 'insufficient';

export type MomentumProfile = {
  username: string;
  displayName: string;
  direction: MomentumDirection;
  directionLabel: string;
  recentDays: number;
  baselineDays: number;
  recentWindowLabel: string;
  baselineWindowLabel: string;
  recentSalesPerDay: number | null;
  baselineSalesPerDay: number | null;
  salesPerDayDeltaPct: number | null;
  recentSalesPerHour: number | null;
  baselineSalesPerHour: number | null;
  salesPerHourDeltaPct: number | null;
  recentAvgTb: number | null;
  baselineAvgTb: number | null;
  avgTbDeltaPct: number | null;
  summary: string;
};

export function computeMomentumProfile(params: {
  username: string;
  displayName: string;
  entries: Entry[];
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): MomentumProfile {
  const today = params.today || todayISO();
  const sorted = [...params.entries]
    .filter((e) => e.entry_date <= today)
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date));

  const recentCut = addDays(today, -13); // Last 14 calendar days
  const baseCut = addDays(today, -44); // Prior 30 days

  let recent = sorted.filter((e) => e.entry_date >= recentCut);
  let baseline = sorted.filter((e) => e.entry_date >= baseCut && e.entry_date < recentCut);

  // Fallback to split chronological chunks if seller only has entries in one window
  if (recent.length < 2 || baseline.length < 2) {
    if (sorted.length >= 6) {
      const splitAt = Math.floor(sorted.length / 2);
      baseline = sorted.slice(0, splitAt);
      recent = sorted.slice(splitAt);
    }
  }

  const recentWindowLabel =
    recent.length > 0
      ? `${dateLabel(recent[0].entry_date)}–${dateLabel(recent[recent.length - 1].entry_date)}`
      : 'Senaste 14 dgr';
  const baselineWindowLabel =
    baseline.length > 0
      ? `${dateLabel(baseline[0].entry_date)}–${dateLabel(baseline[baseline.length - 1].entry_date)}`
      : 'Tidigare period';

  if (recent.length < 2 || baseline.length < 2) {
    return {
      username: params.username,
      displayName: params.displayName,
      direction: 'insufficient',
      directionLabel: 'För lite historik',
      recentDays: recent.length,
      baselineDays: baseline.length,
      recentWindowLabel,
      baselineWindowLabel,
      recentSalesPerDay: null,
      baselineSalesPerDay: null,
      salesPerDayDeltaPct: null,
      recentSalesPerHour: null,
      baselineSalesPerHour: null,
      salesPerHourDeltaPct: null,
      recentAvgTb: null,
      baselineAvgTb: null,
      avgTbDeltaPct: null,
      summary: 'Minst 4–6 loggade dagar över två perioder krävs för rättvis utvecklingsjämförelse.',
    };
  }

  const recSales = recent.reduce((s, e) => s + Number(e.sales || 0), 0);
  const baseSales = baseline.reduce((s, e) => s + Number(e.sales || 0), 0);
  const recTb = recent.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const baseTb = baseline.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const recentSalesPerDay = Math.round((recSales / recent.length) * 10) / 10;
  const baselineSalesPerDay = Math.round((baseSales / baseline.length) * 10) / 10;
  const salesPerDayDeltaPct =
    baselineSalesPerDay > 0
      ? Math.round(((recentSalesPerDay - baselineSalesPerDay) / baselineSalesPerDay) * 100)
      : null;

  const recLedger = computeHoursIntegrityLedger(recent, params.heroBaseStatus);
  const baseLedger = computeHoursIntegrityLedger(baseline, params.heroBaseStatus);
  const recentSalesPerHour = recLedger.salesPerHour;
  const baselineSalesPerHour = baseLedger.salesPerHour;
  const salesPerHourDeltaPct =
    recentSalesPerHour != null && baselineSalesPerHour != null && baselineSalesPerHour > 0
      ? Math.round(((recentSalesPerHour - baselineSalesPerHour) / baselineSalesPerHour) * 100)
      : null;

  const recentAvgTb = recSales > 0 ? Math.round(recTb / recSales) : null;
  const baselineAvgTb = baseSales > 0 ? Math.round(baseTb / baseSales) : null;
  const avgTbDeltaPct =
    recentAvgTb != null && baselineAvgTb != null && baselineAvgTb > 0
      ? Math.round(((recentAvgTb - baselineAvgTb) / baselineAvgTb) * 100)
      : null;

  const primaryDelta = salesPerHourDeltaPct ?? salesPerDayDeltaPct ?? 0;
  let direction: MomentumDirection = 'stable';
  let directionLabel = 'Stabil utveckling';
  if (primaryDelta >= 10) {
    direction = 'improving';
    directionLabel = 'Förbättrad prestation';
  } else if (primaryDelta <= -10) {
    direction = 'declining';
    directionLabel = 'Minskad prestation';
  }

  const summary =
    direction === 'improving'
      ? `${params.displayName} ökar med +${primaryDelta}% jämfört med egen baslinje (${baseline.length} dgr → ${recent.length} dgr).`
      : direction === 'declining'
        ? `${params.displayName} ligger ${primaryDelta}% under egen baslinje — se timmar och samtalsfrekvens.`
        : `${params.displayName} håller jämn nivå mot egen historik (${f1(recentSalesPerDay)} vs ${f1(baselineSalesPerDay)} sälj/dag).`;

  return {
    username: params.username,
    displayName: params.displayName,
    direction,
    directionLabel,
    recentDays: recent.length,
    baselineDays: baseline.length,
    recentWindowLabel,
    baselineWindowLabel,
    recentSalesPerDay,
    baselineSalesPerDay,
    salesPerDayDeltaPct,
    recentSalesPerHour,
    baselineSalesPerHour,
    salesPerHourDeltaPct,
    recentAvgTb,
    baselineAvgTb,
    avgTbDeltaPct,
    summary,
  };
}
