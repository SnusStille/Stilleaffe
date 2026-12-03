/* Label Lab 7.0 — snabbsökning: index, sökning, filter, källor och åtgärdsregler. */
import { describe, expect, it } from 'vitest';
import {
  buildInstantIndex,
  highlightParts,
  instantFavId,
  openTarget,
  rewriteProblem,
  searchInstant,
  shortText,
  type InstantItem,
} from '@/lib/instant-search';
import { LOOP_SCRIPT, saveScriptOverride, clearScriptOverride, SCRIPTS_CHANGED_EVENT, loadScriptOverride } from '@/lib/strategies';

const build = (overrideFor: (s: { id: string }) => string | null = () => null) =>
  buildInstantIndex({ own: [], overrideFor: overrideFor as never });

describe('7.0 index', () => {
  it('innehåller Loop 1, 2 och 3 som egna källor', () => {
    const items = build();
    const sources = new Set(items.filter((i) => i.kind === 'loop').map((i) => i.source.split(' · ')[0]));
    expect(sources).toEqual(new Set(['Loop 1', 'Loop 2', 'Loop 3']));
  });

  it('Loop 1 är oförändrad: samma text som befintligt manus', () => {
    const loop1 = build().filter((i) => i.source.startsWith('Loop 1'));
    const joined = loop1.map((i) => i.text).join('\n');
    expect(joined).toContain('Jag hör vad du säger');
    expect(joined).toContain('(kundens adress) låter bekant?');
  });

  it('Loop 3 har de fyra avsnitten och är sökbar', () => {
    const loop3 = build().filter((i) => i.source.startsWith('Loop 3'));
    const heads = new Set(loop3.map((i) => i.source.split(' · ')[1]));
    expect(heads).toEqual(new Set(['Inledning', 'Förståelse', 'Bemötande', 'Avslut']));
  });

  it('Loop 2 ger nya texter under Inledning, Förståelse, Bemötande och Avslut', () => {
    const loop2 = build().filter((i) => i.source.startsWith('Loop 2'));
    const heads = new Set(loop2.map((i) => i.source.split(' · ')[1]));
    expect(heads).toEqual(new Set(['Inledning', 'Förståelse', 'Bemötande', 'Avslut']));
  });

  it('en sparad ändring i ett manus syns i sökningen direkt när indexet byggs om', () => {
    const before = searchInstant('ordetestning', build());
    expect(before).toHaveLength(0);
    const after = searchInstant(
      'ordetestning',
      build((s) => (s.id === LOOP_SCRIPT.id ? '## Inledning\n\nHär står ordetestning nu.' : null)),
    );
    expect(after.length).toBeGreaterThan(0);
  });

  it('save/clear skickar händelsen som låter sökindexet uppdateras', () => {
    const seen: string[] = [];
    const g = globalThis as unknown as { window?: EventTarget };
    if (!g.window) (g as { window: EventTarget }).window = new EventTarget();
    const handler = () => seen.push('changed');
    g.window!.addEventListener(SCRIPTS_CHANGED_EVENT, handler);
    const storage = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    };
    saveScriptOverride('test-manus', '## Avslut\n\nHej', undefined);
    expect(loadScriptOverride('test-manus')).toBe('## Avslut\n\nHej');
    clearScriptOverride('test-manus', undefined);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    g.window!.removeEventListener(SCRIPTS_CHANGED_EVENT, handler);
  });
});

describe('7.0 sökning', () => {
  const items = build();

  it('hittar ett ord i loopens manus', () => {
    const hits = searchInstant('kapning', items);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.kind === 'loop')).toBe(true);
  });

  it('flera ord kräver att de flesta hittas', () => {
    const hits = searchInstant('kapning dagligen', items);
    expect(hits[0].text).toContain('dagligen');
  });

  it('är okänslig för å/ä/ö', () => {
    const hits = searchInstant('sakerhetsbranschen', items);
    expect(hits.some((h) => /SäkerhetsBranschen/.test(h.text))).toBe(true);
  });

  it('filter Loopar visar bara loop 1–3', () => {
    const hits = searchInstant('kapning', items, { filter: 'loopar' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.group === 'loopar')).toBe(true);
  });

  it('filter Avslut visar bara avslutsformuleringar', () => {
    const hits = searchInstant('ring', items, { filter: 'avslut' });
    expect(hits.every((h) => h.group === 'avslut')).toBe(true);
  });

  it('"Loop 2" ger Loop 2 först, och "loop 3" ger Loop 3 först', () => {
    expect(searchInstant('Loop 2', items)[0].source.startsWith('Loop 2')).toBe(true);
    expect(searchInstant('loop 3', items)[0].source.startsWith('Loop 3')).toBe(true);
    expect(searchInstant('loop 1', items)[0].source.startsWith('Loop 1')).toBe(true);
  });

  it('tomt eller obegripligt ord ger inga träffar', () => {
    expect(searchInstant('   ', items)).toEqual([]);
    expect(searchInstant('zzqxvwk', items)).toEqual([]);
  });
});

describe('7.0 åtgärder och presentation', () => {
  const loopItem = build().find((i) => i.source.startsWith('Loop 2')) as InstantItem;

  it('favorit-id skiljer formuleringar från övriga källor', () => {
    expect(instantFavId(loopItem)).toMatch(/^instant:/);
  });

  it('öppna-länk till loopen anger manus och sektion', () => {
    const url = openTarget(loopItem);
    expect(url.startsWith('/strategies?')).toBe(true);
    expect(url).toContain('view=loop');
    expect(url).toContain('script=loop-2-nej-i-avslut-lugnt');
    expect(url).toContain('section=');
  });

  it('kort version är första meningen, ingen text läggs till', () => {
    expect(shortText('Hej där. Hur mår du?')).toBe('Hej där.');
    expect(shortText('Utan punkt')).toBe('Utan punkt');
  });

  it('markering täcker bara sökordet och bevarar hela texten', () => {
    const text = 'Kapning sker varje dag';
    const parts = highlightParts(text, 'kapning');
    expect(parts.map((p) => p.t).join('')).toBe(text);
    expect(parts.find((p) => p.hit)?.t).toBe('Kapning');
  });

  it('AI-omskrivning avvisar för korta och för långa texter', () => {
    expect(rewriteProblem('ja')).toMatch(/för kort/);
    expect(rewriteProblem('x'.repeat(401))).toMatch(/för lång/);
    expect(rewriteProblem('Det här är lagom långt.')).toBeNull();
  });
});

describe('7.0 säkerhet', () => {
  it('påhittade siffror, priser eller garantier läggs aldrig till av sökningen', () => {
    const items = build();
    for (const i of items) expect(i.text.length).toBeGreaterThan(0);
    // Loop 2 och 3 innehåller inga statistiska påståenden.
    const newText = items.filter((i) => /Loop [23]/.test(i.source)).map((i) => i.text).join(' ');
    expect(newText).not.toMatch(/\d/);
    expect(newText).not.toMatch(/kr\b|procent|%|garanti/i);
  });
});
