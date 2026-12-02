/* ------------------------------------------------------------------ *
 * Teamkarta — styrkor per säljare, normaliserat per registrerad dag.
 *
 * Index 100 = teamets snitt per registrerad säljardag. Det ger en jämförelse
 * som inte påverkas av att säljare har arbetat olika många dagar. Ingen
 * sorterad topplista: säljare visas alfabetiskt, så att ingen ranking bygger
 * på olika underlag.
 *
 * Regler:
 *  - Dagar räknas som unika datum med registrering.
 *  - Tjänsters per-dag-snitt räknas över dagar med tjänstuppdelning, inte alla dagar.
 *  - TB-snitt räknas över dagar med registrerad TB.
 *  - Saknad uppdelning eller TB ger null (Ingen registrerad än), aldrig 0.
 *  - Under TEAM_MAP_MIN_DAYS registrerade dagar visas inget index.
 * ------------------------------------------------------------------ */
import { SERVICE_KEYS, SERVICE_LABEL, SERVICE_SALES_FIELD, SERVICE_TB_FIELD, hasServiceSplit, type ServiceKey } from './services';
import type { Entry } from './types';

/** Minsta antal registrerade dagar för att en säljare ska få index. */
export const TEAM_MAP_MIN_DAYS = 3;
/** Index från och med detta värde räknas som styrka. */
export const TEAM_MAP_STRONG = 115;
/** Index upp till och med detta värde räknas som under teamsnitt. */
export const TEAM_MAP_WEAK = 85;
/** Variationskoefficient upp till detta värde räknas som jämn dagsprestation. */
export const TEAM_MAP_EVEN_CV = 0.5;

export type TeamMapTone = 'strong' | 'even' | 'weak' | 'none' | 'thin';

export type TeamMapDimKey = 'sales' | 'tb' | 'avgTb' | ServiceKey;

export type TeamMapDim = {
  key: TeamMapDimKey;
  label: string;
  /** Värde per dag (sälj, tjänst, TB) eller snitt-TB per enhet. Null om ingen data. */
  rate: number | null;
  /** Index mot teamsnitt (100 = teamets snitt per säljardag). Null utan tillräckligt underlag. */
  index: number | null;
  tone: TeamMapTone;
};

export type TeamMapSeller = {
  username: string;
  displayName: string;
  activeDays: number;
  sufficient: boolean;
  dims: TeamMapDim[];
  /** Relativ förändring av sälj per dag mot förra perioden. Null utan tillräckligt underlag i båda. */
  trendPct: number | null;
  /** Variationskoefficient för dagligt sälj. Null utan tillräckligt underlag. */
  cv: number | null;
  consistency: 'even' | 'varied' | null;
};

export type TeamMapResult = {
  sellers: TeamMapSeller[];
  /** Teamets referenstal per säljardag. Null om ingen data. */
  reference: Record<TeamMapDimKey, number | null>;
  notes: string[];
};

type Agg = {
  sales: number;
  activeDates: Set<string>;
  tb: number;
  tbDates: Set<string>;
  salesWithTb: number;
  services: Record<ServiceKey, { sales: number; splitDates: Set<string> }>;
  dailySales: Map<string, number>;
};

const newAgg = (): Agg => ({
  sales: 0,
  activeDates: new Set(),
  tb: 0,
  tbDates: new Set(),
  salesWithTb: 0,
  services: Object.fromEntries(SERVICE_KEYS.map((k) => [k, { sales: 0, splitDates: new Set<string>() }])) as Agg['services'],
  dailySales: new Map(),
});

function aggregate(rows: Entry[]): Agg {
  const a = newAgg();
  for (const e of rows) {
    const s = Number(e.sales || 0);
    a.sales += s;
    a.activeDates.add(e.entry_date);
    a.dailySales.set(e.entry_date, (a.dailySales.get(e.entry_date) ?? 0) + s);
    if (e.tb_sek != null) {
      a.tb += Number(e.tb_sek);
      a.salesWithTb += s;
      a.tbDates.add(e.entry_date);
    }
    // Endast registrerade tjänstefält räknas. Ett null-fält är saknad uppdelning, inte 0.
    if (hasServiceSplit(e)) {
      for (const k of SERVICE_KEYS) {
        const v = e[SERVICE_SALES_FIELD[k]];
        if (v == null) continue;
        a.services[k].sales += Number(v);
        a.services[k].splitDates.add(e.entry_date);
      }
    }
  }
  return a;
}

const rateOf = (sum: number, days: number): number | null => (days > 0 ? sum / days : null);

function toneOf(index: number | null, sufficient: boolean): TeamMapTone {
  if (!sufficient) return 'thin';
  if (index == null) return 'none';
  if (index >= TEAM_MAP_STRONG) return 'strong';
  if (index <= TEAM_MAP_WEAK) return 'weak';
  return 'even';
}

const indexOf = (rate: number | null, ref: number | null): number | null =>
  rate != null && ref != null && ref > 0 ? Math.round((rate / ref) * 100) : null;

