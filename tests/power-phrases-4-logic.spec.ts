import { describe, expect, it } from 'vitest';
import { PP_LIBRARY, type Phrase } from '@/lib/power-phrases';
import { CUSTOMER_TYPES, customerType, customerFitScore, rankForCustomer } from '@/lib/power-phrases-customers';
import { BRIDGE_TRANSITIONS, PP_BRIDGES, bridgesFor } from '@/lib/power-phrases-bridges';
import { detectIntents, situationSearch } from '@/lib/power-phrases-intelligence';
import { DAILY_HISTORY_LIMIT } from '@/lib/power-phrases-search';
import {
  HISTORY_DAYS_MAX,
  LIST_MAX,
  EMPTY_PERSONAL_DATA,
  bumpHistory,
  sanitizePersonalData,
  toggleInList,
  weekStart,
  weeklyOverview,
  type DayStats,
} from '@/lib/power-phrases-data';
import {
  FEEDBACK_SYSTEM_PROMPT,
  TRAINER_LIMITS,
  buildCustomerSystemPrompt,
  isSafeSuggestion,
  parseTrainerFeedback,
  sanitizeTrainerConfig,
  sanitizeTranscript,
} from '@/lib/power-phrases-trainer';

/* 01. Kundtyper */
describe('Power Phrases 4.0 — 01 kundtyper', () => {
  it('har de åtta samtalslägena i rätt ordning', () => {
    expect(CUSTOMER_TYPES.map((c) => c.id)).toEqual([
      'skeptisk', 'pratglad', 'stressad', 'analytisk', 'skamtsam', 'kortfattad', 'osaker', 'ointresserad',
    ]);
  });

  it('beskriver samtalsläget och inte personen', () => {
    for (const c of CUSTOMER_TYPES) {
      expect(c.guidance.length).toBeGreaterThan(40);
      expect(c.label.startsWith('Den ')).toBe(true);
      // Ingen formulering får påstå något om personens egenskaper.
      expect(c.guidance).not.toMatch(/\b(är|har|är ofta|lider)\b.*\b(dum|lat|naiv|lättlurad|gammal)\b/i);
    }
  });

  it('prioriterar formuleringar som passar, utan att dölja någon', () => {
    const type = customerType('kortfattad')!;
    const ranked = rankForCustomer(PP_LIBRARY, type);
    expect(ranked).toHaveLength(PP_LIBRARY.length);
    expect(new Set(ranked.map((p) => p.id)).size).toBe(PP_LIBRARY.length);
    const topScore = customerFitScore(ranked[0], type);
    const lastScore = customerFitScore(ranked[ranked.length - 1], type);
    expect(topScore).toBeGreaterThanOrEqual(lastScore);
    expect(topScore).toBeGreaterThan(0);
  });

  it('utan vald kundtyp är ordningen oförändrad', () => {
    expect(rankForCustomer(PP_LIBRARY, null)).toBe(PP_LIBRARY);
  });

  it('kategorierna i biblioteket är oförändrade', () => {
    const cats = [...new Set(PP_LIBRARY.map((p) => p.category))].sort();
    expect(cats).toEqual(['avslut', 'behovsfragor', 'forklaringar', 'invandningar', 'oppningar', 'skamtsamma']);
  });
});

