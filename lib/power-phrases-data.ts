/* ------------------------------------------------------------------ *
 * Power Phrases — personliga data (egna formuleringar, senast använda,
 * kopieringar, dagens val och personlig utveckling). Samma modell används på
 * servern (en rad per användare) och i klientens cache. Allt som läses in
 * saneras här.
 * ------------------------------------------------------------------ */

import { sanitizeOwnPhrases, PP_MAX_RECENT, type OwnPhrase } from '@/lib/power-phrases';
import { DAILY_HISTORY_LIMIT } from '@/lib/power-phrases-search';
import { sanitizeCollections, type PhraseCollection } from '@/lib/power-phrases-collections';
import { EMPTY_DNA, EMPTY_SIGNALS, sanitizeDna, sanitizeSignals, type DnaSignals, type SalesDna } from '@/lib/sales-dna';

export const OWN_PHRASES_MAX = 200;
export const COPY_KEYS_MAX = 300;
export const COPY_COUNT_MAX = 1_000_000;
/** Listor för "fungerat bra" och "öva mer på". */
export const LIST_MAX = 50;
/** Hur många dagar av aktivitet som sparas för översikten. */
export const HISTORY_DAYS_MAX = 120;

export type DailyState = {
  /** Datum (YYYY-MM-DD) som valet gäller. */
  date: string;
  id: string;
  /** Senast visade id först. Används för att undvika upprepning. */
  shown: string[];
};

/** Antal händelser en dag. Bara räknare, inga texter. */
export type DayStats = {
  /** Kopieringar. */
  c: number;
  /** Egna formuleringar som skapades. */
  n: number;
};

export type PersonalPhraseData = {
  own: OwnPhrase[];
  /** Senast använda id, nyast först. */
  recent: string[];
  /** Antal gånger en formulering kopierats, per id. */
  copies: Record<string, number>;
  daily: DailyState | null;
  /** Formuleringar som användaren markerat som "fungerat bra". */
  worked: string[];
  /** Formuleringar som användaren vill öva mer på. */
  practice: string[];
  /** Aktivitet per dag (YYYY-MM-DD). */
  history: Record<string, DayStats>;
  /** Egna samlingar av formuleringar (bara id). */
  collections: PhraseCollection[];
  /** Personlig säljprofil (Sales DNA). Användaren väljer själv allt. */
  dna: SalesDna;
  /** Räknare från användarens val (Phrase DNA). Inga texter. */
  signals: DnaSignals;
};

export const EMPTY_PERSONAL_DATA: PersonalPhraseData = {
  own: [],
  recent: [],
  copies: {},
  daily: null,
  worked: [],
  practice: [],
  history: {},
  collections: [],
  dna: EMPTY_DNA,
  signals: EMPTY_SIGNALS,
};

const ID_RE = /^[\p{L}\p{N}_:.-]{1,80}$/u;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeIds(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const x of raw) {
    if (typeof x !== 'string' || !ID_RE.test(x) || out.includes(x)) continue;
    out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizeHistory(raw: unknown): Record<string, DayStats> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([date]) => DATE_RE.test(date))
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .slice(0, HISTORY_DAYS_MAX);
  const out: Record<string, DayStats> = {};
  for (const [date, v] of entries) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const c = Math.min(Math.max(0, Math.floor(Number(r.c) || 0)), COPY_COUNT_MAX);
    const n = Math.min(Math.max(0, Math.floor(Number(r.n) || 0)), COPY_COUNT_MAX);
    if (c > 0 || n > 0) out[date] = { c, n };
  }
  return out;
}

