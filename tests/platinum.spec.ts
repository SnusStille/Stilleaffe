import { afterEach, describe, expect, it } from 'vitest';
import { GET as dailyFocusGet, POST as dailyFocusPost, PATCH as dailyFocusPatch } from '@/app/api/daily-focus/route';
import { GET as chatGet, POST as chatPost } from '@/app/api/chat/route';
import { GET as aiCoachGet, POST as aiCoachPost } from '@/app/api/ai-coach/route';
import { POST as passwordPost } from '@/app/api/account/password/route';
import { buildDailyFocusReminder, isWorkdayISO } from '@/lib/daily-focus-helpers';
import { computeUnreadCount, toggleReactionMap } from '@/lib/chat-store';
import { getAiCoachStatus } from '@/lib/ai-coach';
import { evaluatePasswordStrength } from '@/lib/password-strength';
import { changePasswordViaSupabaseAuth } from '@/lib/supabase-auth';
import type { DailyFocus } from '@/lib/types';

const req = (path: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) =>
  new Request(`http://localhost${path}`, {
    method: init.method || 'GET',
    headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(init.headers || {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

const as = (username: string, role: string) => ({ 'x-user': username, 'x-role': role });

afterEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.STILLE_PASSWORD;
});

describe('Daily Focus logic & API permissions', () => {
  const sampleFocus: DailyFocus = {
    id: 1,
    username: 'stille',
    focus_date: '2026-11-26',
    sales_target: 6,
    tb_target: 2700,
    goal_text: 'Få in 6 starka avslut',
    focus_area: 'Avslutsfrekvens',
    reminders_muted: false,
    reminder_dismissed_date: null,
  };

  it('builds midday & afternoon reminders strictly from user goals and respects mute/dismiss', () => {
    expect(isWorkdayISO('2026-11-26')).toBe(true); // Thursday
    expect(isWorkdayISO('2026-11-28')).toBe(false); // Saturday

    // Too early in morning -> no spammy reminder
    expect(buildDailyFocusReminder({ focus: sampleFocus, todaySales: 1, todayTb: 450, hour: 9, today: '2026-11-26' })).toBeNull();

    // Midday reminder quotes user's own focus
    const midday = buildDailyFocusReminder({ focus: sampleFocus, todaySales: 3, todayTb: 1200, hour: 12, today: '2026-11-26' });
    expect(midday?.message).toContain('Avslutsfrekvens');
    expect(midday?.message).toContain('3/6');

    // Afternoon check-in quotes remaining count
    const afternoon = buildDailyFocusReminder({ focus: sampleFocus, todaySales: 4, todayTb: 1600, hour: 15, today: '2026-11-26' });
    expect(afternoon?.message).toContain('2 kvar');

    // Target reached
    const done = buildDailyFocusReminder({ focus: sampleFocus, todaySales: 6, todayTb: 2700, hour: 15, today: '2026-11-26' });
    expect(done?.tone).toBe('good');
    expect(done?.title).toContain('nått');

    // Dismissed for today -> suppressed
    expect(
      buildDailyFocusReminder({
        focus: { ...sampleFocus, reminder_dismissed_date: '2026-11-26' },
        todaySales: 2,
        todayTb: 800,
        hour: 15,
        today: '2026-11-26',
      }),
    ).toBeNull();

    // Permanently muted -> suppressed
    expect(
      buildDailyFocusReminder({
        focus: { ...sampleFocus, reminders_muted: true },
        todaySales: 2,
        todayTb: 800,
        hour: 15,
        today: '2026-11-26',
      }),
    ).toBeNull();
  });

  it('rejects anonymous, deactivated kvist, and invalid daily-focus requests before DB', async () => {
    expect((await dailyFocusGet(req('/api/daily-focus'))).status).toBe(401);
    expect((await dailyFocusGet(req('/api/daily-focus', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect(
      (await dailyFocusPost(req('/api/daily-focus', { method: 'POST', headers: as('stille', 'seller'), body: { focus_date: '2026-99-99', sales_target: 5 } }))).status,
    ).toBe(400);
    expect(
      (await dailyFocusPatch(req('/api/daily-focus', { method: 'PATCH', headers: as('stille', 'seller'), body: { focus_date: 'bad', reminders_muted: true } }))).status,
    ).toBe(400);
  });
});

describe('Team Chat helpers & authorization', () => {
  it('computes unread count excluding own and deleted messages', () => {
    const unread = computeUnreadCount(
      [
        { id: 1, sender_username: 'affe', deleted_at: null },
        { id: 2, sender_username: 'stille', deleted_at: null },
        { id: 3, sender_username: 'fredland', deleted_at: null },
        { id: 4, sender_username: 'affe', deleted_at: '2026-11-29T10:00:00Z' },
      ],
      'stille',
      1,
    );
    expect(unread).toBe(1); // only id=3 from fredland
  });

  it('toggles reactions cleanly per user without duplicates', () => {
    const step1 = toggleReactionMap({}, '🔥', 'stille');
    expect(step1).toEqual({ '🔥': ['stille'] });
    const step2 = toggleReactionMap(step1, '🔥', 'affe');
    expect(step2).toEqual({ '🔥': ['stille', 'affe'] });
    const step3 = toggleReactionMap(step2, '🔥', 'stille');
    expect(step3).toEqual({ '🔥': ['affe'] });
    const step4 = toggleReactionMap(step3, '🔥', 'affe');
    expect(step4).toEqual({});
  });

  it('rejects anonymous & kvist access and validates empty chat messages before DB', async () => {
    expect((await chatGet(req('/api/chat'))).status).toBe(401);
    expect((await chatGet(req('/api/chat', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await chatPost(req('/api/chat', { method: 'POST', body: { action: 'send', body: 'Hej' } }))).status).toBe(401);
    expect(
      (await chatPost(req('/api/chat', { method: 'POST', headers: as('stille', 'seller'), body: { action: 'send', body: '   ' } }))).status,
    ).toBe(400);
    expect(
      (await chatPost(req('/api/chat', { method: 'POST', headers: as('stille', 'seller'), body: { action: 'react', message_id: -1, emoji: '👍' } }))).status,
    ).toBe(400);
  });
});

describe('AI Coach status & honest unattached mode', () => {
  it('never fabricates AI responses and reports disconnected status', async () => {
    const status = getAiCoachStatus();
    expect(status.connected).toBe(false);
    expect(status.reason).toMatch(/inte ansluten/i);

    expect((await aiCoachGet(req('/api/ai-coach'))).status).toBe(401);
    const res = await aiCoachPost(
      req('/api/ai-coach', { method: 'POST', headers: as('stille', 'seller'), body: { prompt: 'Analysera min månad' } }),
    );
    expect(res.status).toBe(501);
    const json = await res.json();
    expect(json.connected).toBe(false);
    expect(json.reply).toBeUndefined();
  });
});

describe('Password strength & Supabase Auth password change guards', () => {
  it('evaluates password strength accurately', () => {
    expect(evaluatePasswordStrength('abc').valid).toBe(false);
    expect(evaluatePasswordStrength('onlylowercase123').valid).toBe(false);
    expect(evaluatePasswordStrength('StrongPass1').valid).toBe(true);
    expect(evaluatePasswordStrength('PlatinumPass2026!').score).toBe(4);
  });

  it('enforces authentication, matching confirmation, strength, and kvist rejection', async () => {
    expect((await passwordPost(req('/api/account/password', { method: 'POST', body: {} }))).status).toBe(401);
    expect(
      (
        await passwordPost(
          req('/api/account/password', {
            method: 'POST',
            headers: as('kvist', 'seller'),
            body: { currentPassword: 'a', newPassword: 'Password123!', confirmPassword: 'Password123!' },
          }),
        )
      ).status,
    ).toBe(403);

    const mismatch = await passwordPost(
      req('/api/account/password', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { currentPassword: 'OldPassword1!', newPassword: 'NewPassword1!', confirmPassword: 'OtherPassword1!' },
      }),
    );
    expect(mismatch.status).toBe(400);

    const weak = await changePasswordViaSupabaseAuth({
      username: 'stille',
      currentPassword: 'OldPassword1!',
      newPassword: 'weak',
    });
    expect(weak.ok).toBe(false);
    if (weak.ok === false) expect(weak.status).toBe(400);
  });
});
