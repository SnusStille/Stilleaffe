/* ------------------------------------------------------------------ *
 * Tjänsteintelligens — jämförelse av Brandkollen, Konsumentkollen och
 * Bolagskollen för en period mot föregående period.
 *
 * Allt bygger på registrerade sales_entries via lib/services.ts. Inga
 * priser, marginaler eller prognoser. Okänd TB (null) räknas aldrig som 0
 * i snitt-TB: snittet görs endast på sålda enheter där TB är registrerad.
 *
 * Trend- och andelsobservationer visas först när underlaget är tillräckligt
 * (minst SERVICE_TREND_MIN_UNITS enheter i båda perioderna). Annars utelämnas
 * de i stället för att visa missvisande procent.
 * ------------------------------------------------------------------ */
import { SERVICE_KEYS, SERVICE_LABEL, SERVICE_SALES_FIELD, SERVICE_TB_FIELD, serviceSalesSum, type ServiceKey } from './services';
import { fmt } from './calc';
import type { Entry } from './types';

/** Minsta antal enheter i både aktuell och föregående period för trend/andel. */
export const SERVICE_TREND_MIN_UNITS = 5;
/** Förändring i andel (procentenheter) som räknas som en märkbar förskjutning. */
export const SERVICE_SHARE_SHIFT_PTS = 5;
/** Andel osplittade enheter som räknas som ett datakvalitetsproblem. */
export const UNSPLIT_WARN_SHARE = 0.3;

export type ServiceIntelRow = {
  key: ServiceKey;
  label: string;
  /** Sålda enheter i tjänsten under perioden. */
  sales: number;
  /** Summerad TB för tjänsten (endast registrerad TB). */
  tb: number;
  /** Antal sålda enheter där tjänstens TB är registrerad. */
  tbKnownSales: number;
  /** TB per registrerad enhet, null om ingen TB är registrerad. */
  avgTb: number | null;
  /** Andel av alla sålda enheter i perioden (inkl. ej uppdelat), null utan sälj. */
  shareOfSales: number | null;
  /** Andel av summerad tjänst-TB, null om ingen tjänst-TB finns. */
  shareOfTb: number | null;
  prevSales: number;
  prevShareOfSales: number | null;
  /** Relativ förändring av sälj mot föregående period. Null utan tillräckligt underlag. */
  salesDeltaPct: number | null;
};

export type ServiceObservationKind = 'top_tb' | 'fastest_growth' | 'share_shift' | 'unsplit';

export type ServiceObservation = {
  id: string;
  kind: ServiceObservationKind;
  /** Vilken tjänst observationen gäller, om den är tjänstspecifik. */
  service?: ServiceKey;
  /** Rubrik i en mening. */
  title: string;
  /** Underliggande data, med siffror från registreringarna. */
  evidence: string;
  /** Varför det är intressant. */
  why: string;
  /** Möjlig åtgärd. */
  action: string;
  tone: 'good' | 'info' | 'warn';
};

export type ServiceIntelligence = {
  rows: ServiceIntelRow[];
  totals: { sales: number; tb: number; unsplitSales: number; prevSales: number };
  observations: ServiceObservation[];
};

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const pct = (n: number) => `${Math.round(n * 100)} %`;

function serviceAggregate(entries: Entry[], key: ServiceKey) {
  const salesField = SERVICE_SALES_FIELD[key];
  const tbField = SERVICE_TB_FIELD[key];
  let sales = 0;
  let tb = 0;
  let tbKnownSales = 0;
  for (const e of entries) {
    const s = Number(e[salesField] || 0);
    sales += s;
    const t = e[tbField];
    if (t != null) {
      tb += Number(t);
      tbKnownSales += s;
    }
  }
  return { sales, tb, tbKnownSales };
}