function cvOf(dailySales: Map<string, number>): number | null {
  const values = [...dailySales.values()];
  if (values.length < 2) return null;
  const mean = values.reduce((s, x) => s + x, 0) / values.length;
  if (mean <= 0) return null;
  const variance = values.reduce((s, x) => s + (x - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

export function buildTeamMap(params: {
  entries: Entry[];
  sellers: { username: string; displayName: string }[];
  /** Föregående period för trend. Tom lista ger ingen trend. */
  previousEntries?: Entry[];
}): TeamMapResult {
  const { entries, sellers, previousEntries = [] } = params;
  const notes: string[] = [];

  const byName = new Map<string, Entry[]>();
  for (const e of entries) {
    const list = byName.get(e.seller_username) ?? [];
    list.push(e);
    byName.set(e.seller_username, list);
  }
  const prevByName = new Map<string, Entry[]>();
  for (const e of previousEntries) {
    const list = prevByName.get(e.seller_username) ?? [];
    list.push(e);
    prevByName.set(e.seller_username, list);
  }

  // Team-referens: summor över alla säljare, dividerat med summerade säljardagar.
  const teamAll = newAgg();
  const perSeller = sellers
    .map((s) => ({ ...s, agg: aggregate(byName.get(s.username) ?? []) }))
    .filter((s) => s.agg.activeDates.size > 0);
  for (const s of perSeller) {
    teamAll.sales += s.agg.sales;
    for (const d of s.agg.activeDates) teamAll.activeDates.add(`${s.username}|${d}`);
    teamAll.tb += s.agg.tb;
    teamAll.salesWithTb += s.agg.salesWithTb;
    for (const d of s.agg.tbDates) teamAll.tbDates.add(`${s.username}|${d}`);
    for (const k of SERVICE_KEYS) {
      teamAll.services[k].sales += s.agg.services[k].sales;
      for (const d of s.agg.services[k].splitDates) teamAll.services[k].splitDates.add(`${s.username}|${d}`);
    }
  }
  const teamSellerDays = teamAll.activeDates.size;
  const reference: TeamMapResult['reference'] = {
    sales: rateOf(teamAll.sales, teamSellerDays),
    tb: rateOf(teamAll.tb, teamAll.tbDates.size),
    avgTb: teamAll.salesWithTb > 0 ? teamAll.tb / teamAll.salesWithTb : null,
    brandkollen: rateOf(teamAll.services.brandkollen.sales, teamAll.services.brandkollen.splitDates.size),
    konsumentkollen: rateOf(teamAll.services.konsumentkollen.sales, teamAll.services.konsumentkollen.splitDates.size),
    bolagskollen: rateOf(teamAll.services.bolagskollen.sales, teamAll.services.bolagskollen.splitDates.size),
  };

  const sellerRows: TeamMapSeller[] = [...perSeller]
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'sv'))
    .map((s) => {
      const a = s.agg;
      const days = a.activeDates.size;
      const sufficient = days >= TEAM_MAP_MIN_DAYS;

      const salesRate = rateOf(a.sales, days);
      const tbRate = rateOf(a.tb, a.tbDates.size);
      const avgTb = a.salesWithTb > 0 ? a.tb / a.salesWithTb : null;

      // Under minsta underlag visas varken värden eller index (inga snitt utan tillräcklig datamängd).
      const dim = (key: TeamMapDimKey, label: string, rate: number | null, ref: number | null): TeamMapDim => {
        if (!sufficient) return { key, label, rate: null, index: null, tone: 'thin' };
        const index = indexOf(rate, ref);
        return { key, label, rate: rate == null ? null : Math.round(rate * 10) / 10, index, tone: toneOf(index, true) };
      };

      const dims: TeamMapDim[] = [
        dim('sales', 'Sälj per dag', salesRate, reference.sales),
        dim('tb', 'TB per dag', tbRate, reference.tb),
        dim('avgTb', 'Snitt-TB', avgTb, reference.avgTb),
        ...SERVICE_KEYS.map((k) =>
          dim(k, SERVICE_LABEL[k], rateOf(a.services[k].sales, a.services[k].splitDates.size), reference[k]),
        ),
      ];

      const cv = sufficient ? cvOf(a.dailySales) : null;
      const consistency = cv == null ? null : cv <= TEAM_MAP_EVEN_CV ? 'even' : 'varied';

      let trendPct: number | null = null;
      const prev = aggregate(prevByName.get(s.username) ?? []);
      const prevDays = prev.activeDates.size;
      const prevRate = rateOf(prev.sales, prevDays);
      if (sufficient && prevDays >= TEAM_MAP_MIN_DAYS && salesRate != null && prevRate != null && prevRate > 0) {
        trendPct = (salesRate - prevRate) / prevRate;
      }

      return { username: s.username, displayName: s.displayName, activeDays: days, sufficient, dims, trendPct, cv, consistency };
    });

  if (sellerRows.some((s) => !s.sufficient)) {
    notes.push(`Säljare med färre än ${TEAM_MAP_MIN_DAYS} registrerade dagar visas utan index.`);
  }
  if (sellerRows.filter((s) => s.sufficient).length === 1) {
    notes.push('Bara en säljare har tillräckligt underlag, så index jämförs mot den säljarens egna dagar.');
  }
  if (sellerRows.length === 0) {
    notes.push('Ingen registrering i perioden ännu.');
  }

  return { sellers: sellerRows, reference, notes };
}
