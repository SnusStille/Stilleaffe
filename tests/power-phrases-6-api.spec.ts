import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Minnesbaserad databas och styrbara beroenden. Ingen riktig Supabase eller AI används. */
const state = vi.hoisted(() => ({
  rows: new Map<string, { username: string; data: unknown }>(),
  failDb: false,
  keys: ['test-key'] as string[],
  users: ['stille', 'anna'] as string[],
  claude: vi.fn(),
}));

vi.mock('@/lib/secrets', () => ({
  admin: () => ({
    from: () => ({
      select: () => ({
        eq: (_c: string, username: string) => ({
          maybeSingle: async () => {
            if (state.failDb) return { data: null, error: { message: 'db down' } };
            const r = state.rows.get(username);
            return { data: r ? { data: r.data } : null, error: null };
          },
        }),
      }),
      upsert: async (row: { username: string; data: unknown }) => {
        if (state.failDb) return { error: { message: 'db down' } };
        state.rows.set(row.username, row);
        return { error: null };
      },
    }),
  }),
  getKeys: async () => state.keys,
}));

vi.mock('@/lib/users', () => ({
  getUsers: async () => state.users.map((username) => ({ username, display_name: username, role: 'seller' })),
  getUser: async (username: string) => (state.users.includes(username) ? { username, display_name: username, role: 'seller' } : null),
}));

vi.mock('@/lib/power-phrases-anthropic', () => ({
  requestClaude: (...args: unknown[]) => state.claude(...args),
}));

import * as personal from '@/app/api/power-phrases/route';
import * as suggest from '@/app/api/power-phrases/dna/suggest/route';

const as = (user: string, role = 'seller') => ({ 'x-user': user, 'x-role': role });
const req = (url: string, init: RequestInit & { user?: string; role?: string } = {}) => {
  const { user, role, ...rest } = init;
  const headers = new Headers(rest.headers as HeadersInit);
  if (user) for (const [k, v] of Object.entries(as(user, role))) headers.set(k, v);
  return new Request(url, { ...rest, headers });
};
const json = async (res: Response) => ({ status: res.status, body: await res.json() });

const ownPhrase = { id: 'egen-hemlig-1', text: 'Min privata formulering om priset', category: 'invandningar', situation: 'oppning', tone: 'empatisk', own: true };

beforeEach(() => {
  state.rows.clear();
  state.failDb = false;
  state.keys = ['test-key'];
  state.users = ['stille', 'anna'];
  state.claude.mockReset();
});

describe('Personliga formuleringar — två användare', () => {
  it('utan inloggning nekas både läsning och skrivning', async () => {
    expect((await json(await personal.GET(req('http://t/api/power-phrases')))).status).toBe(401);
    const put = await json(await personal.PUT(req('http://t/api/power-phrases', { method: 'PUT', body: '{}' })));
    expect(put.status).toBe(401);
  });

  it('användare A ser aldrig användare B:s formuleringar, profil eller signaler', async () => {
    const saved = await json(
      await personal.PUT(
        req('http://t/api/power-phrases', {
          method: 'PUT',
          user: 'stille',
          body: JSON.stringify({ data: { own: [ownPhrase], dna: { communication: 'lugn', notes: 'HEMLIG' }, signals: { edits: 4 } } }),
        }),
      ),
    );
    expect(saved.status).toBe(200);

    const anna = await json(await personal.GET(req('http://t/api/power-phrases', { user: 'anna' })));
    expect(anna.status).toBe(200);
    expect(anna.body.data.own).toEqual([]);
    expect(anna.body.data.dna.communication).toBeNull();
    expect(anna.body.data.signals.edits).toBe(0);
    expect(JSON.stringify(anna.body)).not.toContain('HEMLIG');
    expect(JSON.stringify(anna.body)).not.toContain('egen-hemlig-1');

    const stille = await json(await personal.GET(req('http://t/api/power-phrases', { user: 'stille' })));
    expect(stille.body.data.own.map((p: { id: string }) => p.id)).toEqual(['egen-hemlig-1']);
    expect(stille.body.data.dna.communication).toBe('lugn');
  });

  it('ett användarnamn i request-kroppen flyttar aldrig data till en annan användare', async () => {
    await personal.PUT(
      req('http://t/api/power-phrases', {
        method: 'PUT',
        user: 'stille',
        body: JSON.stringify({ username: 'anna', data: { own: [ownPhrase] } }),
      }),
    );
    expect(state.rows.has('anna')).toBe(false);
    expect(state.rows.get('stille')).toBeTruthy();
  });

  it('ett inaktivt eller borttaget konto nekas', async () => {
    const res = await json(await personal.GET(req('http://t/api/power-phrases', { user: 'borta' })));
    expect(res.status).toBe(403);
  });

  it('databasfel ger ett begripligt fel och ingen tom data som ser ut som sparad', async () => {
    state.failDb = true;
    const get = await json(await personal.GET(req('http://t/api/power-phrases', { user: 'stille' })));
    expect(get.status).toBe(500);
    expect(get.body.data).toBeUndefined();
    const put = await json(
      await personal.PUT(req('http://t/api/power-phrases', { method: 'PUT', user: 'stille', body: JSON.stringify({ data: { own: [] } }) })),
    );
    expect(put.status).toBe(500);
    expect(put.body.error).toContain('Försök igen');
  });

  it('ogiltig JSON och för stora förfrågningar avvisas', async () => {
    const bad = await json(await personal.PUT(req('http://t/api/power-phrases', { method: 'PUT', user: 'stille', body: '{' })));
    expect(bad.status).toBe(400);
    const huge = await json(
      await personal.PUT(req('http://t/api/power-phrases', { method: 'PUT', user: 'stille', body: 'x'.repeat(250_001) })),
    );
    expect(huge.status).toBe(413);
  });
});

