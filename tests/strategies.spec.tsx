// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import {
  INVANDNINGAR_SCRIPT,
  KONK_SCRIPT,
  LOOP_SCRIPT,
  MANUS_SCRIPT,
  STORY_SCRIPT,
  STRATEGY_TABS,
  alternativesToMarkdown,
  groupToPlainText,
  markdownToAlternatives,
  markdownToSections,
  resolveScript,
  scriptToPlainText,
  sectionsToMarkdown,
} from '@/lib/strategies';
import { NAV_ITEMS } from '@/lib/command';
import type { AuthUser } from '@/lib/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/strategies',
  useSearchParams: () => new URLSearchParams(),
}));

const SELLER_ME: AuthUser = { username: 'stille', display_name: 'Stille', role: 'seller' };

function stubData() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          me: SELLER_ME,
          team: [],
          myEntries: [],
          monthlyGoals: [],
          activity: [],
          now: '2026-12-01T13:00:00.000Z',
        }),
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
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/strategies');
});

describe('Säljstrategier — manusdata', () => {
  it('exakt fem flikar i rätt ordning', () => {
    expect(STRATEGY_TABS.map((t) => t.label)).toEqual(['Manus', 'Loop', 'Story telling', 'Konk', 'Invändningar']);
  });

  it('Säljstrategier finns i VERKTYG-sektionen i navigationen', () => {
    const item = NAV_ITEMS.find((n) => n.href === '/strategies');
    expect(item).toBeDefined();
    expect(item!.section).toBe('VERKTYG');
    expect(item!.label).toBe('Säljstrategier');
  });

  it('Loop: ny övergångsmening först, allt tidigare innehåll orört', () => {
    const plain = scriptToPlainText(LOOP_SCRIPT);
    const firstBlock = LOOP_SCRIPT.sections[0].blocks[0];
    expect(firstBlock.kind).toBe('p');
    expect(firstBlock.kind === 'p' && firstBlock.segments[0].t).toBe(
      'Jag hör vad du säger, och jag förstår det, men om jag får ställa en fråga, tycker du idén om att skydda sig låter vettig?',
    );
    expect(firstBlock.kind === 'p' && firstBlock.segments[0].b).toBe(true);
    // Allt ursprungligt innehåll finns kvar, ordagrant
    expect(plain).toContain('Jag fattar, så långt som mitt företag går..');
    expect(plain).toContain('ViPo Säkerhetstjänster grundades 2016 här nere i Helsingborg.');
    expect(plain).toContain('100 000 personnummer');
    expect(plain).toContain('ICA Maxi och MIO');
    expect(plain).toContain('25–30 anställda');
    expect(plain).toContain('det är mig du söker är det Oliver Stille');
    expect(plain).toContain('ALDRIG haft en enda kund som blivit återbetalningsskyldig');
    expect(plain).toContain('800 kapningar dagligen');
    expect(plain).toContain('0,8 % av fallen faktiskt blir utredda');
    expect(plain).toContain('6–7 år på 150.000kr');
    expect(plain).toContain('Du får mig som handläggare!');
    expect(plain).toContain('Så jag hoppas att (kundens adress) låter bekant?');
    expect(plain).not.toContain('**');
  });

  it('Manus — ID-skydd: sju sektioner, exakt text', () => {
    const plain = scriptToPlainText(MANUS_SCRIPT);
    expect(MANUS_SCRIPT.title).toBe('Stille – Lugn');
    for (const h of ['01. Inledning', '02. Skapa förståelse', '03. ViPos lösning', '04. Priset', '05. Vad ingår?', '06. Avslut och sammanfattning', '07. Adressbekräftelse']) {
      expect(plain).toContain(h);
    }
    expect(plain).toContain('Tjena (kundens namn), det var Oliver Stille här från ViPo. Hallå ja!');
    expect(plain).toContain('Sveriges vanligaste brott');
    expect(plain).toContain('Mrkoll eller Hitta.se');
    expect(plain).toContain('Tareq Taylor, tv-kocken, han blev dödsförklarad i sitt namn');
    expect(plain).toContain('det är ingen annan som ska kunna dra nytta av dina pengar');
    expect(plain).toContain('över 3 miljoner svenskar');
    expect(plain).toContain('kreditupplysning i ditt namn');
    expect(plain).toContain('axla betalningsansvaret utan någon självrisk.');
    expect(plain).toContain('149 kr i månaden.');
    expect(plain).toContain('två Bregottpaket på ICA Maxi');
    expect(plain).toContain('1. ID-SKYDDET');
    expect(plain).toContain('2. KREDITKOLL');
    expect(plain).toContain('3. BEDRÄGERIASSISTANS');
    expect(plain).toContain('snittet på en kapning ligger på 75k');
    expect(plain).toContain('14 dagars ångerrätt.');
    expect(plain).toContain('Men då ska vi se, då var det på (kundens adress) då?');
    expect(plain).not.toContain('**');
  });

  it('Story telling — Katalina: sex numrerade avsnitt + viktiga påminnelser', () => {
    const plain = scriptToPlainText(STORY_SCRIPT);
    expect(STORY_SCRIPT.title).toBe('Kundcase – Katalina');
    for (const h of [
      '01. Skapa igenkänning',
      '02. Händelsen – chocken',
      '03. När hjälpen inte räckte',
      '04. Konsekvenserna',
      '05. Fyra fördelar med tjänsten',
      '06. Avslutande övergång',
    ]) {
      expect(plain).toContain(h);
    }
    expect(plain).toContain('en kund som hette Katalina.');
    expect(plain).toContain('fakturorna vidare till inkasso');
    expect(plain).toContain('ett extra skydd och någon att vända sig till');
    expect(plain).toContain('Man ska inte behöva hamna i Katalinas situation');
    expect(plain).toContain('Det är faktiskt just därför jag brukar lyfta fram fyra positiva fördelar med en sådan här tjänst');
    const notes = STORY_SCRIPT.notes?.join(' ') ?? '';
    expect(notes).toContain('illustrativt exempel');
    expect(notes).toContain('inte som en verifierad kundberättelse');
    expect(plain).not.toContain('Kristina');
  });

  it('Konk — Mysafety-manus med sex sektioner, värdelista och checklista', () => {
    const plain = scriptToPlainText(KONK_SCRIPT);
    for (const h of ['01. Inledning', '02. Skapa behov', '03. Förklara skillnaden', '04. ViPos erbjudande', '05. Gör bytet enkelt', '06. Avslut']) {
      expect(plain).toContain(h);
    }
    expect(plain).toContain('Du är steget före mig!');
    expect(plain).toContain('800 kapningar dagligen');
    expect(plain).toContain('150 000 kr');
    expect(plain).toContain('Tror du att Mysafety kommer skicka ut ett SMS då?');
    expect(plain).toContain('Vi har OCKSÅ bevakning där');
    expect(plain).toContain('Creditsafe');
    expect(plain).toContain('299 kr i månaden');
    expect(plain).toContain('129 kronor i månaden');
    expect(plain).toContain('säga upp det hela åt dig');
    expect(plain).toContain('hela 3 månader gratis');
    expect(plain).toContain('Samma typ av tjänst');
    expect(plain).toContain('Är det inte en självklarhet att jag ska få hjälpa dig med detta?');
    const notes = KONK_SCRIPT.notes!.join(' ');
    expect(notes).toContain('Verifiera mot aktuellt erbjudande');
    expect(notes).toContain('Lova aldrig att en annan aktör är uppsagd innan det är bekräftat.');
  });

  it('Invändningar — fyra kategorier med alternativa svar', () => {
    const groups = INVANDNINGAR_SCRIPT.groups!;
    expect(groups).toHaveLength(4);
    expect(groups.map((g) => g.title)).toEqual([
      '01. Jag har skydd via mitt försäkringsbolag',
      '02. Jag vill fundera på detta innan jag tackar ja',
      '03. Jag har skydd via banken',
      '04. Sidor kräver BankID',
    ]);
    const plain = scriptToPlainText(INVANDNINGAR_SCRIPT);
    expect(plain).toContain('Alternativ 1 – Förklara skillnaden');
    expect(plain).toContain('Alternativ 2 – Utmana resonemanget');
    expect(plain).toContain('Alternativ 3 – Brandvarnaren');
    expect(plain).toContain('30 000 bränder per år');
    expect(plain).toContain('300 000 ID-kapningar');
    expect(plain).toContain('enligt SIFO kommer alla svenskar utsättas för en ID-kapning inom 10 år');
    expect(plain).toContain('Skillnaden är i teorin hårfin, men i praktiken blir den markant. Är du med mig?');
    expect(plain).toContain('85 % av våra kunder väljer att fortsätta');
    expect(plain).toContain('Men bor du kvar på ...?');
    expect(plain).toContain('Jag ringer inte om bankbedrägerier utan identitetsbedrägerier.');
    expect(plain).toContain('Är du med på hur det funkar?');
    expect(plain).not.toContain('**');
  });

  it('redigering bevarar rubriker, fetmarkeringar, stycken och listor (round-trip)', () => {
    for (const script of [MANUS_SCRIPT, KONK_SCRIPT, STORY_SCRIPT, LOOP_SCRIPT]) {
      const md = sectionsToMarkdown(script.sections);
      expect(markdownToSections(md)).toEqual(script.sections);
    }
    const konkMd = sectionsToMarkdown(KONK_SCRIPT.sections);
    expect(konkMd).toContain('## 04. ViPos erbjudande');
    expect(konkMd).toContain('- **Samma typ av tjänst**, fast mer omfattande.');
  });

  it('invändningsalternativ: redigerbar round-trip per grupp', () => {
    const alts = INVANDNINGAR_SCRIPT.groups![0].alternatives;
    const md = alternativesToMarkdown(alts);
    expect(md).toContain('### Alternativ 3 – Brandvarnaren');
    expect(markdownToAlternatives(md)).toEqual(alts);
    expect(groupToPlainText(INVANDNINGAR_SCRIPT.groups![0])).toContain('Är du med mig?');
  });

  it('anpassat manus ersätter standard vid visning, original kan återställas', () => {
    const custom = '## Ny rubrik\n\nFörsta stycket med **fet fras**.';
    const resolved = resolveScript(MANUS_SCRIPT, custom);
    expect(resolved.sections[0].heading).toBe('Ny rubrik');
    expect(resolveScript(MANUS_SCRIPT, null)).toBe(MANUS_SCRIPT);
    expect(resolveScript(MANUS_SCRIPT, '   ')).toBe(MANUS_SCRIPT);
  });
});

