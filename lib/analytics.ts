import {
  addDays,
  isWorkday,
  monthBounds,
  monthLabel,
  monthOf,
  parseISO,
  pct,
  previousMonthKey,
  todayISO,
} from './calc';
import type {
  Entry,
  Goals,
  HeroBaseVerificationStatus,
  MonthlyGoalRow,
  PublicEntry,
  TeamMember,
} from './types';
import { resolveMonthGoals } from './monthly-goals';

/* ------------------------------------------------------------------
 * 1. Monthly Forecast (pace-based, honest minimum sample threshold)
 * ------------------------------------------------------------------ */
export type ForecastConfidence = 'insufficient' | 'medium' | 'high';
export type ForecastStatus = 'insufficient' | 'achieved' | 'ahead' | 'on_pace' | 'behind';

export type MonthlyForecast = {
  reliable: boolean;
  confidence: ForecastConfidence;
  status: ForecastStatus;
  loggedDays: number;
  effectiveDays: number;
  totalWorkdays: number;
  remainingWorkdays: number;
  currentSales: number;
  currentTb: number;
  targetSales: number;
  targetTb: number;
  projectedSales: number | null;
  projectedTb: number | null;
  salesForecastPct: number | null;
  tbForecastPct: number | null;
  paceSalesPerDay: number | null;
  paceTbPerDay: number | null;
  neededSalesPerDay: number | null;
  neededTbPerDay: number | null;
  note: string;
};

export function computeMonthlyForecast(params: {
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek'>[];
  currentSales: number;
  currentTb: number;
  targetSales: number;
  targetTb: number;
  elapsedWorkdays: number;
  totalWorkdays: number;
  remainingWorkdays: number;
}): MonthlyForecast {
  const {
    entries,
    currentSales,
    currentTb,
    targetSales,
    targetTb,
    elapsedWorkdays,
    totalWorkdays,
    remainingWorkdays,
  } = params;

  const distinctDays = new Set(entries.map((e) => e.entry_date)).size;
  const safeTotal = Math.max(1, totalWorkdays);
  const effectiveDays = Math.max(distinctDays, elapsedWorkdays);

  const remainingSales = Math.max(0, targetSales - currentSales);
  const remainingTb = Math.max(0, targetTb - currentTb);
  const neededSalesPerDay =
    remainingSales <= 0
      ? 0
      : remainingWorkdays > 0
        ? Math.round((remainingSales / remainingWorkdays) * 10) / 10
        : null;
  const neededTbPerDay =
    remainingTb <= 0
      ? 0
      : remainingWorkdays > 0
        ? Math.round(remainingTb / remainingWorkdays)
        : null;

  if (distinctDays < 2 || effectiveDays <= 0) {
    return {
      reliable: false,
      confidence: 'insufficient',
      status: targetSales > 0 && currentSales >= targetSales ? 'achieved' : 'insufficient',
      loggedDays: distinctDays,
      effectiveDays,
      totalWorkdays: safeTotal,
      remainingWorkdays,
      currentSales,
      currentTb,
      targetSales,
      targetTb,
      projectedSales: null,
      projectedTb: null,
      salesForecastPct: null,
      tbForecastPct: null,
      paceSalesPerDay: null,
      paceTbPerDay: null,
      neededSalesPerDay,
      neededTbPerDay,
      note: 'Prognos aktiveras efter minst 2 loggade dagar i månaden.',
    };
  }

  const paceSalesPerDay = currentSales / effectiveDays;
  const paceTbPerDay = currentTb / effectiveDays;
  const projectedSales = Math.round(paceSalesPerDay * safeTotal);
  const projectedTb = Math.round(paceTbPerDay * safeTotal);
  const salesForecastPct = targetSales > 0 ? Math.round((projectedSales / targetSales) * 100) : null;
  const tbForecastPct = targetTb > 0 ? Math.round((projectedTb / targetTb) * 100) : null;
  const confidence: ForecastConfidence = distinctDays >= 6 ? 'high' : 'medium';

  let status: ForecastStatus = 'on_pace';
  if (targetSales > 0 && currentSales >= targetSales) {
    status = 'achieved';
  } else if (salesForecastPct != null) {
    if (salesForecastPct >= 103) status = 'ahead';
    else if (salesForecastPct >= 95) status = 'on_pace';
    else status = 'behind';
  }

  const note =
    confidence === 'high'
      ? `Baserat på ${distinctDays} loggade dagar (${Math.round(paceSalesPerDay * 10) / 10} sälj/dag i snitt).`
      : `Preliminär prognos från ${distinctDays} loggade dagar — stabiliseras efter 6 dagar.`;

  return {
    reliable: true,
    confidence,
    status,
    loggedDays: distinctDays,
    effectiveDays,
    totalWorkdays: safeTotal,
    remainingWorkdays,
    currentSales,
    currentTb,
    targetSales,
    targetTb,
    projectedSales,
    projectedTb,
    salesForecastPct,
    tbForecastPct,
    paceSalesPerDay: Math.round(paceSalesPerDay * 10) / 10,
    paceTbPerDay: Math.round(paceTbPerDay),
    neededSalesPerDay,
    neededTbPerDay,
    note,
  };
}

/* ------------------------------------------------------------------
 * 2. Team vs Me (personal performance vs active sellers' average)
 * ------------------------------------------------------------------ */
export type SellerSnapshot = {
  username: string;
  displayName: string;
  sales: number;
  tb: number;
  hours: number;
  loggedDays: number;
  salesPerHour: number | null;
  avgTbPerSale: number | null;
};

export type TeamVsMeSummary = {
  multiSeller: boolean;
  activeSellersCount: number;
  totalTeamSellers: number;
  myRank: number | null;
  me: SellerSnapshot;
  teamTotals: { sales: number; tb: number; hours: number };
  teamAvg: {
    sales: number;
    tb: number;
    hours: number;
    salesPerHour: number | null;
    avgTbPerSale: number | null;
  };
  salesDeltaPct: number | null;
  tbDeltaPct: number | null;
  salesPerHourDeltaPct: number | null;
  shareOfTeamSalesPct: number | null;
  shareOfTeamTbPct: number | null;
};

function deltaRatioPct(curr: number | null, baseline: number | null): number | null {
  if (curr == null || baseline == null || baseline <= 0) return null;
  return Math.round(((curr - baseline) / baseline) * 100);
}

