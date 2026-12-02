import { describe, expect, it } from 'vitest';
import { PP_LIBRARY, type Phrase } from '@/lib/power-phrases';
import { RADAR_SITUATIONS, RADAR_DEFS, radarFor, radarPhrases, type RadarSituationId } from '@/lib/power-phrases-radar';
import { FOLLOWUP_CASES, followUpCaseFor, followUpFor, followUpFromText } from '@/lib/power-phrases-followup';
import { COMBO_FLOWS, COMBO_SLOTS, comboText } from '@/lib/power-phrases-combos';
import {
  COLLECTIONS_MAX,
  COLLECTION_ITEMS_MAX,
  addToCollection,
  createCollection,
  deleteCollection,
  moveInCollection,
  removeFromCollection,
  renameCollection,
  sanitizeCollections,
  type PhraseCollection,
} from '@/lib/power-phrases-collections';
import { sanitizePersonalData } from '@/lib/power-phrases-data';
import { REMIX_STYLES, buildRemixMessages } from '@/lib/power-phrases-search';
import { ruleCheck, parseQualityResult, VIPO_TERMS_VERIFIED } from '@/lib/power-phrases-quality';
import { BRIDGE_TRANSITIONS } from '@/lib/power-phrases-bridges';

const CLAIM_WORDS = /\b(garant\w*|ersätt\w*|självrisk|ångerrätt|gratis|förhindrar|billigast|bäst)\b/i;

/* 01. Situation Radar */
describe('Power Phrases 5.0 — 01 situation radar', () => {
  it('har de tio situationerna från specen', () => {
    expect(RADAR_SITUATIONS.map((s) => s.label)).toEqual([
      'Kunden är skeptisk',
      'Kunden har bråttom',
      'Kunden tycker det är dyrt',
      'Kunden har redan ID-skydd',
      'Kunden förstår inte tjänsten',
      'Kunden pratar mycket',
      'Kunden är negativ',
      'Kunden är positiv',
      'Samtalet har stannat',
      'Kunden vill avsluta',
    ]);
  });

  it('visar tre olika formuleringar för varje situation', () => {
    for (const s of RADAR_SITUATIONS) {
      const picked = radarPhrases(s.id as RadarSituationId);
      expect(picked, s.id).toHaveLength(3);
      expect(new Set(picked.map((p) => p.id)).size, s.id).toBe(3);
    }
  });

  it('de granskade valen finns i biblioteket', () => {
    const ids = new Set(PP_LIBRARY.map((p) => p.id));
    for (const def of Object.values(RADAR_DEFS)) {
      for (const id of def.pick ?? []) expect(ids.has(id), id).toBe(true);
    }
  });

  it('ger följdfråga, övergång och tonläge med motivering', () => {
    for (const s of RADAR_SITUATIONS) {
      const r = radarFor(s.id as RadarSituationId);
      expect(r.followUp.length, s.id).toBeGreaterThan(10);
      expect(r.bridge, s.id).not.toBeNull();
      expect(BRIDGE_TRANSITIONS.map((t) => t.id)).toContain(RADAR_DEFS[s.id as RadarSituationId].bridge);
      expect(r.tone.why.length, s.id).toBeGreaterThan(10);
    }
  });

  it('"Nästa" byter följdfråga utan att slumpa', () => {
    const a = radarFor('skeptisk', 0);
    const b = radarFor('skeptisk', 1);
    expect(a.followUp).not.toBe(b.followUp);
    expect(radarFor('skeptisk', 0).followUp).toBe(a.followUp);
    expect(radarFor('skeptisk', 2).followUp).toBe(a.followUp);
  });
});

/* 03. Follow-up Generator */
describe('Power Phrases 5.0 — 03 follow-up generator', () => {
  it('ger rätt ämne för exemplet "Jag har redan hemförsäkring."', () => {
    expect(followUpCaseFor('Jag har redan hemförsäkring.').id).toBe('hemforsakring');
    const r = followUpFromText('Jag har redan hemförsäkring.');
    expect(r.confirm.length).toBeGreaterThan(5);
    expect(r.deepen.length).toBeGreaterThan(5);
    expect(r.follow.length).toBeGreaterThan(5);
    expect(r.bridge).toBe('behov-foretag');
  });

  it('täcker flera invändningar och faller tillbaka på en neutral fråga', () => {
    expect(followUpCaseFor('det är för dyrt').id).toBe('dyrt');
    expect(followUpCaseFor('jag har inte tid just nu').id).toBe('tid');
    expect(followUpCaseFor('vem ringer egentligen').id).toBe('skeptisk');
    expect(followUpCaseFor('jag vill läsa på själv').id).toBe('lasa-pa');
    expect(followUpCaseFor('min man måste vara med').id).toBe('partner');
    expect(followUpCaseFor('zzqxv blorp').id).toBe('allman');
    expect(followUpFromText('zzqxv blorp').follow.length).toBeGreaterThan(5);
  });

  it('visar alternativ och bläddrar bland dem', () => {
    const c = FOLLOWUP_CASES.find((x) => x.id === 'dyrt')!;
    expect(c.confirm.length).toBeGreaterThanOrEqual(2);
    const first = followUpFor('dyrt', 0);
    const next = followUpFor('dyrt', 1);
    expect(first.deepen).not.toBe(next.deepen);
    expect(followUpFor('dyrt', first.variants).deepen).toBe(first.deepen);
  });

  it('innehåller inga siffror eller produktpåståenden', () => {
    for (const c of FOLLOWUP_CASES) {
      for (const text of [...c.confirm, ...c.deepen, ...c.follow]) {
        expect(text, c.id).not.toMatch(/\d/);
        expect(text, c.id).not.toMatch(CLAIM_WORDS);
      }
    }
  });
});

