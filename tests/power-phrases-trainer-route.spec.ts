import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, signSession } from '@/lib/session';

vi.mock('@/lib/users', async () => {
  const actual = await vi.importActual<typeof import('@/lib/users')>('@/lib/users');
  return { ...actual, getUsers: vi.fn(async () => [{ username: 'stille' }]) };
});

vi.mock('@/lib/secrets', async () => {
  const actual = await vi.importActual<typeof import('@/lib/secrets')>('@/lib/secrets');
  return { ...actual, getKeys: vi.fn(async () => ['sk-ant-test-key']), admin: () => ({}) };
});

const config = { customer: 'skeptisk', difficulty: 'medel', situation: 'kall', objection: 'pris' };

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
  return new Request('http://localhost/api/power-phrases/trainer', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

const anthropicReply = (text: string) =>
  new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });

describe('/api/power-phrases/trainer', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('kräver inloggning', async () => {
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(new Request('http://localhost/x', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(401);
  });

  it('nekar konton som inte längre finns', async () => {
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(req(await headersFor('borttagen'), { action: 'turn', config, messages: [{ role: 'user', content: 'Hej' }] }));
    expect(res.status).toBe(403);
  });

  it('validerar upplägg och samtal', async () => {
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const bad = await POST(req(await headersFor('stille'), { action: 'turn', config: { ...config, difficulty: 'x' }, messages: [] }));
    expect(bad.status).toBe(400);
    const badTranscript = await POST(
      req(await headersFor('stille'), { action: 'turn', config, messages: [{ role: 'customer', content: 'Hej' }] }),
    );
    expect(badTranscript.status).toBe(400);
  });

  it('kunden svarar bara när säljaren har sagt något sist', async () => {
    const fetchMock = vi.fn(async () => anthropicReply('Hej.'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(
      req(await headersFor('stille'), {
        action: 'turn',
        config,
        messages: [
          { role: 'user', content: 'Hej, har du en stund?' },
          { role: 'customer', content: 'Ja, kort bara.' },
        ],
      }),
    );
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('kunden svarar och systemprompten skickas med', async () => {
    const fetchMock = vi.fn(async () => anthropicReply('Hmm, vad kostar det egentligen?'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(req(await headersFor('stille'), { action: 'turn', config, messages: [{ role: 'user', content: 'Hej!' }] }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { reply: string };
    expect(json.reply).toContain('kostar');
    const sent = JSON.parse(String(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(sent.system).toContain('Hitta inte på siffror');
    expect(sent.messages).toEqual([{ role: 'user', content: 'Hej!' }]);
  });

  it('feedback tolkas och osäkra förslag tas bort', async () => {
    const feedback = {
      naturlighet: { betyg: 3, kommentar: 'Okej.' },
      invandning: { bemotades: false, kommentar: 'Inte helt.' },
      fragor: { kommentar: 'Någon fråga.' },
      forklaring: { kommentar: 'Lite lång.' },
      fortroende: { kommentar: 'Neutral.' },
      alternativ: [
        { istallet: 'Det är dyrt', forslag: 'Vad väger tyngst för dig?' },
        { istallet: 'Pris', forslag: 'Det kostar 99 kr' },
      ],
      sammanfattning: 'Bra fortsättning.',
    };
    globalThis.fetch = vi.fn(async () => anthropicReply(JSON.stringify(feedback))) as unknown as typeof fetch;
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(
      req(await headersFor('stille'), {
        action: 'feedback',
        config,
        messages: [
          { role: 'user', content: 'Hej, det här är ett kort samtal.' },
          { role: 'customer', content: 'Det verkar dyrt.' },
        ],
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { feedback: { alternativ: { forslag: string }[] } };
    expect(json.feedback.alternativ.map((a) => a.forslag)).toEqual(['Vad väger tyngst för dig?']);
  });

  it('ogiltig feedback från modellen ger 502 och inget påhittat', async () => {
    globalThis.fetch = vi.fn(async () => anthropicReply('Tyvärr, jag kan inte svara.')) as unknown as typeof fetch;
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(
      req(await headersFor('stille'), { action: 'feedback', config, messages: [{ role: 'user', content: 'Hej' }] }),
    );
    expect(res.status).toBe(502);
    const json = (await res.json()) as { error: string; feedback?: unknown };
    expect(json.feedback).toBeUndefined();
  });

  it('utan API-nyckel ges 503', async () => {
    const secrets = await import('@/lib/secrets');
    vi.mocked(secrets.getKeys).mockResolvedValueOnce([]);
    const { POST } = await import('@/app/api/power-phrases/trainer/route');
    const res = await POST(req(await headersFor('stille'), { action: 'turn', config, messages: [{ role: 'user', content: 'Hej' }] }));
    expect(res.status).toBe(503);
  });
});