export function computeTeamVsMe(params: {
  subjectUsername: string;
  members: TeamMember[];
  start: string;
  end: string;
}): TeamVsMeSummary {
  const { subjectUsername, members, start, end } = params;
  const sellers = members.filter((m) => m.role === 'seller');
  const pool = sellers.length > 0 ? sellers : members;

  const snapshots: SellerSnapshot[] = pool.map((m) => {
    const inPeriod = m.entries.filter((e) => e.entry_date >= start && e.entry_date <= end);
    const sales = inPeriod.reduce((s, e) => s + Number(e.sales || 0), 0);
    const tb = inPeriod.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const hourRows = inPeriod.filter((e) => e.hours != null && Number(e.hours) > 0);
    const hours = hourRows.reduce((s, e) => s + Number(e.hours || 0), 0);
    const salesInHourRows = hourRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    return {
      username: m.username,
      displayName: m.display_name,
      sales,
      tb,
      hours,
      loggedDays: inPeriod.length,
      salesPerHour: hours > 0 ? Math.round((salesInHourRows / hours) * 10) / 10 : null,
      avgTbPerSale: sales > 0 ? Math.round(tb / sales) : null,
    };
  });

  const active = snapshots.filter((s) => s.loggedDays > 0 || s.sales > 0 || s.tb > 0);
  const avgDivisor = Math.max(1, active.length || snapshots.length);

  const meSnap =
    snapshots.find((s) => s.username === subjectUsername) ||
    snapshots[0] || {
      username: subjectUsername,
      displayName: subjectUsername,
      sales: 0,
      tb: 0,
      hours: 0,
      loggedDays: 0,
      salesPerHour: null,
      avgTbPerSale: null,
    };

  const totalSales = snapshots.reduce((s, x) => s + x.sales, 0);
  const totalTb = snapshots.reduce((s, x) => s + x.tb, 0);
  const totalHours = snapshots.reduce((s, x) => s + x.hours, 0);
  const totalSalesInHourRows = pool.reduce((sum, m) => {
    const inPeriod = m.entries.filter(
      (e) => e.entry_date >= start && e.entry_date <= end && e.hours != null && Number(e.hours) > 0,
    );
    return sum + inPeriod.reduce((s, e) => s + Number(e.sales || 0), 0);
  }, 0);

  const avgSales = Math.round((totalSales / avgDivisor) * 10) / 10;
  const avgTb = Math.round(totalTb / avgDivisor);
  const avgHours = Math.round((totalHours / avgDivisor) * 10) / 10;
  const avgSalesPerHour = totalHours > 0 ? Math.round((totalSalesInHourRows / totalHours) * 10) / 10 : null;
  const avgTbPerSale = totalSales > 0 ? Math.round(totalTb / totalSales) : null;

  const multiSeller = active.length >= 2;
  const ranked = snapshots.slice().sort((a, b) => b.sales - a.sales || b.tb - a.tb);
  const rankIdx = ranked.findIndex((s) => s.username === meSnap.username);

  return {
    multiSeller,
    activeSellersCount: active.length,
    totalTeamSellers: pool.length,
    myRank: multiSeller && rankIdx >= 0 ? rankIdx + 1 : null,
    me: meSnap,
    teamTotals: { sales: totalSales, tb: totalTb, hours: Math.round(totalHours * 10) / 10 },
    teamAvg: {
      sales: avgSales,
      tb: avgTb,
      hours: avgHours,
      salesPerHour: avgSalesPerHour,
      avgTbPerSale,
    },
    salesDeltaPct: multiSeller ? deltaRatioPct(meSnap.sales, avgSales) : null,
    tbDeltaPct: multiSeller ? deltaRatioPct(meSnap.tb, avgTb) : null,
    salesPerHourDeltaPct: multiSeller ? deltaRatioPct(meSnap.salesPerHour, avgSalesPerHour) : null,
    shareOfTeamSalesPct: totalSales > 0 ? Math.round((meSnap.sales / totalSales) * 100) : null,
    shareOfTeamTbPct: totalTb > 0 ? Math.round((meSnap.tb / totalTb) * 100) : null,
  };
}

/* ------------------------------------------------------------------
 * 3. Sales per Hour + Verified HeroBase Telemetry
 * ------------------------------------------------------------------ */
export type TimeSourceMode = 'herobase_verified' | 'manual_hours' | 'missing';

export type SalesPerHourSummary = {
  sourceMode: TimeSourceMode;
  heroBaseConfigured: boolean;
  syncedEntriesCount: number;
  entriesCount: number;
  coverageDays: number;
  isPartialCoverage: boolean;
  workedHours: number | null;
  readyHours: number | null;
  readySalesPerHour: number | null;
  readyTbPerHour: number | null;
  readyCoverageDays: number;
  manualHours: number | null;
  manualSalesPerHour: number | null;
  manualTbPerHour: number | null;
  manualCoverageDays: number;
  activeTalkHours: number | null;
  pauseMinutes: number | null;
  sales: number;
  tb: number;
  avgSalesPerEntry: number | null;
  avgTbPerEntry: number | null;
  salesPerHour: number | null;
  tbPerHour: number | null;
  salesPerTalkHour: number | null;
  callsPerHour: number | null;
  contactsPerHour: number | null;
  sourceLabel: string;
};

