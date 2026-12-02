/* ------------------------------------------------------------------ *
 * Periodjämförelse och tidslinje — två perioder sida vid sida.
 *
 * Ren logik, inga anrop. Allt bygger på registrerade sales_entries som
 * redan är behörighetsfiltrerade av anroparen. Ingen ny affärslogik:
 * sälj summeras, TB summeras där TB är registrerad, snitt-TB räknas endast
 * på sålda enheter med registrerad TB, och tjänster hanteras via
 * lib/services.ts.
 *
 * Veckor startar måndag (ISO). Framtida datum klipps mot "idag".
 * ------------------------------------------------------------------ */
import { addDays, diffDays, isoWeekKey, monthBounds, previousMonthKey, parseISO } from './calc';
import { SERVICE_KEYS, SERVICE_LABEL, SERVICE_SALES_FIELD, SERVICE_TB_FIELD, serviceSalesSum, type ServiceKey } from './services';
import type { Entry } from './types';

export type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'custom';

export const PERIOD_PRESET_LABEL: Record<PeriodPreset, string> = {
  today: 'Idag',
  yesterday: 'Igår',
  this_week: 'Denna vecka',
  last_week: 'Förra veckan',
  this_month: 'Denna månad',
  last_month: 'Förra månaden',
  custom: 'Eget datum',
};

export type ResolvedPeriod = { start: string; end: string; label: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(parseISO(v).getTime());

/** Måndag i samma ISO-vecka som `iso`. */
export function mondayOf(iso: string): string {
  const dow = parseISO(iso).getUTCDay(); // 0 = söndag
  return addDays(iso, -((dow + 6) % 7));
}

/**
 * Löser en förinställd period mot dagens datum.
 * Returnerar null för ogiltigt eget datumintervall (fel format eller start efter slut).
 * Ett eget intervall som sträcker sig in i framtiden klipps mot `today`.
 */
export function resolvePeriod(
  preset: PeriodPreset,
  today: string,
  custom?: { from: string; to: string },
): ResolvedPeriod | null {
  if (!isIsoDate(today)) return null;
  const label = PERIOD_PRESET_LABEL[preset];
  switch (preset) {
    case 'today':
      return { start: today, end: today, label };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { start: y, end: y, label };
    }
    case 'this_week':
      return { start: mondayOf(today), end: today, label };
    case 'last_week': {
      const thisMon = mondayOf(today);
      return { start: addDays(thisMon, -7), end: addDays(thisMon, -1), label };
    }
    case 'this_month': {
      const { start } = monthBounds(today.slice(0, 7));
      return { start, end: today, label };
    }
    case 'last_month': {
      const { start, end } = monthBounds(previousMonthKey(today.slice(0, 7)));
      return { start, end, label };
    }
    case 'custom': {
      if (!custom || !isIsoDate(custom.from) || !isIsoDate(custom.to)) return null;
      if (custom.from > custom.to) return null;
      if (custom.from > today) return null;
      const end = custom.to > today ? today : custom.to;
      return { start: custom.from, end, label: `${custom.from} – ${end}` };
    }
  }
}

export type PeriodSummary = {
  start: string;
  end: string;
  /** Antal dagar i perioden med minst en registrering. */
  activeDays: number;
  sales: number;
  tb: number;
  /** Sålda enheter där TB är registrerad (nämnare för snitt-TB). */
  salesWithTb: number;
  /** TB per registrerad enhet, null om ingen TB är registrerad. */
  avgTb: number | null;
  /** Antal dagar med registrerad TB. */
  tbDays: number;
  /** Sälj per registrerad dag, null utan registrerade dagar. Används för rättvis jämförelse. */
  salesPerDay: number | null;
  /** TB per dag med registrerad TB, null om ingen TB finns. */
  tbPerDay: number | null;
  services: Record<ServiceKey, { sales: number; tb: number; tbKnownSales: number }>;
  unsplitSales: number;
};

const inRange = (date: string, start: string, end: string) => date >= start && date <= end;

