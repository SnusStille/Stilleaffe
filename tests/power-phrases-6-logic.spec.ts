import { describe, expect, it } from 'vitest';
import { PP_LIBRARY } from '@/lib/power-phrases';
import {
  DNA_READY_AT,
  DNA_SIGNATURE_MAX,
  EMPTY_DNA,
  EMPTY_SIGNALS,
  defaultRemixStyle,
  dnaHint,
  dnaScore,
  dnaSummary,
  parseDnaSuggestions,
  patchDna,
  sanitizeDna,
  sanitizeSignals,
  signalCategory,
  signalFav,
  signalFeedback,
  signalStyle,
  signalTone,
  signalTotal,
  suggestionSummaryForAi,
  suggestionValueValid,
  toggleDnaId,
  type DnaSignals,
  type SalesDna,
} from '@/lib/sales-dna';
import { sanitizePersonalData, EMPTY_PERSONAL_DATA } from '@/lib/power-phrases-data';
import { LIVE_MODES, liveCallFor, type LiveModeId } from '@/lib/live-call';
import { compassItems, compassKey, currentCompassItem, nextCompassItem, parseMarked } from '@/lib/section-compass';
import { SERVICES, type SalesScript } from '@/lib/strategies';

const NOW = '2026-11-29T10:00:00.000Z';

/* ---------- Sales DNA: profil och sanering ---------- */