export function computeSalesPerHourSummary(params: {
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
  >[];
  heroBaseStatus?: HeroBaseVerificationStatus;
}): SalesPerHourSummary {
  const { entries, heroBaseStatus } = params;
  const entriesCount = entries.length;
  const sales = entries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const tb = entries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  const avgSalesPerEntry = entriesCount > 0 ? Math.round((sales / entriesCount) * 10) / 10 : null;
  const avgTbPerEntry = entriesCount > 0 ? Math.round(tb / entriesCount) : null;

  const syncedEntries = entries.filter((e) => Boolean(e.herobase_synced_at));
  const heroBaseConfigured = Boolean(heroBaseStatus?.configured);

  // Strictly separate verified HeroBase Ready-time rows vs manually logged work-hour rows
  const readyRows = entries.filter(
    (e) => Boolean(e.herobase_synced_at) && e.logged_in_minutes != null && Number(e.logged_in_minutes) > 0,
  );
  const manualRows = entries.filter((e) => e.hours != null && Number(e.hours) > 0);
  const talkRows = entries.filter((e) => e.active_talk_minutes != null && Number(e.active_talk_minutes) > 0);
  const pauseRows = entries.filter((e) => e.pause_minutes != null);

  const readyMinutes = readyRows.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0);
  const readyHours = readyRows.length > 0 && readyMinutes > 0 ? Math.round((readyMinutes / 60) * 10) / 10 : null;
  const readySales = readyRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const readyTb = readyRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const readySalesPerHour =
    readyHours && readyMinutes > 0 ? Math.round((readySales / (readyMinutes / 60)) * 100) / 100 : null;
  const readyTbPerHour = readyHours && readyMinutes > 0 ? Math.round(readyTb / (readyMinutes / 60)) : null;

  const manualHoursSum = manualRows.reduce((s, e) => s + Number(e.hours || 0), 0);
  const manualHours = manualRows.length > 0 && manualHoursSum > 0 ? Math.round(manualHoursSum * 10) / 10 : null;
  const manualSales = manualRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const manualTb = manualRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const manualSalesPerHour =
    manualHoursSum > 0 ? Math.round((manualSales / manualHoursSum) * 100) / 100 : null;
  const manualTbPerHour = manualHoursSum > 0 ? Math.round(manualTb / manualHoursSum) : null;

  const talkMinutes = talkRows.reduce((s, e) => s + Number(e.active_talk_minutes || 0), 0);
  const talkHours = talkRows.length > 0 && talkMinutes > 0 ? Math.round((talkMinutes / 60) * 10) / 10 : null;
  const talkSales = talkRows.reduce((s, e) => s + Number(e.sales || 0), 0);

  const pauseMinutesSum = pauseRows.reduce((s, e) => s + Number(e.pause_minutes || 0), 0);

  const verifiedHeroHours = heroBaseConfigured && syncedEntries.length > 0 && (readyRows.length > 0 || manualRows.length > 0);
  const useReadyAsPrimary = verifiedHeroHours && readyRows.length > 0 && readyHours != null;

  const primaryRows = useReadyAsPrimary ? readyRows : manualRows;
  const primaryHoursExact = useReadyAsPrimary ? readyMinutes / 60 : manualHoursSum;
  const workedHours = useReadyAsPrimary ? readyHours : manualHours;

  const primarySalesPerHour = useReadyAsPrimary ? readySalesPerHour : manualSalesPerHour;
  const primaryTbPerHour = useReadyAsPrimary ? readyTbPerHour : manualTbPerHour;

  // Calls / contacts per hour only over rows that have BOTH primary time AND calls/contacts
  const callHourRows = primaryRows.filter((e) => e.calls != null && Number(e.calls) > 0);
  const callHourExact = useReadyAsPrimary
    ? callHourRows.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0) / 60
    : callHourRows.reduce((s, e) => s + Number(e.hours || 0), 0);
  const matchedCalls = callHourRows.reduce((s, e) => s + Number(e.calls || 0), 0);

  const contactHourRows = primaryRows.filter((e) => e.contacts != null && Number(e.contacts) > 0);
  const contactHourExact = useReadyAsPrimary
    ? contactHourRows.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0) / 60
    : contactHourRows.reduce((s, e) => s + Number(e.hours || 0), 0);
  const matchedContacts = contactHourRows.reduce((s, e) => s + Number(e.contacts || 0), 0);

  const coverageDays = primaryRows.length;
  const isPartialCoverage = entriesCount > 0 && coverageDays > 0 && coverageDays < entriesCount;

  const sourceMode: TimeSourceMode = verifiedHeroHours
    ? 'herobase_verified'
    : manualHours != null && manualHours > 0
      ? 'manual_hours'
      : 'missing';

  const sourceLabel =
    sourceMode === 'herobase_verified'
      ? 'Verifierad HeroBase03-tid (Ready-tid)'
      : sourceMode === 'manual_hours'
        ? heroBaseConfigured
          ? 'Manuellt loggade arbetstimmar (ej HeroBase-synkad i perioden)'
          : 'Manuellt loggade arbetstimmar'
        : 'Inga arbetade timmar loggade i perioden';

  return {
    sourceMode,
    heroBaseConfigured,
    syncedEntriesCount: syncedEntries.length,
    entriesCount,
    coverageDays,
    isPartialCoverage,
    workedHours: primaryHoursExact > 0 ? workedHours : null,
    readyHours,
    readySalesPerHour,
    readyTbPerHour,
    readyCoverageDays: readyRows.length,
    manualHours,
    manualSalesPerHour,
    manualTbPerHour,
    manualCoverageDays: manualRows.length,
    activeTalkHours: talkHours,
    pauseMinutes: pauseRows.length > 0 ? Math.round(pauseMinutesSum) : null,
    sales,
    tb,
    avgSalesPerEntry,
    avgTbPerEntry,
    salesPerHour: primarySalesPerHour,
    tbPerHour: primaryTbPerHour,
    salesPerTalkHour: talkHours && talkMinutes > 0 ? Math.round((talkSales / (talkMinutes / 60)) * 100) / 100 : null,
    callsPerHour: callHourExact > 0 && matchedCalls > 0 ? Math.round((matchedCalls / callHourExact) * 10) / 10 : null,
    contactsPerHour:
      contactHourExact > 0 && matchedContacts > 0 ? Math.round((matchedContacts / contactHourExact) * 10) / 10 : null,
    sourceLabel,
  };
}

/* ------------------------------------------------------------------
 * 4. Hourly Performance Heatmap (MIT quantile thresholds + honest gaps)
 *    Patterns adapted from thilakbhat/heatmap-ui (MIT) & rutopio/shadcn-heatmap (MIT)
 * ------------------------------------------------------------------ */
export type HourlyMatrixCell = {
  weekday: number; // 0 = Mån .. 4 = Fre
  weekdayShort: string;
  hour: number; // 8 .. 18 (or wider if activity exists)
  hourLabel: string;
  sales: number;
  calls: number;
  contacts: number;
  observed: boolean;
  level: 0 | 1 | 2 | 3 | 4;
};

export type HourlyWeekdayRow = {
  weekday: number;
  short: string;
  label: string;
  cells: HourlyMatrixCell[];
  rowSales: number;
  rowCalls: number;
  rowContacts: number;
  dailyEntryCount: number;
  dailyAvgSales: number;
};

export type HourlyPerformanceMatrix = {
  hasHourlyData: boolean;
  hours: number[];
  rows: HourlyWeekdayRow[];
  hourTotals: { hour: number; hourLabel: string; sales: number; calls: number; observed: boolean }[];
  peakSlot: {
    weekdayLabel: string;
    hourLabel: string;
    sales: number;
    calls: number;
  } | null;
  bestWeekdayByEntries: {
    label: string;
    short: string;
    avgSales: number;
    days: number;
  } | null;
  observedSlotCount: number;
};

/** MIT pattern from thilakbhat/heatmap-ui: strictly ascending quantile band ceilings. */
export function quantileThresholds(values: readonly number[], bands = 4): number[] {
  const active = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (active.length === 0) return [];
  const thresholds: number[] = [];
  for (let band = 1; band < bands; band += 1) {
    const rank = Math.ceil((active.length * band) / bands) - 1;
    const candidate = active[Math.max(0, Math.min(active.length - 1, rank))];
    if (thresholds.length === 0 || candidate > thresholds[thresholds.length - 1]) {
      thresholds.push(candidate);
    }
  }
  const maximum = active[active.length - 1];
  if (thresholds.length === 0 || maximum > thresholds[thresholds.length - 1]) {
    thresholds.push(maximum);
  }
  return thresholds;
}

