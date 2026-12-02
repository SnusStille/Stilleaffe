// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { ScriptView } from '@/components/script-view';
import {
  MANUS_SCRIPT,
  SERVICES,
  STILLE_INTRO_VARIANTS,
  STILLE_SCRIPT,
  STILLE_SENASTE_SCRIPT,
  clearScriptOverride,
  introOverrideId,
  loadIntroVariantId,
  loadScriptOverride,
  resolveScript,
  saveScriptOverride,
  scriptToPlainText,
  splitVariantDraft,
  type SalesScript,
  type ScriptBlock,
} from '@/lib/strategies';
import type { AuthUser } from '@/lib/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/strategies',
  useSearchParams: () => new URLSearchParams(),
}));

const STILLE_ME: AuthUser = { username: 'stille', display_name: 'Stille', role: 'seller' };
const KVIST_ME: AuthUser = { username: 'kvist', display_name: 'Kvist', role: 'seller' };

function stubData(me: AuthUser) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({ me, team: [], myEntries: [], monthlyGoals: [], activity: [], now: '2026-12-01T13:00:00.000Z' }),
      ),
    ),
  );
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as any;
  }
  if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as any;
  }
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const blocksText = (blocks: ScriptBlock[]) =>
  blocks
    .map((b) => (b.kind === 'list' ? b.items.map((i) => i.map((x) => x.t).join('')).join('\n') : b.segments.map((x) => x.t).join('')))
    .join('\n\n');

const variant = (id: string) => STILLE_INTRO_VARIANTS.find((v) => v.id === id)!;

describe('Stille — datamodell och innehåll', () => {
  it('ett gemensamt manus med tre inledningar, Standard förvald', () => {
    expect(STILLE_SCRIPT.title).toBe('Stille');
    expect(STILLE_SCRIPT.personal).toBe(true);
    expect(STILLE_INTRO_VARIANTS.map((v) => v.label)).toEqual(['Standard', 'Pappa', 'Damp']);
    expect(STILLE_SCRIPT.sections[0].heading).toBe('01. Inledning');
    expect(STILLE_SCRIPT.sections[0].blocks).toEqual(variant('standard').blocks);
  });

  it('avsnitt 02–07 är identiska med Stille – Lugn (ingen brödtext ändrad)', () => {
    expect(STILLE_SCRIPT.sections.slice(1)).toEqual(MANUS_SCRIPT.sections.slice(1));
    expect(STILLE_SCRIPT.sections.slice(1).map((s) => s.heading)).toEqual([
      '02. Skapa förståelse',
      '03. ViPos lösning',
      '04. Priset',
      '05. Vad ingår?',
      '06. Avslut och sammanfattning',
      '07. Adressbekräftelse',
    ]);
  });

  it('inledningarna är återgivna ordagrant från de fastställda texterna', () => {
    const std = blocksText(variant('standard').blocks);
    expect(std).toContain('Amen!');
    expect(std).toContain('Tjena (kundens namn), det var Oliver Stille här från ViPo. Hallå ja!');
    expect(std).toContain(
      'Jag slår dig en signal då jag sitter som konsult här nere i Helsingborg gällande det här med ID-kapningar, som jag kan tänka mig att du läst eller fått för tok mycket samtal om sedan tidigare?',
    );
    expect(std).toContain(
      'Precis! Jag förstår att det kan bli tjatigt. Det enda jag inte vill att man ska bortse från är att det faktiskt blivit Sveriges vanligaste brott idag. Så jag ringer främst ut för att se om det är så att du valt att skydda dig?',
    );
    expect(std).not.toContain('innan du hugger mig');

    const pappa = blocksText(variant('pappa').blocks);
    expect(pappa).toContain('Tjena (kundens namn), det var Oliver Stille här från ViPo. Igen, hallå ja!');
    expect(pappa).toContain('Minns du mig (kundens namn)?');
    expect(pappa).toContain('jag blev nämligen pappa för första gången.');
    expect(pappa).toContain('Ajamensam, han kom faktiskt ut på 5 kg så de va ingen liten kille direkt hehe!');
    expect(pappa).toContain(
      'Dessvärre har detta blivit till Sveriges vanligaste brott så jag ringer främst ut för att stämma av om du har valt att skydda dig sedan sist?',
    );

    const damp = blocksText(variant('damp').blocks);
    expect(damp).toContain('Amen!');
    expect(damp).toContain('Tjena (kundens namn), det var Oliver Stille här från ViPo. Hallå ja!');
    expect(damp).toContain(
      'Jag slår dig en signal då jag sitter som konsult här nere i Helsingborg gällande det här med ID-kapningar, och innan du hugger mig (kundens namn) så kan jag tänka mig att du fått en gäng såna här samtal tidigare, de kan bli lite tjatigt när får sitt 4de samtal på en månad hehe.',
    );
    expect(damp).toContain(
      'Precis! Dessvärre har de blivit till Sveriges vanligaste brott, därav ringer jag ut för stämma av om de är så att du har valt att skydda dig eller bara är allmänt vaksam och försiktig på nätet?',
    );
  });

  it('tre inledningar är olika texter, inga platshållare kvar', () => {
    const texts = STILLE_INTRO_VARIANTS.map((v) => blocksText(v.blocks));
    expect(texts.every((t) => t.length > 0)).toBe(true);
    expect(new Set(texts).size).toBe(3);
    expect(texts.join('\n')).not.toContain('Ingen fastställd');
  });

  it('manuset visar tre manus i manusväljaren: Grunden, Stille och Stille – Senaste', () => {
    const kons = SERVICES.find((s) => s.id === 'konsumentkollen')!;
    expect(kons.scripts.map((s) => s.title)).toEqual(['Grunden', 'Stille', 'Stille – Senaste']);
    expect(kons.scripts.map((s) => s.id)).toEqual(['manus-grunden', 'manus-stille', 'manus-stille-senaste']);
  });

  it('Stille – Senaste: sju numrerade tomma avsnitt, fristående och under utveckling', () => {
    expect(STILLE_SENASTE_SCRIPT.id).toBe('manus-stille-senaste');
    expect(STILLE_SENASTE_SCRIPT.draft).toBe(true);
    expect(STILLE_SENASTE_SCRIPT.personal).toBe(true);
    expect(STILLE_SENASTE_SCRIPT.sections.map((s) => s.heading)).toEqual([
      '01. Inledning',
      '02. Skapa förståelse',
      '03. Företagspresentation',
      '04. Problem och behov',
      '05. Lösning',
      '06. Invändningar',
      '07. Avslut',
    ]);
    expect(STILLE_SENASTE_SCRIPT.sections.every((s) => s.blocks.length === 0)).toBe(true);
  });
});

