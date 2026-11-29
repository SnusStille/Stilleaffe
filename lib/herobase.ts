import crypto from 'node:crypto';
import type { HourlyMap } from './types';

export type HeroBaseConfig = {
  baseUrl: string;
  username: string;
  password: string;
  webhookSecret: string;
};

export type HeroBaseAccount = {
  username?: string;
  projectRights?: string[];
  resourceRights?: { resource?: string; rights?: string[] }[];
  leadDefinitionEntryAccess?: string;
};

export type HeroBaseUser = {
  uniqueId?: string;
  username?: string;
  name?: string;
  orgCode?: string;
  email?: string;
  employeeNumber?: string;
  roles?: string[];
};

export type HeroBaseCall = {
  uniqueId?: string;
  uniqueLeadId?: string;
  connected?: boolean;
  incoming?: boolean;
  endCause?: string;
  startTime?: string;
  connectTime?: string | null;
  endTime?: string | null;
  previewDuration?: string | null;
  dialingDuration?: string | null;
  conversationDuration?: string | null;
  wrapUpDuration?: string | null;
  leadStatus?: string | null;
  leadClosure?: string | null;
  user?: HeroBaseUser | null;
  campaign?: { code?: string; name?: string; project?: string } | null;
};

export type HeroBaseReadyPeriod = {
  uniqueId?: string;
  orgCode?: string;
  startTime?: string;
  seconds?: number;
};

export type HeroBasePause = {
  user?: HeroBaseUser | null;
  pauseReason?: string;
  startTime?: string;
  duration?: string | null;
};

export type HeroBaseLead = {
  uniqueId?: string;
  status?: string;
  closure?: string;
  lastModifiedTime?: string;
  firstProcessedTime?: string | null;
  lastModifiedByUser?: HeroBaseUser | null;
  firstProcessedByUser?: HeroBaseUser | null;
  ownerUser?: HeroBaseUser | null;
  data?: Record<string, string> | null;
  customData?: Record<string, string> | null;
};

export type HeroBaseDailyBucket = {
  labelUsername: string;
  entryDate: string;
  calls: number;
  answeredCalls: number;
  unansweredCalls: number;
  contacts: number;
  avgCallMinutes: number | null;
  activeTalkMinutes: number;
  loggedInMinutes: number | null;
  pauseMinutes: number | null;
  hours: number | null;
  salesFromCalls: number;
  salesFromLeads: number;
  tbFromLeads: number | null;
};

const DEFAULT_BASE_URL = 'https://wshero03.herobase.com/api';
const STOCKHOLM = 'Europe/Stockholm';

export function getHeroBaseConfig(): HeroBaseConfig | null {
  const rawBase = (process.env.HEROBASE_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const username = (process.env.HEROBASE_USERNAME || '').trim();
  const password = (process.env.HEROBASE_PASSWORD || '').trim();
  const webhookSecret = (process.env.HEROBASE_WEBHOOK_SECRET || '').trim();
  if (!username || !password) return null;
  if (!/^https:\/\//i.test(rawBase)) {
    throw new Error('HEROBASE_BASE_URL måste använda https://');
  }
  return { baseUrl: rawBase, username, password, webhookSecret };
}

export function getHeroBaseWebhookSecret(): string {
  return (process.env.HEROBASE_WEBHOOK_SECRET || '').trim();
}

export function timingSafeSecretMatch(provided: string | null | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Parse ISO 8601 duration (e.g. PT4M32.5S, PT1H12M, P1DT2H, P0D) into seconds.
 * Returns 0 on missing or invalid input.
 */
export function parseIsoDurationSeconds(raw: string | null | undefined): number {
  if (!raw || typeof raw !== 'string') return 0;
  const s = raw.trim();
  const m = s.match(
    /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i,
  );
  if (!m) return 0;
  const years = Number(m[1] || 0);
  const months = Number(m[2] || 0);
  const days = Number(m[3] || 0);
  const hours = Number(m[4] || 0);
  const mins = Number(m[5] || 0);
  const secs = Number(m[6] || 0);
  const total = ((years * 365 + months * 30 + days) * 86400) + hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

/** Convert an ISO timestamp to a Stockholm YYYY-MM-DD date string. */
export function stockholmDayFromIso(iso: string | null | undefined): string | null {
  if (!iso || typeof iso !== 'string') return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ts));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/** Convert an ISO timestamp to a Stockholm 2-digit hour string ("00".."23"). */
export function stockholmHourFromIso(iso: string | null | undefined): string | null {
  if (!iso || typeof iso !== 'string') return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ts));
  const hr = parts.find((p) => p.type === 'hour')?.value;
  if (!hr || !/^\d{2}$/.test(hr)) return null;
  return hr;
}

