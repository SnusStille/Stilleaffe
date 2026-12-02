import {
  addDays,
  dateLabelShort,
  diffDays,
  fmt,
  fmtMoney,
  isWorkday,
  isoOf,
  isoWeekKey,
  monthBounds,
  monthLabel,
  monthOf,
  monthShort,
  parseISO,
  pct,
  previousWorkday,
  productSplit,
  todayISO,
  weekMonday,
  weekdayShort,
  workdaysBetween,
} from './calc';
import type { Entry, Goals } from './types';

export type PeriodMode = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

export type PeriodSelection = {
  mode: PeriodMode;
  /** YYYY-MM-DD (used for 'day' and 'week') */
  date: string;
  /** YYYY-MM (used for 'month') */
  month: string;
  /** YYYY (used for 'quarter' and 'year') */
  year: number;
  /** 1..4 (used for 'quarter') */
  quarter: 1 | 2 | 3 | 4;
  /** YYYY-MM-DD (used for 'custom') */
  customStart: string;
  /** YYYY-MM-DD (used for 'custom') */
  customEnd: string;
};

export type PeriodWindow = {
  mode: PeriodMode;
  start: string;
  end: string;
  /** Effective end capped at today when viewing the current period */
  effectiveEnd: string;
  prevStart: string;
  prevEnd: string;
  label: string;
  prevLabel: string;
  isCurrent: boolean;
  isFuture: boolean;
  totalWorkdays: number;
  elapsedWorkdays: number;
  remainingWorkdays: number;
  targetSales: number;
  targetTb: number;
};

export type PeriodKpis = {
  entriesCount: number;
  registeredWorkdays: number;
  sales: number;
  tb: number;
  avgTbPerSale: number | null;
  calls: number | null;
  callsDays: number;
  contacts: number | null;
  contactsDays: number;
  conversionPct: number | null;
  conversionBasis: 'contacts' | 'calls' | null;
  avgCallMinutes: number | null;
  avgCallDays: number;
  hours: number | null;
  hoursDays: number;
  salesPerHour: number | null;
  tbPerHour: number | null;
  brandSales: number;
  konsSales: number;
  bolagSales: number;
  brandTb: number;
  konsTb: number;
  bolagTb: number;
  unsplitSales: number;
  bestDay: Entry | null;
};

export type PeriodComparison = {
  window: PeriodWindow;
  current: PeriodKpis;
  previous: PeriodKpis;
  deltas: {
    calls: number | null;
    contacts: number | null;
    sales: number | null;
    tb: number | null;
    conversionPct: number | null;
    avgCallMinutes: number | null;
    hours: number | null;
    salesPerHour: number | null;
    tbPerHour: number | null;
    avgTbPerSale: number | null;
  };
  todayPerformance: {
    date: string;
    registered: boolean;
    sales: number;
    tb: number;
    calls: number | null;
    contacts: number | null;
    hours: number | null;
    avgCallMinutes: number | null;
    salesGoalPct: number;
    tbGoalPct: number;
  };
};

export type SeriesPoint = {
  key: string;
  label: string;
  subLabel: string;
  sales: number | null;
  tb: number | null;
  cumSales: number | null;
  targetCumSales: number | null;
  forecastCumSales?: number | null;
  cumTb: number | null;
  targetCumTb: number | null;
  forecastCumTb?: number | null;
  ma7Tb: number | null;
  ma7Sales: number | null;
  convPct: number | null;
  calls: number | null;
  contacts: number | null;
  goalSales: number;
  isRegistered: boolean;
  isWorkday: boolean;
};

export type FunnelSummary = {
  calls: number | null;
  contacts: number | null;
  sales: number;
  tb: number;
  answerRatePct: number | null;
  closeRatePct: number | null;
  tbPerCall: number | null;
  tbPerContact: number | null;
};

