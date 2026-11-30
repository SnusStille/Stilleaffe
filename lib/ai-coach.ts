import type { AiCoachStatus, DailyFocus, Entry, Goals, HeroBaseVerificationStatus, MonthlyGoalRow, PublicEntry, TeamMember } from '@/lib/types';
import {
  buildBenchmarks,
  buildHourlyPerformanceMatrix,
  computeAdaptiveFunnel,
  computeSalesPerHourSummary,
} from '@/lib/analytics';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { workdaysInMonth, remainingWorkdays, monthLabel, monthOf, todayISO, fmt, fmtMoney, f1 } from '@/lib/calc';

export type AiCoachCategory = 'prep' | 'reflect' | 'improve' | 'goals' | 'history';

export type AiCoachPromptSuggestion = {
  id: string;
  title: string;
  prompt: string;
  category: AiCoachCategory;
  categoryLabel: string;
};

export const AI_COACH_SUGGESTIONS: AiCoachPromptSuggestion[] = [
  {
    id: 'morning-prep',
    title: 'Förberedelser inför arbetsdagen',
    prompt: 'Skapa en konkret morgonplan utifrån mina aktuella mål, kvarvarande arbetsdagar och mitt nuvarande tempo per dag.',
    category: 'prep',
    categoryLabel: 'Morgonprep',
  },
  {
    id: 'day-reflect',
    title: 'Reflektion över dagens resultat',
    prompt: 'Utvärdera dagens sälj, snitt-TB och aktivitetsdata mot mitt 30-dagars snitt — vad fungerade och vad ska jag justera imorgon?',
    category: 'reflect',
    categoryLabel: 'Reflektion',
  },
  {
    id: 'improve-areas',
    title: 'Förbättringsområden & fokus',
    prompt: 'Identifiera mina två största förbättringsområden i konvertering, snitt-TB eller timproduktivitet baserat enbart på verifierad data.',
    category: 'improve',
    categoryLabel: 'Förbättring',
  },
  {
    id: 'goal-followup',
    title: 'Personliga mål & uppföljning',
    prompt: 'Gör en realistisk uppföljning av mitt månadsmål för både antal sälj och TB, inklusive vad som krävs varje kvarvarande arbetsdag.',
    category: 'goals',
    categoryLabel: 'Måluppföljning',
  },
  {
    id: 'history-analysis',
    title: 'Analys av historiska resultat',
    prompt: 'Jämför mina senaste 30 dagar mot föregående 30-dagarsperiod och lyft fram mina starkaste veckodagar och tidpunkter.',
    category: 'history',
    categoryLabel: 'Historik',
  },
];

export const AI_COACH_ROADMAP = [
  {
    id: 'morning-brief',
    title: 'Personlig morgonbriefing & dagsprepp',
    description: 'Automatisk sammanfattning av gårdagens rytm, veckomål och ett konkret fokusförslag före första samtalet.',
    eta: 'Nästa API-steg',
  },
  {
    id: 'call-coach',
    title: 'Samtalsanalys & invändningsstöd',
    description: 'Strukturerad återkoppling på svarsfrekvens, behovsanalys och vanliga invändningar kopplad till dina faktiska siffror.',
    eta: 'Kommande API',
  },
  {
    id: 'history-coach',
    title: 'Automatisk trend- & målcoaching',
    description: 'Löpande uppföljning av utvecklingsmål över tid med simulering av konvertering, snitt-TB och veckorytm.',
    eta: 'Kommande API',
  },
] as const;

export type AiCoachFocusRecommendation = {
  id: string;
  area: 'Mål & takt' | 'Ekonomi & TB' | 'Aktivitet & telemetri' | 'Rytm & historik';
  title: string;
  detail: string;
  tone: 'mint' | 'ice' | 'gold' | 'slate';
};

export type AiCoachContextSummary = {
  scopeLabel: string;
  isTeamAggregate: boolean;
  monthKey: string;
  monthLabelText: string;
  loggedDaysInMonth: number;
  remainingWorkdays: number;
  sales: number;
  salesTarget: number;
  salesPct: number;
  remainingSales: number;
  neededSalesPerDay: number | null;
  tb: number;
  tbTarget: number;
  tbPct: number;
  avgTbPerSale: number | null;
  avgSalesPerEntry: number | null;
  salesPerHour: number | null;
  hoursSourceLabel: string;
  conversionPct: number | null;
  hasReliableConversion: boolean;
  recent30dSalesPerDay: number | null;
  salesPerDayDeltaPct: number | null;
  bestWeekdayLabel: string | null;
  bestWeekdayAvg: number | null;
  peakHourLabel: string | null;
  todaySales: number | null;
  todayFocusText: string | null;
  recommendations: AiCoachFocusRecommendation[];
  contextBriefText: string;
};

