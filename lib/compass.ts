import { addDays, isWorkday, parseISO, pct, todayISO, weekMonday, weekdayShort } from './calc';
import { SERVICE_KEYS, SERVICE_SALES_FIELD, SERVICE_TB_FIELD, type ServiceKey } from './services';
import type { Entry } from './types';

export type SprintDayStatus = 'hit' | 'partial' | 'miss' | 'today' | 'future' | 'holiday';

export type SprintDay = {
  iso: string;
  label: string;
  isToday: boolean;
  isFuture: boolean;
  isWorkday: boolean;
  sales: number | null;
  tb: number;
  status: SprintDayStatus;
};

export type WeeklySprint = {
  monday: string;
  friday: string;
  days: SprintDay[];
  weekSales: number;
  weekTb: number;
  target: number;
  pct: number;
  dailyTarget: number;
  hitDays: number;
  remainingWorkdays: number;
  neededPerDay: number | null;
};

export type ShiftCompass = {
  neededSalesToday: number | null;
  neededTbToday: number | null;
  estimatedCallsToday: number | null;
  estimatedContactsToday: number | null;
  historicalAnswerRatePct: number | null;
  historicalCloseRatePct: number | null;
  callsSampleDays: number;
  weekdayLabel: string;
  weekdayAvgSales: number | null;
  weekdayDeltaPct: number | null;
  brandAvgTb: number | null;
  konsAvgTb: number | null;
  bolagAvgTb: number | null;
  strongerProduct: ServiceKey | null;
  productDeltaKr: number | null;
};

const WEEKDAY_LONG = ['söndagar', 'måndagar', 'tisdagar', 'onsdagar', 'torsdagar', 'fredagar', 'lördagar'];

/**
 * Builds the Monday–Friday sprint strip for the active ISO week.
 * Missing past workdays remain `sales: null` ('miss') and are never coerced to 0.
 */
export function buildWeeklySprint(
  entries: Entry[],
  weeklySalesTarget: number,
  today = todayISO(),
): WeeklySprint {
  const monday = weekMonday(today);
  const friday = addDays(monday, 4);

  const byDate = new Map<string, { sales: number; tb: number }>();
  for (const e of entries) {
    if (e.entry_date < monday || e.entry_date > friday) continue;
    const prev = byDate.get(e.entry_date) || { sales: 0, tb: 0 };
    byDate.set(e.entry_date, {
      sales: prev.sales + Number(e.sales || 0),
      tb: prev.tb + Number(e.tb_sek || 0),
    });
  }

  let workdaysCount = 0;
  for (let i = 0; i < 5; i++) {
    if (isWorkday(addDays(monday, i))) workdaysCount++;
  }
  const dailyTarget = Math.max(1, Math.round(weeklySalesTarget / Math.max(1, workdaysCount)));

  const days: SprintDay[] = [];
  let weekSales = 0;
  let weekTb = 0;
  let hitDays = 0;
  let remainingWorkdays = 0;

  for (let i = 0; i < 5; i++) {
    const iso = addDays(monday, i);
    const wd = isWorkday(iso);
    const isToday = iso === today;
    const isFuture = iso > today;
    const agg = byDate.get(iso);
    const sales = agg ? agg.sales : null;
    const tb = agg ? agg.tb : 0;

    if (sales != null) {
      weekSales += sales;
      weekTb += tb;
    }

    let status: SprintDayStatus;
    if (!wd && sales == null) {
      status = 'holiday';
    } else if (sales != null) {
      if (sales >= dailyTarget) {
        status = 'hit';
        hitDays++;
      } else {
        status = 'partial';
      }
    } else if (isToday) {
      status = 'today';
    } else if (isFuture) {
      status = 'future';
    } else {
      status = 'miss';
    }

    if (wd && (isFuture || (isToday && sales == null))) {
      remainingWorkdays++;
    }

    days.push({
      iso,
      label: weekdayShort(iso).replace('.', ''),
      isToday,
      isFuture,
      isWorkday: wd,
      sales,
      tb,
      status,
    });
  }

  const remainingSales = Math.max(0, weeklySalesTarget - weekSales);
  const neededPerDay =
    remainingSales === 0
      ? 0
      : remainingWorkdays > 0
        ? Number((remainingSales / remainingWorkdays).toFixed(1))
        : null;

  return {
    monday,
    friday,
    days,
    weekSales,
    weekTb,
    target: weeklySalesTarget,
    pct: pct(weekSales, weeklySalesTarget),
    dailyTarget,
    hitDays,
    remainingWorkdays,
    neededPerDay,
  };
}

/**
 * Computes actionable shift pacing from historical funnel conversion, weekday DNA,
 * and product TB per deal. Returns `null` for any metric lacking sufficient real data.
 */
