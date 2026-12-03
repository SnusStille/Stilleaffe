import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, signSession } from '@/lib/session';
import { PP_LIBRARY, type Phrase } from '@/lib/power-phrases';
import {
  COPY_KEYS_MAX,
  EMPTY_PERSONAL_DATA,
  OWN_PHRASES_MAX,
  bumpCopy,
  sanitizePersonalData,
  shownWith,
} from '@/lib/power-phrases-data';
import { parseRemixOutput, selectRemixVariants } from '@/lib/power-phrases-search';

const original: Phrase = {
  id: 'test-original',
  text: 'Jag förstår att det känns dyrt. Vi kan titta på vad som ingår.',
  category: 'invandningar',
  situation: 'skeptisk',
  tone: 'empatisk',
};

describe('Power Phrases 3.0 — personlig data', () => {
  it('ger tom struktur vid skräpdata', () => {
    expect(sanitizePersonalData(null)).toEqual({ ...EMPTY_PERSONAL_DATA, copies: {} });
    expect(sanitizePersonalData('text')).toEqual({ ...EMPTY_PERSONAL_DATA, copies: {} });
    expect(sanitizePersonalData([1, 2, 3])).toEqual({ ...EMPTY_PERSONAL_DATA, copies: {} });
  });

  it('kastar ogiltiga id i kopieringar och dagsval', () => {
    const clean = sanitizePersonalData({
      copies: { 'pp:ok-id': 3, '../hack': 9, 'ok.id': -1 },
      recent: ['a-1', '<script>', 'a-1'],
      daily: { date: '2026-11-29', id: 'a-1', shown: ['a-1', 'x y'] },
    });
    expect(Object.keys(clean.copies)).toEqual(['pp:ok-id']);
    expect(clean.recent).toEqual(['a-1']);
    expect(clean.daily).toEqual({ date: '2026-11-29', id: 'a-1', shown: ['a-1'] });
  });

  it('begränsar antalet egna formuleringar och kopieringsnycklar', () => {
    const own = Array.from({ length: OWN_PHRASES_MAX + 20 }, (_, i) => ({
      id: `egen-${i}`,
      text: `Egen formulering nummer ${i}`,
      category: 'avslut',
      situation: 'avslut',
      tone: 'tydlig',
      own: true,
      updatedAt: new Date(2026, 0, 1 + (i % 28)).toISOString(),
    }));
    const copies = Object.fromEntries(Array.from({ length: COPY_KEYS_MAX + 50 }, (_, i) => [`pp:id-${i}`, i + 1]));
    const clean = sanitizePersonalData({ own, copies });
    expect(clean.own.length).toBeLessThanOrEqual(OWN_PHRASES_MAX);
    expect(Object.keys(clean.copies).length).toBeLessThanOrEqual(COPY_KEYS_MAX);
  });

  it('bumpCopy ökar räknaren och behåller de vanligaste vid överskridande', () => {
    const once = bumpCopy({}, 'pp:x');
    expect(once).toEqual({ 'pp:x': 1 });
    expect(bumpCopy(once, 'pp:x')).toEqual({ 'pp:x': 2 });

    const full: Record<string, number> = Object.fromEntries(Array.from({ length: COPY_KEYS_MAX }, (_, i) => [`pp:k${i}`, 1]));
    full['pp:stor'] = 50;
    const next = bumpCopy(full, 'pp:ny');
    expect(Object.keys(next).length).toBeLessThanOrEqual(COPY_KEYS_MAX);
    expect(next['pp:stor']).toBe(50);
    expect(next['pp:ny']).toBe(1);
  });

  it('shownWith lägger nytt id först och undviker dubbletter', () => {
    const first = shownWith(null, '2026-11-29', 'a');
    const second = shownWith(first, '2026-11-29', 'b');
    const third = shownWith(second, '2026-11-29', 'a');
    expect(third.shown).toEqual(['a', 'b']);
    expect(third.id).toBe('a');
  });
});