export function levelForQuantile(value: number, thresholds: readonly number[], levels = 4): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || thresholds.length === 0) return 0;
  const idx = thresholds.findIndex((t) => value <= t);
  const band = idx === -1 ? thresholds.length : idx + 1;
  return Math.max(1, Math.min(levels, Math.round((band / thresholds.length) * levels))) as 1 | 2 | 3 | 4;
}

const WEEKDAY_META = [
  { short: 'Mån', label: 'Måndag' },
  { short: 'Tis', label: 'Tisdag' },
  { short: 'Ons', label: 'Onsdag' },
  { short: 'Tor', label: 'Torsdag' },
  { short: 'Fre', label: 'Fredag' },
  { short: 'Lör', label: 'Lördag' },
  { short: 'Sön', label: 'Söndag' },
];

export type HourlyPerformanceMatrixWithSplit = HourlyPerformanceMatrix & {
  morningVsAfternoon: {
    morningSales: number;
    afternoonSales: number;
    morningCalls: number;
    afternoonCalls: number;
    strongerHalf: 'morning' | 'afternoon' | 'even' | null;
  };
};

export function buildHourlyPerformanceMatrix(params: {
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'hourly_sales'>[];
  metric?: 'sales' | 'calls' | 'conversion';
}): HourlyPerformanceMatrixWithSplit {
  const { entries, metric = 'sales' } = params;

  let minHour = 8;
  let maxHour = 17;
  let hasHourlyData = false;
  let hasWeekendHourly = false;

  const slotMap = new Map<string, { sales: number; calls: number; contacts: number; observed: boolean }>();
  const weekdayDaily = WEEKDAY_META.map((meta, idx) => ({
    weekday: idx,
    ...meta,
    days: 0,
    totalSales: 0,
  }));

  for (const e of entries) {
    const wd = (parseISO(e.entry_date).getUTCDay() + 6) % 7; // 0=Mon..6=Sun
    if (wd >= 0 && wd <= 6) {
      weekdayDaily[wd].days += 1;
      weekdayDaily[wd].totalSales += Number(e.sales || 0);
    }

    if (!e.hourly_sales || wd < 0 || wd > 6) continue;
    for (const [hrStr, bucket] of Object.entries(e.hourly_sales)) {
      const hr = Number(hrStr);
      if (!Number.isInteger(hr) || hr < 0 || hr > 23) continue;
      if ((bucket.calls || 0) <= 0 && (bucket.contacts || 0) <= 0 && (bucket.sales || 0) <= 0) continue;
      hasHourlyData = true;
      if (wd >= 5) hasWeekendHourly = true;
      if (hr < minHour) minHour = hr;
      if (hr > maxHour) maxHour = hr;
      const key = `${wd}::${hr}`;
      const cur = slotMap.get(key) || { sales: 0, calls: 0, contacts: 0, observed: false };
      cur.sales += Number(bucket.sales || 0);
      cur.calls += Number(bucket.calls || 0);
      cur.contacts += Number(bucket.contacts || 0);
      cur.observed = true;
      slotMap.set(key, cur);
    }
  }

  const activeWeekdayCount = hasWeekendHourly ? 7 : 5;
  const hours: number[] = [];
  for (let h = minHour; h <= maxHour; h++) hours.push(h);

  const metricValueOf = (val: { sales: number; calls: number }) =>
    metric === 'calls'
      ? val.calls
      : metric === 'conversion'
        ? val.calls > 0
          ? (val.sales / val.calls) * 100
          : 0
        : val.sales;

  const rawValues: number[] = [];
  for (const val of slotMap.values()) {
    rawValues.push(metricValueOf(val));
  }
  const thresholds = quantileThresholds(rawValues, 4);

  let peakSlot: HourlyPerformanceMatrix['peakSlot'] = null;
  let peakMetricScore = -1;
  let observedSlotCount = 0;
  let morningSales = 0;
  let afternoonSales = 0;
  let morningCalls = 0;
  let afternoonCalls = 0;

  const rows: HourlyWeekdayRow[] = WEEKDAY_META.slice(0, activeWeekdayCount).map((meta, wd) => {
    let rowSales = 0;
    let rowCalls = 0;
    let rowContacts = 0;
    const cells: HourlyMatrixCell[] = hours.map((hr) => {
      const data = slotMap.get(`${wd}::${hr}`);
      const observed = Boolean(data?.observed);
      const sales = data?.sales || 0;
      const calls = data?.calls || 0;
      const contacts = data?.contacts || 0;
      if (observed) {
        observedSlotCount += 1;
        if (hr < 12) {
          morningSales += sales;
          morningCalls += calls;
        } else {
          afternoonSales += sales;
          afternoonCalls += calls;
        }
      }
      rowSales += sales;
      rowCalls += calls;
      rowContacts += contacts;
      const metricVal = metricValueOf({ sales, calls });
      const level = observed ? levelForQuantile(metricVal, thresholds, 4) : 0;

      if (observed && metricVal > 0 && metricVal > peakMetricScore) {
        peakMetricScore = metricVal;
        peakSlot = {
          weekdayLabel: meta.label,
          hourLabel: `${String(hr).padStart(2, '0')}:00`,
          sales,
          calls,
        };
      }

      return {
        weekday: wd,
        weekdayShort: meta.short,
        hour: hr,
        hourLabel: `${String(hr).padStart(2, '0')}`,
        sales,
        calls,
        contacts,
        observed,
        level,
      };
    });

    const wdEntry = weekdayDaily[wd];
    return {
      weekday: wd,
      short: meta.short,
      label: meta.label,
      cells,
      rowSales,
      rowCalls,
      rowContacts,
      dailyEntryCount: wdEntry.days,
      dailyAvgSales: wdEntry.days > 0 ? Math.round((wdEntry.totalSales / wdEntry.days) * 10) / 10 : 0,
    };
  });

  const hourTotals = hours.map((hr) => {
    let sales = 0;
    let calls = 0;
    let observed = false;
    for (let wd = 0; wd < activeWeekdayCount; wd++) {
      const slot = slotMap.get(`${wd}::${hr}`);
      if (slot?.observed) {
        observed = true;
        sales += slot.sales;
        calls += slot.calls;
      }
    }
    return { hour: hr, hourLabel: `${String(hr).padStart(2, '0')}`, sales, calls, observed };
  });

  const bestWeekdayByEntries =
    weekdayDaily
      .slice(0, 5)
      .filter((w) => w.days > 0)
      .map((w) => ({
        label: w.label,
        short: w.short,
        avgSales: Math.round((w.totalSales / w.days) * 10) / 10,
        days: w.days,
      }))
      .sort((a, b) => b.avgSales - a.avgSales)[0] || null;

  const strongerHalf = !hasHourlyData
    ? null
    : morningSales > afternoonSales
      ? 'morning'
      : afternoonSales > morningSales
        ? 'afternoon'
        : 'even';

  return {
    hasHourlyData,
    hours,
    rows,
    hourTotals,
    peakSlot,
    bestWeekdayByEntries,
    observedSlotCount,
    morningVsAfternoon: {
      morningSales,
      afternoonSales,
      morningCalls,
      afternoonCalls,
      strongerHalf,
    },
  };
}