export function computeFunnelSummary(kpis: PeriodKpis): FunnelSummary {
  const answerRatePct =
    kpis.calls != null && kpis.calls > 0 && kpis.contacts != null
      ? (kpis.contacts / kpis.calls) * 100
      : null;
  const closeRatePct = kpis.conversionPct;
  const tbPerCall = kpis.calls != null && kpis.calls > 0 ? kpis.tb / kpis.calls : null;
  const tbPerContact = kpis.contacts != null && kpis.contacts > 0 ? kpis.tb / kpis.contacts : null;
  return {
    calls: kpis.calls,
    contacts: kpis.contacts,
    sales: kpis.sales,
    tb: kpis.tb,
    answerRatePct,
    closeRatePct,
    tbPerCall,
    tbPerContact,
  };
}

export function defaultPeriodSelection(today = todayISO()): PeriodSelection {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const q = (Math.floor((m - 1) / 3) + 1) as 1 | 2 | 3 | 4;
  return {
    mode: 'month',
    date: today,
    month: monthOf(today),
    year: y,
    quarter: q,
    customStart: `${monthOf(today)}-01`,
    customEnd: today,
  };
}

function quarterBounds(year: number, quarter: 1 | 2 | 3 | 4): { start: string; end: string } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = quarter * 3;
  const start = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(year, endMonth, 0, 12));
  return { start, end: isoOf(last) };
}

