import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, signSession } from '@/lib/session';

vi.mock('@/lib/users', async () => {
  const actual = await vi.importActual<typeof import('@/lib/users')>('@/lib/users');
  return { ...actual, getUsers: vi.fn(async () => [{ username: 'stille' }]) };
});

async function withKeys(keys: string[]) {
  vi.doMock('@/lib/secrets', async () => {
    const actual = await vi.importActual<typeof import('@/lib/secrets')>('@/lib/secrets');
    return { ...actual, getKeys: vi.fn(async () => keys), admin: () => ({}) };
  });
  return import('@/app/api/power-phrases/quality/route');
}

async function headersFor(username: string): Promise<HeadersInit> {
  const cookie = await signSession({ u: username, r: 'seller', e: Date.now() + 3_600_000 });
  return {
    'content-type': 'application/json',
    cookie: `${SESSION_COOKIE}=${cookie}`,
    'x-user': username,
    'x-role': 'seller',
  };
}

function req(headers: HeadersInit, body: unknown) {
  return new Request('http://localhost/api/power-phrases/quality', { method: 'POST', headers, body: JSON.stringify(body) });
}

const anthropicReply = (text: string) => new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });

const GOOD = JSON.stringify({
  tydlighet: { betyg: 4, kommentar: 'Tydlig.' },
  naturligt: { betyg: 4, kommentar: 'Naturlig.' },
  relevans: { betyg: 5, kommentar: 'Passar.' },
  upprepningar: '',
  pressande: '',
  produktpastaenden: [],
  forbattrad: 'Vad skulle du vilja få hjälp med just nu?',
  varfor: 'Öppnar för ett svar.',
});

describe('/api/power-phrases/quality', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock('@/lib/secrets');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('kräver inloggning', async () => {
    const { POST } = await withKeys(['sk-ant-test-key']);
    const res = await POST(req({ 'content-type': 'application/json' }, { text: 'Hej där, hur mår du?' }));
    expect(res.status).toBe(401);
  });

  it('avvisar för korta eller för långa texter', async () => {
    const { POST } = await withKeys(['sk-ant-test-key']);
    const h = await headersFor('stille');
    expect((await POST(req(h, { text: 'ja' }))).status).toBe(400);
    expect((await POST(req(h, { text: 'x'.repeat(401) }))).status).toBe(400);
  });

  it('svarar 503 när AI-nyckel saknas, utan att gissa', async () => {
    const { POST } = await withKeys([]);
    const h = await headersFor('stille');
    const res = await POST(req(h, { text: 'Vad är det som gör dig tveksam?' }));
    expect(res.status).toBe(503);
  });

  it('returnerar granskning när AI svarar med ett säkert förslag', async () => {
    globalThis.fetch = vi.fn(async () => anthropicReply(GOOD)) as unknown as typeof fetch;
    const { POST } = await withKeys(['sk-ant-test-key']);
    const h = await headersFor('stille');
    const res = await POST(req(h, { text: 'Vad är det som gör dig tveksam just nu?', category: 'behovsfragor' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.result.improved).toContain('Vad skulle du');
    expect(json.result.clarity.score).toBe(4);
  });

  it('godkänner inte ett förslag med siffror eller påståenden', async () => {
    globalThis.fetch = vi.fn(async () =>
      anthropicReply(JSON.stringify({ forbattrad: 'Det kostar 99 kr och ger full garanti.' })),
    ) as unknown as typeof fetch;
    const { POST } = await withKeys(['sk-ant-test-key']);
    const h = await headersFor('stille');
    const res = await POST(req(h, { text: 'Vad är det som gör dig tveksam just nu?' }));
    expect(res.status).toBe(502);
  });
});