describe('Power Phrases 3.0 — Remix-kontroll', () => {
  it('släpper igenom säkra varianter utan siffror eller kronor', () => {
    const { variants, rejected } = selectRemixVariants(
      [
        'Det är klokt att fråga. Vi går igenom vad som ingår.',
        'Jag hör att det känns tungt. Låt oss titta tillsammans.',
        'Det är rimligt att vilja veta mer innan du bestämmer dig.',
        'Fjärde varianten ska inte med.',
      ],
      original,
    );
    expect(variants).toHaveLength(3);
    expect(rejected).toBe(0);
  });

  it('avvisar varianter med siffror, kronor eller hittad statistik', () => {
    const { variants, rejected } = selectRemixVariants(
      [
        'Det kostar 299 kr i månaden, så det är billigt.',
        'Vi har 9 av 10 nöjda kunder med det här.',
        'Det kostar 199 kronor, och det är värt det.',
        'Jag förstår att det känns dyrt, och vi tittar på det tillsammans.',
      ],
      original,
    );
    expect(variants).toEqual(['Jag förstår att det känns dyrt, och vi tittar på det tillsammans.']);
    expect(rejected).toBe(3);
  });

  it('tar bort dubbletter och identisk text', () => {
    const { variants } = selectRemixVariants(
      [
        original.text,
        'Vi kan titta på det tillsammans och se vad som ingår.',
        'vi kan titta på det tillsammans och se vad som ingår.',
      ],
      original,
    );
    expect(variants).toEqual(['Vi kan titta på det tillsammans och se vad som ingår.']);
  });

  it('läser både JSON-lista och radvis svar', () => {
    expect(parseRemixOutput('["Ett förslag här.", "Ett till förslag."]')).toEqual(['Ett förslag här.', 'Ett till förslag.']);
    expect(parseRemixOutput('1. Ett förslag här.\n2. Ett till förslag.')).toEqual(['Ett förslag här.', 'Ett till förslag.']);
  });

  it('biblioteket har stabila, unika id', () => {
    const ids = PP_LIBRARY.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

/* ------------------------------------------------------------------ *
 * API-rutter: auth, isolering mellan användare och Remix-anropet
 * ------------------------------------------------------------------ */

type Row = { username: string; data: unknown };
const rows = new Map<string, Row>();
const upsertMock = vi.fn(async (row: Row) => {
  rows.set(row.username, row);
  return { error: null };
});

vi.mock('@/lib/users', async () => {
  const actual = await vi.importActual<typeof import('@/lib/users')>('@/lib/users');
  return {
    ...actual,
    getUsers: vi.fn(async () => [{ username: 'stille' }, { username: 'anna' }]),
  };
});

vi.mock('@/lib/secrets', async () => {
  const actual = await vi.importActual<typeof import('@/lib/secrets')>('@/lib/secrets');
  const fakeAdmin = {
    from: () => ({
      select: () => ({
        eq: (_col: string, username: string) => ({
          maybeSingle: async () => ({ data: rows.has(username) ? { data: rows.get(username)!.data } : null, error: null }),
        }),
      }),
      upsert: upsertMock,
    }),
  };
  return {
    ...actual,
    admin: () => fakeAdmin,
    getKeys: vi.fn(async () => ['sk-ant-test-key']),
  };
});

// Middleware verifierar sessionen och sätter x-user/x-role; testet efterliknar det.
async function cookieFor(username: string): Promise<HeadersInit> {
  const cookie = await signSession({ u: username, r: 'seller', e: Date.now() + 3_600_000 });
  return {
    'content-type': 'application/json',
    cookie: `${SESSION_COOKIE}=${cookie}`,
    'x-user': username,
    'x-role': 'seller',
  };
}

describe('/api/power-phrases — personlig data', () => {
  beforeEach(() => {
    rows.clear();
    upsertMock.mockClear();
  });

  it('kräver inloggning', async () => {
    const { GET, PUT } = await import('@/app/api/power-phrases/route');
    const res = await GET(new Request('http://localhost/api/power-phrases'));
    expect(res.status).toBe(401);
    const put = await PUT(new Request('http://localhost/api/power-phrases', { method: 'PUT', body: '{}' }));
    expect(put.status).toBe(401);
  });

  it('sparar under sessionens användarnamn, inte det i body', async () => {
    const { PUT } = await import('@/app/api/power-phrases/route');
    const res = await PUT(
      new Request('http://localhost/api/power-phrases', {
        method: 'PUT',
        headers: await cookieFor('stille'),
        body: JSON.stringify({ username: 'anna', data: { recent: ['pp:x'], copies: { 'pp:x': 2 } } }),
      }),
    );
    expect(res.status).toBe(200);
    expect(upsertMock).toHaveBeenCalledTimes(1);
    expect(upsertMock.mock.calls[0][0].username).toBe('stille');
    expect(rows.has('anna')).toBe(false);
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('läser bara den egna raden', async () => {
    rows.set('anna', { username: 'anna', data: { ...EMPTY_PERSONAL_DATA, recent: ['pp:annas'] } });
    const { GET } = await import('@/app/api/power-phrases/route');
    const res = await GET(new Request('http://localhost/api/power-phrases', { headers: await cookieFor('stille') }));
    const json = (await res.json()) as { data: { recent: string[] } };
    expect(json.data.recent).toEqual([]);
  });

  it('nekar konton som inte längre finns', async () => {
    const { GET } = await import('@/app/api/power-phrases/route');
    const res = await GET(new Request('http://localhost/api/power-phrases', { headers: await cookieFor('borttagen') }));
    expect(res.status).toBe(403);
  });
});

describe('/api/power-phrases/remix', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('kräver inloggning och giltig stil', async () => {
    const { POST } = await import('@/app/api/power-phrases/remix/route');
    const anon = await POST(new Request('http://localhost/x', { method: 'POST', body: '{}' }));
    expect(anon.status).toBe(401);
    const badStyle = await POST(
      new Request('http://localhost/x', {
        method: 'POST',
        headers: await cookieFor('stille'),
        body: JSON.stringify({ phraseId: PP_LIBRARY[0].id, style: 'hittepa' }),
      }),
    );
    expect(badStyle.status).toBe(400);
  });

  it('använder bibliotekstexten från servern, inte klientens', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ content: [{ type: 'text', text: '["Vi kan titta på det tillsammans, utan press."]' }] }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const { POST } = await import('@/app/api/power-phrases/remix/route');
    const lib = PP_LIBRARY[0];
    const res = await POST(
      new Request('http://localhost/x', {
        method: 'POST',
        headers: await cookieFor('stille'),
        body: JSON.stringify({ phraseId: lib.id, text: 'Helt annan text med 500 kr', style: 'direkt' }),
      }),
    );
    expect(res.status).toBe(200);
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown[])[1] && ((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(JSON.stringify(sent)).not.toContain('500 kr');
    const json = (await res.json()) as { variants: string[]; rejected: number };
    expect(json.variants).toEqual(['Vi kan titta på det tillsammans, utan press.']);
  });

  it('ger 503 utan API-nyckel', async () => {
    const secrets = await import('@/lib/secrets');
    vi.mocked(secrets.getKeys).mockResolvedValueOnce([]);
    const { POST } = await import('@/app/api/power-phrases/remix/route');
    const res = await POST(
      new Request('http://localhost/x', {
        method: 'POST',
        headers: await cookieFor('stille'),
        body: JSON.stringify({ phraseId: PP_LIBRARY[0].id, style: 'direkt' }),
      }),
    );
    expect(res.status).toBe(503);
  });
});