describe('Stille — sammansättning av visat manus', () => {
  it('standard när ingen variant valts', () => {
    const r = resolveScript(STILLE_SCRIPT, null);
    expect(r.sections[0].blocks).toEqual(variant('standard').blocks);
    expect(r.sections.length).toBe(STILLE_SCRIPT.sections.length);
  });

  it('vald variant byter bara avsnitt 01; brödtexten är densamma', () => {
    const pappa = resolveScript(STILLE_SCRIPT, null, { variantId: 'pappa', introOverride: null });
    expect(pappa.sections[0].blocks).toEqual(variant('pappa').blocks);
    expect(pappa.sections.slice(1)).toEqual(STILLE_SCRIPT.sections.slice(1));
    expect(pappa.sections[0].heading).toBe('01. Inledning');
  });

  it('Damp-variant byter bara avsnitt 01 mot Damp-texten', () => {
    const damp = resolveScript(STILLE_SCRIPT, null, { variantId: 'damp', introOverride: null });
    expect(damp.sections[0].blocks).toEqual(variant('damp').blocks);
    expect(blocksText(damp.sections[0].blocks)).toContain('innan du hugger mig');
    expect(damp.sections.slice(1)).toEqual(STILLE_SCRIPT.sections.slice(1));
  });

  it('egen inledning för en variant ersätter bara den varianten', () => {
    const r = resolveScript(STILLE_SCRIPT, null, { variantId: 'pappa', introOverride: 'Egen Pappa-öppning.' });
    expect(blocksText(r.sections[0].blocks)).toBe('Egen Pappa-öppning.');
    const std = resolveScript(STILLE_SCRIPT, null, { variantId: 'standard', introOverride: null });
    expect(blocksText(std.sections[0].blocks)).toContain('Oliver Stille här från ViPo. Hallå ja!');
  });

  it('okänt variant-id faller tillbaka på standard', () => {
    const r = resolveScript(STILLE_SCRIPT, null, { variantId: 'finns-inte', introOverride: null });
    expect(r.sections[0].blocks).toEqual(variant('standard').blocks);
  });

  it('manus utan varianter fungerar som tidigare', () => {
    expect(resolveScript(MANUS_SCRIPT, null)).toBe(MANUS_SCRIPT);
  });
});

