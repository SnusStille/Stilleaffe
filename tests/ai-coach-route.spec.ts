import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, signSession } from '@/lib/session';

vi.mock('@/lib/ai-coach-server', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai-coach-server')>('@/lib/ai-coach-server');
  return {
    ...actual,
    getKeys: vi.fn(async () => ['sk-ant-test-key']),
    getServerAiCoachStatus: vi.fn(async () => ({
      connected: true,
      provider: 'Anthropic Claude',
      model: 'claude-sonnet-4-5-20250929',
      source: 'env',
      reason: 'Ansluten till Anthropic Claude via miljövariabel.',
    })),
    loadVerifiedAiCoachContext: vi.fn(async () => ({
      ok: true as const,
      verifiedDataJson: {
        role: 'seller',
        sales_this_month: 24,
        sales_target: 140,
      },
    })),
  };
});

import { GET, POST } from '@/app/api/ai-coach/route';

async function makeAuthHeaders(): Promise<HeadersInit> {
  const cookie = await signSession({
    u: 'stille',
    r: 'seller',
    e: Date.now() + 3_600_000,
  });
  return {
    'content-type': 'application/json',
    'x-user': 'stille',
    'x-role': 'seller',
    cookie: `${SESSION_COOKIE}=${cookie}`,
  };
}

describe('/api/ai-coach route reliability & Anthropic payload integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.SESSION_SECRET = 'test-session-secret-32-chars-minimum';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('merges consecutive user messages before forwarding to Anthropic so HTTP 400 alternating-role never occurs', async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body || '{}'));
      expect(sent.messages).toHaveLength(1);
      expect(sent.messages[0].role).toBe('user');
      expect(sent.messages[0].content).toContain('Första frågan');
      expect(sent.messages[0].content).toContain('Andra frågan efter fel');
      expect(sent.messages[0].content).toContain('VERIFIERAD LABEL LAB-DATA');
      return new Response(
        JSON.stringify({
          model: 'claude-sonnet-4-5-20250929',
          content: [{ type: 'text', text: 'Fakta: 24 av 140 sälj hittills.' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new Request('http://localhost/api/ai-coach', {
      method: 'POST',
      headers: await makeAuthHeaders(),
      body: JSON.stringify({
        stream: false,
        messages: [
          { role: 'assistant', content: 'Inledande hälsning' },
          { role: 'user', content: 'Första frågan' },
          { role: 'user', content: 'Andra frågan efter fel' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.text).toContain('Fakta: 24 av 140 sälj hittills.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('supports GET ?probe=1 to verify live Anthropic connectivity cleanly', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: 'claude-sonnet-4-5-20250929',
          content: [{ type: 'text', text: 'Klar.' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new Request('http://localhost/api/ai-coach?probe=1', {
      method: 'GET',
      headers: await makeAuthHeaders(),
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.connected).toBe(true);
    expect(json.liveProbe?.ok).toBe(true);
    expect(json.liveProbe?.replyPreview).toBe('Klar.');
  });
});