export function summarizePeriod(entries: Entry[], start: string, end: string): PeriodSummary {
  const rows = entries.filter((e) => inRange(e.entry_date, start, end));
  const days = new Set(rows.map((e) => e.entry_date));
  const tbDaySet = new Set<string>();
  let sales = 0;
  let tb = 0;
  let salesWithTb = 0;
  let unsplitSales = 0;
  const services = {} as PeriodSummary['services'];
  for (const k of SERVICE_KEYS) services[k] = { sales: 0, tb: 0, tbKnownSales: 0 };

  for (const e of rows) {
    const s = Number(e.sales || 0);
    sales += s;
    if (e.tb_sek != null) {
      tb += Number(e.tb_sek);
      salesWithTb += s;
      tbDaySet.add(e.entry_date);
    }
    unsplitSales += Math.max(0, s - serviceSalesSum(e));
    for (const k of SERVICE_KEYS) {
      const ss = Number(e[SERVICE_SALES_FIELD[k]] || 0);
      services[k].sales += ss;
      const t = e[SERVICE_TB_FIELD[k]];
      if (t != null) {
        services[k].tb += Number(t);
        services[k].tbKnownSales += ss;
      }
    }
  }

  const activeDays = days.size;
  const tbDays = tbDaySet.size;
  return {
    start,
    end,
    activeDays,
    sales,
    tb,
    salesWithTb,
    avgTb: salesWithTb > 0 ? Math.round(tb / salesWithTb) : null,
    tbDays,
    salesPerDay: activeDays > 0 ? sales / activeDays : null,
    tbPerDay: tbDays > 0 ? tb / tbDays : null,
    services,
    unsplitSales,
  };
}

export type MetricDiff = {
  key: string;
  label: string;
  /** Värde i period A (den som jämförs). */
  a: number | null;
  /** Värde i period B (basperioden). */
  b: number | null;
  /** A − B. Null om något värde saknas. */
  delta: number | null;
  /** Relativ förändring mot B. Null om B är 0 eller saknas. */
  deltaPct: number | null;
  /** Riktning, bara om båda värdena finns och skiljer sig. */
  direction: 'up' | 'down' | 'flat' | null;
  /** Ingår i bedömningen (förbättrat/försämrat). Totaler gör det inte när periodernas längd skiljer sig. */
  judge: boolean;
};

export type ServiceDiff = {
  key: ServiceKey;
  label: string;
  salesA: number;
  salesB: number;
  tbA: number | null;
  tbB: number | null;
  salesDelta: number;
  tbDelta: number | null;
  /** Sälj per registrerad dag i respektive period, null utan registrerade dagar. */
  salesPerDayA: number | null;
  salesPerDayB: number | null;
  /** Förändring i sälj per dag, null om någon period saknar registrerade dagar. */
  salesPerDayDelta: number | null;
};

export type PeriodComparison = {
  metrics: MetricDiff[];
  services: ServiceDiff[];
  improved: string[];
  worsened: string[];
};

function diff(key: string, label: string, a: number | null, b: number | null, judge: boolean): MetricDiff {
  const delta = a != null && b != null ? a - b : null;
  return {
    key,
    label,
    a,
    b,
    delta,
    deltaPct: delta != null && b != null && b !== 0 ? delta / b : null,
    direction: delta == null ? null : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
    judge,
  };
}