export function extractProfitFromLead(lead: HeroBaseLead): number | null {
  const dicts = [lead.customData, lead.data].filter(Boolean) as Record<string, string>[];
  const candidateKeys = ['profit', 'tb', 'tb_sek', 'täckningsbidrag', 'tackningsbidrag', 'commission', 'provision'];
  for (const dict of dicts) {
    for (const [k, raw] of Object.entries(dict)) {
      const low = k.trim().toLowerCase();
      if (!candidateKeys.some((ck) => low === ck || low.includes(ck))) continue;
      const cleaned = String(raw || '').replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
      if (!cleaned) continue;
      const num = Number(cleaned);
      if (Number.isFinite(num) && num >= 0) return Math.round(num * 100) / 100;
    }
  }
  return null;
}

function authHeader(cfg: HeroBaseConfig): string {
  return 'Basic ' + Buffer.from(`${cfg.username}:${cfg.password}`).toString('base64');
}

export async function heroGet<T>(cfg: HeroBaseConfig, path: string, query?: Record<string, string | undefined>): Promise<T> {
  const url = new URL(`${cfg.baseUrl}${path.startsWith('/') ? path : `/${path}`}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') url.searchParams.set(k, v);
    }
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: authHeader(cfg),
      Accept: 'application/json',
      'X-Rate-Limit-Fair-Use-Policy': 'Minute rated',
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HeroBase API ${res.status} (${path}): ${body.slice(0, 180) || res.statusText}`);
  }
  return (await res.json()) as T;
}

export async function fetchHeroBaseAccount(cfg: HeroBaseConfig) {
  const [account, limits, counts] = await Promise.all([
    heroGet<HeroBaseAccount>(cfg, '/myaccount'),
    heroGet<Record<string, unknown>>(cfg, '/myaccount/request/limits').catch(() => null),
    heroGet<Record<string, unknown>>(cfg, '/myaccount/request/counts').catch(() => null),
  ]);
  return { account, limits, counts };
}

export async function fetchHeroBaseUsers(cfg: HeroBaseConfig): Promise<HeroBaseUser[]> {
  const res = await heroGet<HeroBaseUser[]>(cfg, '/users');
  return Array.isArray(res) ? res : [];
}

/**
 * Fetches calls across an inclusive Stockholm date window [startDate, endDate].
 * Uses 24h chunks via StartTime + TimeSpan=P1D so pagination stays safe and avoids large-payload rejections.
 */