/* ------------------------------------------------------------------
 * 4b. Daily Sales Rhythm (Chronum-inspired intraday timeline)
 *     Strictly uses real observed hourly_sales timestamps — never invents data.
 * ------------------------------------------------------------------ */
export type DailyRhythmSlot = {
  hour: number;
  hourLabel: string;
  rangeLabel: string;
  sales: number;
  calls: number;
  contacts: number;
  observed: boolean;
  sharePct: number;
  heightPct: number;
  isPeak: boolean;
};

export type DailySalesRhythm = {
  slots: DailyRhythmSlot[];
  hasHourlyData: boolean;
  totalSalesInTimeline: number;
  totalCallsInTimeline: number;
  totalLoggedSales: number;
  untrackedSales: number;
  peakSlot: DailyRhythmSlot | null;
  morningSales: number;
  afternoonSales: number;
  morningPct: number | null;
  afternoonPct: number | null;
  strongerHalf: 'morning' | 'afternoon' | 'even' | null;
};

export function buildDailySalesRhythm(params: {
  entries: Pick<Entry, 'entry_date' | 'sales' | 'hourly_sales'>[];
}): DailySalesRhythm {
  const { entries } = params;
  const totalLoggedSales = entries.reduce((s, e) => s + Math.max(0, Number(e.sales || 0)), 0);

  let minHour = 8;
  let maxHour = 17;
  let hasHourlyData = false;
  const buckets = new Map<number, { sales: number; calls: number; contacts: number; observed: boolean }>();

  for (const e of entries) {
    if (!e.hourly_sales) continue;
    for (const [hrStr, bucket] of Object.entries(e.hourly_sales)) {
      const hr = Number(hrStr);
      if (!Number.isInteger(hr) || hr < 0 || hr > 23) continue;
      const s = Math.max(0, Number(bucket?.sales || 0));
      const c = Math.max(0, Number(bucket?.calls || 0));
      const ct = Math.max(0, Number(bucket?.contacts || 0));
      if (s <= 0 && c <= 0 && ct <= 0) continue;
      hasHourlyData = true;
      if (hr < minHour) minHour = hr;
      if (hr > maxHour) maxHour = hr;
      const cur = buckets.get(hr) || { sales: 0, calls: 0, contacts: 0, observed: false };
      cur.sales += s;
      cur.calls += c;
      cur.contacts += ct;
      cur.observed = true;
      buckets.set(hr, cur);
    }
  }

  let totalSalesInTimeline = 0;
  let totalCallsInTimeline = 0;
  let morningSales = 0;
  let afternoonSales = 0;
  let maxSalesInHour = 0;

  for (const [hr, b] of buckets.entries()) {
    totalSalesInTimeline += b.sales;
    totalCallsInTimeline += b.calls;
    if (b.sales > maxSalesInHour) maxSalesInHour = b.sales;
    if (hr < 12) morningSales += b.sales;
    else afternoonSales += b.sales;
  }

  const slots: DailyRhythmSlot[] = [];
  for (let hr = minHour; hr <= maxHour; hr++) {
    const b = buckets.get(hr);
    const sales = b?.sales || 0;
    const calls = b?.calls || 0;
    const contacts = b?.contacts || 0;
    const observed = Boolean(b?.observed);
    const h2 = String(hr).padStart(2, '0');
    const hNext = String((hr + 1) % 24).padStart(2, '0');
    const sharePct = totalSalesInTimeline > 0 && sales > 0 ? Math.round((sales / totalSalesInTimeline) * 100) : 0;
    const heightPct =
      sales > 0 && maxSalesInHour > 0
        ? Math.max(18, Math.round((sales / maxSalesInHour) * 100))
        : observed && calls > 0
          ? 10
          : 0;

    slots.push({
      hour: hr,
      hourLabel: h2,
      rangeLabel: `${h2}:00–${hNext}:00`,
      sales,
      calls,
      contacts,
      observed,
      sharePct,
      heightPct,
      isPeak: maxSalesInHour > 0 && sales === maxSalesInHour,
    });
  }

  // Pick single clearest peak (highest sales, tie-break earliest peak)
  let peakSlot: DailyRhythmSlot | null = null;
  for (const slot of slots) {
    if (slot.sales > 0 && (!peakSlot || slot.sales > peakSlot.sales)) {
      peakSlot = slot;
    }
  }
  const normalizedSlots = slots.map((s) => ({
    ...s,
    isPeak: Boolean(peakSlot && s.hour === peakSlot.hour && s.sales > 0),
  }));

  const untrackedSales = Math.max(0, totalLoggedSales - totalSalesInTimeline);
  const morningPct = totalSalesInTimeline > 0 ? Math.round((morningSales / totalSalesInTimeline) * 100) : null;
  const afternoonPct = totalSalesInTimeline > 0 ? 100 - (morningPct ?? 0) : null;
  const strongerHalf =
    totalSalesInTimeline <= 0
      ? null
      : morningSales > afternoonSales
        ? 'morning'
        : afternoonSales > morningSales
          ? 'afternoon'
          : 'even';

  return {
    slots: normalizedSlots,
    hasHourlyData,
    totalSalesInTimeline,
    totalCallsInTimeline,
    totalLoggedSales,
    untrackedSales,
    peakSlot,
    morningSales,
    afternoonSales,
    morningPct,
    afternoonPct,
    strongerHalf,
  };
}

/* ------------------------------------------------------------------
 * 5. Monthly Comparison (all historical months preserved)
 * ------------------------------------------------------------------ */
export type MonthlyComparisonRow = {
  monthKey: string;
  label: string;
  shortLabel: string;
  sales: number;
  tb: number;
  hours: number;
  loggedDays: number;
  salesPerDay: number | null;
  salesPerHour: number | null;
  avgTbPerSale: number | null;
  salesTarget: number;
  tbTarget: number;
  salesGoalPct: number;
  hitGoal: boolean;
  momSalesDeltaPct: number | null;
  momTbDeltaPct: number | null;
};

export type MonthlyComparisonSummary = {
  rowsChronological: MonthlyComparisonRow[];
  rowsNewestFirst: MonthlyComparisonRow[];
  selected: MonthlyComparisonRow;
  previous: MonthlyComparisonRow | null;
  historicalAvg: {
    monthsCount: number;
    avgSales: number;
    avgTb: number;
    avgSalesPerDay: number | null;
  } | null;
  vsPreviousSalesPct: number | null;
  vsPreviousTbPct: number | null;
  vsHistoricalAvgSalesPct: number | null;
};