/* 04. Phrase Combos */
describe('Power Phrases 5.0 — 04 phrase combos', () => {
  it('har minst tio flöden med unika id', () => {
    expect(COMBO_FLOWS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(COMBO_FLOWS.map((f) => f.id)).size).toBe(COMBO_FLOWS.length);
  });

  it('täcker scenarierna från specen', () => {
    const titles = COMBO_FLOWS.map((f) => f.title.toLowerCase()).join(' | ');
    for (const word of ['skeptisk', 'hemförsäkring', 'aldrig', 'dyrt', 'läsa', 'bråttom', 'id-kapning', 'partner', 'positiv', 'avsluta']) {
      expect(titles, word).toContain(word);
    }
  });

  it('varje flöde har alla fem delar med flera alternativ', () => {
    for (const f of COMBO_FLOWS) {
      for (const slot of COMBO_SLOTS) {
        expect(f.slots[slot.id].length, `${f.id}/${slot.id}`).toBeGreaterThanOrEqual(2);
        for (const text of f.slots[slot.id]) {
          expect(text.length, `${f.id}/${slot.id}`).toBeGreaterThan(10);
          expect(text, `${f.id}/${slot.id}`).not.toMatch(/\d/);
          expect(text, `${f.id}/${slot.id}`).not.toMatch(CLAIM_WORDS);
        }
      }
    }
  });

  it('sätter ihop bara de delar som valts, i rätt ordning', () => {
    const text = comboText({ overgang: 'Till sist.', bekraftelse: 'Bra.', fraga: undefined });
    expect(text).toBe('Bra. Till sist.');
    expect(comboText({})).toBe('');
  });
});

/* 05. Phrase Collections */
describe('Power Phrases 5.0 — 05 phrase collections', () => {
  const now = '2026-11-29T10:00:00.000Z';

  it('skapar, byter namn på och tar bort samlingar', () => {
    const made = createCollection([], 'Mina bästa öppningar', now, 'col-1');
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.list[0].name).toBe('Mina bästa öppningar');
    const renamed = renameCollection(made.list, 'col-1', 'Öppningar', now);
    expect(renamed.ok && renamed.list[0].name).toBe('Öppningar');
    expect(deleteCollection(made.list, 'col-1')).toEqual([]);
  });

  it('nekar tomt namn, för långt namn och för många samlingar', () => {
    expect(createCollection([], '   ', now, 'c').ok).toBe(false);
    expect(createCollection([], 'x'.repeat(61), now, 'c').ok).toBe(false);
    const full: PhraseCollection[] = Array.from({ length: COLLECTIONS_MAX }, (_, i) => ({ id: `c${i}`, name: `S${i}`, items: [], updatedAt: now }));
    expect(createCollection(full, 'Till', now, 'ny').ok).toBe(false);
  });

  it('lägger till utan dubbletter och nekar fulla samlingar', () => {
    let list: PhraseCollection[] = createCollection([], 'Avslut', now, 'c1').ok ? (createCollection([], 'Avslut', now, 'c1') as any).list : [];
    const a = addToCollection(list, 'c1', 'av-01', now);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(addToCollection(a.list, 'c1', 'av-01', now).ok).toBe(false);
    let big = a.list;
    for (let i = 0; i < COLLECTION_ITEMS_MAX - 1; i += 1) {
      const r = addToCollection(big, 'c1', `egen-${i}`, now);
      if (r.ok) big = r.list;
    }
    expect(addToCollection(big, 'c1', 'egen-x', now).ok).toBe(false);
  });

  it('flyttar en formulering utan att ändra övriga ordningar', () => {
    const list: PhraseCollection[] = [{ id: 'c1', name: 'A', items: ['a', 'b', 'c'], updatedAt: now }];
    expect(moveInCollection(list, 'c1', 'b', -1, now)[0].items).toEqual(['b', 'a', 'c']);
    expect(moveInCollection(list, 'c1', 'a', -1, now)[0].items).toEqual(['a', 'b', 'c']);
    expect(moveInCollection(list, 'c1', 'c', 1, now)[0].items).toEqual(['a', 'b', 'c']);
    expect(removeFromCollection(list, 'c1', 'b', now)[0].items).toEqual(['a', 'c']);
  });

  it('sanerar lagrade samlingar och behåller giltiga', () => {
    const clean = sanitizeCollections([
      { id: 'c1', name: ' Avslut ', items: ['av-01', 'av-01', '../x', 'egen-1'], updatedAt: now },
      { id: 'c1', name: 'Dubblett', items: [], updatedAt: now },
      { id: 'c2', name: '', items: [] },
      'skräp',
    ]);
    expect(clean).toHaveLength(1);
    expect(clean[0]).toEqual({ id: 'c1', name: 'Avslut', items: ['av-01', 'egen-1'], updatedAt: now });
  });

  it('samlingar följer med personlig data och gamla rader får en tom lista', () => {
    expect(sanitizePersonalData({ recent: [] }).collections).toEqual([]);
    const data = sanitizePersonalData({ collections: [{ id: 'c1', name: 'Övning', items: ['op-01'], updatedAt: now }] });
    expect(data.collections[0].items).toEqual(['op-01']);
  });
});