export async function fetchHeroBaseCalls(
  cfg: HeroBaseConfig,
  startDate: string,
  endDate: string,
  orgCode?: string,
): Promise<HeroBaseCall[]> {
  const path = orgCode ? `/users/${encodeURIComponent(orgCode)}/calls` : '/calls';
  const out: HeroBaseCall[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 45) {
    guard++;
    const chunk = await heroGet<HeroBaseCall[]>(cfg, path, {
      StartTime: `${cursor}T00:00:00Z`,
      TimeSpan: 'P1D',
      Include: 'campaign,user',
    });
    if (Array.isArray(chunk)) out.push(...chunk);
    const d = new Date(`${cursor}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    cursor = d.toISOString().slice(0, 10);
  }
  return out;
}

export async function fetchHeroBaseReadyPeriods(
  cfg: HeroBaseConfig,
  startDate: string,
  endDate: string,
): Promise<HeroBaseReadyPeriod[]> {
  const days = Math.max(
    1,
    Math.min(45, Math.round((Date.parse(`${endDate}T12:00:00Z`) - Date.parse(`${startDate}T12:00:00Z`)) / 86_400_000) + 1),
  );
  const res = await heroGet<HeroBaseReadyPeriod[]>(cfg, '/calls/agentreadyperiods', {
    FromTime: `${startDate}T00:00:00Z`,
    TimeSpan: `P${days}D`,
  });
  return Array.isArray(res) ? res : [];
}

export async function fetchHeroBasePauses(
  cfg: HeroBaseConfig,
  startDate: string,
  endDate: string,
): Promise<HeroBasePause[]> {
  const days = Math.max(
    1,
    Math.min(45, Math.round((Date.parse(`${endDate}T12:00:00Z`) - Date.parse(`${startDate}T12:00:00Z`)) / 86_400_000) + 1),
  );
  const res = await heroGet<HeroBasePause[]>(cfg, '/organizationalunits/pauses', {
    FromTime: `${startDate}T00:00:00Z`,
    TimeSpan: `P${days}D`,
  });
  return Array.isArray(res) ? res : [];
}

export async function fetchHeroBaseSuccessLeads(
  cfg: HeroBaseConfig,
  startDate: string,
  endDate: string,
): Promise<HeroBaseLead[]> {
  const res = await heroGet<HeroBaseLead[]>(cfg, '/simpleleads', {
    Projects: '*',
    ModifiedFrom: `${startDate}T00:00:00Z`,
    ModifiedTo: `${endDate}T23:59:59Z`,
    Statuses: 'UserProcessed',
    LeadClosures: 'Success',
    Include: 'campaign,lastModifiedByUser',
  });
  return Array.isArray(res) ? res : [];
}

/**
 * Pure aggregation function: combines calls, agent ready periods, pauses and closed leads
 * into per-seller, per-Stockholm-day metrics using an explicit orgCode -> Label Lab username map.
 */
export function aggregateHeroBaseDailyStats(params: {
  calls: HeroBaseCall[];
  readyPeriods: HeroBaseReadyPeriod[];
  pauses: HeroBasePause[];
  leads: HeroBaseLead[];
  userMap: Record<string, string>; // lowercased orgCode / username -> labelUsername
}): HeroBaseDailyBucket[] {
  const { calls, readyPeriods, pauses, leads, userMap } = params;

  type Acc = {
    labelUsername: string;
    entryDate: string;
    calls: number;
    answeredCalls: number;
    unansweredCalls: number;
    contactedLeadIds: Set<string>;
    talkSeconds: number;
    wrapSeconds: number;
    readySeconds: number;
    hasReadyData: boolean;
    pauseSeconds: number;
    hasPauseData: boolean;
    salesFromCalls: number;
    leadIdsWon: Set<string>;
    tbSum: number;
    tbCount: number;
  };

  const buckets = new Map<string, Acc>();
  const resolveLabelUser = (user?: HeroBaseUser | null, orgCodeRaw?: string): string | null => {
    const keys = [orgCodeRaw, user?.orgCode, user?.username, user?.name]
      .filter(Boolean)
      .map((s) => String(s).trim().toLowerCase());
    for (const k of keys) {
      if (userMap[k]) return userMap[k];
    }
    return null;
  };

  const getBucket = (labelUsername: string, entryDate: string): Acc => {
    const key = `${labelUsername}::${entryDate}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        labelUsername,
        entryDate,
        calls: 0,
        answeredCalls: 0,
        unansweredCalls: 0,
        contactedLeadIds: new Set(),
        talkSeconds: 0,
        wrapSeconds: 0,
        readySeconds: 0,
        hasReadyData: false,
        pauseSeconds: 0,
        hasPauseData: false,
        salesFromCalls: 0,
        leadIdsWon: new Set(),
        tbSum: 0,
        tbCount: 0,
      };
      buckets.set(key, b);
    }
    return b;
  };

  for (const call of calls) {
    const labelUser = resolveLabelUser(call.user);
    const day = stockholmDayFromIso(call.startTime);
    if (!labelUser || !day) continue;
    const b = getBucket(labelUser, day);
    b.calls += 1;
    if (call.connected) {
      b.answeredCalls += 1;
      if (call.uniqueLeadId) b.contactedLeadIds.add(call.uniqueLeadId);
    } else {
      b.unansweredCalls += 1;
    }
    b.talkSeconds += parseIsoDurationSeconds(call.conversationDuration);
    b.wrapSeconds += parseIsoDurationSeconds(call.wrapUpDuration);
    if (call.leadStatus === 'UserProcessed' && call.leadClosure === 'Success') {
      b.salesFromCalls += 1;
    }
  }

  for (const rp of readyPeriods) {
    const labelUser = resolveLabelUser(null, rp.orgCode);
    const day = stockholmDayFromIso(rp.startTime);
    if (!labelUser || !day) continue;
    const b = getBucket(labelUser, day);
    b.hasReadyData = true;
    b.readySeconds += Math.max(0, Number(rp.seconds || 0));
  }

  for (const p of pauses) {
    const labelUser = resolveLabelUser(p.user);
    const day = stockholmDayFromIso(p.startTime);
    if (!labelUser || !day) continue;
    const b = getBucket(labelUser, day);
    b.hasPauseData = true;
    b.pauseSeconds += parseIsoDurationSeconds(p.duration);
  }

  for (const lead of leads) {
    if (lead.status !== 'UserProcessed' || lead.closure !== 'Success') continue;
    const labelUser = resolveLabelUser(lead.lastModifiedByUser || lead.firstProcessedByUser || lead.ownerUser);
    const day = stockholmDayFromIso(lead.lastModifiedTime || lead.firstProcessedTime);
    if (!labelUser || !day) continue;
    const b = getBucket(labelUser, day);
    b.leadIdsWon.add(lead.uniqueId || `${labelUser}-${day}-${b.leadIdsWon.size}`);
    const profit = extractProfitFromLead(lead);
    if (profit != null) {
      b.tbSum += profit;
      b.tbCount += 1;
    }
  }

  return [...buckets.values()]
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.labelUsername.localeCompare(b.labelUsername))
    .map((b) => {
      const contacts = b.contactedLeadIds.size || b.answeredCalls;
      const avgCallMinutes =
        b.answeredCalls > 0 && b.talkSeconds > 0 ? Math.round((b.talkSeconds / b.answeredCalls / 60) * 100) / 100 : null;
      const activeTalkMinutes = Math.round(((b.talkSeconds + b.wrapSeconds) / 60) * 100) / 100;
      const loggedInMinutes = b.hasReadyData ? Math.round(b.readySeconds / 60) : null;
      const pauseMinutes = b.hasPauseData ? Math.round(b.pauseSeconds / 60) : null;
      const hours = b.hasReadyData
        ? Math.round((b.readySeconds / 3600) * 100) / 100
        : b.talkSeconds + b.wrapSeconds > 0
          ? Math.round(((b.talkSeconds + b.wrapSeconds) / 3600) * 100) / 100
          : null;
      return {
        labelUsername: b.labelUsername,
        entryDate: b.entryDate,
        calls: b.calls,
        answeredCalls: b.answeredCalls,
        unansweredCalls: b.unansweredCalls,
        contacts,
        avgCallMinutes,
        activeTalkMinutes,
        loggedInMinutes,
        pauseMinutes,
        hours,
        salesFromCalls: b.salesFromCalls,
        salesFromLeads: b.leadIdsWon.size,
        tbFromLeads: b.tbCount > 0 ? Math.round(b.tbSum * 100) / 100 : null,
      };
    });
}