export function buildMonthlyComparison(params: {
  entries: Pick<Entry, 'seller_username' | 'entry_date' | 'sales' | 'tb_sek' | 'hours'>[];
  monthlyGoals: MonthlyGoalRow[];
  team: TeamMember[];
  baselineByUser: Record<string, Goals>;
  scope: 'team' | string; // 'team' or seller username
  selectedMonth: string;
}): MonthlyComparisonSummary {
  const { entries, monthlyGoals, team, baselineByUser, scope, selectedMonth } = params;
  const sellerSet = new Set(team.filter((t) => t.role === 'seller').map((t) => t.username));

  const scopedEntries = entries.filter((e) =>
    scope === 'team' ? (sellerSet.size === 0 || sellerSet.has(e.seller_username)) : e.seller_username === scope,
  );

  const monthKeysSet = new Set<string>([selectedMonth, previousMonthKey(selectedMonth)]);
  for (const e of scopedEntries) monthKeysSet.add(monthOf(e.entry_date));

  const monthKeys = [...monthKeysSet].filter((mk) => /^\d{4}-\d{2}$/.test(mk)).sort();

  const grouped = new Map<
    string,
    { sales: number; tb: number; hours: number; hourSales: number; days: Set<string> }
  >();
  for (const e of scopedEntries) {
    const mk = monthOf(e.entry_date);
    let g = grouped.get(mk);
    if (!g) {
      g = { sales: 0, tb: 0, hours: 0, hourSales: 0, days: new Set() };
      grouped.set(mk, g);
    }
    g.sales += Number(e.sales || 0);
    g.tb += Number(e.tb_sek || 0);
    if (e.hours != null && Number(e.hours) > 0) {
      g.hours += Number(e.hours || 0);
      g.hourSales += Number(e.sales || 0);
    }
    g.days.add(e.entry_date);
  }

  // Only show months that actually have entries OR are selectedMonth/its previous month (avoid ghost empty months)
  const visibleKeys = monthKeys.filter(
    (mk) => mk === selectedMonth || (grouped.get(mk)?.days.size || 0) > 0,
  );

  const chronological: MonthlyComparisonRow[] = visibleKeys.map((mk, idx) => {
    const agg = grouped.get(mk) || { sales: 0, tb: 0, hours: 0, hourSales: 0, days: new Set<string>() };
    const resolved = resolveMonthGoals(monthlyGoals, mk, team, baselineByUser);
    const target =
      scope === 'team'
        ? resolved.team
        : resolved.personal[scope] || { sales_target: 140, tb_target: 60000 };
    const loggedDays = agg.days.size;
    const prevAgg = idx > 0 ? grouped.get(visibleKeys[idx - 1]) : null;
    const momSalesDeltaPct =
      prevAgg && prevAgg.sales > 0 ? Math.round(((agg.sales - prevAgg.sales) / prevAgg.sales) * 100) : null;
    const momTbDeltaPct =
      prevAgg && prevAgg.tb > 0 ? Math.round(((agg.tb - prevAgg.tb) / prevAgg.tb) * 100) : null;

    return {
      monthKey: mk,
      label: monthLabel(mk),
      shortLabel: monthLabel(mk, 'short'),
      sales: agg.sales,
      tb: agg.tb,
      hours: Math.round(agg.hours * 10) / 10,
      loggedDays,
      salesPerDay: loggedDays > 0 ? Math.round((agg.sales / loggedDays) * 10) / 10 : null,
      salesPerHour: agg.hours > 0 ? Math.round((agg.hourSales / agg.hours) * 10) / 10 : null,
      avgTbPerSale: agg.sales > 0 ? Math.round(agg.tb / agg.sales) : null,
      salesTarget: target.sales_target,
      tbTarget: target.tb_target,
      salesGoalPct: pct(agg.sales, target.sales_target),
      hitGoal: target.sales_target > 0 && agg.sales >= target.sales_target,
      momSalesDeltaPct,
      momTbDeltaPct,
    };
  });

  const selectedIdx = chronological.findIndex((r) => r.monthKey === selectedMonth);
  const selected = chronological[selectedIdx] || chronological[chronological.length - 1];
  const prevMonth = previousMonthKey(selectedMonth);
  const previous = chronological.find((r) => r.monthKey === prevMonth && r.loggedDays > 0) || null;

  const priorLogged = chronological.filter((r) => r.monthKey !== selectedMonth && r.loggedDays > 0);
  const historicalAvg =
    priorLogged.length > 0
      ? {
          monthsCount: priorLogged.length,
          avgSales: Math.round(priorLogged.reduce((s, r) => s + r.sales, 0) / priorLogged.length),
          avgTb: Math.round(priorLogged.reduce((s, r) => s + r.tb, 0) / priorLogged.length),
          avgSalesPerDay: (() => {
            const withDays = priorLogged.filter((r) => r.salesPerDay != null);
            return withDays.length
              ? Math.round((withDays.reduce((s, r) => s + (r.salesPerDay || 0), 0) / withDays.length) * 10) / 10
              : null;
          })(),
        }
      : null;

  return {
    rowsChronological: chronological,
    rowsNewestFirst: chronological.slice().reverse(),
    selected,
    previous,
    historicalAvg,
    vsPreviousSalesPct: previous ? deltaRatioPct(selected.sales, previous.sales) : null,
    vsPreviousTbPct: previous ? deltaRatioPct(selected.tb, previous.tb) : null,
    vsHistoricalAvgSalesPct: historicalAvg ? deltaRatioPct(selected.sales, historicalAvg.avgSales) : null,
  };
}

/* ------------------------------------------------------------------
 * 6. Adaptive Conversion Funnel (renders only stages with real data)
 *    Pattern adapted from dashboardcn/funnel-chart (MIT)
 * ------------------------------------------------------------------ */
export type FunnelStage = {
  id: 'calls' | 'contacts' | 'sales';
  label: string;
  value: number;
  widthPct: number;
  stepConversionPct: number | null;
  dropOffCount: number | null;
  subLabel: string;
  tone: 'slate' | 'ice' | 'mint';
};

export type AdaptiveFunnel = {
  mode: 'full' | 'calls_to_sales' | 'contacts_to_sales' | 'sales_only';
  stages: FunnelStage[];
  totalSales: number;
  matchedSales: number;
  totalTb: number;
  telemetryDays: number;
  totalEntriesCount: number;
  isPartialTelemetry: boolean;
  hasReliableSample: boolean;
  avgTbPerSale: number | null;
  tbPerCall: number | null;
  tbPerContact: number | null;
  usesAnsweredCallsFallback: boolean;
  overallCloseRatePct: number | null;
  contactAnswerRatePct: number | null;
  contactCloseRatePct: number | null;
  missingTelemetryReason: string | null;
};

