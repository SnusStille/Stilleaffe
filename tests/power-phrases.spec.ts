import { describe, expect, it } from 'vitest';
import {
  PP_CATEGORIES,
  PP_LIBRARY,
  PP_MAX_RECENT,
  PP_TEXT_MAX,
  countByCategory,
  dailyPhraseIndex,
  filterPhrases,
  recordRecent,
  removeOwnPhrase,
  searchableText,
  sanitizeOwnPhrases,
  upsertOwnPhrase,
  validatePhraseDraft,
  type OwnPhrase,
  type Phrase,
  type PhraseCategoryId,
} from '@/lib/power-phrases';

const byCat = (id: PhraseCategoryId) => PP_LIBRARY.filter((p) => p.category === id);
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);

describe('Power Phrases — bibliotekets minimimängder', () => {
  it('har sex kategorier i rätt ordning', () => {
    expect(PP_CATEGORIES.map((c) => c.no)).toEqual(['01', '02', '03', '04', '05', '06']);
    expect(PP_CATEGORIES.map((c) => c.label)).toEqual(['Öppningar', 'Skämtsamma', 'Behovsfrågor', 'Invändningar', 'Förklaringar', 'Avslut']);
  });

  it('uppfyller minimimängd per kategori', () => {
    const counts = countByCategory(PP_LIBRARY);
    expect(counts.oppningar).toBeGreaterThanOrEqual(20);
    expect(counts.skamtsamma).toBeGreaterThanOrEqual(25);
    expect(counts.behovsfragor).toBeGreaterThanOrEqual(25);
    expect(counts.invandningar).toBeGreaterThanOrEqual(30);
    expect(counts.forklaringar).toBeGreaterThanOrEqual(25);
    expect(counts.avslut).toBeGreaterThanOrEqual(20);
  });

  it('täcker alla begärda behovsfråge-grupper', () => {
    const groups = new Set(byCat('behovsfragor').map((p) => p.group));
    for (const g of [
      'Upptäckande frågor',
      'Fördjupande frågor',
      'Personliga frågor',
      'Frågor om befintligt skydd',
      'Frågor som skapar reflektion',
      'Följdfrågor',
    ]) {
      expect(groups.has(g), g).toBe(true);
    }
  });

  it('täcker alla begärda invändningar, var och en i flera tonlägen', () => {
    const inv = byCat('invandningar');
    const required = [
      'Jag har redan hemförsäkring',
      'Jag har aldrig blivit drabbad',
      'Det händer inte mig',
      'Jag är inte intresserad',
      'Jag måste fundera',
      'Jag vill läsa på själv',
      'Det är för dyrt',
      'Jag har inte tid',
    ];
    for (const g of required) {
      const alts = inv.filter((p) => p.group === g);
      expect(alts.length, g).toBeGreaterThanOrEqual(3);
      expect(new Set(alts.map((p) => p.tone)).size, `${g} tonlägen`).toBeGreaterThanOrEqual(3);
      expect(alts.every((p) => p.hint && p.hint.length > 0), `${g} har när-tips`).toBe(true);
    }
  });

  it('täcker alla begärda förklaringsämnen', () => {
    const texts = byCat('forklaringar').map((p) => `${p.group} ${p.text}`.toLowerCase());
    const topics: [string, RegExp][] = [
      ['ID-kapning', /id-kapning|id-stöld/],
      ['personuppgifter', /personuppgift|uppgifter/],
      ['köp i annans namn', /i ditt namn|beställa|beställt/],
      ['krediter', /kredit/],
      ['kreditupplysning', /kreditupplysning/],
      ['personnummer', /personnummer/],
      ['phishing/nätfiske', /nätfiske|bankid|koder/],
      ['hjälp efter händelse', /hjälp|anmäl|polis/],
      ['hemförsäkring', /hemförsäkring/],
    ];
    for (const [name, rx] of topics) {
      expect(texts.some((t) => rx.test(t)), name).toBe(true);
    }
    expect(byCat('forklaringar').length).toBeGreaterThanOrEqual(25);
  });

  it('avslut täcker mjuka, tydliga, invändning, positiv respons, återkoppling och betänketid', () => {
    const groups = new Set(byCat('avslut').map((p) => p.group));
    for (const g of ['Mjukt avslut', 'Tydligt avslut', 'Efter invändning', 'Efter positiv respons', 'Återkoppling', 'Betänketid']) {
      expect(groups.has(g), g).toBe(true);
    }
  });
});

