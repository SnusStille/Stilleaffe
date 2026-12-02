import { addDays, isWorkday, monthOf } from './calc';
import type { Entry } from './types';

/* ------------------------------------------------------------------ *
 * Comeback Tracker — upptäcker återkomst efter en svag period.
 * Ren beräkning på registrerade dagar; en dag utan registrering
 * räknas ALDRIG som 0 sälj.
 * ------------------------------------------------------------------ */

export type ComebackSignal = {
  /** Comeback-dagen (senaste registrerade dagen i sekvensen). */
  date: string;
  /** Avtal på comeback-dagen. */
  sales: number;
  /** Antal svaga registrerade dagar direkt före. */
  weakDays: number;
  /** Personligt snitt per registrerad dag (avrundat till 1 decimal). */
  baseline: number;
};

/**
 * Returnerar en comeback-signal när säljaren efter minst två svaga dagar
 * (<50 % av eget snitt) levererat en dag på eller över snittet.
 * Kräver minst 6 registrerade dagar totalt, och att comeback-dagen är
 * aktuell (idag eller inom de tre senaste kalenderdagarna).
 * Returnerar null när underlaget saknas — inga antaganden om dagar
 * utan registrering.
 */
export function detectComeback(
  entries: Pick<Entry, 'entry_date' | 'sales'>[],
  today: string,
): ComebackSignal | null {
  const days = entries
    .filter((e) => e.entry_date <= today)
    .map((e) => ({ date: e.entry_date, sales: Number(e.sales || 0) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 6) return null;

  const baseline = days.reduce((s, d) => s + d.sales, 0) / days.length;
  if (baseline < 1) return null;

  const last = days[days.length - 1];
  // Comeback-dagen måste vara aktuell: idag eller högst tre dagar gammal.
  let age = 0;
  for (let d = last.date; d < today && age <= 3; d = addDays(d, 1)) age += 1;
  if (age > 3) return null;

  if (last.sales < baseline || last.sales <= 0) return null;

  // Räkna svaga dagar (<50 % av snittet) direkt före comeback-dagen.
  let weakDays = 0;
  for (let i = days.length - 2; i >= 0; i--) {
    if (days[i].sales < baseline * 0.5) weakDays += 1;
    else break;
  }
  if (weakDays < 2) return null;

  return {
    date: last.date,
    sales: last.sales,
    weakDays,
    baseline: Math.round(baseline * 10) / 10,
  };
}

export type TeamRecords = {
  bestDay: {
    entry_date: string;
    sales: number;
    tb_sek: number;
    seller_username: string;
    display_name: string;
  } | null;
  bestMonth: {
    month_key: string;
    sales: number;
    tb_sek: number;
  } | null;
  longestStreak: number;
  lifetime: {
    sales: number;
    tb: number;
    days: number;
  };
};

export function computeTeamRecords(
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'seller_username'>[],
  nameByUser: Record<string, string>,
): TeamRecords {
  if (!entries.length) {
    return {
      bestDay: null,
      bestMonth: null,
      longestStreak: 0,
      lifetime: { sales: 0, tb: 0, days: 0 },
    };
  }

  let bestDay: TeamRecords['bestDay'] = null;
  const byMonth = new Map<string, { sales: number; tb_sek: number }>();
  const activeDates = new Set<string>();
  let totalSales = 0;
  let totalTb = 0;

  for (const e of entries) {
    const s = Number(e.sales || 0);
    const tb = Number(e.tb_sek || 0);
    totalSales += s;
    totalTb += tb;

    if (s > 0) activeDates.add(e.entry_date);

    if (
      !bestDay ||
      s > bestDay.sales ||
      (s === bestDay.sales && tb > bestDay.tb_sek)
    ) {
      bestDay = {
        entry_date: e.entry_date,
        sales: s,
        tb_sek: tb,
        seller_username: e.seller_username,
        display_name: nameByUser[e.seller_username] || e.seller_username,
      };
    }

    const mk = monthOf(e.entry_date);
    const mAgg = byMonth.get(mk);
    if (mAgg) {
      mAgg.sales += s;
      mAgg.tb_sek += tb;
    } else {
      byMonth.set(mk, { sales: s, tb_sek: tb });
    }
  }

  let bestMonth: TeamRecords['bestMonth'] = null;
  for (const [month_key, agg] of byMonth.entries()) {
    if (!bestMonth || agg.sales > bestMonth.sales || (agg.sales === bestMonth.sales && agg.tb_sek > bestMonth.tb_sek)) {
      bestMonth = { month_key, sales: agg.sales, tb_sek: agg.tb_sek };
    }
  }

  // Longest team workday streak with sales > 0
  const sortedDates = [...activeDates].sort();
  let longestStreak = 0;
  if (sortedDates.length > 0) {
    let run = 0;
    const start = sortedDates[0];
    const end = sortedDates[sortedDates.length - 1];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (activeDates.has(d)) {
        run += 1;
        if (run > longestStreak) longestStreak = run;
      } else if (isWorkday(d)) {
        run = 0;
      }
    }
  }

  return {
    bestDay,
    bestMonth,
    longestStreak,
    lifetime: {
      sales: totalSales,
      tb: totalTb,
      days: activeDates.size,
    },
  };
}

/* ------------------------------------------------------------------ *
 * Personliga rekord per tjänst (Brandkollen · Konsumentkollen · Bolagskollen)
 * Endast registrerade siffror. Saknad delning ger null, aldrig 0.
 * ------------------------------------------------------------------ */
import { SERVICE_KEYS, SERVICE_LABEL, SERVICE_SALES_FIELD, SERVICE_TB_FIELD, type ServiceKey } from './services';

/** Snitt-TB-rekord kräver minst så många enheter samma dag, så att en enskild affär inte blir rekord. */
export const SERVICE_AVG_RECORD_MIN_UNITS = 2;

export type ServiceRecord = {
  service: ServiceKey;
  label: string;
  bestDay: { entry_date: string; units: number } | null;
  bestAvgTb: { entry_date: string; avg: number; units: number } | null;
  lifetimeUnits: number;
  lifetimeAvgTb: number | null;
};

export function computeServiceRecords(entries: Entry[]): ServiceRecord[] {
  return SERVICE_KEYS.map((service) => {
    const salesField = SERVICE_SALES_FIELD[service];
    const tbField = SERVICE_TB_FIELD[service];
    let bestDay: ServiceRecord['bestDay'] = null;
    let bestAvgTb: ServiceRecord['bestAvgTb'] = null;
    let lifetimeUnits = 0;
    let tbSum = 0;
    let tbUnits = 0;

    for (const e of entries) {
      const units = Number(e[salesField] || 0);
      if (units <= 0) continue;
      lifetimeUnits += units;
      const tb = e[tbField];
      if (tb != null) {
        tbSum += Number(tb);
        tbUnits += units;
      }
      if (!bestDay || units > bestDay.units) {
        bestDay = { entry_date: e.entry_date, units };
      }
      if (tb != null && units >= SERVICE_AVG_RECORD_MIN_UNITS) {
        const avg = Math.round(Number(tb) / units);
        if (!bestAvgTb || avg > bestAvgTb.avg) {
          bestAvgTb = { entry_date: e.entry_date, avg, units };
        }
      }
    }

    return {
      service,
      label: SERVICE_LABEL[service],
      bestDay,
      bestAvgTb,
      lifetimeUnits,
      lifetimeAvgTb: tbUnits > 0 ? Math.round(tbSum / tbUnits) : null,
    };
  });
}
