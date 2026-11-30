import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as dailyFocusGet, POST as dailyFocusPost, PATCH as dailyFocusPatch } from '@/app/api/daily-focus/route';
import { GET as chatGet, POST as chatPost } from '@/app/api/chat/route';
import { GET as aiCoachGet, POST as aiCoachPost } from '@/app/api/ai-coach/route';
import { GET as aiThreadsGet, POST as aiThreadsPost } from '@/app/api/ai-coach/threads/route';
import { POST as passwordPost } from '@/app/api/account/password/route';
import { POST as entriesPost } from '@/app/api/entries/route';
import { GET as goalsGet } from '@/app/api/goals/route';
import { GET as monthlyGoalsGet } from '@/app/api/monthly-goals/route';
import { GET as adventGet } from '@/app/api/advent/route';
import { GET as dataGet } from '@/app/api/data/route';
import { GET as settingsGet } from '@/app/api/settings/route';
import { GET as auditGet } from '@/app/api/audit/route';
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
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_MODEL;
  vi.unstubAllGlobals();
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

  it('rejects anonymous & kvist access across all remaining workspace API endpoints (403)', async () => {
    expect((await entriesPost(req('/api/entries', { method: 'POST', headers: as('kvist', 'seller'), body: { action: 'upsert' } }))).status).toBe(403);
    expect((await goalsGet(req('/api/goals', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await monthlyGoalsGet(req('/api/monthly-goals', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await adventGet(req('/api/advent', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await dataGet(req('/api/data', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await settingsGet(req('/api/settings', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await auditGet(req('/api/audit', { headers: as('kvist', 'seller') }))).status).toBe(403);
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

describe('AI Coach status, live Anthropic integration & RBAC', () => {
  it('never fabricates AI responses and reports 503 when ANTHROPIC_API_KEY is missing', async () => {
    const status = getAiCoachStatus();
    expect(status.connected).toBe(false);
    expect(status.reason).toContain('ANTHROPIC_API_KEY');

    expect((await aiCoachGet(req('/api/ai-coach'))).status).toBe(401);
    const getRes = await aiCoachGet(req('/api/ai-coach', { headers: as('stille', 'seller') }));
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.connected).toBe(false);

    const res = await aiCoachPost(
      req('/api/ai-coach', { method: 'POST', headers: as('stille', 'seller'), body: { prompt: 'Analysera min månad' } }),
    );
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.connected).toBe(false);
    expect(json.reply).toBeUndefined();
    expect(json.error).toContain('ANTHROPIC_API_KEY');
  });

  it('connects to Anthropic Messages API for JSON and SSE streaming while enforcing strict RBAC privacy', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://mock.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'mock-secret';
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    // Even if an old/broken alias like claude-sonnet-5-5 is lingering in env, server sanitizes it to claude-sonnet-4-5-20250929
    process.env.ANTHROPIC_MODEL = 'claude-sonnet-5-5';

    const capturedAnthropicBodies: any[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('https://mock.supabase.co/rest/v1/sales_entries')) {
        return new Response(
          JSON.stringify([
            {
              id: 101,
              seller_username: 'stille',
              entry_date: new Date().toISOString().slice(0, 10),
              sales: 5,
              tb_sek: 2400,
              hours: 6,
              calls: 42,
              contacts: 16,
              note: 'PRIVAT_ANTECKNING_KUND_A',
              rating: 5,
              mood: 'fire',
              tags: ['vip'],
            },
          ]),
          { headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('https://mock.supabase.co/rest/v1/monthly_goals')) {
        return new Response(JSON.stringify([]), { headers: { 'content-type': 'application/json' } });
      }
      if (url.startsWith('https://mock.supabase.co/rest/v1/daily_focus')) {
        return new Response(
          JSON.stringify([
            {
              id: 7,
              username: 'stille',
              focus_date: new Date().toISOString().slice(0, 10),
              sales_target: 7,
              tb_target: 3000,
              goal_text: 'PRIVAT_MORGONMAL',
              focus_area: 'PRIVAT_FOKUSOMRADE',
              reminders_muted: false,
            },
          ]),
          { headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('https://mock.supabase.co/rest/v1/users')) {
        return new Response(
          JSON.stringify([
            { username: 'stille', display_name: 'Stille', role: 'seller', is_active: true },
            { username: 'fredland', display_name: 'Fredland', role: 'seller', is_active: true },
            { username: 'affe', display_name: 'Andreen', role: 'manager', is_active: true },
          ]),
          { headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('https://mock.supabase.co/rest/v1/goals')) {
        return new Response(JSON.stringify([]), { headers: { 'content-type': 'application/json' } });
      }
      if (url === 'https://api.anthropic.com/v1/messages') {
        const body = JSON.parse(String(init?.body || '{}'));
        capturedAnthropicBodies.push(body);
        if (body.stream) {
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hej "}}\n\n'));
              controller.enqueue(encoder.encode('event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Stille!"}}\n\n'));
              controller.enqueue(encoder.encode('event: message_stop\ndata: {"type":"message_stop"}\n\n'));
              controller.close();
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          });
        }
        return new Response(
          JSON.stringify({
            model: body.model || 'claude-sonnet-4-5-20250929',
            content: [{ type: 'text', text: '**Rekommendation:** Fokusera på öppningen.' }],
            usage: { input_tokens: 120, output_tokens: 45 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('[]', { headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const statusRes = await aiCoachGet(req('/api/ai-coach', { headers: as('stille', 'seller') }));
    expect(statusRes.status).toBe(200);
    const statusJson = await statusRes.json();
    expect(statusJson.connected).toBe(true);
    expect(statusJson.provider).toBe('Anthropic Claude');
    expect(statusJson.model).toBe('claude-sonnet-4-5-20250929');

    // Threads endpoint RBAC & validation check
    expect((await aiThreadsGet(req('/api/ai-coach/threads'))).status).toBe(401);
    expect((await aiThreadsGet(req('/api/ai-coach/threads', { headers: as('kvist', 'seller') }))).status).toBe(403);
    expect((await aiThreadsPost(req('/api/ai-coach/threads', { method: 'POST', headers: as('stille', 'seller'), body: { title: 'saknar id' } }))).status).toBe(400);
    expect((await aiThreadsPost(req('/api/ai-coach/threads', { method: 'POST', headers: as('stille', 'seller'), body: { threadId: 'thread-test-1', title: 'Testsession' } }))).status).toBe(200);

    // 1. JSON mode for seller (receives own daily focus)
    const jsonRes = await aiCoachPost(
      req('/api/ai-coach', {
        method: 'POST',
        headers: as('stille', 'seller'),
        body: { prompt: 'Ge mig dagens plan', stream: false },
      }),
    );
    expect(jsonRes.status).toBe(200);
    const jsonPayload = await jsonRes.json();
    expect(jsonPayload.connected).toBe(true);
    expect(jsonPayload.model).toBe('claude-sonnet-4-5-20250929');
    expect(capturedAnthropicBodies[0].model).toBe('claude-sonnet-4-5-20250929');
    expect(jsonPayload.text).toContain('Fokusera på öppningen');
    expect(JSON.stringify(capturedAnthropicBodies[0])).toContain('PRIVAT_FOKUSOMRADE');

    // 2. Streaming SSE mode for manager (MUST NOT receive private seller notes or daily focus!)
    const streamRes = await aiCoachPost(
      req('/api/ai-coach', {
        method: 'POST',
        headers: as('affe', 'manager'),
        body: { prompt: 'Analysera Stille', subject: 'stille', stream: true },
      }),
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get('content-type')).toContain('text/event-stream');
    const sseText = await streamRes.text();
    expect(sseText).toContain('Hej ');
    expect(sseText).toContain('Stille!');
    expect(sseText).toContain('"type":"done"');

    const mgrAnthropicPayload = JSON.stringify(capturedAnthropicBodies[1]);
    expect(mgrAnthropicPayload).not.toContain('PRIVAT_ANTECKNING_KUND_A');
    expect(mgrAnthropicPayload).not.toContain('PRIVAT_MORGONMAL');
    expect(mgrAnthropicPayload).not.toContain('PRIVAT_FOKUSOMRADE');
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
