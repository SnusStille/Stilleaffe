import { admin } from '@/lib/secrets';
import { todayISO } from '@/lib/calc';
import type { DailyFocus } from '@/lib/types';

export const FOCUS_AREA_SUGGESTIONS = [
  'Avslutsfrekvens',
  'Första 15 sek i samtalet',
  'Högre snitt-TB',
  'Kvalitativa kontakter',
  'Jämn samtalsrytm hela dagen',
  'Behovsstyrd merförsäljning',
] as const;

export type DailyFocusReminder = {
  id: string;
  title: string;
  message: string;
  progressLabel: string;
  tone: 'accent' | 'good' | 'warn';
};

export function stockholmHour(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Stockholm',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  return Number.isFinite(h) ? h : 12;
}

export function isWorkdayISO(iso: string): boolean {
  const d = new Date(iso + 'T12:00:00Z');
  const dow = d.getUTCDay();
  return dow >= 1 && dow <= 5;
}

/**
 * Skapar en ärlig, personlig påminnelse under dagen baserat enbart på användarens
 * egna morgonmål och dagens faktiska utfall. Aldrig spammy och alltid avstängningsbar.
 */
export function buildDailyFocusReminder(params: {
  focus: DailyFocus | null | undefined;
  todaySales: number;
  todayTb: number;
  hour?: number;
  today?: string;
}): DailyFocusReminder | null {
  const { focus, todaySales, todayTb } = params;
  if (!focus) return null;
  if (focus.reminders_muted) return null;
  const today = params.today || todayISO();
  if (focus.focus_date !== today) return null;
  if (focus.reminder_dismissed_date === today) return null;

  const hour = params.hour ?? stockholmHour();
  // Påminnelser visas först under arbetspasset (från kl 11:00) eller när fokus behöver en push
  if (hour < 11 || hour >= 20) return null;

  const target = Math.max(0, Number(focus.sales_target || 0));
  const rem = Math.max(0, target - todaySales);
  const focusText = focus.focus_area.trim() || focus.goal_text.trim();

  if (target > 0 && todaySales >= target) {
    return {
      id: `${today}:target-reached`,
      title: 'Dagsmålet nått!',
      message: focusText
        ? `Du har nått ditt dagsmål (${todaySales}/${target} sälj). Fortsätt hålla ditt fokus: "${focusText}".`
        : `Du satte ${target} sälj som mål och ligger nu på ${todaySales} sälj (${Math.round(todayTb)} kr TB).`,
      progressLabel: `${todaySales} / ${target} sälj`,
      tone: 'good',
    };
  }

  if (hour >= 14 && target > 0) {
    return {
      id: `${today}:afternoon`,
      title: 'Eftermiddagsavstämning',
      message: `Du satte som mål att nå ${target} sälj idag (nu ${todaySales}/${target}, ${rem} kvar).${focusText ? ` Ditt fokus idag: "${focusText}".` : ''}`,
      progressLabel: `${todaySales} / ${target} sälj`,
      tone: rem <= 2 ? 'accent' : 'warn',
    };
  }

  return {
    id: `${today}:midday`,
    title: 'Påminnelse om dagens fokus',
    message: focusText
      ? `Ditt fokus idag är "${focusText}".${target > 0 ? ` Mål: ${target} sälj (nu ${todaySales}/${target}).` : ''}`
      : `Du satte som mål att nå ${target} försäljningar idag (nu ${todaySales}/${target}). Hur går det med målet?`,
    progressLabel: target > 0 ? `${todaySales} / ${target} sälj` : 'Dagens fokus aktivt',
    tone: 'accent',
  };
}

function isMissingTableError(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return code === '42P01' || code === 'PGRST205' || /relation .*daily_focus.* does not exist|could not find the table/i.test(msg);
}

const SETTINGS_PREFIX = 'daily_focus:';

function normalizeRow(raw: any): DailyFocus {
  return {
    id: Number(raw.id || 0),
    username: String(raw.username || ''),
    focus_date: String(raw.focus_date || ''),
    sales_target: Number(raw.sales_target || 0),
    tb_target: Number(raw.tb_target || 0),
    goal_text: String(raw.goal_text || ''),
    focus_area: String(raw.focus_area || ''),
    reminders_muted: Boolean(raw.reminders_muted),
    reminder_dismissed_date: raw.reminder_dismissed_date ? String(raw.reminder_dismissed_date) : null,
    created_at: raw.created_at || undefined,
    updated_at: raw.updated_at || undefined,
  };
}

