/**
 * Produkt-/tjänstemodell för Label Lab: Brandkollen, Konsumentkollen, Bolagskollen.
 *
 * En registrering har totalt antal sälj (`sales`) och TB (`tb_sek`). Varje tjänst
 * kan valfritt anges som delpost (`<tjänst>_sales`, `<tjänst>_tb`). Det som inte
 * är uppdelat ligger i "Ej uppdelat". `null` betyder okänt, inte noll.
 *
 * Alla aggregat och vyer ska gå via denna modul så att tjänsterna behandlas lika.
 */
import type { Entry } from './types';

export const SERVICE_KEYS = ['brandkollen', 'konsumentkollen', 'bolagskollen'] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export const SERVICE_LABEL: Record<ServiceKey, string> = {
  brandkollen: 'Brandkollen',
  konsumentkollen: 'Konsumentkollen',
  bolagskollen: 'Bolagskollen',
};

export const SERVICE_SALES_FIELD = {
  brandkollen: 'brandkollen_sales',
  konsumentkollen: 'konsumentkollen_sales',
  bolagskollen: 'bolagskollen_sales',
} as const satisfies Record<ServiceKey, keyof Entry>;

export const SERVICE_TB_FIELD = {
  brandkollen: 'brandkollen_tb',
  konsumentkollen: 'konsumentkollen_tb',
  bolagskollen: 'bolagskollen_tb',
} as const satisfies Record<ServiceKey, keyof Entry>;

type SplitRow = Partial<Record<keyof Entry, unknown>>;

/** Sant om registreringen har minst en tjänstedelpost (oavsett värde). */
export function hasServiceSplit(e: SplitRow): boolean {
  return SERVICE_KEYS.some((k) => e[SERVICE_SALES_FIELD[k]] != null);
}

/** Summa av alla tjänstedelposter för en registrering. */
export function serviceSalesSum(e: SplitRow): number {
  return SERVICE_KEYS.reduce((s, k) => s + Number(e[SERVICE_SALES_FIELD[k]] || 0), 0);
}

export type ServiceTotals = Record<ServiceKey, { sales: number; tb: number }>;

/** Summerar sälj och TB per tjänst. Saknade värden räknas som 0. */
export function serviceTotals(entries: SplitRow[]): ServiceTotals {
  const out = {} as ServiceTotals;
  for (const k of SERVICE_KEYS) {
    out[k] = {
      sales: entries.reduce((s, e) => s + Number(e[SERVICE_SALES_FIELD[k]] || 0), 0),
      tb: entries.reduce((s, e) => s + Number(e[SERVICE_TB_FIELD[k]] || 0), 0),
    };
  }
  return out;
}

/** Genomsnittligt TB per såld enhet, avrundat till heltal kr. Null utan sälj. */
export function avgTbPerUnit(sales: number, tb: number): number | null {
  return sales > 0 ? Math.round(tb / sales) : null;
}