/**
 * Builds an RBAC-safe, zero-fabrication coaching context strictly from verified user/team data.
 * - Sellers only ever receive their own entries and personal daily focus.
 * - Managers receive only aggregate/public numeric KPIs (never private seller notes, moods, ratings, or personal daily focus).
 */
export function buildAiCoachContext(params: {
  viewerRole: 'seller' | 'manager';
  viewerUsername: string;
  viewerDisplayName: string;
  subjectUsername?: string; // 'team' (manager default) or seller username
  myEntries: Entry[];
  teamMembers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  goalsByUser: Record<string, Goals>;
  dailyFocusToday: DailyFocus | null;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): AiCoachContextSummary {
  const {
    viewerRole,
    viewerUsername,
    viewerDisplayName,
    subjectUsername,
    myEntries,
    teamMembers,
    monthlyGoals,
    goalsByUser,
    dailyFocusToday,
    heroBaseStatus,
    today = todayISO(),
  } = params;

  const monthKey = monthOf(today);
  const monthLabelText = monthLabel(monthKey);
  const resolvedGoals = resolveMonthGoals(monthlyGoals, monthKey, teamMembers, goalsByUser);

  const sellers = teamMembers.filter((m) => m.role === 'seller');
  const isManager = viewerRole === 'manager';
  const requestedScope = isManager ? (subjectUsername || 'team') : viewerUsername;
  const isTeamAggregate = isManager && requestedScope === 'team';

  const targetSeller = isManager && !isTeamAggregate
    ? sellers.find((s) => s.username === requestedScope) || sellers[0] || null
    : null;

  // Enforce strict RBAC scoping
  const rawEntries: (Entry | PublicEntry)[] = !isManager
    ? myEntries
    : isTeamAggregate
      ? sellers.flatMap((s) => s.entries || [])
      : targetSeller?.entries || [];

  // Strip private seller fields (note, mood, rating) whenever manager inspects seller/team data
  const scopedEntries: Entry[] = rawEntries.map((e) =>
    isManager
      ? ({ ...e, note: '', mood: null, rating: null, tags: [] } as Entry)
      : (e as Entry),
  );

  const scopeLabel = !isManager
    ? viewerDisplayName
    : isTeamAggregate
      ? 'Hela teamet (aggregerat)'
      : `${targetSeller?.display_name || requestedScope} (offentliga KPI:er)`;

  const monthEntries = scopedEntries.filter((e) => monthOf(e.entry_date) === monthKey && e.entry_date <= today);
  const sales = monthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const tb = monthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const targetObj = isTeamAggregate
    ? resolvedGoals.team
    : resolvedGoals.personal[!isManager ? viewerUsername : targetSeller?.username || viewerUsername] || {
        sales_target: 140,
        tb_target: 60000,
      };

  const salesTarget = Math.max(0, Number(targetObj.sales_target || 0));
  const tbTarget = Math.max(0, Number(targetObj.tb_target || 0));
  const salesPct = salesTarget > 0 ? Math.round((sales / salesTarget) * 100) : 0;
  const tbPct = tbTarget > 0 ? Math.round((tb / tbTarget) * 100) : 0;
  const remainingSales = Math.max(0, salesTarget - sales);

  const remainingWorkdaysCount = remainingWorkdays(today);
  const totalWorkdays = Math.max(1, workdaysInMonth(monthKey));
  const neededSalesPerDay =
    remainingSales > 0 && remainingWorkdaysCount > 0
      ? Math.round((remainingSales / remainingWorkdaysCount) * 10) / 10
      : remainingSales === 0 && salesTarget > 0
        ? 0
        : null;

  const loggedDaysSet = new Set(monthEntries.map((e) => e.entry_date));
  const loggedDaysInMonth = loggedDaysSet.size;
  const avgTbPerSale = sales > 0 ? Math.round(tb / sales) : null;

  const hourSummary = computeSalesPerHourSummary({ entries: monthEntries, heroBaseStatus });
  const funnel = computeAdaptiveFunnel(monthEntries);
  const benchmarks = buildBenchmarks(scopedEntries, today);
  const matrix = buildHourlyPerformanceMatrix({ entries: scopedEntries, metric: 'sales' });

  const todayRows = monthEntries.filter((e) => e.entry_date === today);
  const todaySales = todayRows.length > 0 ? todayRows.reduce((s, e) => s + Number(e.sales || 0), 0) : null;

  // Strictly private to the seller themselves — never shown to managers
  const todayFocusText =
    !isManager && dailyFocusToday?.focus_date === today
      ? (dailyFocusToday.focus_area || dailyFocusToday.goal_text || null)
      : null;

  // Build factual, prioritized focus suggestions
  const recommendations: AiCoachFocusRecommendation[] = [];

  if (salesTarget > 0) {
    if (remainingSales === 0) {
      recommendations.push({
        id: 'goal-hit',
        area: 'Mål & takt',
        title: `Månadsmålet på ${fmt(salesTarget)} sälj är nått`,
        detail: `Fokusera på snitt-TB per affär${avgTbPerSale != null ? ` (${fmtMoney(avgTbPerSale)} idag)` : ''} under resterande ${remainingWorkdaysCount} arbetsdagar.`,
        tone: 'mint',
      });
    } else if (neededSalesPerDay != null) {
      const dailyTarget = Math.round((salesTarget / totalWorkdays) * 10) / 10;
      const gapHigh = benchmarks.salesPerDay != null && neededSalesPerDay > benchmarks.salesPerDay * 1.15;
      recommendations.push({
        id: 'goal-pace',
        area: 'Mål & takt',
        title: `${f1(neededSalesPerDay)} sälj/dag krävs för att nå ${fmt(salesTarget)}`,
        detail: gapHigh
          ? `${fmt(remainingSales)} sälj kvar på ${remainingWorkdaysCount} arbetsdagar — ligger över ditt 30d-snitt (${f1(benchmarks.salesPerDay || 0)}/dag). Prioritera extra aktivitet tidigt på passet.`
          : `${fmt(remainingSales)} sälj kvar på ${remainingWorkdaysCount} arbetsdagar (ordinarie dagstakt är ${f1(dailyTarget)}/dag).`,
        tone: gapHigh ? 'gold' : 'ice',
      });
    }
  }

  if (!funnel.hasReliableSample) {
    recommendations.push({
      id: 'telemetry-missing',
      area: 'Aktivitet & telemetri',
      title: 'Logga samtal & kontakter för konverteringsanalys',
      detail: 'Minst 5 samtal eller 3 kontakter behövs i perioden innan svars- och stängningsgrad kan analyseras tillförlitligt.',
      tone: 'slate',
    });
  } else if (funnel.overallCloseRatePct != null) {
    recommendations.push({
      id: 'conversion-real',
      area: 'Aktivitet & telemetri',
      title: `${funnel.overallCloseRatePct}% konvertering i urvalet`,
      detail: funnel.contactAnswerRatePct != null
        ? `Svarsfrekvens ${funnel.contactAnswerRatePct}% · avslut på kontakter ${funnel.contactCloseRatePct ?? '—'}%.`
        : `Baserad på ${funnel.telemetryDays} dag${funnel.telemetryDays === 1 ? '' : 'ar'} med loggad samtalsvolym.`,
      tone: 'ice',
    });
  }

  if (hourSummary.salesPerHour == null) {
    recommendations.push({
      id: 'hours-missing',
      area: 'Ekonomi & TB',
      title: 'Arbetade timmar saknas i månaden',
      detail: 'Fyll i arbetade timmar vid registrering (eller synka HeroBase03) för att låsa upp TB/h och sälj/h.',
      tone: 'slate',
    });
  } else {
    recommendations.push({
      id: 'hours-real',
      area: 'Ekonomi & TB',
      title: `${f1(hourSummary.salesPerHour)} sälj/h · ${hourSummary.tbPerHour != null ? fmtMoney(hourSummary.tbPerHour) : '—'}/h`,
      detail: `${hourSummary.sourceLabel} (${hourSummary.coverageDays} av ${monthEntries.length} registrerade dagar).`,
      tone: 'mint',
    });
  }

  if (matrix.bestWeekdayByEntries) {
    recommendations.push({
      id: 'rhythm-history',
      area: 'Rytm & historik',
      title: `Starkaste historiska veckodag: ${matrix.bestWeekdayByEntries.label}`,
      detail: `Snitt ${f1(matrix.bestWeekdayByEntries.avgSales)} sälj/dag över ${matrix.bestWeekdayByEntries.days} registrerade pass.${matrix.peakSlot ? ` Toppfönster: ${matrix.peakSlot.weekdayLabel} kl ${matrix.peakSlot.hourLabel}.` : ''}`,
      tone: 'mint',
    });
  }

  const briefLines = [
    `LABEL LAB · COACHING-UNDERLAG (${monthLabelText})`,
    `Vy: ${scopeLabel}`,
    `Resultat: ${fmt(sales)} / ${fmt(salesTarget)} sälj (${salesPct}%) · ${fmtMoney(tb)} / ${fmtMoney(tbTarget)} TB (${tbPct}%)`,
    `Loggade dagar i månaden: ${loggedDaysInMonth} · Kvarvarande arbetsdagar: ${remainingWorkdaysCount}`,
    avgTbPerSale != null ? `Snitt-TB per affär: ${fmtMoney(avgTbPerSale)}` : 'Snitt-TB per affär: saknas',
    hourSummary.avgSalesPerEntry != null ? `Snitt per registrering: ${f1(hourSummary.avgSalesPerEntry)} sälj` : 'Snitt per registrering: saknas',
    hourSummary.salesPerHour != null ? `Sälj per timme (${hourSummary.sourceLabel}): ${f1(hourSummary.salesPerHour)}` : 'Sälj per timme: saknar timdata',
    funnel.hasReliableSample && funnel.overallCloseRatePct != null
      ? `Konvertering: ${funnel.overallCloseRatePct}%`
      : 'Konvertering: ej tillräckligt samtalsunderlag ännu',
    benchmarks.salesPerDay != null
      ? `30-dagars takt: ${f1(benchmarks.salesPerDay)} sälj/dag${benchmarks.salesPerDayDeltaPct != null ? ` (${benchmarks.salesPerDayDeltaPct > 0 ? '+' : ''}${benchmarks.salesPerDayDeltaPct}% vs föregående 30d)` : ''}`
      : '30-dagars takt: otillräcklig historik',
    todayFocusText ? `Dagens personliga fokus: "${todayFocusText}"` : null,
  ].filter(Boolean);

  return {
    scopeLabel,
    isTeamAggregate,
    monthKey,
    monthLabelText,
    loggedDaysInMonth,
    remainingWorkdays: remainingWorkdaysCount,
    sales,
    salesTarget,
    salesPct,
    remainingSales,
    neededSalesPerDay,
    tb,
    tbTarget,
    tbPct,
    avgTbPerSale,
    avgSalesPerEntry: hourSummary.avgSalesPerEntry,
    salesPerHour: hourSummary.salesPerHour,
    hoursSourceLabel: hourSummary.sourceLabel,
    conversionPct: funnel.hasReliableSample ? funnel.overallCloseRatePct : null,
    hasReliableConversion: funnel.hasReliableSample,
    recent30dSalesPerDay: benchmarks.salesPerDay,
    salesPerDayDeltaPct: benchmarks.salesPerDayDeltaPct,
    bestWeekdayLabel: matrix.bestWeekdayByEntries?.label || null,
    bestWeekdayAvg: matrix.bestWeekdayByEntries?.avgSales || null,
    peakHourLabel: matrix.peakSlot ? `${matrix.peakSlot.weekdayLabel} ${matrix.peakSlot.hourLabel}` : null,
    todaySales,
    todayFocusText,
    recommendations: recommendations.slice(0, 4),
    contextBriefText: briefLines.join('\n'),
  };
}

/**
 * Clean future integration status hook for Label Lab AI Coach.
 * Note: Intentionally stays explicitly disconnected (`connected: false`) until
 * AI Coach API hookup is activated in the next phase — never fabricates AI answers.
 */
export function getAiCoachStatus(): AiCoachStatus {
  return {
    connected: false,
    provider: 'Anthropic Claude (förberedd)',
    model: null,
    reason: 'AI-integrationen är ännu inte ansluten. API-koppling läggs till i nästa steg.',
  };
}