export function buildShiftCompass(
  entries: Entry[],
  opts: {
    currentMonthSales: number;
    currentMonthTb: number;
    salesTarget: number;
    tbTarget: number;
    remainingWorkdays: number;
    today?: string;
  },
): ShiftCompass {
  const today = opts.today || todayISO();
  const windowStart = addDays(today, -60);
  const recent = entries.filter((e) => e.entry_date >= windowStart && e.entry_date <= today);

  const remDays = Math.max(0, opts.remainingWorkdays);
  const remSales = Math.max(0, opts.salesTarget - opts.currentMonthSales);
  const remTb = Math.max(0, opts.tbTarget - opts.currentMonthTb);

  const neededSalesToday = remDays > 0 ? Math.ceil(remSales / remDays) : remSales > 0 ? remSales : 0;
  const neededTbToday = remDays > 0 ? Math.round(remTb / remDays) : remTb > 0 ? remTb : 0;

  // Funnel conversion from days that actually logged calls
  const callDays = recent.filter((e) => e.calls != null && Number(e.calls) > 0);
  const totalCalls = callDays.reduce((s, e) => s + Number(e.calls || 0), 0);
  const totalSalesOnCallDays = callDays.reduce((s, e) => s + Number(e.sales || 0), 0);

  const contactDays = callDays.filter((e) => e.contacts != null && Number(e.contacts) >= 0);
  const totalCallsWithContacts = contactDays.reduce((s, e) => s + Number(e.calls || 0), 0);
  const totalContacts = contactDays.reduce((s, e) => s + Number(e.contacts || 0), 0);
  const totalSalesOnContactDays = contactDays.reduce((s, e) => s + Number(e.sales || 0), 0);

  let historicalAnswerRatePct: number | null = null;
  let historicalCloseRatePct: number | null = null;
  let estimatedCallsToday: number | null = null;
  let estimatedContactsToday: number | null = null;

  if (callDays.length >= 3 && totalCalls > 0 && totalSalesOnCallDays > 0) {
    const salesPerCall = totalSalesOnCallDays / totalCalls;
    if (neededSalesToday > 0) {
      estimatedCallsToday = Math.max(1, Math.ceil(neededSalesToday / salesPerCall));
    } else if (neededSalesToday === 0) {
      estimatedCallsToday = 0;
    }

    if (contactDays.length >= 3 && totalCallsWithContacts > 0 && totalContacts > 0) {
      historicalAnswerRatePct = Math.round((totalContacts / totalCallsWithContacts) * 100);
      historicalCloseRatePct = Math.round((totalSalesOnContactDays / totalContacts) * 100);
      const salesPerContact = totalSalesOnContactDays / totalContacts;
      if (salesPerContact > 0) {
        estimatedContactsToday = neededSalesToday > 0 ? Math.max(1, Math.ceil(neededSalesToday / salesPerContact)) : 0;
      }
    }
  }

  // Weekday historical average vs overall daily average
  const wdIdx = parseISO(today).getUTCDay();
  const weekdayLabel = WEEKDAY_LONG[wdIdx] || 'arbetsdagar';
  const sameWeekday = recent.filter((e) => parseISO(e.entry_date).getUTCDay() === wdIdx);
  const overallAvg = recent.length >= 5 ? recent.reduce((s, e) => s + Number(e.sales || 0), 0) / recent.length : null;
  const weekdayAvgSales =
    sameWeekday.length >= 2
      ? Number((sameWeekday.reduce((s, e) => s + Number(e.sales || 0), 0) / sameWeekday.length).toFixed(1))
      : null;
  const weekdayDeltaPct =
    weekdayAvgSales != null && overallAvg != null && overallAvg > 0
      ? Math.round(((weekdayAvgSales - overallAvg) / overallAvg) * 100)
      : null;

  // Product unit TB leverage per tjänst (Brandkollen, Konsumentkollen, Bolagskollen)
  const perService: Record<ServiceKey, { sales: number; tb: number }> = {
    brandkollen: { sales: 0, tb: 0 },
    konsumentkollen: { sales: 0, tb: 0 },
    bolagskollen: { sales: 0, tb: 0 },
  };
  for (const e of entries) {
    for (const k of SERVICE_KEYS) {
      const sales = e[SERVICE_SALES_FIELD[k]];
      const tb = e[SERVICE_TB_FIELD[k]];
      if (sales != null && tb != null && Number(sales) > 0) {
        perService[k].sales += Number(sales);
        perService[k].tb += Number(tb);
      }
    }
  }
  const brandAvgTb = perService.brandkollen.sales >= 3 ? Math.round(perService.brandkollen.tb / perService.brandkollen.sales) : null;
  const konsAvgTb = perService.konsumentkollen.sales >= 3 ? Math.round(perService.konsumentkollen.tb / perService.konsumentkollen.sales) : null;
  const bolagAvgTb = perService.bolagskollen.sales >= 3 ? Math.round(perService.bolagskollen.tb / perService.bolagskollen.sales) : null;
  // Rangordna tjänster med tillräckligt underlag. Starkast = högst snitt-TB, skillnad mot tvåa i kr.
  const ranked = SERVICE_KEYS
    .map((k) => ({ key: k, avg: k === 'brandkollen' ? brandAvgTb : k === 'konsumentkollen' ? konsAvgTb : bolagAvgTb }))
    .filter((r): r is { key: ServiceKey; avg: number } => r.avg != null)
    .sort((a, b) => b.avg - a.avg);
  const productDeltaKr = ranked.length >= 2 ? ranked[0].avg - ranked[1].avg : null;
  const strongerProduct: ServiceKey | null = ranked.length >= 2 && ranked[0].avg !== ranked[1].avg ? ranked[0].key : null;

  return {
    neededSalesToday,
    neededTbToday,
    estimatedCallsToday,
    estimatedContactsToday,
    historicalAnswerRatePct,
    historicalCloseRatePct,
    callsSampleDays: callDays.length,
    weekdayLabel,
    weekdayAvgSales,
    weekdayDeltaPct,
    brandAvgTb,
    konsAvgTb,
    bolagAvgTb,
    strongerProduct,
    productDeltaKr,
  };
}