export function computeAdaptiveFunnel(
  entries: Pick<Entry, 'sales' | 'tb_sek' | 'calls' | 'contacts' | 'answered_calls' | 'hours'>[],
): AdaptiveFunnel {
  const totalSales = entries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const totalTb = entries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const totalEntriesCount = entries.length;

  const callRows = entries.filter((e) => e.calls != null && Number(e.calls) > 0);
  const explicitContactRows = entries.filter((e) => e.contacts != null && Number(e.contacts) > 0);
  const answeredRows = entries.filter((e) => e.answered_calls != null && Number(e.answered_calls) > 0);

  const hasCalls = callRows.length > 0;
  const hasExplicitContacts = explicitContactRows.length > 0;
  const usesAnsweredCallsFallback = !hasExplicitContacts && answeredRows.length > 0;
  const hasContacts = hasExplicitContacts || usesAnsweredCallsFallback;
  const contactRows = hasExplicitContacts ? explicitContactRows : answeredRows;

  const totalCalls = callRows.reduce((s, e) => s + Number(e.calls || 0), 0);
  const totalContacts = contactRows.reduce(
    (s, e) => s + Number((hasExplicitContacts ? e.contacts : e.answered_calls) || 0),
    0,
  );

  // Pair numerators strictly to entries that actually have the matching denominator!
  const telemetryRows = hasCalls ? callRows : contactRows;
  const telemetryDays = telemetryRows.length;
  const isPartialTelemetry = totalEntriesCount > 0 && telemetryDays > 0 && telemetryDays < totalEntriesCount;

  const matchedSalesForCalls = callRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const matchedTbForCalls = callRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const matchedCallHours = callRows
    .filter((e) => e.hours != null && Number(e.hours) > 0)
    .reduce((s, e) => s + Number(e.hours || 0), 0);
  const matchedCallsInHours = callRows
    .filter((e) => e.hours != null && Number(e.hours) > 0)
    .reduce((s, e) => s + Number(e.calls || 0), 0);

  const matchedSalesForContacts = contactRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const matchedTbForContacts = contactRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  // Pair calls & contacts ONLY across rows where both are recorded when computing answer rate
  const bothCallAndContactRows = callRows.filter((e) =>
    hasExplicitContacts ? e.contacts != null && Number(e.contacts) > 0 : e.answered_calls != null && Number(e.answered_calls) > 0,
  );
  const pairedCalls = bothCallAndContactRows.reduce((s, e) => s + Number(e.calls || 0), 0);
  const pairedContacts = bothCallAndContactRows.reduce(
    (s, e) => s + Number((hasExplicitContacts ? e.contacts : e.answered_calls) || 0),
    0,
  );

  const matchedSales = hasCalls ? matchedSalesForCalls : hasContacts ? matchedSalesForContacts : totalSales;
  const hasReliableSample = (hasCalls && totalCalls >= 5) || (!hasCalls && hasContacts && totalContacts >= 3);

  const avgTbPerSale = totalSales > 0 ? Math.round(totalTb / totalSales) : null;
  const tbPerCall = hasCalls && totalCalls > 0 ? Math.round(matchedTbForCalls / totalCalls) : null;
  const tbPerContact = hasContacts && totalContacts > 0 ? Math.round(matchedTbForContacts / totalContacts) : null;
  const contactAnswerRatePct =
    hasCalls && hasContacts && pairedCalls > 0 ? Math.round((pairedContacts / pairedCalls) * 1000) / 10 : null;
  const contactCloseRatePct =
    hasContacts && totalContacts > 0 ? Math.round((matchedSalesForContacts / totalContacts) * 1000) / 10 : null;
  const overallCloseRatePct =
    hasCalls && totalCalls > 0
      ? Math.round((matchedSalesForCalls / totalCalls) * 1000) / 10
      : hasContacts && totalContacts > 0
        ? Math.round((matchedSalesForContacts / totalContacts) * 1000) / 10
        : null;

  if (!hasCalls && !hasContacts) {
    return {
      mode: 'sales_only',
      stages: [],
      totalSales,
      matchedSales: totalSales,
      totalTb,
      telemetryDays: 0,
      totalEntriesCount,
      isPartialTelemetry: false,
      hasReliableSample: false,
      avgTbPerSale,
      tbPerCall: null,
      tbPerContact: null,
      usesAnsweredCallsFallback: false,
      overallCloseRatePct: null,
      contactAnswerRatePct: null,
      contactCloseRatePct: null,
      missingTelemetryReason:
        'Inga samtals- eller kontaktdata loggade i vald period — registrera samtal/kontakter eller synka HeroBase03 för att visa konverteringstratten.',
    };
  }

  const stages: FunnelStage[] = [];
  const topDenominator = hasCalls ? Math.max(1, totalCalls) : Math.max(1, totalContacts);

  if (hasCalls) {
    stages.push({
      id: 'calls',
      label: 'Samtal',
      value: totalCalls,
      widthPct: 100,
      stepConversionPct: null,
      dropOffCount: null,
      subLabel:
        matchedCallHours > 0
          ? `${Math.round((matchedCallsInHours / matchedCallHours) * 10) / 10} samtal/h`
          : `${callRows.length} dag${callRows.length === 1 ? '' : 'ar'} med samtal`,
      tone: 'slate',
    });
  }

  if (hasContacts) {
    stages.push({
      id: 'contacts',
      label: usesAnsweredCallsFallback ? 'Besvarade samtal' : 'Kontakter',
      value: totalContacts,
      widthPct: Math.max(18, Math.min(100, Math.round((totalContacts / topDenominator) * 100))),
      stepConversionPct: contactAnswerRatePct,
      dropOffCount: hasCalls && pairedCalls >= pairedContacts ? pairedCalls - pairedContacts : null,
      subLabel: contactAnswerRatePct != null ? `${contactAnswerRatePct}% svarsfrekvens` : 'Kontaktade leads',
      tone: 'ice',
    });
  }

  const salesPrevVal = hasContacts ? totalContacts : totalCalls;
  const stageSales = hasContacts ? matchedSalesForContacts : matchedSalesForCalls;
  stages.push({
    id: 'sales',
    label: 'Avslut (sälj)',
    value: stageSales,
    widthPct: Math.max(14, Math.min(100, Math.round((stageSales / topDenominator) * 100))),
    stepConversionPct: salesPrevVal > 0 ? Math.round((stageSales / salesPrevVal) * 1000) / 10 : null,
    dropOffCount: salesPrevVal >= stageSales ? salesPrevVal - stageSales : null,
    subLabel:
      salesPrevVal > 0
        ? `${Math.round((stageSales / salesPrevVal) * 1000) / 10}% ${hasContacts ? (usesAnsweredCallsFallback ? 'av besvarade' : 'av kontakter') : 'av samtal'}`
        : 'Avslutade affärer',
    tone: 'mint',
  });

  const mode =
    hasCalls && hasContacts ? 'full' : hasCalls ? 'calls_to_sales' : 'contacts_to_sales';

  return {
    mode,
    stages,
    totalSales,
    matchedSales,
    totalTb,
    telemetryDays,
    totalEntriesCount,
    isPartialTelemetry,
    hasReliableSample,
    avgTbPerSale,
    tbPerCall,
    tbPerContact,
    usesAnsweredCallsFallback,
    overallCloseRatePct,
    contactAnswerRatePct,
    contactCloseRatePct,
    missingTelemetryReason: null,
  };
}