describe('Sales DNA — profil', () => {
  it('gamla rader utan dna och signals får tomma värden utan att något försvinner', () => {
    const old = sanitizePersonalData({ own: [], recent: ['op-01'], copies: { 'op-01': 3 }, worked: ['in-01'] });
    expect(old.dna).toEqual(EMPTY_DNA);
    expect(old.signals.edits).toBe(0);
    expect(old.recent).toEqual(['op-01']);
    expect(old.copies).toEqual({ 'op-01': 3 });
    expect(old.worked).toEqual(['in-01']);
    expect(EMPTY_PERSONAL_DATA.dna).toEqual(EMPTY_DNA);
  });

  it('saneras: ogiltiga enum-värden släpps och listor kapas', () => {
    const dna = sanitizeDna({
      communication: 'hackad',
      humor: 'tydlig',
      tone: 'okänd',
      objectionApproach: ['humor', 'bekrafta-fraga', 'ge-utrymme', 'skriftligt', 'aterkom', 'ogiltig'],
      closingApproach: 'nasta-steg',
      openings: ['op-01', 'op-01', '../x', 42],
      notes: 'x'.repeat(2000),
      updatedAt: 'inte-ett-datum',
    });
    expect(dna.communication).toBeNull();
    expect(dna.humor).toBe('tydlig');
    expect(dna.tone).toBeNull();
    expect(dna.objectionApproach).toHaveLength(3);
    expect(dna.closingApproach).toBe('nasta-steg');
    expect(dna.openings).toEqual(['op-01']);
    expect(dna.notes.length).toBe(600);
    expect(dna.updatedAt).toBeNull();
  });

  it('signaturlistan kapas vid sin maxgräns', () => {
    const many = Array.from({ length: 80 }, (_, i) => `egen-${i}`);
    expect(sanitizeDna({ signature: many }).signature).toHaveLength(DNA_SIGNATURE_MAX);
  });

  it('toggleDnaId lägger till, tar bort och respekterar maxgränsen', () => {
    expect(toggleDnaId([], 'a', 2)).toEqual(['a']);
    expect(toggleDnaId(['a'], 'a', 2)).toEqual([]);
    expect(toggleDnaId(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });

  it('patchDna ändrar bara det som skickas och sätter updatedAt', () => {
    const base: SalesDna = { ...EMPTY_DNA, communication: 'lugn', notes: 'hej' };
    const next = patchDna(base, { humor: 'latt' }, NOW);
    expect(next.communication).toBe('lugn');
    expect(next.notes).toBe('hej');
    expect(next.humor).toBe('latt');
    expect(next.updatedAt).toBe(NOW);
  });
});

/* ---------- Phrase DNA: signaler och sammanfattning ---------- */

describe('Phrase DNA — signaler', () => {
  it('räknar ton, kategori, stil och feedback utan att spara texter', () => {
    let s: DnaSignals = EMPTY_SIGNALS;
    s = signalTone(s, 'empatisk');
    s = signalCategory(s, 'avslut');
    s = signalStyle(s, 'naturlig');
    s = signalFeedback(s, 'naturlig', true);
    s = signalFeedback(s, 'naturlig', false);
    s = signalFav(s, 'oppningar');
    expect(s.tones).toEqual({ empatisk: 1 });
    expect(s.categories).toEqual({ avslut: 1, oppningar: 1 });
    expect(s.styles).toEqual({ naturlig: 1 });
    expect(s.feedbackUp).toEqual({ naturlig: 1 });
    expect(s.feedbackDown).toEqual({ naturlig: 1 });
    expect(s.favs).toBe(1);
    expect(signalTotal(s)).toBe(7);
  });

  it('sanerar okända nycklar och negativa tal', () => {
    const s = sanitizeSignals({ tones: { empatisk: 3, hack: 9 }, categories: { avslut: -4 }, edits: -2, favs: 'x' });
    expect(s.tones).toEqual({ empatisk: 3 });
    expect(s.categories).toEqual({});
    expect(s.edits).toBe(0);
    expect(s.favs).toBe(0);
  });
});

describe('Phrase DNA — sammanfattning och tröskel', () => {
  const base = {
    dna: EMPTY_DNA,
    own: [] as { category: 'avslut' }[],
    copies: {} as Record<string, number>,
    categoryOf: () => 'avslut' as const,
    favCount: 0,
  };

  it('visar inga slutsatser under tröskeln', () => {
    let s: DnaSignals = EMPTY_SIGNALS;
    for (let i = 0; i < DNA_READY_AT - 2; i += 1) s = signalTone(s, 'direkt');
    const sum = dnaSummary({ ...base, signals: s });
    expect(sum.ready).toBe(false);
    expect(sum.topTone).toBeNull();
    expect(sum.topCategories).toEqual([]);
    expect(sum.progress).toBeLessThan(1);
  });

  it('visar vanligaste ton först när underlaget räcker', () => {
    let s: DnaSignals = EMPTY_SIGNALS;
    for (let i = 0; i < 10; i += 1) s = signalTone(s, 'empatisk');
    for (let i = 0; i < 2; i += 1) s = signalTone(s, 'direkt');
    const sum = dnaSummary({ ...base, signals: s });
    expect(sum.ready).toBe(true);
    expect(sum.topTone).toBe('empatisk');
  });

  it('en ton räcker inte för slutsatsen om den valts för få gånger', () => {
    let s: DnaSignals = EMPTY_SIGNALS;
    for (let i = 0; i < DNA_READY_AT; i += 1) s = signalCategory(s, 'avslut');
    // Tonvalen är under minimum, så topTone sätts inte.
    s = signalTone(s, 'empatisk');
    expect(dnaSummary({ ...base, signals: s }).topTone).toBeNull();
  });

  it('kopieringar räknas med när de ger tröskeln', () => {
    const sum = dnaSummary({ ...base, signals: EMPTY_SIGNALS, copies: { 'op-01': DNA_READY_AT } });
    expect(sum.total).toBe(DNA_READY_AT);
    expect(sum.ready).toBe(true);
  });
});

describe('Phrase DNA — standardstil och poäng', () => {
  it('föreslår stil utifrån profilen, men alltid något av stilarna', () => {
    expect(defaultRemixStyle({ ...EMPTY_DNA, humor: 'tydlig' })).toBe('skamtsam');
    expect(defaultRemixStyle({ ...EMPTY_DNA, communication: 'saklig' })).toBe('professionell');
    expect(defaultRemixStyle({ ...EMPTY_DNA, communication: 'lugn' })).toBe('avslappnad');
    expect(defaultRemixStyle(EMPTY_DNA)).toBe('naturlig');
  });

  it('dnaHint skickar bara enum-värden, aldrig anteckningar', () => {
    const hint = dnaHint({ ...EMPTY_DNA, communication: 'lugn', humor: 'latt', notes: 'HEMLIG-ANTECKNING', openings: ['op-01'] });
    expect(hint).toEqual({ communication: 'lugn', humor: 'latt' });
    expect(JSON.stringify(hint)).not.toContain('HEMLIG');
  });

  it('dnaScore lyfter signatur högst och sänker skämt när humor är avvald', () => {
    const dna: SalesDna = { ...EMPTY_DNA, signature: ['x'], openings: ['y'], tone: 'empatisk' };
    expect(dnaScore('x', 'direkt', dna)).toBe(4);
    expect(dnaScore('y', 'direkt', dna)).toBe(3);
    expect(dnaScore('z', 'empatisk', dna)).toBe(2);
    expect(dnaScore('z', 'skamtsam', { ...EMPTY_DNA, humor: 'ingen' })).toBe(-3);
  });
});

/* ---------- AI-förslag: endast enum och siffror ---------- */

describe('AI-förslag till profilen', () => {
  it('accepterar bara kända fält och värden', () => {
    expect(suggestionValueValid('communication', 'lugn')).toBe(true);
    expect(suggestionValueValid('communication', 'hackad')).toBe(false);
    expect(suggestionValueValid('humor', 'tydlig')).toBe(true);
    expect(suggestionValueValid('tone', 'skamtsam')).toBe(true);
    expect(suggestionValueValid('tone', 'okänd')).toBe(false);
    expect(suggestionValueValid('closingApproach', 'fraga')).toBe(true);
  });

  it('tolkar svaret och släpper okända fält, ogiltiga värden och siffror i motiveringen', () => {
    const raw = JSON.stringify([
      { field: 'communication', value: 'lugn', reason: 'Du väljer ofta lugna formuleringar.' },
      { field: 'namn', value: 'x', reason: 'Okänt fält.' },
      { field: 'humor', value: 'hög', reason: 'Ogiltigt värde.' },
      { field: 'tone', value: 'direkt', reason: 'Gäller 3 gånger.' },
      { field: 'closingApproach', value: 'ge-tid', reason: 'Du väljer ofta att ge tid.' },
      { field: 'objectionApproach', value: 'humor', reason: 'Du använder lätt humor.' },
    ]);
    const out = parseDnaSuggestions(raw);
    expect(out.map((x) => x.field)).toEqual(['communication', 'closingApproach', 'objectionApproach']);
  });

  it('ogiltig JSON ger inga förslag', () => {
    expect(parseDnaSuggestions('inte json')).toEqual([]);
    expect(parseDnaSuggestions('{"field":"tone"}')).toEqual([]);
  });

  it('sammanfattningen till AI innehåller inga anteckningar, texter eller formulerings-id', () => {
    let s: DnaSignals = EMPTY_SIGNALS;
    for (let i = 0; i < DNA_READY_AT; i += 1) s = signalTone(s, 'empatisk');
    const dna: SalesDna = { ...EMPTY_DNA, notes: 'HEMLIG-ANTECKNING', openings: ['op-01'], signature: ['egen-hemlig'] };
    const sum = dnaSummary({ dna, signals: s, own: [], copies: {}, categoryOf: () => undefined, favCount: 2 });
    const payload = JSON.stringify(suggestionSummaryForAi(sum, dna));
    expect(payload).not.toContain('HEMLIG');
    expect(payload).not.toContain('op-01');
    expect(payload).not.toContain('egen-hemlig');
    expect(payload).toContain('"favCount":2');
  });
});

/* ---------- Live Call Intelligence ---------- */

describe('Live Call Intelligence — lägen', () => {
  const modes: LiveModeId[] = ['positiv', 'skeptisk', 'stressad', 'pris', 'skydd', 'forstar', 'avsluta', 'annat'];

  it('har de åtta lägena från specen', () => {
    expect(LIVE_MODES.map((m) => m.label)).toEqual([
      'Positiv kund',
      'Skeptisk kund',
      'Stressad kund',
      'Prisinvändning',
      'Har redan ID-skydd',
      'Förstår inte behovet',
      'Vill avsluta',
      'Annat',
    ]);
  });

  it('varje läge ger tre formuleringar, en följdfråga och en övergång', () => {
    for (const mode of modes.filter((m) => m !== 'annat')) {
      const r = liveCallFor({ mode, all: PP_LIBRARY, dna: EMPTY_DNA });
      expect(r.phrases, mode).toHaveLength(3);
      expect(new Set(r.phrases.map((p) => p.id)).size, mode).toBe(3);
      expect(r.followUp.length, mode).toBeGreaterThan(5);
      expect(r.transition, mode).not.toBeNull();
    }
  });

  it('"Annat" med en beskrivning hittar formuleringar, och utan träff säger det det', () => {
    const hit = liveCallFor({ mode: 'annat', all: PP_LIBRARY, dna: EMPTY_DNA, note: 'pris' });
    expect(hit.phrases.length).toBeGreaterThan(0);
    const miss = liveCallFor({ mode: 'annat', all: PP_LIBRARY, dna: EMPTY_DNA, note: 'zzqxvblorp' });
    expect(miss.phrases).toEqual([]);
    expect(miss.empty).toContain('Inga träffar');
  });

  it('profilens signaturfras kommer först bland kandidaterna, men bara om den är relevant för läget', () => {
    const base = liveCallFor({ mode: 'pris', all: PP_LIBRARY, dna: EMPTY_DNA });
    const pick = base.phrases[base.phrases.length - 1];
    const personal = liveCallFor({ mode: 'pris', all: PP_LIBRARY, dna: { ...EMPTY_DNA, signature: [pick.id] } });
    expect(personal.phrases[0].id).toBe(pick.id);
    // En signaturfras som inte hör till läget tas inte in.
    const off = liveCallFor({ mode: 'pris', all: PP_LIBRARY, dna: { ...EMPTY_DNA, signature: ['av-19'] } });
    expect(off.phrases.map((p) => p.id)).not.toContain('av-19');
  });

  it('nästa förslag byter följdfråga, och nästa avsnitt skickas med', () => {
    const a = liveCallFor({ mode: 'skeptisk', all: PP_LIBRARY, dna: EMPTY_DNA, step: 0, nextHeading: '04. Priset' });
    const b = liveCallFor({ mode: 'skeptisk', all: PP_LIBRARY, dna: EMPTY_DNA, step: 1, nextHeading: '04. Priset' });
    expect(a.followUp).not.toBe(b.followUp);
    expect(a.nextHeading).toBe('04. Priset');
  });

  it('formuleringarna kommer från biblioteket och ändrar det inte', () => {
    const ids = new Set(PP_LIBRARY.map((p) => p.id));
    const before = PP_LIBRARY.length;
    for (const mode of modes) {
      for (const p of liveCallFor({ mode, all: PP_LIBRARY, dna: EMPTY_DNA, note: 'pris' }).phrases) {
        expect(ids.has(p.id)).toBe(true);
      }
    }
    expect(PP_LIBRARY.length).toBe(before);
  });
});

/* ---------- Samtalskompass ---------- */

describe('Samtalskompass', () => {
  it('läser numrerade avsnitt från befintliga manus och hoppar över avsnitt utan rubrik', () => {
    const items = compassItems([{ heading: '01. Inledning' }, { heading: undefined }, { heading: 'Utan nummer' }, { heading: '03. Priset' }]);
    expect(items.map((x) => x.no)).toEqual(['01', '02', '03']);
    expect(items.map((x) => x.title)).toEqual(['Inledning', 'Utan nummer', 'Priset']);
    expect(items.map((x) => x.index)).toEqual([0, 2, 3]);
  });

  it('fungerar för flera riktiga manus utan att något är hårdkodat', () => {
    const scripts: SalesScript[] = SERVICES.flatMap((svc) => svc.scripts);
    expect(scripts.length).toBeGreaterThan(2);
    const withNumbers = scripts.filter((sc) => compassItems(sc.sections).length > 0);
    expect(withNumbers.length).toBeGreaterThan(0);
    for (const sc of scripts) {
      const items = compassItems(sc.sections);
      for (const it of items) {
        expect(it.heading.length).toBeGreaterThan(0);
        expect(it.no).toMatch(/^\d{2}$/);
      }
    }
  });

  it('aktuell del är markeringen om den finns, annars den senast aktiva sektionen', () => {
    const items = compassItems([{ heading: '01. A' }, { heading: '02. B' }, { heading: '03. C' }]);
    expect(currentCompassItem(items, 2, 0)?.title).toBe('C');
    expect(currentCompassItem(items, null, 1)?.title).toBe('B');
    expect(currentCompassItem([], null, 0)).toBeNull();
  });

  it('nästa avsnitt efter markeringen, och null vid sista', () => {
    const items = compassItems([{ heading: '01. A' }, { heading: '02. B' }]);
    expect(nextCompassItem(items, 0, 0)?.title).toBe('B');
    expect(nextCompassItem(items, 1, 0)).toBeNull();
    expect(nextCompassItem(items, null, 0)?.title).toBe('B');
  });

  it('markeringen är per användare och per manus', () => {
    expect(compassKey('stille', 'manus-a')).not.toBe(compassKey('kvist', 'manus-a'));
    expect(compassKey('stille', 'manus-a')).not.toBe(compassKey('stille', 'manus-b'));
  });

  it('parseMarked godkänner bara heltal', () => {
    expect(parseMarked('3')).toBe(3);
    expect(parseMarked('-1')).toBeNull();
    expect(parseMarked('abc')).toBeNull();
    expect(parseMarked(null)).toBeNull();
  });
});