describe('Sales DNA-förslag — server', () => {
  const url = 'http://t/api/power-phrases/dna/suggest';
  const post = (body: unknown, user = 'stille') => req(url, { method: 'POST', user, body: JSON.stringify(body) });
  const readySummary = {
    ready: true,
    total: 20,
    topTone: 'empatisk',
    topCategories: ['avslut', 'behovsfragor'],
    savedTypes: [],
    feedbackLeader: 'naturlig',
    favCount: 3,
    ownCount: 2,
    signatureCount: 1,
    current: { communication: 'lugn', humor: null, tone: null, objectionApproach: [], closingApproach: null },
  };

  it('utan inloggning ges 401 och AI anropas inte', async () => {
    const res = await json(await suggest.POST(req(url, { method: 'POST', body: '{}' })));
    expect(res.status).toBe(401);
    expect(state.claude).not.toHaveBeenCalled();
  });

  it('under tröskeln anropas AI aldrig och svaret säger att profilen byggs upp', async () => {
    const res = await json(await suggest.POST(post({ summary: { ...readySummary, ready: false, total: 3 } })));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ suggestions: [], building: true });
    expect(state.claude).not.toHaveBeenCalled();
  });

  it('saknad API-nyckel ger 503 med tydlig text', async () => {
    state.keys = [];
    const res = await json(await suggest.POST(post({ summary: readySummary })));
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('ANTHROPIC_API_KEY');
    expect(state.claude).not.toHaveBeenCalled();
  });

  it('skickar bara siffror och enum-värden till AI, aldrig anteckningar eller formulerings-id', async () => {
    state.claude.mockResolvedValue({
      ok: true,
      text: '[{"field":"tone","value":"direkt","reason":"Du väljer ofta en tydlig ton."}]',
      model: 'm',
    });
    const leaky = {
      ...readySummary,
      feedbackLeader: 'Min privata anteckning om kunden Stina',
      current: { communication: 'lugn', notes: 'HEMLIG-ANTECKNING', openings: ['egen-hemlig-1'], humor: 'uppenbart fel' },
    };
    const res = await json(await suggest.POST(post({ summary: leaky })));
    expect(res.status).toBe(200);
    // Användarmeddelandet är det enda som innehåller data från användaren.
    const content: string = state.claude.mock.calls[0][0].messages[0].content;
    expect(content).not.toContain('HEMLIG');
    expect(content).not.toContain('Stina');
    expect(content).not.toContain('egen-hemlig-1');
    expect(content).not.toContain('uppenbart fel');
    expect(content).toContain('"feedbackLeader":null');
    expect(content).toContain('"communication":"lugn"');
  });

  it('förslag som redan gäller och ogiltiga fält tas bort, så att profilen inte ändras av servern', async () => {
    state.claude.mockResolvedValue({
      ok: true,
      model: 'm',
      text: JSON.stringify([
        { field: 'communication', value: 'lugn', reason: 'Det gäller redan.' },
        { field: 'humor', value: 'hog', reason: 'Ogiltigt värde.' },
        { field: 'closingApproach', value: 'ge-tid', reason: 'Du väljer ofta att ge tid.' },
      ]),
    });
    const res = await json(await suggest.POST(post({ summary: readySummary })));
    expect(res.body.suggestions).toEqual([{ field: 'closingApproach', value: 'ge-tid', reason: 'Du väljer ofta att ge tid.' }]);
  });

  it('AI-fel bubblar upp med rätt statuskod', async () => {
    state.claude.mockResolvedValue({ ok: false, status: 502, error: 'Tillfälligt fel.' });
    const res = await json(await suggest.POST(post({ summary: readySummary })));
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('Tillfälligt fel.');
  });

  it('ogiltig JSON och saknat underlag ger 400', async () => {
    const bad = await json(await suggest.POST(req(url, { method: 'POST', user: 'stille', body: '{' })));
    expect(bad.status).toBe(400);
    const none = await json(await suggest.POST(post({})));
    expect(none.status).toBe(400);
  });

  it('hastighetsbegränsning: efter tio anrop på tio minuter nekas nästa', async () => {
    state.users.push('limituser');
    state.claude.mockResolvedValue({ ok: true, text: '[]', model: 'm' });
    for (let i = 0; i < 10; i += 1) {
      expect((await suggest.POST(post({ summary: readySummary }, 'limituser'))).status).toBe(200);
    }
    const blocked = await json(await suggest.POST(post({ summary: readySummary }, 'limituser')));
    expect(blocked.status).toBe(429);
    // En annan användare påverkas inte.
    expect((await suggest.POST(post({ summary: readySummary }, 'anna'))).status).toBe(200);
  });
});