/* ------------------------------------------------------------------
 * 7. Rolling 30-day Benchmarks (migrated without gamification)
 * ------------------------------------------------------------------ */
export type WindowBenchmarks = {
  recentDays: number;
  prevDays: number;
  salesPerDay: number | null;
  salesPerDayDeltaPct: number | null;
  avgTbPerSale: number | null;
  avgTbDeltaPct: number | null;
  salesPerHour: number | null;
  salesPerHourDeltaPct: number | null;
  answerRatePct: number | null;
  answerRateDeltaPts: number | null;
};

export function buildBenchmarks(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'hours' | 'calls' | 'contacts'>[],
  today = todayISO(),
): WindowBenchmarks {
  const recentStart = addDays(today, -29);
  const prevStart = addDays(today, -59);
  const prevEnd = addDays(today, -30);

  const summarize = (rows: typeof entries) => {
    if (!rows.length) {
      return {
        days: 0,
        salesPerDay: null as number | null,
        avgTbPerSale: null as number | null,
        salesPerHour: null as number | null,
        answerRatePct: null as number | null,
      };
    }
    const sales = rows.reduce((s, r) => s + Number(r.sales || 0), 0);
    const tb = rows.reduce((s, r) => s + Number(r.tb_sek || 0), 0);

    const hourRows = rows.filter((r) => r.hours != null && Number(r.hours) > 0);
    const hours = hourRows.reduce((s, r) => s + Number(r.hours || 0), 0);
    const salesInHourRows = hourRows.reduce((s, r) => s + Number(r.sales || 0), 0);

    const activityRows = rows.filter((r) => r.calls != null && Number(r.calls) > 0 && r.contacts != null);
    const calls = activityRows.reduce((s, r) => s + Number(r.calls || 0), 0);
    const contacts = activityRows.reduce((s, r) => s + Number(r.contacts || 0), 0);

    return {
      days: rows.length,
      salesPerDay: sales / rows.length,
      avgTbPerSale: sales > 0 ? tb / sales : null,
      salesPerHour: hours > 0 ? salesInHourRows / hours : null,
      answerRatePct: activityRows.length > 0 && calls > 0 ? pct(contacts, calls) : null,
    };
  };

  const recent = summarize(entries.filter((e) => e.entry_date >= recentStart && e.entry_date <= today));
  const prev = summarize(entries.filter((e) => e.entry_date >= prevStart && e.entry_date <= prevEnd));

  return {
    recentDays: recent.days,
    prevDays: prev.days,
    salesPerDay: recent.salesPerDay,
    salesPerDayDeltaPct: deltaRatioPct(recent.salesPerDay, prev.salesPerDay),
    avgTbPerSale: recent.avgTbPerSale,
    avgTbDeltaPct: deltaRatioPct(recent.avgTbPerSale, prev.avgTbPerSale),
    salesPerHour: recent.salesPerHour,
    salesPerHourDeltaPct: deltaRatioPct(recent.salesPerHour, prev.salesPerHour),
    answerRatePct: recent.answerRatePct,
    answerRateDeltaPts:
      recent.answerRatePct != null && prev.answerRatePct != null
        ? Math.round(recent.answerRatePct - prev.answerRatePct)
        : null,
  };
}

/* ------------------------------------------------------------------
 * 8. Manager Activity Coverage & Low-Activity Detection (strictly public data)
 * ------------------------------------------------------------------ */
export type SellerCoverageRow = {
  username: string;
  displayName: string;
  loggedWorkdays: number;
  elapsedWorkdays: number;
  coveragePct: number | null;
  missingDates: string[];
  zeroSalesDates: string[];
  lastLoggedDate: string | null;
};

export type ManagerCoverageSummary = {
  monthKey: string;
  elapsedWorkdays: number;
  overallCoveragePct: number | null;
  totalMissingWorkdays: number;
  totalZeroSalesDays: number;
  sellers: SellerCoverageRow[];
};

export function computeManagerCoverage(params: {
  sellers: Pick<TeamMember, 'username' | 'display_name' | 'entries'>[];
  monthKey: string;
  today?: string;
}): ManagerCoverageSummary {
  const { sellers, monthKey } = params;
  const today = params.today || todayISO();
  const bounds = monthBounds(monthKey);
  const cutoff = today < bounds.start ? null : today > bounds.end ? bounds.end : today;

  const elapsedDates: string[] = [];
  if (cutoff) {
    for (let d = bounds.start; d <= cutoff; d = addDays(d, 1)) {
      if (isWorkday(d)) elapsedDates.push(d);
    }
  }

  const elapsedWorkdays = elapsedDates.length;
  const rows: SellerCoverageRow[] = sellers.map((s) => {
    const inMonth = (s.entries || []).filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
    const loggedSet = new Set(inMonth.map((e) => e.entry_date));
    const missingDates = elapsedDates.filter((d) => !loggedSet.has(d));
    const loggedWorkdays = elapsedDates.filter((d) => loggedSet.has(d)).length;
    const zeroSalesDates = inMonth
      .filter((e) => Number(e.sales || 0) === 0 && e.entry_date <= (cutoff || bounds.end))
      .map((e) => e.entry_date)
      .sort();
    const sortedDates = inMonth.map((e) => e.entry_date).sort();
    const lastLoggedDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : null;
    const coveragePct = elapsedWorkdays > 0 ? pct(loggedWorkdays, elapsedWorkdays) : null;

    return {
      username: s.username,
      displayName: s.display_name,
      loggedWorkdays,
      elapsedWorkdays,
      coveragePct,
      missingDates,
      zeroSalesDates,
      lastLoggedDate,
    };
  });

  const expectedTotal = elapsedWorkdays * rows.length;
  const loggedTotal = rows.reduce((sum, r) => sum + r.loggedWorkdays, 0);
  return {
    monthKey,
    elapsedWorkdays,
    overallCoveragePct: expectedTotal > 0 ? pct(loggedTotal, expectedTotal) : null,
    totalMissingWorkdays: rows.reduce((sum, r) => sum + r.missingDates.length, 0),
    totalZeroSalesDays: rows.reduce((sum, r) => sum + r.zeroSalesDates.length, 0),
    sellers: rows,
  };
}