/* 02. The Naturalizer */
describe('Power Phrases 5.0 — 02 the naturalizer', () => {
  it('har stilarna från specen 6.0 och behåller 5.0:s Oliver/Stille', () => {
    expect(REMIX_STYLES.map((s) => s.label)).toEqual([
      'Mer naturlig',
      'Mer avslappnad',
      'Mer humoristisk',
      'Mer professionell',
      'Mer empatisk',
      'Mer självsäker',
      'Kortare och tydligare',
      'Mer personlig',
      'Mer Oliver/Stille',
    ]);
  });

  it('prompten kräver oförändrad sakinnebörd och förbjuder påhittade fakta', () => {
    const { system } = buildRemixMessages(PP_LIBRARY[0], 'naturlig');
    expect(system).toContain('Behåll exakt samma sakinnebörd');
    expect(system).toContain('Lägg inte till fakta, siffror, statistik, priser, löften eller ersättningar');
    expect(system).toContain('Lägg inte till påståenden om ViPos tjänster');
  });
});

/* 06. Quality Check (regler) */
describe('Power Phrases 5.0 — 06 quality check', () => {
  it('ViPo-villkor är inte verifierade i systemet, så produktpåståenden markeras som obekräftade', () => {
    expect(VIPO_TERMS_VERIFIED).toBe(false);
    const flags = ruleCheck('Det här ID-skyddet ger dig full garanti.');
    const product = flags.find((f) => f.id === 'produkt');
    expect(product?.label).toContain('Obekräftat produktpåstående');
  });

  it('flaggar siffror, pressande och överdrivet säkra formuleringar', () => {
    expect(ruleCheck('Vi har 9 av 10 nöjda kunder med det här.').map((f) => f.id)).toContain('siffror');
    expect(ruleCheck('Du måste bestämma dig nu, sista chansen.').map((f) => f.id)).toContain('press');
    expect(ruleCheck('Det är inga risker alls med det här.').map((f) => f.id)).toContain('overdrift');
  });

  it('flaggar kort, lång och upprepande text', () => {
    expect(ruleCheck('Hej då.').map((f) => f.id)).toContain('kort');
    expect(ruleCheck('x'.repeat(230)).map((f) => f.id)).toContain('lang');
    expect(ruleCheck('Skyddet skyddet skyddet hjälper, skyddet ger trygghet skyddet.').map((f) => f.id)).toContain('upprepning');
  });

  it('flaggar en formulering som liknar en befintlig i samma kategori', () => {
    const original = PP_LIBRARY.find((p) => p.category === 'avslut' && p.text.length > 40)!;
    const copy: Phrase = { ...original, id: 'egen-test' };
    expect(ruleCheck(original.text, { phrase: copy, others: PP_LIBRARY }).map((f) => f.id)).toContain('liknande');
  });

  it('en ren formulering ger inga varningar', () => {
    const flags = ruleCheck('Vad är det som gör dig mest tveksam just nu?');
    expect(flags.filter((f) => f.severity === 'varning')).toEqual([]);
  });

  it('tolkar AI-svaret och kräver en säker förbättring', () => {
    const ok = parseQualityResult(
      JSON.stringify({
        tydlighet: { betyg: 4, kommentar: 'Tydlig.' },
        naturligt: { betyg: 3, kommentar: 'Lite stel.' },
        relevans: { betyg: 5, kommentar: 'Passar.' },
        upprepningar: 'Inga.',
        pressande: 'Ingen.',
        produktpastaenden: [{ text: 'Ger full garanti', status: 'stämmer' }],
        forbattrad: 'Vad är det som gör dig tveksam just nu?',
        varfor: 'Öppnar för svar i stället för att påstå något.',
      }),
    );
    expect(ok).not.toBeNull();
    expect(ok!.claims[0].status).toBe('obekräftat');
    expect(parseQualityResult(JSON.stringify({ forbattrad: 'Det kostar 99 kr.' }))).toBeNull();
    expect(parseQualityResult(JSON.stringify({ forbattrad: 'Vi ger dig full garanti.' }))).toBeNull();
    expect(parseQualityResult(JSON.stringify({ tydlighet: { betyg: 3 } }))).toBeNull();
    expect(parseQualityResult('inte json')).toBeNull();
  });
});