/**
 * Pure aggregation of real Stockholm hour-of-day ("00".."23") calls, contacts, and closed sales
 * keyed by `${labelUsername}::${entryDate}`. Returns an empty object for days lacking timestamped calls/leads.
 */
export function aggregateHeroBaseHourlyMap(params: {
  calls: HeroBaseCall[];
  leads?: HeroBaseLead[];
  userMap: Record<string, string>;
}): Record<string, HourlyMap> {
  const { calls, leads = [], userMap } = params;
  const out: Record<string, HourlyMap> = {};
  const contactedPerBucket = new Map<string, Set<string>>();
  const wonLeadIdsPerDay = new Map<string, Set<string>>();

  const resolveLabelUser = (user?: HeroBaseUser | null): string | null => {
    const keys = [user?.orgCode, user?.username, user?.name]
      .filter(Boolean)
      .map((s) => String(s).trim().toLowerCase());
    for (const k of keys) {
      if (userMap[k]) return userMap[k];
    }
    return null;
  };

  for (const call of calls) {
    const labelUser = resolveLabelUser(call.user);
    const day = stockholmDayFromIso(call.startTime);
    const hour = stockholmHourFromIso(call.startTime);
    if (!labelUser || !day || !hour) continue;
    const key = `${labelUser}::${day}`;
    if (!out[key]) out[key] = {};
    if (!out[key][hour]) out[key][hour] = { calls: 0, contacts: 0, sales: 0 };
    const slot = out[key][hour];
    slot.calls += 1;
    if (call.connected) {
      const cKey = `${key}::${hour}`;
      let seen = contactedPerBucket.get(cKey);
      if (!seen) {
        seen = new Set<string>();
        contactedPerBucket.set(cKey, seen);
      }
      if (call.uniqueLeadId) {
        if (!seen.has(call.uniqueLeadId)) {
          seen.add(call.uniqueLeadId);
          slot.contacts += 1;
        }
      } else {
        slot.contacts += 1;
      }
    }
    if (call.leadStatus === 'UserProcessed' && call.leadClosure === 'Success') {
      slot.sales += 1;
      if (call.uniqueLeadId) {
        let won = wonLeadIdsPerDay.get(key);
        if (!won) {
          won = new Set<string>();
          wonLeadIdsPerDay.set(key, won);
        }
        won.add(call.uniqueLeadId);
      }
    }
  }

  for (const lead of leads) {
    if (lead.status !== 'UserProcessed' || lead.closure !== 'Success') continue;
    const labelUser = resolveLabelUser(lead.lastModifiedByUser || lead.firstProcessedByUser || lead.ownerUser);
    const ts = lead.lastModifiedTime || lead.firstProcessedTime;
    const day = stockholmDayFromIso(ts);
    const hour = stockholmHourFromIso(ts);
    if (!labelUser || !day || !hour) continue;
    const key = `${labelUser}::${day}`;
    const won = wonLeadIdsPerDay.get(key);
    if (lead.uniqueId && won?.has(lead.uniqueId)) continue;
    if (!out[key]) out[key] = {};
    if (!out[key][hour]) out[key][hour] = { calls: 0, contacts: 0, sales: 0 };
    out[key][hour].sales += 1;
    if (lead.uniqueId) {
      if (!won) {
        const nextWon = new Set<string>([lead.uniqueId]);
        wonLeadIdsPerDay.set(key, nextWon);
      } else {
        won.add(lead.uniqueId);
      }
    }
  }

  return out;
}