describe('Power Phrases — innehåll och faktakvalitet', () => {
  it('har unika id och ryms inom maxlängden', () => {
    const ids = PP_LIBRARY.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PP_LIBRARY) {
      expect(p.text.length, p.id).toBeLessThanOrEqual(PP_TEXT_MAX);
      expect(p.text.trim().length, p.id).toBeGreaterThan(0);
    }
  });

  it('påstår aldrig att ID-skydd förhindrar kapning', () => {
    for (const p of PP_LIBRARY) {
      const t = p.text.toLowerCase();
      if (/id-skydd|id-skyddet/.test(t) && /förhindr/.test(t)) {
        expect(t, p.id).toMatch(/inte (kan )?förhindra/);
      }
    }
  });

  it('innehåller ingen statistik, procenttal eller ViPo-prissiffror', () => {
    for (const p of PP_LIBRARY) {
      expect(p.text, p.id).not.toMatch(/%|miljon|\d+\s?kr(?![\p{L}])|statistik/iu);
      expect(p.text, p.id).not.toMatch(/\d/);
    }
  });

  it('lovar inga ViPo-villkor: ångerrätt, självrisk, bevakning-löften och pris', () => {
    for (const p of PP_LIBRARY) {
      expect(p.text.toLowerCase(), p.id).not.toMatch(/ångerrätt|självrisk|per månad|i månaden|garanter/);
    }
  });

  it('markerar ViPo-specifika formuleringar med vipo-flagga', () => {
    for (const p of PP_LIBRARY) {
      if (/vipo/i.test(p.text)) expect(p.vipo, p.id).toBe(true);
    }
  });

  it('har inga nära dubbletter inom samma kategori (omskrivningar med få utbytta ord)', () => {
    const offenders: string[] = [];
    for (const cat of PP_CATEGORIES) {
      const list = byCat(cat.id);
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const a = new Set(words(list[i].text));
          const b = new Set(words(list[j].text));
          if (a.size < 6 || b.size < 6) continue;
          const shared = [...a].filter((w) => b.has(w)).length;
          const jaccard = shared / new Set([...a, ...b]).size;
          if (jaccard >= 0.6) offenders.push(`${list[i].id}~${list[j].id} (${jaccard.toFixed(2)})`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('Power Phrases — egna formuleringar', () => {
  it('validerar text, kategori, situation, tonläge och notering', () => {
    expect(validatePhraseDraft({ text: 'abc', category: 'avslut', situation: 'avslut', tone: 'tydlig' }).ok).toBe(false);
    expect(validatePhraseDraft({ text: 'x'.repeat(PP_TEXT_MAX + 1), category: 'avslut', situation: 'avslut', tone: 'tydlig' }).ok).toBe(false);
    expect(validatePhraseDraft({ text: 'Bra formulering här', category: 'nope' as PhraseCategoryId, situation: 'avslut', tone: 'tydlig' }).ok).toBe(false);
    expect(validatePhraseDraft({ text: 'Bra formulering här', category: 'avslut', situation: 'avslut', tone: 'fel' as never }).ok).toBe(false);
    const ok = validatePhraseDraft({ text: '  Ny formulering  ', category: 'avslut', situation: 'avslut', tone: 'tydlig', hint: ' ' });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.text).toBe('Ny formulering');
      expect(ok.value.hint).toBeUndefined();
    }
  });

  it('skapar, uppdaterar och tar bort bara den egna raden', () => {
    const draft = { text: 'Min första formulering', category: 'avslut' as const, situation: 'avslut' as const, tone: 'tydlig' as const };
    let list = upsertOwnPhrase([], null, draft, '2026-11-29T10:00:00Z');
    expect(list).toHaveLength(1);
    const id = list[0].id;
    expect(list[0].own).toBe(true);

    list = upsertOwnPhrase(list, id, { ...draft, text: 'Redigerad formulering' }, '2026-11-29T11:00:00Z');
    expect(list[0].text).toBe('Redigerad formulering');
    expect(list[0].updatedAt).toBe('2026-11-29T11:00:00Z');

    list = removeOwnPhrase(list, id);
    expect(list).toEqual([]);
  });

  it('rensar ogiltiga poster från localStorage', () => {
    const raw = [
      { id: 'egen-1', text: 'Giltig formulering', category: 'avslut', situation: 'avslut', tone: 'tydlig', own: true, updatedAt: 'x' },
      { id: 'egen-2', text: 'x', category: 'avslut', situation: 'avslut', tone: 'tydlig' },
      { id: 'egen-3', text: 'Ogiltig kategori', category: 'hack', situation: 'avslut', tone: 'tydlig' },
      'skräp',
      null,
    ];
    const clean = sanitizeOwnPhrases(raw) as OwnPhrase[];
    expect(clean.map((p) => p.id)).toEqual(['egen-1']);
    expect(sanitizeOwnPhrases('inte en lista')).toEqual([]);
  });
});

describe('Power Phrases — senast använda, filter och dagens', () => {
  it('senast använda: senaste först, inga dubbletter, högst PP_MAX_RECENT', () => {
    let ids: string[] = [];
    for (let i = 0; i < PP_MAX_RECENT + 5; i += 1) ids = recordRecent(ids, `op-${i}`);
    expect(ids).toHaveLength(PP_MAX_RECENT);
    expect(ids[0]).toBe(`op-${PP_MAX_RECENT + 4}`);
    ids = recordRecent(ids, 'op-10');
    expect(ids.filter((x) => x === 'op-10')).toHaveLength(1);
    expect(ids[0]).toBe('op-10');
  });

  it('söker oberoende av versaler och diakritik', () => {
    const hits = filterPhrases(PP_LIBRARY, { query: 'HEMFÖRSÄKRING' });
    const plain = filterPhrases(PP_LIBRARY, { query: 'hemforsakring' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.map((p) => p.id)).toEqual(plain.map((p) => p.id));
    expect(hits.every((p) => searchableText(p).includes('hemforsakring'))).toBe(true);
    expect(filterPhrases(PP_LIBRARY, { query: 'zzzzqqq' })).toEqual([]);
  });

  it('kategori- och tonfilter kombineras', () => {
    const hits = filterPhrases(PP_LIBRARY, { category: 'invandningar', tone: 'empatisk' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((p: Phrase) => p.category === 'invandningar' && p.tone === 'empatisk')).toBe(true);
  });

  it('favoritfilter använder den befintliga lagringsnyckeln pp:<id>', () => {
    const hits = filterPhrases(PP_LIBRARY, { scope: 'favoriter', favIds: ['pp:op-01', 'pp:av-01', 'op-02'] });
    expect(hits.map((p) => p.id).sort()).toEqual(['av-01', 'op-01']);
  });

  it('"egna" visar bara egna formuleringar', () => {
    const own: OwnPhrase = { id: 'egen-x', text: 'Egen formulering', category: 'avslut', situation: 'avslut', tone: 'tydlig', own: true, updatedAt: 'x' };
    const hits = filterPhrases([...PP_LIBRARY, own], { scope: 'egna' });
    expect(hits.map((p) => p.id)).toEqual(['egen-x']);
  });

  it('dagens formulering är deterministisk per dag och inom intervallet', () => {
    const a = dailyPhraseIndex('2026-11-29', PP_LIBRARY.length);
    expect(a).toBe(dailyPhraseIndex('2026-11-29', PP_LIBRARY.length));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(PP_LIBRARY.length);
    expect(dailyPhraseIndex('2026-11-29', 0)).toBe(-1);
  });
});