export function buildServiceIntelligence(params: {
  current: Entry[];
  previous: Entry[];
}): ServiceIntelligence {
  const { current, previous } = params;

  const totalSales = sum(current.map((e) => Number(e.sales || 0)));
  const prevTotalSales = sum(previous.map((e) => Number(e.sales || 0)));
  const unsplitSales = sum(current.map((e) => Math.max(0, Number(e.sales || 0) - serviceSalesSum(e))));
  const serviceTbSum = sum(SERVICE_KEYS.map((k) => serviceAggregate(current, k).tb));

  const rows: ServiceIntelRow[] = SERVICE_KEYS.map((key) => {
    const cur = serviceAggregate(current, key);
    const prev = serviceAggregate(previous, key);
    const shareOfSales = totalSales > 0 ? cur.sales / totalSales : null;
    const prevShareOfSales = prevTotalSales > 0 ? prev.sales / prevTotalSales : null;
    const enoughBoth = cur.sales >= SERVICE_TREND_MIN_UNITS && prev.sales >= SERVICE_TREND_MIN_UNITS;
    return {
      key,
      label: SERVICE_LABEL[key],
      sales: cur.sales,
      tb: cur.tb,
      tbKnownSales: cur.tbKnownSales,
      avgTb: cur.tbKnownSales > 0 ? Math.round(cur.tb / cur.tbKnownSales) : null,
      shareOfSales,
      shareOfTb: serviceTbSum > 0 && cur.tbKnownSales > 0 ? cur.tb / serviceTbSum : null,
      prevSales: prev.sales,
      prevShareOfSales,
      salesDeltaPct: enoughBoth ? (cur.sales - prev.sales) / prev.sales : null,
    };
  });

  const observations: ServiceObservation[] = [];

  // 1. Störst TB-bidrag — endast vid ett tydligt ledarskap (inga lika värden).
  const withTb = rows.filter((r) => r.tb > 0);
  if (withTb.length) {
    const top = withTb.reduce((a, b) => (b.tb > a.tb ? b : a));
    const tied = withTb.filter((r) => r.tb === top.tb).length > 1;
    if (!tied && top.shareOfTb != null) {
      observations.push({
        id: `top_tb:${top.key}`,
        kind: 'top_tb',
        service: top.key,
        title: `${top.label} står för störst andel av TB`,
        evidence: `${top.label}: ${fmt(top.tb)} kr TB (${pct(top.shareOfTb)} av tjänsternas TB), ${top.sales} sålda.`,
        why: 'Den tjänst som bär mest TB i perioden.',
        action: `Se vilka säljare som ligger bakom ${top.label} i produktfördelningen och dela gärna deras upplägg.`,
        tone: 'good',
      });
    }
  }

  // 2. Snabbast växande — kräver minst SERVICE_TREND_MIN_UNITS i båda perioderna.
  const growing = rows.filter((r) => r.salesDeltaPct != null && r.salesDeltaPct > 0);
  if (growing.length) {
    const fastest = growing.reduce((a, b) => ((b.salesDeltaPct ?? 0) > (a.salesDeltaPct ?? 0) ? b : a));
    const tiedFast = growing.filter((r) => r.salesDeltaPct === fastest.salesDeltaPct).length > 1;
    if (!tiedFast) {
      observations.push({
        id: `fastest_growth:${fastest.key}`,
        kind: 'fastest_growth',
        service: fastest.key,
        title: `${fastest.label} utvecklas snabbast`,
        evidence: `${fastest.label}: ${fastest.sales} sålda mot ${fastest.prevSales} föregående period (+${pct(fastest.salesDeltaPct ?? 0)}).`,
        why: 'Störst relativ ökning i sälj bland tjänsterna.',
        action: 'Håll takten och kontrollera att TB registreras på alla delposter.',
        tone: 'good',
      });
    }
  }

  // 3. Andelsförskjutning — tjänst som ökat eller minskat märkbart i andel av sälj.
  const shifts = rows
    .filter((r) => r.shareOfSales != null && r.prevShareOfSales != null && r.sales >= SERVICE_TREND_MIN_UNITS && r.prevSales >= SERVICE_TREND_MIN_UNITS)
    .map((r) => ({ r, delta: (r.shareOfSales ?? 0) - (r.prevShareOfSales ?? 0) }))
    .filter((x) => Math.abs(x.delta) * 100 >= SERVICE_SHARE_SHIFT_PTS)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  if (shifts.length) {
    const { r, delta } = shifts[0];
    const up = delta > 0;
    observations.push({
      id: `share_shift:${r.key}`,
      kind: 'share_shift',
      service: r.key,
      title: up ? `${r.label} har ökat sin andel av försäljningen` : `${r.label} har minskat sin andel av försäljningen`,
      evidence: `${r.label}: ${pct(r.prevShareOfSales ?? 0)} av sälj förra perioden, ${pct(r.shareOfSales ?? 0)} nu.`,
      why: 'Mixen mellan tjänsterna har förskjutits.',
      action: up ? `Kontrollera att ${r.label} inte tar sälj från de andra tjänsterna i onödan.` : `Fråga teamet vad som ligger bakom tappet i ${r.label}.`,
      tone: up ? 'info' : 'warn',
    });
  }

  // 4. Datakvalitet — hög andel osplittad försäljning gör tjänstjämförelsen mindre säker.
  if (totalSales > 0 && unsplitSales / totalSales >= UNSPLIT_WARN_SHARE) {
    observations.push({
      id: 'unsplit:current',
      kind: 'unsplit',
      title: 'Många sälj saknar tjänstuppdelning',
      evidence: `${unsplitSales} av ${totalSales} sälj (${pct(unsplitSales / totalSales)}) är registrerade som Ej uppdelat.`,
      why: 'Tjänstjämförelsen bygger bara på uppdelad försäljning.',
      action: 'Komplettera uppdelningen i nästa registrering där det går. Äldre data ändras inte automatiskt.',
      tone: 'warn',
    });
  }

  return {
    rows,
    totals: { sales: totalSales, tb: sum(rows.map((r) => r.tb)), unsplitSales, prevSales: prevTotalSales },
    observations: observations.slice(0, 4),
  };
}