function clampDayInMonth(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

export function resolvePeriodWindow(sel: PeriodSelection, goals: Goals, today = todayISO()): PeriodWindow {
  const dailySales = Math.max(0, Number(goals.daily_sales || 0));
  const dailyTb = Math.max(0, Number(goals.daily_tb || 0));

  if (sel.mode === 'day') {
    const d = sel.date || today;
    const prev = isWorkday(d) ? previousWorkday(d) : addDays(d, -1);
    const isCurrent = d === today;
    const isFuture = d > today;
    return {
      mode: 'day',
      start: d,
      end: d,
      effectiveEnd: d,
      prevStart: prev,
      prevEnd: prev,
      label: d === today ? `Idag · ${dateLabelShort(d)}` : dateLabelShort(d),
      prevLabel: dateLabelShort(prev),
      isCurrent,
      isFuture,
      totalWorkdays: isWorkday(d) ? 1 : 0,
      elapsedWorkdays: isFuture ? 0 : isWorkday(d) ? 1 : 0,
      remainingWorkdays: isCurrent && isWorkday(d) ? 1 : 0,
      targetSales: dailySales,
      targetTb: dailyTb,
    };
  }

  if (sel.mode === 'week') {
    const mon = weekMonday(sel.date || today);
    const sun = addDays(mon, 6);
    const isCurrent = today >= mon && today <= sun;
    const isFuture = mon > today;
    const effectiveEnd = isCurrent ? today : sun;
    const span = Math.max(0, diffDays(mon, effectiveEnd));
    const prevMon = addDays(mon, -7);
    const prevEnd = isCurrent ? addDays(prevMon, span) : addDays(prevMon, 6);
    const totalW = workdaysBetween(mon, sun);
    const elapsedW = isFuture ? 0 : workdaysBetween(mon, effectiveEnd);
    const remW = isCurrent ? workdaysBetween(today, sun) : 0;
    return {
      mode: 'week',
      start: mon,
      end: sun,
      effectiveEnd,
      prevStart: prevMon,
      prevEnd,
      label: `Vecka ${isoWeekKey(mon).slice(6)} · ${mon.slice(5)} – ${sun.slice(5)}`,
      prevLabel: `Vecka ${isoWeekKey(prevMon).slice(6)}`,
      isCurrent,
      isFuture,
      totalWorkdays: totalW,
      elapsedWorkdays: elapsedW,
      remainingWorkdays: remW,
      targetSales: Number(goals.weekly_sales || dailySales * Math.max(1, totalW)),
      targetTb: Number(goals.weekly_tb || dailyTb * Math.max(1, totalW)),
    };
  }

  if (sel.mode === 'month') {
    const mk = sel.month || monthOf(today);
    const { start, end } = monthBounds(mk);
    const curMk = monthOf(today);
    const isCurrent = mk === curMk;
    const isFuture = mk > curMk;
    const effectiveEnd = isCurrent ? today : end;
    const [y, m] = mk.split('-').map(Number);
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const prevMk = `${prevY}-${String(prevM).padStart(2, '0')}`;
    const prevBounds = monthBounds(prevMk);
    const prevEnd = isCurrent ? clampDayInMonth(prevY, prevM, Number(today.slice(8, 10))) : prevBounds.end;
    const totalW = workdaysBetween(start, end);
    const elapsedW = isFuture ? 0 : workdaysBetween(start, effectiveEnd);
    const remW = isCurrent ? workdaysBetween(today, end) : 0;
    return {
      mode: 'month',
      start,
      end,
      effectiveEnd,
      prevStart: prevBounds.start,
      prevEnd,
      label: monthLabel(mk),
      prevLabel: monthLabel(prevMk),
      isCurrent,
      isFuture,
      totalWorkdays: totalW,
      elapsedWorkdays: elapsedW,
      remainingWorkdays: remW,
      targetSales: Number(goals.monthly_sales || dailySales * totalW),
      targetTb: Number(goals.monthly_tb || dailyTb * totalW),
    };
  }

  if (sel.mode === 'quarter') {
    const { year, quarter } = sel;
    const { start, end } = quarterBounds(year, quarter);
    const isCurrent = today >= start && today <= end;
    const isFuture = start > today;
    const effectiveEnd = isCurrent ? today : end;
    const prevQ = (quarter === 1 ? 4 : quarter - 1) as 1 | 2 | 3 | 4;
    const prevYear = quarter === 1 ? year - 1 : year;
    const prevB = quarterBounds(prevYear, prevQ);
    const offset = Math.max(0, diffDays(start, effectiveEnd));
    const prevEnd = isCurrent
      ? addDays(prevB.start, Math.min(offset, diffDays(prevB.start, prevB.end)))
      : prevB.end;
    const totalW = workdaysBetween(start, end);
    const elapsedW = isFuture ? 0 : workdaysBetween(start, effectiveEnd);
    const remW = isCurrent ? workdaysBetween(today, end) : 0;
    return {
      mode: 'quarter',
      start,
      end,
      effectiveEnd,
      prevStart: prevB.start,
      prevEnd,
      label: `Q${quarter} ${year}`,
      prevLabel: `Q${prevQ} ${prevYear}`,
      isCurrent,
      isFuture,
      totalWorkdays: totalW,
      elapsedWorkdays: elapsedW,
      remainingWorkdays: remW,
      targetSales: Number(goals.monthly_sales || dailySales * 20) * 3,
      targetTb: Number(goals.monthly_tb || dailyTb * 20) * 3,
    };
  }

  if (sel.mode === 'year') {
    const year = sel.year;
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const isCurrent = today.startsWith(`${year}-`);
    const isFuture = start > today;
    const effectiveEnd = isCurrent ? today : end;
    const prevYear = year - 1;
    const prevStart = `${prevYear}-01-01`;
    const prevEnd = isCurrent ? clampDayInMonth(prevYear, Number(today.slice(5, 7)), Number(today.slice(8, 10))) : `${prevYear}-12-31`;
    const totalW = workdaysBetween(start, end);
    const elapsedW = isFuture ? 0 : workdaysBetween(start, effectiveEnd);
    const remW = isCurrent ? workdaysBetween(today, end) : 0;
    return {
      mode: 'year',
      start,
      end,
      effectiveEnd,
      prevStart,
      prevEnd,
      label: `Helår ${year}`,
      prevLabel: `Helår ${prevYear}`,
      isCurrent,
      isFuture,
      totalWorkdays: totalW,
      elapsedWorkdays: elapsedW,
      remainingWorkdays: remW,
      targetSales: Number(goals.monthly_sales || dailySales * 20) * 12,
      targetTb: Number(goals.monthly_tb || dailyTb * 20) * 12,
    };
  }

  // Custom date range
  let start = sel.customStart || `${monthOf(today)}-01`;
  let end = sel.customEnd || today;
  if (start > end) [start, end] = [end, start];
  const isCurrent = today >= start && today <= end;
  const isFuture = start > today;
  const effectiveEnd = isCurrent ? today : end;
  const lenDays = Math.max(0, diffDays(start, effectiveEnd));
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -lenDays);
  const totalW = workdaysBetween(start, end);
  const elapsedW = isFuture ? 0 : workdaysBetween(start, effectiveEnd);
  const remW = isCurrent ? workdaysBetween(today, end) : 0;
  return {
    mode: 'custom',
    start,
    end,
    effectiveEnd,
    prevStart,
    prevEnd,
    label: `${start} – ${end}`,
    prevLabel: `${prevStart} – ${prevEnd}`,
    isCurrent,
    isFuture,
    totalWorkdays: totalW,
    elapsedWorkdays: elapsedW,
    remainingWorkdays: remW,
    targetSales: dailySales * Math.max(1, totalW),
    targetTb: dailyTb * Math.max(1, totalW),
  };
}