describe('Säljstrategier — rendering', () => {
  it('Manus-fliken visar ID-skydd med sektionsrubriker och fetmarkeringar', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));
    const headings = [...view.container.querySelectorAll('.script-section-heading')].map((h) => h.textContent);
    expect(headings).toContain('01. Inledning');
    expect(headings).toContain('07. Adressbekräftelse');
    const strongs = [...view.container.querySelectorAll('.script-body strong')].map((s) => s.textContent);
    expect(strongs).toContain('149 kr i månaden.');
    expect(strongs).toContain('(kundens adress)');
    expect(view.container.querySelector('.script-copy-btn')).not.toBeNull();
    expect(view.getByRole('button', { name: /Redigera/ })).toBeDefined();
  });

  it('alla flikar renderar sitt innehåll — Loop orört, Katalina, Konk-lista, Invändningar', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));

    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.textContent).toContain('ViPo – Företagspresentation & Nej vid avslut');
    expect(view.container.textContent).toContain('Jag hör vad du säger, och jag förstår det');
    expect(view.container.textContent).toContain('Oliver Stille');

    fireEvent.click(view.getByRole('button', { name: 'Story telling' }));
    expect(view.container.textContent).toContain('en kund som hette Katalina.');
    expect(view.container.textContent).toContain('01. Skapa igenkänning');

    fireEvent.click(view.getByRole('button', { name: 'Konk' }));
    expect(view.container.textContent).toContain('Slå upp bolaget kunden nämner');
    expect(view.container.textContent).toContain('mySafety Försäkringar');
    // Bytarmanuset ligger kvar som egen post och öppnas i manusvyn
    fireEvent.click(view.getByRole('button', { name: /Manus: Byte från Mysafety/ }));
    expect(view.container.textContent).toContain('Samma typ av tjänst');
    fireEvent.click(view.getByRole('button', { name: /Till konkurrentbanken/ }));
    expect(view.container.textContent).toContain('Slå upp bolaget kunden nämner');

    fireEvent.click(view.getByRole('button', { name: 'Invändningar' }));
    // Menyn visar de fyra invändningarna som klickbara val
    expect(view.container.textContent).toContain('Välj kundens invändning');
    expect(view.container.textContent).toContain('Jag har skydd via mitt försäkringsbolag');
    expect(view.container.textContent).toContain('Sidor kräver BankID');
    // Ingen lång textsida direkt — alternativen visas först i detaljvyn
    expect(view.container.textContent).not.toContain('Alternativ 3 – Brandvarnaren');

    // Klicka in på en invändning → alla dess alternativ visas
    fireEvent.click(view.getByRole('button', { name: /Jag har skydd via mitt försäkringsbolag/ }));
    expect(view.container.textContent).toContain('Alternativ 1 – Förklara skillnaden');
    expect(view.container.textContent).toContain('Alternativ 3 – Brandvarnaren');
    expect(view.container.textContent).toContain('Till alla invändningar');

    // Tillbaka till menyn
    fireEvent.click(view.getByRole('button', { name: /Till alla invändningar/ }));
    expect(view.container.textContent).toContain('Välj kundens invändning');
  });

  it('redigera → spara → Anpassat-badge → återställ, utan att andra manus påverkas', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));

    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    fireEvent.change(textarea, {
      target: { value: '## 01. Test\n\nEtt helt nytt stycke med **viktig fras**.' },
    });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));

    expect(view.container.textContent).toContain('Anpassat');
    expect(view.container.textContent).toContain('Ett helt nytt stycke');
    expect(view.container.textContent).not.toContain('Tjena (kundens namn)');

    // Loop påverkas inte
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.textContent).toContain('Jag fattar, så långt');
    expect(view.container.textContent).not.toContain('Ett helt nytt stycke');

    // Återställ Manus
    fireEvent.click(view.getByRole('button', { name: 'Manus' }));
    fireEvent.click(view.getByRole('button', { name: /Återställ/ }));
    expect(view.container.textContent).not.toContain('Anpassat');
    expect(view.container.textContent).toContain('Tjena (kundens namn)');
  });

  it('tjänsteväljaren: Brandkollen visar sitt manus, Konsumentkollen/Bolagskollen tomma vyer', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));

    // Fyra tjänster i väljaren
    for (const label of ['ID-skydd', 'Brandkollen', 'Konsumentkollen', 'Bolagskollen']) {
      expect(view.getByRole('button', { name: label })).toBeDefined();
    }

    // Brandkollen → verbatim-manus med sju numrerade avsnitt
    fireEvent.click(view.getByRole('button', { name: 'Brandkollen' }));
    expect(view.container.textContent).toContain('01. Öppning');
    expect(view.container.textContent).toContain('07. Avslut');
    expect(view.container.textContent).toContain('julen äör runt hörnet'); // stavfel bevarat — verbatim
    expect(view.container.textContent).toContain('23 000 bränder årligen');
    expect(view.container.textContent).toContain('upptagar så kännsligt som huvudvärksnivåer av kolmonoxid');
    expect(view.container.textContent).toContain('sänks från 350 kr / mån till endast 199.');
    expect(view.container.textContent).not.toContain('Tjena (kundens namn)');

    // Tomma tjänster visar diskret tom vy
    fireEvent.click(view.getByRole('button', { name: 'Konsumentkollen' }));
    expect(view.container.textContent).toContain('Inga manus tillagda ännu.');
    fireEvent.click(view.getByRole('button', { name: 'Bolagskollen' }));
    expect(view.container.textContent).toContain('Inga manus tillagda ännu.');
  });

  it('manusväljaren: fyra ID-skyddsmanus, separata och isolerade ändringar', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));

    // Alla fyra val finns; Stille – Lugn är förvalt (första med innehåll)
    for (const t of ['Grunden', 'Stille – Lugn', 'Stille – Damp', 'Stille – Pappa']) {
      expect(view.getByRole('button', { name: t })).toBeDefined();
    }
    expect(view.container.textContent).toContain('Tjena (kundens namn)');

    // Tomma manus visar tom-vy med Redigera
    fireEvent.click(view.getByRole('button', { name: 'Stille – Damp' }));
    expect(view.container.textContent).toContain('Inget innehåll ännu.');
    expect(view.container.textContent).not.toContain('Tjena (kundens namn)');

    // Redigera Damp — sparas på egen nyckel
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '## 01. Test\n\nDamps egen text här.' } });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));
    expect(view.container.textContent).toContain('Damps egen text här.');
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:manus-stille-damp')).toContain('Damps egen text');

    // Lugn påverkas inte
    fireEvent.click(view.getByRole('button', { name: 'Stille – Lugn' }));
    expect(view.container.textContent).toContain('Tjena (kundens namn)');
    expect(view.container.textContent).not.toContain('Damps egen text');
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:manus-id-skydd')).toBeNull();
  });

  it('konkurrentbanken: sök, kategorifilter och detaljvy med källor', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Stille – Lugn'));
    fireEvent.click(view.getByRole('button', { name: 'Konk' }));

    // Sök "verisure" → bara relevant träff
    const search = view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ });
    fireEvent.change(search, { target: { value: 'verisure' } });
    expect(view.container.textContent).toContain('Verisure');
    expect(view.container.textContent).not.toContain('UC Håll Koll');

    // Detaljvy: styrkor, begränsningar, att känna till, källor
    fireEvent.click(view.getByRole('button', { name: /Verisure/ }));
    expect(view.container.textContent).toContain('ATT KÄNNA TILL INFÖR SAMTALET');
    expect(view.container.textContent).toContain('Begränsningar & svagheter');
    expect(view.container.textContent).toContain('Frågor att ställa till kunden');
    expect(view.container.textContent).toContain('KÄLLOR');
    expect(view.container.textContent).toContain('Kontrollerad: 2026-12-01');

    // Tillbaka + kategorifilter (sökfältet renderas om — hämta det på nytt)
    fireEvent.click(view.getByRole('button', { name: /Till konkurrentbanken/ }));
    const search2 = view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ });
    fireEvent.change(search2, { target: { value: '' } });
    fireEvent.click(view.getByRole('button', { name: 'Bolagsbevakning & företagsskydd' }));
    expect(view.container.textContent).toContain('UC Håll Koll');
    expect(view.container.textContent).not.toContain('Verisure');

    // "bolagskapning" som sökterm hittar bolagsbevakning
    fireEvent.click(view.getByRole('button', { name: 'Alla' }));
    fireEvent.change(search2, { target: { value: 'bolagskapning' } });
    expect(view.container.textContent).toContain('UC Håll Koll');
    expect(view.container.textContent).not.toContain('Verisure');
  });
});