describe('Stille — utkast och validering', () => {
  const original = { heading: '01. Inledning', intro: variant('standard').blocks, body: STILLE_SCRIPT.sections.slice(1) };
  const draftOf = (intro: string) =>
    `## 01. Inledning\n\n${intro}\n\n${STILLE_SCRIPT.sections
      .slice(1)
      .map((s) => `## ${s.heading}\n\n${blocksText(s.blocks)}`)
      .join('\n\n')}`;

  it('delar utkastet i inledning och brödtext', () => {
    const r = splitVariantDraft(draftOf('Ny öppning.'), original);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(blocksText(r.intro)).toBe('Ny öppning.');
      expect(r.body.map((s) => s.heading)).toEqual(STILLE_SCRIPT.sections.slice(1).map((s) => s.heading));
    }
  });

  it('avvisar utkast där rubriken 01 saknas — inget skrivs över av misstag', () => {
    const r = splitVariantDraft('Bara text utan rubrik.\n\n## 02. Skapa förståelse\n\nX', original);
    expect(r.ok).toBe(false);
  });

  it('avvisar en tom inledning när originalet har text', () => {
    const r = splitVariantDraft('## 01. Inledning\n\n', original);
    expect(r.ok).toBe(false);
  });

  it('avvisar tomma avsnitt efter inledningen när originalet har text', () => {
    const r = splitVariantDraft('## 01. Inledning\n\nHej.', original);
    expect(r.ok).toBe(false);
  });

  it('tillåter tom inledning när variantens original är tom', () => {
    const r = splitVariantDraft('## 01. Inledning\n\nDamp-öppning.\n\n## 02. Skapa förståelse\n\nX', {
      heading: '01. Inledning',
      intro: [],
      body: [{ heading: '02. Skapa förståelse', blocks: [] }],
    });
    expect(r.ok).toBe(true);
  });
});

describe('Stille — lagring per användare', () => {
  it('personliga manus lagras per användare och syns inte för andra', () => {
    saveScriptOverride('manus-stille', '## 02. Skapa förståelse\n\nMin ändring.', 'stille');
    expect(loadScriptOverride('manus-stille', 'stille')).toContain('Min ändring.');
    expect(loadScriptOverride('manus-stille', 'kvist')).toBeNull();
    expect(loadScriptOverride('manus-stille')).toBeNull();
    clearScriptOverride('manus-stille', 'stille');
    expect(loadScriptOverride('manus-stille', 'stille')).toBeNull();
  });

  it('vald inledning sparas per användare och manus', () => {
    window.localStorage.setItem('ll_intro_variant:stille:manus-stille', 'pappa');
    expect(loadIntroVariantId('stille', 'manus-stille')).toBe('pappa');
    expect(loadIntroVariantId('kvist', 'manus-stille')).toBeNull();
  });

  it('inledningsändringar får eget nyckel-id per variant', () => {
    expect(introOverrideId('manus-stille', 'pappa')).toBe('manus-stille:intro:pappa');
    expect(introOverrideId('manus-stille', 'standard')).not.toBe(introOverrideId('manus-stille', 'pappa'));
  });
});

describe('Stille — manusvyn', () => {
  async function renderScript(script: SalesScript, me: AuthUser = STILLE_ME) {
    stubData(me);
    return render(
      <AppProvider user={me}>
        <ScriptView base={script} kicker="MANUS · KONSUMENTKOLLEN" />
      </AppProvider>,
    );
  }

  const picker = (c: HTMLElement) => c.querySelector('.intro-segmented') as HTMLElement;
  const sec1 = (c: HTMLElement) => c.querySelector('section[data-sec-idx="0"]') as HTMLElement;

  it('visar väljaren med tre inledningar och Standard markerad', async () => {
    const view = await renderScript(STILLE_SCRIPT);
    const buttons = within(picker(view.container)).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Standard', 'Pappa', 'Damp']);
    expect(within(picker(view.container)).getByRole('button', { name: 'Standard' }).getAttribute('aria-pressed')).toBe('true');
    expect(sec1(view.container).textContent).toContain('Oliver Stille här från ViPo. Hallå ja!');
  });

  it('växlar inledning direkt, sparar valet och rör inte brödtexten', async () => {
    const view = await renderScript(STILLE_SCRIPT);
    const bodyBefore = view.container.querySelector('section[data-sec-idx="1"]')!.textContent;
    fireEvent.click(within(picker(view.container)).getByRole('button', { name: 'Pappa' }));
    expect(sec1(view.container).textContent).toContain('Igen, hallå ja!');
    expect(sec1(view.container).textContent).not.toContain('Precis!');
    expect(view.container.querySelector('section[data-sec-idx="1"]')!.textContent).toBe(bodyBefore);
    expect(window.localStorage.getItem('ll_intro_variant:stille:manus-stille')).toBe('pappa');
  });

  it('Damp visar sin inledning direkt, brödtexten och Standard orörda', async () => {
    const view = await renderScript(STILLE_SCRIPT);
    fireEvent.click(within(picker(view.container)).getByRole('button', { name: 'Damp' }));
    expect(sec1(view.container).textContent).toContain('innan du hugger mig');
    expect(sec1(view.container).textContent).not.toContain('Precis! Jag förstår');
    expect(sec1(view.container).textContent).not.toContain('Ingen fastställd');
    expect(view.container.querySelector('section[data-sec-idx="1"]')!.textContent).toContain('Skapa förståelse');
  });

  it('redigera inledningen för vald variant — övriga varianter och brödtext orörda', async () => {
    const view = await renderScript(STILLE_SCRIPT);
    fireEvent.click(within(picker(view.container)).getByRole('button', { name: 'Pappa' }));
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    expect(textarea.value.startsWith('## 01. Inledning')).toBe(true);
    expect(textarea.value).toContain('Igen, hallå ja!');
    fireEvent.change(textarea, { target: { value: textarea.value.replace('Igen, hallå ja!', 'Igen, hej!') } });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));

    expect(sec1(view.container).textContent).toContain('Igen, hej!');
    expect(window.localStorage.getItem(`ll_strategy_scripts_v2:stille:${introOverrideId('manus-stille', 'pappa')}`)).toContain('Igen, hej!');
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:stille:manus-stille')).toBeNull();

    // Standard visar fortfarande sin originaltext
    fireEvent.click(within(picker(view.container)).getByRole('button', { name: 'Standard' }));
    expect(sec1(view.container).textContent).toContain('Oliver Stille här från ViPo. Hallå ja!');
    expect(sec1(view.container).textContent).not.toContain('Igen, hej!');
  });

  it('en borttagen rubrik 01 sparas inte', async () => {
    const view = await renderScript(STILLE_SCRIPT);
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: textarea.value.replace('## 01. Inledning', 'Inledning') } });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));
    // Redigeringen är kvar, inget lagrat
    expect(view.container.querySelector('.manus-textarea')).not.toBeNull();
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:stille:manus-stille')).toBeNull();
  });

  it('Kvist ser inte Stilles personliga ändringar', async () => {
    window.localStorage.setItem('ll_strategy_scripts_v2:stille:manus-stille', '## 01. Inledning\n\nStilles.\n\n## 02. Skapa förståelse\n\nX');
    const view = await renderScript(STILLE_SCRIPT, KVIST_ME);
    expect(view.container.textContent).not.toContain('Stilles.');
    expect(sec1(view.container).textContent).toContain('Oliver Stille här från ViPo. Hallå ja!');
  });

  it('Stille – Senaste visar strukturen med tydlig status och redigerbar', async () => {
    const view = await renderScript(STILLE_SENASTE_SCRIPT);
    for (const h of ['Inledning', 'Skapa förståelse', 'Företagspresentation', 'Problem och behov', 'Lösning', 'Invändningar', 'Avslut']) {
      expect(view.container.textContent).toContain(h);
    }
    expect(view.container.textContent).toContain('Under utveckling');
    expect(view.container.querySelectorAll('.script-section-pending').length).toBe(7);
    expect(view.container.textContent).not.toContain('Inget innehåll ännu');
    expect(view.getByRole('button', { name: /Redigera/ })).toBeDefined();
  });

  it('Stille – Senaste sparas separat från Stille', async () => {
    const view = await renderScript(STILLE_SENASTE_SCRIPT);
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '## 01. Inledning\n\nMitt utkast.\n\n## 02. Skapa förståelse' } });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:stille:manus-stille-senaste')).toContain('Mitt utkast.');
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:stille:manus-stille')).toBeNull();
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:manus-stille-senaste')).toBeNull();
  });

  it('Återställ rensar både brödtext och alla inledningsändringar', async () => {
    window.localStorage.setItem('ll_strategy_scripts_v2:stille:manus-stille', '## 02. Skapa förståelse\n\nX');
    window.localStorage.setItem(`ll_strategy_scripts_v2:stille:${introOverrideId('manus-stille', 'pappa')}`, 'Pappa-ändrad.');
    const view = await renderScript(STILLE_SCRIPT);
    expect(view.container.textContent).toContain('Anpassat');
    fireEvent.click(view.getByRole('button', { name: /Återställ/ }));
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:stille:manus-stille')).toBeNull();
    expect(window.localStorage.getItem(`ll_strategy_scripts_v2:stille:${introOverrideId('manus-stille', 'pappa')}`)).toBeNull();
  });

  it('kopiering av manuset använder vald inledning', async () => {
    const r = resolveScript(STILLE_SCRIPT, null, { variantId: 'pappa', introOverride: null });
    const text = scriptToPlainText(r);
    expect(text).toContain('Igen, hallå ja!');
    expect(text).not.toContain('Precis! Dessvärre');
    expect(text).toContain('07. Adressbekräftelse');
  });
});