export function comparePeriods(a: PeriodSummary, b: PeriodSummary): PeriodComparison {
  const metrics: MetricDiff[] = [
    // Totaler visas men bedöms inte: perioderna kan ha olika längd.
    diff('sales', 'Sälj', a.sales, b.sales, false),
    diff('salesPerDay', 'Sälj per dag', a.salesPerDay, b.salesPerDay, true),
    // TB jämförs bara när perioden har registrerad TB. Annars är TB okänt, inte 0.
    diff('tb', 'TB', a.salesWithTb > 0 ? a.tb : null, b.salesWithTb > 0 ? b.tb : null, false),
    diff('tbPerDay', 'TB per dag', a.tbPerDay, b.tbPerDay, true),
    // Snitt-TB jämförs bara när båda perioderna har registrerad TB.
    diff('avgTb', 'Snitt-TB', a.avgTb, b.avgTb, true),
  ];

  const services: ServiceDiff[] = SERVICE_KEYS.map((k) => {
    const sa = a.services[k];
    const sb = b.services[k];
    const tbA = sa.tbKnownSales > 0 ? sa.tb : null;
    const tbB = sb.tbKnownSales > 0 ? sb.tb : null;
    const spdA = a.activeDays > 0 ? sa.sales / a.activeDays : null;
    const spdB = b.activeDays > 0 ? sb.sales / b.activeDays : null;
    return {
      key: k,
      label: SERVICE_LABEL[k],
      salesA: sa.sales,
      salesB: sb.sales,
      tbA,
      tbB,
      salesDelta: sa.sales - sb.sales,
      tbDelta: tbA != null && tbB != null ? tbA - tbB : null,
      salesPerDayA: spdA,
      salesPerDayB: spdB,
      salesPerDayDelta: spdA != null && spdB != null ? spdA - spdB : null,
    };
  });

  const improved: string[] = [];
  const worsened: string[] = [];

  for (const m of metrics) {
    if (!m.judge || (m.direction !== 'up' && m.direction !== 'down')) continue;
    const pctText = m.deltaPct != null ? ` (${m.delta! > 0 ? '+' : '−'}${Math.abs(Math.round(m.deltaPct * 100))} %)` : '';
    const text = `${m.label} ${m.direction === 'up' ? 'ökade' : 'minskade'}${pctText}`;
    (m.direction === 'up' ? improved : worsened).push(text);
  }
  for (const s of services) {
    if (s.salesPerDayDelta != null && Math.abs(s.salesPerDayDelta) >= 0.05) {
      const text = `${s.label}: sälj per dag ${s.salesPerDayDelta > 0 ? 'ökade' : 'minskade'} med ${Math.abs(s.salesPerDayDelta).toFixed(1).replace('.', ',')} st`;
      (s.salesPerDayDelta > 0 ? improved : worsened).push(text);
    }
    if (s.tbDelta != null && s.tbDelta !== 0) {
      const text = `${s.label}: TB ${s.tbDelta > 0 ? 'ökade' : 'minskade'} med ${Math.abs(s.tbDelta)} kr`;
      (s.tbDelta > 0 ? improved : worsened).push(text);
    }
  }

  return { metrics, services, improved, worsened };
}

export type TimelineBucket = {
  /** Etikett: datum för dagsvy, ISO-vecka för längre perioder. */
  key: string;
  label: string;
  sales: number;
  tb: number;
  /** Antal dagar i bucketen med registrering. */
  activeDays: number;
};

/** Daglig tidslinje upp till 31 dagar, annars veckovis. Tomma dagar ingår som bucket utan registrering. */
export function buildTimeline(entries: Entry[], start: string, end: string): { granularity: 'day' | 'week'; buckets: TimelineBucket[] } {
  const span = diffDays(start, end) + 1;
  if (span <= 0) return { granularity: 'day', buckets: [] };
  const granularity: 'day' | 'week' = span <= 31 ? 'day' : 'week';
  const rows = entries.filter((e) => inRange(e.entry_date, start, end));

  if (granularity === 'day') {
    const byDate = new Map<string, { sales: number; tb: number; days: number }>();
    for (const e of rows) {
      const cur = byDate.get(e.entry_date) ?? { sales: 0, tb: 0, days: 0 };
      cur.sales += Number(e.sales || 0);
      cur.tb += e.tb_sek != null ? Number(e.tb_sek) : 0;
      cur.days = 1;
      byDate.set(e.entry_date, cur);
    }
    const buckets: TimelineBucket[] = [];
    for (let i = 0; i < span; i++) {
      const d = addDays(start, i);
      const v = byDate.get(d);
      buckets.push({ key: d, label: d.slice(5), sales: v?.sales ?? 0, tb: v?.tb ?? 0, activeDays: v?.days ?? 0 });
    }
    return { granularity, buckets };
  }

  const byWeek = new Map<string, TimelineBucket>();
  for (let i = 0; i < span; i++) {
    const d = addDays(start, i);
    const wk = isoWeekKey(d);
    if (!byWeek.has(wk)) byWeek.set(wk, { key: wk, label: wk.slice(-3), sales: 0, tb: 0, activeDays: 0 });
  }
  const perDay = new Map<string, { sales: number; tb: number }>();
  for (const e of rows) {
    const cur = perDay.get(e.entry_date) ?? { sales: 0, tb: 0 };
    cur.sales += Number(e.sales || 0);
    cur.tb += e.tb_sek != null ? Number(e.tb_sek) : 0;
    perDay.set(e.entry_date, cur);
  }
  for (const [date, v] of perDay) {
    const b = byWeek.get(isoWeekKey(date));
    if (!b) continue;
    b.sales += v.sales;
    b.tb += v.tb;
    b.activeDays += 1;
  }
  return { granularity, buckets: [...byWeek.values()] };
}