export function stepPeriod(sel: PeriodSelection, dir: -1 | 1, today = todayISO()): PeriodSelection {
  if (sel.mode === 'day') {
    return { ...sel, date: addDays(sel.date, dir) };
  }
  if (sel.mode === 'week') {
    return { ...sel, date: addDays(sel.date, dir * 7) };
  }
  if (sel.mode === 'month') {
    const [y, m] = sel.month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + dir, 15, 12));
    return { ...sel, month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}` };
  }
  if (sel.mode === 'quarter') {
    let q = sel.quarter + dir;
    let y = sel.year;
    if (q < 1) {
      q = 4;
      y -= 1;
    } else if (q > 4) {
      q = 1;
      y += 1;
    }
    return { ...sel, year: y, quarter: q as 1 | 2 | 3 | 4 };
  }
  if (sel.mode === 'year') {
    return { ...sel, year: sel.year + dir };
  }
  const span = Math.max(1, diffDays(sel.customStart, sel.customEnd) + 1);
  return {
    ...sel,
    customStart: addDays(sel.customStart, dir * span),
    customEnd: addDays(sel.customEnd, dir * span),
  };
}

export function computeKpis(entries: Entry[]): PeriodKpis {
  const sales = entries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const tb = entries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const registeredWorkdays = entries.filter((e) => isWorkday(e.entry_date)).length;
  const split = productSplit(entries);
  const bestDay = entries.reduce<Entry | null>((b, e) => (!b || Number(e.sales) > Number(b.sales) ? e : b), null);

  const callsRows = entries.filter((e) => e.calls != null);
  const contactsRows = entries.filter((e) => e.contacts != null);
  const avgCallRows = entries.filter((e) => e.avg_call_minutes != null);
  const hoursRows = entries.filter((e) => e.hours != null && Number(e.hours) > 0);

  const calls = callsRows.length ? callsRows.reduce((s, e) => s + Number(e.calls || 0), 0) : null;
  const contacts = contactsRows.length ? contactsRows.reduce((s, e) => s + Number(e.contacts || 0), 0) : null;

  let conversionPct: number | null = null;
  let conversionBasis: 'contacts' | 'calls' | null = null;
  if (contacts != null && contacts > 0) {
    const salesOnContacts = contactsRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    conversionPct = (salesOnContacts / contacts) * 100;
    conversionBasis = 'contacts';
  } else if (calls != null && calls > 0) {
    const salesOnCalls = callsRows.reduce((s, e) => s + Number(e.sales || 0), 0);
    conversionPct = (salesOnCalls / calls) * 100;
    conversionBasis = 'calls';
  }

  let avgCallMinutes: number | null = null;
  if (avgCallRows.length > 0) {
    const weighted = avgCallRows.filter((e) => Number(e.calls || 0) > 0);
    if (weighted.length > 0) {
      const totalCalls = weighted.reduce((s, e) => s + Number(e.calls || 0), 0);
      avgCallMinutes = weighted.reduce((s, e) => s + Number(e.avg_call_minutes || 0) * Number(e.calls || 0), 0) / totalCalls;
    } else {
      avgCallMinutes = avgCallRows.reduce((s, e) => s + Number(e.avg_call_minutes || 0), 0) / avgCallRows.length;
    }
  }

  const hours = hoursRows.length ? hoursRows.reduce((s, e) => s + Number(e.hours || 0), 0) : null;
  const salesOnHours = hoursRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const tbOnHours = hoursRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);

  return {
    entriesCount: entries.length,
    registeredWorkdays,
    sales,
    tb,
    avgTbPerSale: sales > 0 ? tb / sales : null,
    calls,
    callsDays: callsRows.length,
    contacts,
    contactsDays: contactsRows.length,
    conversionPct,
    conversionBasis,
    avgCallMinutes,
    avgCallDays: avgCallRows.length,
    hours,
    hoursDays: hoursRows.length,
    salesPerHour: hours && hours > 0 ? salesOnHours / hours : null,
    tbPerHour: hours && hours > 0 ? tbOnHours / hours : null,
    brandSales: split.brandSales,
    konsSales: split.konsSales,
    bolagSales: split.bolagSales,
    brandTb: split.brandTb,
    konsTb: split.konsTb,
    bolagTb: split.bolagTb,
    unsplitSales: split.unsplitSales,
    bestDay,
  };
}

function deltaPct(curr: number | null, prev: number | null): number | null {
  if (curr == null || prev == null || prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

export function comparePeriod(
  entries: Entry[],
  sel: PeriodSelection,
  goals: Goals,
  today = todayISO(),
): PeriodComparison {
  const window = resolvePeriodWindow(sel, goals, today);
  const curRows = entries.filter((e) => e.entry_date >= window.start && e.entry_date <= window.effectiveEnd);
  const prevRows = entries.filter((e) => e.entry_date >= window.prevStart && e.entry_date <= window.prevEnd);
  const current = computeKpis(curRows);
  const previous = computeKpis(prevRows);

  const todayRow = entries.find((e) => e.entry_date === today);
  const todaySales = Number(todayRow?.sales || 0);
  const todayTb = Number(todayRow?.tb_sek || 0);

  return {
    window,
    current,
    previous,
    deltas: {
      calls: deltaPct(current.calls, previous.calls),
      contacts: deltaPct(current.contacts, previous.contacts),
      sales: prevRows.length > 0 && previous.sales > 0 ? deltaPct(current.sales, previous.sales) : null,
      tb: prevRows.length > 0 && previous.tb > 0 ? deltaPct(current.tb, previous.tb) : null,
      conversionPct: deltaPct(current.conversionPct, previous.conversionPct),
      avgCallMinutes: deltaPct(current.avgCallMinutes, previous.avgCallMinutes),
      hours: deltaPct(current.hours, previous.hours),
      salesPerHour: deltaPct(current.salesPerHour, previous.salesPerHour),
      tbPerHour: deltaPct(current.tbPerHour, previous.tbPerHour),
      avgTbPerSale: deltaPct(current.avgTbPerSale, previous.avgTbPerSale),
    },
    todayPerformance: {
      date: today,
      registered: !!todayRow,
      sales: todaySales,
      tb: todayTb,
      calls: todayRow?.calls ?? null,
      contacts: todayRow?.contacts ?? null,
      hours: todayRow?.hours ?? null,
      avgCallMinutes: todayRow?.avg_call_minutes ?? null,
      salesGoalPct: pct(todaySales, Number(goals.daily_sales || 0)),
      tbGoalPct: pct(todayTb, Number(goals.daily_tb || 0)),
    },
  };
}

export function buildPeriodSeries(
  entries: Entry[],
  window: PeriodWindow,
  goals: Goals,
  today = todayISO(),
): SeriesPoint[] {
  const byDate = new Map<string, Entry[]>();
  for (const e of entries) {
    const list = byDate.get(e.entry_date) || [];
    list.push(e);
    byDate.set(e.entry_date, list);
  }

  const dailySalesGoal = Number(goals.daily_sales || 0);
  const dailyTbGoal = Number(goals.daily_tb || 0);

  // For single day, render 7-day contextual window ending on that day
  const start = window.mode === 'day' ? addDays(window.start, -6) : window.start;
  const end = window.mode === 'day' ? window.end : window.end;
  const spanDays = diffDays(start, end) + 1;

  const enrichMoving = (raw: SeriesPoint[]): SeriesPoint[] => {
    const regTb: number[] = [];
    const regSales: number[] = [];
    return raw.map((pt) => {
      if (pt.isRegistered && pt.tb != null && pt.sales != null) {
        regTb.push(pt.tb);
        regSales.push(pt.sales);
        const wTb = regTb.slice(-7);
        const wSales = regSales.slice(-7);
        const denom = pt.contacts != null && pt.contacts > 0 ? pt.contacts : pt.calls != null && pt.calls > 0 ? pt.calls : null;
        return {
          ...pt,
          ma7Tb: Math.round(wTb.reduce((a, b) => a + b, 0) / wTb.length),
          ma7Sales: Number((wSales.reduce((a, b) => a + b, 0) / wSales.length).toFixed(1)),
          convPct: denom ? Number(((pt.sales / denom) * 100).toFixed(1)) : null,
        };
      }
      return pt;
    });
  };

  // Daily granularity up to 62 days
  if (spanDays <= 62) {
    const out: SeriesPoint[] = [];
    let cumSales = 0;
    let targetCumSales = 0;
    let cumTb = 0;
    let targetCumTb = 0;
    for (let i = 0; i < spanDays; i++) {
      const iso = addDays(start, i);
      const rows = byDate.get(iso) || [];
      const future = iso > today;
      const wd = isWorkday(iso);
      if (wd) {
        targetCumSales += dailySalesGoal;
        targetCumTb += dailyTbGoal;
      }
      const registered = !future && rows.length > 0;
      const daySales = registered ? rows.reduce((s, r) => s + Number(r.sales || 0), 0) : null;
      const dayTb = registered ? rows.reduce((s, r) => s + Number(r.tb_sek || 0), 0) : null;
      if (daySales != null) cumSales += daySales;
      if (dayTb != null) cumTb += dayTb;
      const callsRows = rows.filter((r) => r.calls != null);
      const contactsRows = rows.filter((r) => r.contacts != null);

      out.push({
        key: iso,
        label: spanDays <= 10 ? weekdayShort(iso) : `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`,
        subLabel: dateLabelShort(iso),
        sales: daySales,
        tb: dayTb,
        cumSales: future ? null : cumSales,
        targetCumSales: targetCumSales ? Math.round(targetCumSales) : null,
        forecastCumSales: null,
        cumTb: future ? null : cumTb,
        targetCumTb: targetCumTb ? Math.round(targetCumTb) : null,
        forecastCumTb: null,
        ma7Tb: null,
        ma7Sales: null,
        convPct: null,
        calls: callsRows.length ? callsRows.reduce((s, r) => s + Number(r.calls || 0), 0) : null,
        contacts: contactsRows.length ? contactsRows.reduce((s, r) => s + Number(r.contacts || 0), 0) : null,
        goalSales: dailySalesGoal,
        isRegistered: registered,
        isWorkday: wd,
      });
    }

    // Add honest dashed forecast curve from latest observed day when >= 2 days are registered
    const regCount = out.filter((p) => p.isRegistered).length;
    if (window.isCurrent && regCount >= 2 && window.elapsedWorkdays > 0) {
      let lastObsIdx = -1;
      for (let i = out.length - 1; i >= 0; i--) {
        if (out[i].cumSales != null) {
          lastObsIdx = i;
          break;
        }
      }
      if (lastObsIdx >= 0 && lastObsIdx < out.length - 1) {
        const currentCumSales = out[lastObsIdx].cumSales || 0;
        const currentCumTb = out[lastObsIdx].cumTb || 0;
        const effectivePaceDays = Math.max(regCount, window.elapsedWorkdays);
        const dailyPaceSales = currentCumSales / effectivePaceDays;
        const dailyPaceTb = currentCumTb / effectivePaceDays;
        let projSales = currentCumSales;
        let projTb = currentCumTb;
        out[lastObsIdx].forecastCumSales = Math.round(projSales);
        out[lastObsIdx].forecastCumTb = Math.round(projTb);
        for (let i = lastObsIdx + 1; i < out.length; i++) {
          if (out[i].isWorkday) {
            projSales += dailyPaceSales;
            projTb += dailyPaceTb;
          }
          out[i].forecastCumSales = Math.round(projSales);
          out[i].forecastCumTb = Math.round(projTb);
        }
      }
    }

    return enrichMoving(out);
  }

  // Monthly granularity for Year or > 120d ranges
  if (window.mode === 'year' || spanDays > 120) {
    const startYm = monthOf(start);
    const endYm = monthOf(end);
    const out: SeriesPoint[] = [];
    let curYm = startYm;
    let cumSales = 0;
    let targetCumSales = 0;
    let cumTb = 0;
    let targetCumTb = 0;
    while (curYm <= endYm && out.length < 36) {
      const bounds = monthBounds(curYm);
      const monthRows = entries.filter((e) => monthOf(e.entry_date) === curYm && e.entry_date >= start && e.entry_date <= end);
      const future = bounds.start > today;
      const mGoalSales = Number(goals.monthly_sales || dailySalesGoal * 20);
      const mGoalTb = Number(goals.monthly_tb || dailyTbGoal * 20);
      targetCumSales += mGoalSales;
      targetCumTb += mGoalTb;
      const registered = !future && monthRows.length > 0;
      const mSales = registered ? monthRows.reduce((s, r) => s + Number(r.sales || 0), 0) : null;
      const mTb = registered ? monthRows.reduce((s, r) => s + Number(r.tb_sek || 0), 0) : null;
      if (mSales != null) cumSales += mSales;
      if (mTb != null) cumTb += mTb;
      const callsRows = monthRows.filter((r) => r.calls != null);
      const contactsRows = monthRows.filter((r) => r.contacts != null);

      out.push({
        key: curYm,
        label: monthShort(curYm),
        subLabel: monthLabel(curYm),
        sales: mSales,
        tb: mTb,
        cumSales: future ? null : cumSales,
        targetCumSales: Math.round(targetCumSales),
        cumTb: future ? null : cumTb,
        targetCumTb: Math.round(targetCumTb),
        ma7Tb: null,
        ma7Sales: null,
        convPct: null,
        calls: callsRows.length ? callsRows.reduce((s, r) => s + Number(r.calls || 0), 0) : null,
        contacts: contactsRows.length ? contactsRows.reduce((s, r) => s + Number(r.contacts || 0), 0) : null,
        goalSales: mGoalSales,
        isRegistered: registered,
        isWorkday: true,
      });

      const [y, m] = curYm.split('-').map(Number);
      const d = new Date(Date.UTC(y, m, 15, 12));
      curYm = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }
    return enrichMoving(out);
  }

  // Weekly granularity for Quarter (63..120 days)
  const out: SeriesPoint[] = [];
  let cursor = weekMonday(start);
  let cumSales = 0;
  let targetCumSales = 0;
  let cumTb = 0;
  let targetCumTb = 0;
  while (cursor <= end && out.length < 24) {
    const weekEnd = addDays(cursor, 6);
    const wKey = isoWeekKey(cursor);
    const wRows = entries.filter(
      (e) => e.entry_date >= cursor && e.entry_date <= weekEnd && e.entry_date >= start && e.entry_date <= end,
    );
    const future = cursor > today;
    const wGoalSales = Number(goals.weekly_sales || dailySalesGoal * 5);
    const wGoalTb = Number(goals.weekly_tb || dailyTbGoal * 5);
    targetCumSales += wGoalSales;
    targetCumTb += wGoalTb;
    const registered = !future && wRows.length > 0;
    const wSales = registered ? wRows.reduce((s, r) => s + Number(r.sales || 0), 0) : null;
    const wTb = registered ? wRows.reduce((s, r) => s + Number(r.tb_sek || 0), 0) : null;
    if (wSales != null) cumSales += wSales;
    if (wTb != null) cumTb += wTb;
    const callsRows = wRows.filter((r) => r.calls != null);
    const contactsRows = wRows.filter((r) => r.contacts != null);

    out.push({
      key: wKey,
      label: `v.${wKey.slice(6)}`,
      subLabel: `${cursor} – ${weekEnd}`,
      sales: wSales,
      tb: wTb,
      cumSales: future ? null : cumSales,
      targetCumSales: Math.round(targetCumSales),
      cumTb: future ? null : cumTb,
      targetCumTb: Math.round(targetCumTb),
      ma7Tb: null,
      ma7Sales: null,
      convPct: null,
      calls: callsRows.length ? callsRows.reduce((s, r) => s + Number(r.calls || 0), 0) : null,
      contacts: contactsRows.length ? contactsRows.reduce((s, r) => s + Number(r.contacts || 0), 0) : null,
      goalSales: wGoalSales,
      isRegistered: registered,
      isWorkday: true,
    });
    cursor = addDays(cursor, 7);
  }
  return enrichMoving(out);
}

export type SmartAnalysisItem = {
  id: string;
  tone: 'positive' | 'warning' | 'neutral';
  title: string;
  detail: string;
};

export function buildPeriodAnalysis(comp: PeriodComparison): SmartAnalysisItem[] {
  const items: SmartAnalysisItem[] = [];
  const { window, current, deltas } = comp;

  if (current.entriesCount === 0) {
    items.push({
      id: 'no-data',
      tone: 'neutral',
      title: 'Ingen registrerad data i perioden',
      detail: `Inga säljdagar finns loggade för ${window.label.toLowerCase()}. Saknade dagar räknas aldrig som noll.`,
    });
    return items;
  }

  if (deltas.tb != null) {
    items.push({
      id: 'tb-delta',
      tone: deltas.tb >= 0 ? 'positive' : 'warning',
      title:
        deltas.tb >= 0
          ? `TB ökar med +${deltas.tb}% mot ${window.prevLabel.toLowerCase()}`
          : `TB ligger ${deltas.tb}% mot ${window.prevLabel.toLowerCase()}`,
      detail: `${fmtMoney(current.tb)} registrerat över ${current.entriesCount} arbetsdag${current.entriesCount === 1 ? '' : 'ar'}.`,
    });
  }

  if (current.avgTbPerSale != null) {
    const qualityStrong = current.avgTbPerSale >= 450;
    items.push({
      id: 'avg-tb',
      tone: qualityStrong ? 'positive' : 'neutral',
      title: `Snitt-TB: ${fmtMoney(current.avgTbPerSale)} per affär`,
      detail:
        deltas.avgTbPerSale != null
          ? `${deltas.avgTbPerSale >= 0 ? '+' : ''}${deltas.avgTbPerSale}% jämfört med föregående period.`
          : qualityStrong
            ? 'Stark affärskvalitet som driver TB snabbare mot 100K.'
            : 'Fokusera på rätt paketering och värde för att lyfta snitt-TB.',
    });
  }

  if (current.conversionPct != null) {
    items.push({
      id: 'conv',
      tone: current.conversionPct >= 25 ? 'positive' : 'neutral',
      title: `Konverteringsgrad: ${current.conversionPct.toFixed(1).replace('.', ',')}%`,
      detail:
        current.conversionBasis === 'contacts'
          ? `Baserat på ${fmt(current.contacts || 0)} loggade kontakter.`
          : `Baserat på ${fmt(current.calls || 0)} loggade samtal.`,
    });
  }

  if (current.tbPerHour != null) {
    items.push({
      id: 'efficiency',
      tone: current.tbPerHour >= 500 ? 'positive' : 'neutral',
      title: `Effektivitet: ${fmtMoney(current.tbPerHour)} TB / timme`,
      detail: `${(current.salesPerHour ?? 0).toFixed(1).replace('.', ',')} affärer per aktiv arbetstimme (${current.hours?.toFixed(1).replace('.', ',')} h loggade).`,
    });
  }

  if (window.remainingWorkdays > 0 && window.targetTb > 0) {
    const gapTb = Math.max(0, window.targetTb - current.tb);
    if (gapTb === 0) {
      items.push({
        id: 'goal-hit',
        tone: 'positive',
        title: 'Periodens TB-mål är uppnått',
        detail: `${fmtMoney(current.tb)} av ${fmtMoney(window.targetTb)} uppnått med ${window.remainingWorkdays} arbetsdagar kvar.`,
      });
    } else {
      const req = gapTb / window.remainingWorkdays;
      items.push({
        id: 'pace-need',
        tone: current.entriesCount > 0 && current.tb / current.entriesCount >= req ? 'positive' : 'warning',
        title: `Krävs ${fmtMoney(req)}/dag för periodens mål`,
        detail: `${fmtMoney(gapTb)} kvar till ${fmtMoney(window.targetTb)} över ${window.remainingWorkdays} återstående arbetsdagar.`,
      });
    }
  }

  return items.slice(0, 4);
}