export function sanitizePersonalData(raw: unknown): PersonalPhraseData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_PERSONAL_DATA, copies: {} };
  const r = raw as Record<string, unknown>;

  const own = sanitizeOwnPhrases(r.own).slice(0, OWN_PHRASES_MAX);

  const recent = sanitizeIds(r.recent, PP_MAX_RECENT);

  const copies: Record<string, number> = {};
  if (r.copies && typeof r.copies === 'object' && !Array.isArray(r.copies)) {
    for (const [k, v] of Object.entries(r.copies as Record<string, unknown>)) {
      if (Object.keys(copies).length >= COPY_KEYS_MAX) break;
      if (!ID_RE.test(k)) continue;
      const n = Math.floor(Number(v));
      if (Number.isFinite(n) && n > 0) copies[k] = Math.min(n, COPY_COUNT_MAX);
    }
  }

  let daily: DailyState | null = null;
  const d = r.daily as Record<string, unknown> | null | undefined;
  if (d && typeof d === 'object' && typeof d.date === 'string' && DATE_RE.test(d.date) && typeof d.id === 'string' && ID_RE.test(d.id)) {
    daily = { date: d.date, id: d.id, shown: sanitizeIds(d.shown, DAILY_HISTORY_LIMIT) };
  }

  return {
    own,
    recent,
    copies,
    daily,
    worked: sanitizeIds(r.worked, LIST_MAX),
    practice: sanitizeIds(r.practice, LIST_MAX),
    history: sanitizeHistory(r.history),
    collections: sanitizeCollections(r.collections),
    dna: sanitizeDna(r.dna),
    signals: sanitizeSignals(r.signals),
  };
}

/** Lägger ett id först i listan, utan dubbletter, och kapar listan. */
export function bumpRecent(recent: string[], id: string, max: number = PP_MAX_RECENT): string[] {
  return [id, ...recent.filter((x) => x !== id)].slice(0, max);
}

export function bumpCopy(copies: Record<string, number>, id: string): Record<string, number> {
  const next = { ...copies, [id]: Math.min((copies[id] ?? 0) + 1, COPY_COUNT_MAX) };
  // Behåll de vanligaste träffarna om vi passerar gränsen.
  const keys = Object.keys(next);
  if (keys.length <= COPY_KEYS_MAX) return next;
  // Vid lika antal behålls den som just kopierades.
  const kept = keys
    .sort((a, b) => next[b] - next[a] || (a === id ? -1 : b === id ? 1 : 0))
    .slice(0, COPY_KEYS_MAX);
  return Object.fromEntries(kept.map((k) => [k, next[k]]));
}

export function shownWith(daily: DailyState | null, date: string, id: string): DailyState {
  const shown = [id, ...(daily?.shown ?? []).filter((x) => x !== id)].slice(0, DAILY_HISTORY_LIMIT);
  return { date, id, shown };
}

/** Växlar ett id i en lista ("fungerat bra" / "öva mer"). Nyast först. */
export function toggleInList(list: string[], id: string, max: number = LIST_MAX): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return [id, ...list].slice(0, max);
}

/** Lägger till en händelse för ett datum. Äldsta dagar tas bort först. */
export function bumpHistory(
  history: Record<string, DayStats>,
  date: string,
  field: keyof DayStats,
  amount = 1,
): Record<string, DayStats> {
  const prev = history[date] ?? { c: 0, n: 0 };
  const next: Record<string, DayStats> = { ...history, [date]: { ...prev, [field]: prev[field] + amount } };
  const dates = Object.keys(next).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  if (dates.length <= HISTORY_DAYS_MAX) return next;
  return Object.fromEntries(dates.slice(0, HISTORY_DAYS_MAX).map((d) => [d, next[d]]));
}

/** Veckoräkning med måndag som veckostart. `today` är YYYY-MM-DD. */
export function weekStart(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = (dt.getUTCDay() + 6) % 7; // måndag = 0
  dt.setUTCDate(dt.getUTCDate() - day);
  return dt.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Personlig översikt: kopieringar den här veckan och förra veckan, och hur
 * många dagar det har varit aktivitet. Ingen rangordning mot andra.
 */
export function weeklyOverview(history: Record<string, DayStats>, today: string) {
  const thisStart = weekStart(today);
  const prevStart = addDays(thisStart, -7);
  let thisWeek = 0;
  let prevWeek = 0;
  let newOwn = 0;
  let activeDays = 0;
  for (const [date, s] of Object.entries(history)) {
    if (date >= thisStart && date <= today) {
      thisWeek += s.c;
      newOwn += s.n;
    } else if (date >= prevStart && date < thisStart) {
      prevWeek += s.c;
    }
    if (date >= thisStart && date <= today && (s.c > 0 || s.n > 0)) activeDays += 1;
  }
  return { thisWeek, prevWeek, newOwn, activeDays };
}
