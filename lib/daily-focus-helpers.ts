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