export async function listDailyFocus(username: string, limit = 90): Promise<DailyFocus[]> {
  const sb = admin();
  const { data, error } = await sb
    .from('daily_focus')
    .select('*')
    .eq('username', username)
    .order('focus_date', { ascending: false })
    .limit(limit);

  if (!error) return (data || []).map(normalizeRow);
  if (!isMissingTableError(error)) throw new Error(error.message);

  // Graceful fallback to app_settings if migration hasn't been executed yet
  const prefix = `${SETTINGS_PREFIX}${username}:`;
  const { data: settingsRows } = await sb.from('app_settings').select('key,value').order('key', { ascending: false });
  const out: DailyFocus[] = [];
  for (const r of settingsRows || []) {
    if (!String(r.key || '').startsWith(prefix)) continue;
    try {
      const parsed = JSON.parse(String(r.value || '{}'));
      out.push(normalizeRow(parsed));
    } catch {}
  }
  return out.sort((a, b) => (a.focus_date < b.focus_date ? 1 : -1)).slice(0, limit);
}

export async function getDailyFocusForDate(username: string, date = todayISO()): Promise<DailyFocus | null> {
  const sb = admin();
  const { data, error } = await sb
    .from('daily_focus')
    .select('*')
    .eq('username', username)
    .eq('focus_date', date)
    .maybeSingle();

  if (!error) return data ? normalizeRow(data) : null;
  if (!isMissingTableError(error)) throw new Error(error.message);

  const { data: s } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', `${SETTINGS_PREFIX}${username}:${date}`)
    .maybeSingle();
  if (!s?.value) return null;
  try {
    return normalizeRow(JSON.parse(String(s.value)));
  } catch {
    return null;
  }
}

export async function upsertDailyFocus(input: {
  username: string;
  focus_date: string;
  sales_target: number;
  tb_target: number;
  goal_text: string;
  focus_area: string;
  reminders_muted?: boolean;
  reminder_dismissed_date?: string | null;
}): Promise<DailyFocus> {
  const sb = admin();
  const existing = await getDailyFocusForDate(input.username, input.focus_date);
  const nowIso = new Date().toISOString();
  const row = {
    username: input.username,
    focus_date: input.focus_date,
    sales_target: Math.max(0, Math.round(input.sales_target)),
    tb_target: Math.max(0, Math.round(input.tb_target)),
    goal_text: input.goal_text.trim().slice(0, 300),
    focus_area: input.focus_area.trim().slice(0, 300),
    reminders_muted: input.reminders_muted ?? existing?.reminders_muted ?? false,
    reminder_dismissed_date:
      input.reminder_dismissed_date === undefined ? existing?.reminder_dismissed_date ?? null : input.reminder_dismissed_date,
    updated_at: nowIso,
  };

  const { data, error } = await sb
    .from('daily_focus')
    .upsert(row, { onConflict: 'username,focus_date' })
    .select('*')
    .maybeSingle();

  if (!error && data) return normalizeRow(data);
  if (error && !isMissingTableError(error)) throw new Error(error.message);

  const fallbackObj: DailyFocus = {
    id: existing?.id || Date.now(),
    ...row,
    created_at: existing?.created_at || nowIso,
  };
  const { error: fallbackErr } = await sb.from('app_settings').upsert(
    {
      key: `${SETTINGS_PREFIX}${input.username}:${input.focus_date}`,
      value: JSON.stringify(fallbackObj),
      updated_at: nowIso,
    },
    { onConflict: 'key' },
  );
  if (fallbackErr) throw new Error(fallbackErr.message);
  return fallbackObj;
}

export async function updateDailyFocusPreferences(params: {
  username: string;
  focus_date?: string;
  reminders_muted?: boolean;
  dismiss_today?: boolean;
}): Promise<void> {
  const date = params.focus_date || todayISO();
  const existing = await getDailyFocusForDate(params.username, date);
  if (!existing) {
    if (params.reminders_muted !== undefined) {
      await upsertDailyFocus({
        username: params.username,
        focus_date: date,
        sales_target: 0,
        tb_target: 0,
        goal_text: '',
        focus_area: '',
        reminders_muted: params.reminders_muted,
        reminder_dismissed_date: params.dismiss_today ? date : null,
      });
    }
    return;
  }

  await upsertDailyFocus({
    username: params.username,
    focus_date: date,
    sales_target: existing.sales_target,
    tb_target: existing.tb_target,
    goal_text: existing.goal_text,
    focus_area: existing.focus_area,
    reminders_muted: params.reminders_muted ?? existing.reminders_muted,
    reminder_dismissed_date: params.dismiss_today ? date : existing.reminder_dismissed_date ?? null,
  });
}