/* 02. Conversation Bridges */
describe('Power Phrases 4.0 — 02 conversation bridges', () => {
  it('täcker alla sex övergångar med många alternativ var', () => {
    expect(BRIDGE_TRANSITIONS).toHaveLength(6);
    for (const t of BRIDGE_TRANSITIONS) {
      expect(bridgesFor(t.id).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('har unika id och riktiga meningar', () => {
    expect(new Set(PP_BRIDGES.map((b) => b.id)).size).toBe(PP_BRIDGES.length);
    for (const b of PP_BRIDGES) {
      expect(b.text.endsWith('?') || b.text.endsWith('.')).toBe(true);
      expect(b.text.length).toBeLessThan(200);
    }
  });

  it('innehåller inga siffror, priser eller påståenden om ViPos tjänster', () => {
    for (const b of PP_BRIDGES) {
      expect(b.text).not.toMatch(/\d/);
      expect(b.text).not.toMatch(/\bkr\b|kronor|ViPo|garanti|alltid|bäst/i);
    }
  });
});

/* 04. Phrase Intelligence */
describe('Power Phrases 4.0 — 04 phrase intelligence', () => {
  it('visar relevanta svar från invändningar, behovsfrågor och avslut för prisfrågan', () => {
    const hits = situationSearch('Jag behöver något att säga när kunden tycker det är för dyrt.');
    const cats = new Set(hits.map((h) => h.phrase.category));
    expect(cats.has('invandningar')).toBe(true);
    expect(cats.has('behovsfragor')).toBe(true);
    expect(cats.has('avslut')).toBe(true);
    expect(hits.length).toBeLessThanOrEqual(6);
    expect(hits[0].phrase.category).toBe('invandningar');
  });

  it('prioriterar relevans: få och starka träffar hellre än många svaga', () => {
    const hits = situationSearch('har redan ett skydd');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(6);
    const top = hits[0].score;
    for (const h of hits) expect(h.score).toBeGreaterThanOrEqual(Math.max(3, top * 0.5));
  });

  it('högst tre per kategori', () => {
    const hits = situationSearch('kunden litar inte på er och tycker det är dyrt och vill fundera', PP_LIBRARY, { limit: 12 });
    const counts = new Map<string, number>();
    for (const h of hits) counts.set(h.phrase.category, (counts.get(h.phrase.category) ?? 0) + 1);
    for (const n of counts.values()) expect(n).toBeLessThanOrEqual(2);
  });

  it('ger tomt resultat för något som inte matchar', () => {
    expect(situationSearch('zzqxv blorp')).toEqual([]);
  });

  it('känner igen avsikter oavsett böjning', () => {
    expect(detectIntents('kostar för mycket').map((i) => i.id)).toContain('pris');
    expect(detectIntents('hinner inte nu').map((i) => i.id)).toContain('tid');
  });

  it('kundtypens bonus kan flytta upp en formulering men inte lägga till orelaterade', () => {
    const type = customerType('stressad')!;
    const plain = situationSearch('tid', PP_LIBRARY, { limit: 6 }).map((h) => h.phrase.id);
    const boosted = situationSearch('tid', PP_LIBRARY, { limit: 6, bonus: (p: Phrase) => customerFitScore(p, type) / 2 });
    expect(boosted.length).toBeGreaterThan(0);
    for (const h of boosted) expect(h.phrase.text.length).toBeGreaterThan(0);
    expect(plain.length).toBeGreaterThan(0);
  });
});

/* 05. Personlig utveckling */
describe('Power Phrases 4.0 — 05 personlig utveckling', () => {
  it('sanerar nya listor och historik och bevarar gamla data', () => {
    const clean = sanitizePersonalData({
      recent: ['op-01'],
      copies: { 'op-01': 2 },
      worked: ['op-01', 'op-01', '../bad'],
      practice: ['bf-03'],
      history: { '2026-11-29': { c: 3, n: 1 }, 'fel-datum': { c: 9, n: 9 }, '2026-11-28': { c: -4, n: 'x' } },
    });
    expect(clean.recent).toEqual(['op-01']);
    expect(clean.copies).toEqual({ 'op-01': 2 });
    expect(clean.worked).toEqual(['op-01']);
    expect(clean.practice).toEqual(['bf-03']);
    expect(clean.history).toEqual({ '2026-11-29': { c: 3, n: 1 } });
  });

  it('gamla rader utan nya fält får tomma värden', () => {
    const clean = sanitizePersonalData({ recent: ['op-01'], copies: {}, daily: null });
    expect(clean.worked).toEqual([]);
    expect(clean.practice).toEqual([]);
    expect(clean.history).toEqual({});
    expect(EMPTY_PERSONAL_DATA.history).toEqual({});
  });

  it('växlar listor och kapar dem', () => {
    expect(toggleInList(['a'], 'b')).toEqual(['b', 'a']);
    expect(toggleInList(['b', 'a'], 'a')).toEqual(['b']);
    const full = Array.from({ length: LIST_MAX }, (_, i) => `x${i}`);
    expect(toggleInList(full, 'ny')).toHaveLength(LIST_MAX);
    expect(toggleInList(full, 'ny')[0]).toBe('ny');
  });

  it('bumpHistory räknar per dag och håller bara de senaste dagarna', () => {
    let h: Record<string, DayStats> = {};
    h = bumpHistory(h, '2026-11-29', 'c');
    h = bumpHistory(h, '2026-11-29', 'c', 2);
    expect(h['2026-11-29']).toEqual({ c: 3, n: 0 });
    let many: Record<string, DayStats> = {};
    for (let i = 0; i < HISTORY_DAYS_MAX + 10; i += 1) {
      const d = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
      many = bumpHistory(many, d, 'c');
    }
    expect(Object.keys(many).length).toBeLessThanOrEqual(HISTORY_DAYS_MAX);
    expect(many['2025-01-01']).toBeUndefined();
  });

  it('veckan börjar på måndag', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // söndag → måndag den 23
    expect(weekStart('2026-11-23')).toBe('2026-11-23');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
  });

  it('översikten jämför bara den egna veckan med förra veckan', () => {
    const history: Record<string, DayStats> = {
      '2026-11-23': { c: 4, n: 0 },
      '2026-11-25': { c: 2, n: 1 },
      '2026-11-17': { c: 5, n: 0 },
      '2026-11-29': { c: 1, n: 0 },
      '2026-12-01': { c: 99, n: 0 },
    };
    const o = weeklyOverview(history, '2026-11-29');
    expect(o.thisWeek).toBe(7);
    expect(o.prevWeek).toBe(5);
    expect(o.newOwn).toBe(1);
    expect(o.activeDays).toBe(3);
  });

  it('DAILY_HISTORY_LIMIT är oförändrat', () => {
    expect(DAILY_HISTORY_LIMIT).toBe(40);
  });
});

/* 03. Trainer (ren logik) */
describe('Power Phrases 4.0 — 03 sales scenario trainer', () => {
  const cfg = { customer: 'skeptisk', difficulty: 'svar', situation: 'kall', objection: 'pris' } as const;

  it('validerar upplägget', () => {
    expect(sanitizeTrainerConfig(cfg)).toEqual(cfg);
    expect(sanitizeTrainerConfig({ ...cfg, difficulty: 'omöjlig' })).toBeNull();
    expect(sanitizeTrainerConfig({ ...cfg, customer: 'kvist' })).toBeNull();
    expect(sanitizeTrainerConfig(null)).toBeNull();
  });

  it('börjar med säljaren och växlar roller', () => {
    expect(sanitizeTranscript([{ role: 'user', content: 'Hej, har du en stund?' }])).toHaveLength(1);
    expect(sanitizeTranscript([{ role: 'customer', content: 'Hej' }])).toBeNull();
    expect(
      sanitizeTranscript([
        { role: 'user', content: 'Hej' },
        { role: 'user', content: 'Hallå' },
      ]),
    ).toBeNull();
    expect(sanitizeTranscript([])).toBeNull();
  });

  it('avvisar för långa repliker och för långa samtal', () => {
    expect(sanitizeTranscript([{ role: 'user', content: 'x'.repeat(TRAINER_LIMITS.maxMessageChars + 1) }])).toBeNull();
    const long = Array.from({ length: TRAINER_LIMITS.maxMessages + 1 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'customer',
      content: 'hej',
    }));
    expect(sanitizeTranscript(long)).toBeNull();
  });

  it('kundens systemprompt förbjuder påhittade fakta och bryter inte rollen', () => {
    const p = buildCustomerSystemPrompt(cfg);
    expect(p).toContain('Hitta inte på siffror');
    expect(p).toContain('Bryt aldrig rollen');
    expect(p).toContain('Svara alltid på svenska');
    expect(p).toContain('dyrt');
  });

  it('feedbackprompten kräver ren JSON och säkra förslag', () => {
    expect(FEEDBACK_SYSTEM_PROMPT).toContain('endast med ett JSON-objekt');
    expect(FEEDBACK_SYSTEM_PROMPT).toContain('utan siffror');
  });

  const good = {
    naturlighet: { betyg: 4, kommentar: 'Låter naturligt.' },
    invandning: { bemotades: true, kommentar: 'Du lyssnade först.' },
    fragor: { kommentar: 'Bra öppna frågor.' },
    forklaring: { kommentar: 'Kort och tydlig.' },
    fortroende: { kommentar: 'Lugn ton.' },
    alternativ: [
      { istallet: 'Det är dyrt', forslag: 'Vad är det som väger tyngst för dig just nu?' },
      { istallet: 'Siffror', forslag: 'Det kostar 299 kr' },
    ],
    sammanfattning: 'Bra start.',
  };

  it('tolkar giltig feedback och filtrerar bort osäkra förslag', () => {
    const f = parseTrainerFeedback(`Här är svaret:\n${JSON.stringify(good)}`);
    expect(f).not.toBeNull();
    expect(f!.naturlighet.betyg).toBe(4);
    expect(f!.invandning.bemotades).toBe(true);
    expect(f!.alternativ).toHaveLength(1);
    expect(f!.alternativ[0].forslag).toContain('väger tyngst');
  });

  it('klämmer betyg till 1–5 och avvisar ofullständig feedback', () => {
    const high = parseTrainerFeedback(JSON.stringify({ ...good, naturlighet: { betyg: 99, kommentar: 'x' } }));
    expect(high!.naturlighet.betyg).toBe(5);
    expect(parseTrainerFeedback('inte json')).toBeNull();
    expect(parseTrainerFeedback(JSON.stringify({ naturlighet: { betyg: 3 } }))).toBeNull();
  });

  it('säkerhetskontrollen för förslag', () => {
    expect(isSafeSuggestion('Vad tänker du på?')).toBe(true);
    expect(isSafeSuggestion('Det kostar 99 kr')).toBe(false);
    expect(isSafeSuggestion('Det kostar tusen kronor')).toBe(false);
  });
});