/**
 * Merges two HourlyMaps using the max count per hour so a scheduled sync never
 * drops real-time webhook or quick-plus hourly buckets.
 */
export function mergeMaxHourlyMaps(
  existing: HourlyMap | null | undefined,
  incoming: HourlyMap | null | undefined,
): HourlyMap | null {
  if (!existing && !incoming) return null;
  const out: HourlyMap = {};
  for (const src of [existing, incoming]) {
    if (!src) continue;
    for (const [hour, b] of Object.entries(src)) {
      if (!/^\d{2}$/.test(hour) || !b) continue;
      const prev = out[hour] || { calls: 0, contacts: 0, sales: 0 };
      out[hour] = {
        calls: Math.max(prev.calls, Math.max(0, Number(b.calls || 0))),
        contacts: Math.max(prev.contacts, Math.max(0, Number(b.contacts || 0))),
        sales: Math.max(prev.sales, Math.max(0, Number(b.sales || 0))),
      };
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Pure immutable merge for a single HeroBase webhook or quick-plus event into an existing HourlyMap.
 */
export function mergeHourlyBucket(
  existing: HourlyMap | null | undefined,
  hour: string | null,
  delta: { calls?: number; contacts?: number; sales?: number },
): HourlyMap | null {
  if (!hour || !/^\d{2}$/.test(hour)) return existing ? { ...existing } : null;
  const next: HourlyMap = existing ? { ...existing } : {};
  const prev = next[hour] || { calls: 0, contacts: 0, sales: 0 };
  next[hour] = {
    calls: Math.max(0, Number(prev.calls || 0) + Number(delta.calls || 0)),
    contacts: Math.max(0, Number(prev.contacts || 0) + Number(delta.contacts || 0)),
    sales: Math.max(0, Number(prev.sales || 0) + Number(delta.sales || 0)),
  };
  return next;
}
