// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { COMPETITORS } from '@/lib/competitors';
import {
  BOLAGSKOLLEN_SCRIPT,
  CONTENT_VIEWS,
  GRUNDEN_SCRIPT,
  INVANDNINGAR_SCRIPT,
  KONK_SCRIPT,
  LOOP_SCRIPT,
  MANUS_SCRIPT,
  SERVICES,
  SERVICE_CONTENT,
  STORY_SCRIPT,
  searchStrategies,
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
  it('nav-modellen: tjänst → innehåll, med rätt material per tjänst', () => {
    expect(CONTENT_VIEWS.map((t) => t.label)).toEqual(['Manus', 'Loop', 'Story telling', 'Konk', 'Invändningar']);
    // Konsumentkollen har allt material; Brand/Bolag har Manus + Konk
    expect(SERVICE_CONTENT.konsumentkollen).toEqual(['manus', 'loop', 'storytelling', 'invandningar', 'konk']);
    expect(SERVICE_CONTENT.brandkollen).toEqual(['manus', 'konk']);
    expect(SERVICE_CONTENT.bolagskollen).toEqual(['manus', 'konk']);
  });

  it('Bolagskollen-manuset: åtta avsnitt, verifierade funktioner, ärlig prisplatshållare', () => {
    const plain = scriptToPlainText(BOLAGSKOLLEN_SCRIPT);
    expect(BOLAGSKOLLEN_SCRIPT.sections.length).toBe(8);
    for (const h of [
      '01. Inledning', '02. Skapa förståelse', '03. Undersök företagets situation',
      '04. Skapa ett konkret behov', '05. Presentera Bolagskollen', '06. Förklara värdet',
      '07. Pris och erbjudande', '08. Sammanfattning och avslut',
    ]) {
      expect(plain).toContain(h);
    }
    // Verifierade funktioner från vipo.se/bolagskollen
    expect(plain).toContain('Bolagsverket, Kronofogden, Tingsrätt, SPAR och PoIT');
    expect(plain).toContain('upp till 50 externa företag');
    expect(plain).toContain('juridisk assistans upp till 25 timmar');
    expect(plain).toContain('spärrservice');
    // Inget påhittat pris — uttrycklig platshållare
    expect(plain).toContain('Platshållare');
    expect(plain).not.toMatch(/\d+ kr/);
    const notes = BOLAGSKOLLEN_SCRIPT.notes?.join(' ') ?? '';
    expect(notes).toContain('vipo.se/bolagskollen');
    expect(plain).not.toContain('**');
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

  it('Grunden — nytt huvudmanus: tio avsnitt, verbatim text och flaggade påståenden', () => {
    const plain = scriptToPlainText(GRUNDEN_SCRIPT);
    expect(GRUNDEN_SCRIPT.title).toBe('Grunden');
    expect(GRUNDEN_SCRIPT.sections.length).toBe(10);
    for (const h of [
      '01. Inledning', '02. Skapa förståelse', '03. Undersök kundens befintliga skydd',
      '04. Förklara hur en ID-kapning går till', '05. Skapa ekonomisk förståelse',
      '06. Presentera Konsumentkollen', '07. Paket och pris',
      '08. Trygghet, information och ångerrätt', '09. Kontaktuppgifter och sammanfattning', '10. Inspelning',
    ]) {
      expect(plain).toContain(h);
    }
    // Verbatim-fraser (inkl. originalets formuleringar)
    expect(plain).toContain('och sökte efter XXXXX---- XXXXX)');
    expect(plain).toContain('800 kapningar varje dag');
    expect(plain).toContain('är Sveriges vanliga brott');
    expect(plain).toContain('ELLEHUR?');
    expect(plain).toContain('(Kunds namn)Förresten hur många är ni i hushållet idag?');
    expect(plain).toContain('(INSPELNING)');
    // Paketpriserna
    expect(plain).toContain('149 kr/månaden');
    expect(plain).toContain('249 kr/månaden');
    expect(plain).toContain('289 kr/månaden');
    // Motfrågan namnger konkurrenterna som finns i banken
    expect(plain).toContain('svensk säkerhetstjänst, riksskydd eller keycode');
    // Flaggor: statistik + priser ska verifieras, inget omskrivet
    const notes = GRUNDEN_SCRIPT.notes?.join(' ') ?? '';
    expect(notes).toContain('800 kapningar');
    expect(notes).toContain('149/249/289');
    expect(plain).not.toContain('**');
  });

  it('tjänstemodellen: Konsumentkollen ÄR ID-skyddet — tre tjänster, ingen separat ID-skydd', () => {
    expect(SERVICES.map((s) => s.id)).toEqual(['konsumentkollen', 'brandkollen', 'bolagskollen']);
    const kons = SERVICES[0];
    expect(kons.label).toBe('Konsumentkollen');
    expect(kons.scripts.map((sc) => sc.title)).toEqual(['Grunden', 'Stille', 'Stille – Lugn', 'Stille – Damp', 'Stille – Senaste']);
    // Stille – Lugn är samma script-objekt som alltid (id oförändrat → historik bevarad)
    expect(kons.scripts[2].id).toBe('manus-id-skydd');
    expect(SERVICES.find((s) => s.id === 'brandkollen')!.scripts[0].title).toBe('Brandkollen');
    expect(SERVICES.find((s) => s.id === 'bolagskollen')!.scripts[0].title).toBe('Bolagskollen');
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

  it('Story telling — Katalina bevarad + de fyra nya fördelarna som numrerade avsnitt', () => {
    const plain = scriptToPlainText(STORY_SCRIPT);
    expect(STORY_SCRIPT.title).toBe('Kundcase – Katalina');
    for (const h of [
      '01. Skapa igenkänning',
      '02. Händelsen – chocken',
      '03. När hjälpen inte räckte',
      '04. Konsekvenserna',
      '05. Koll och kontroll',
      '06. Ekonomisk trygghet',
      '07. Tiden man sparar till annat',
      '08. Hjälper samhället',
      '09. Avslutande övergång',
    ]) {
      expect(plain).toContain(h);
    }
    // De fyra nya fördelarna — exakt inskickad text
    expect(plain).toContain('Du får bättre koll på om någon försöker använda dina personuppgifter.');
    expect(plain).toContain('Du minskar risken att drabbas av ekonomiska konsekvenser av ett ID-bedrägeri.');
    expect(plain).toContain('Du slipper stå helt själv och lägga massa tid på att försöka reda ut allting.');
    expect(plain).toContain('Ju fler som skyddar sina uppgifter, desto svårare gör vi det för bedragarna.');
    // Katalina-caset är bevarat
    expect(plain).toContain('en kund som hette Katalina.');
    expect(plain).toContain('fakturorna vidare till inkasso');
    expect(plain).toContain('Man ska inte behöva hamna i Katalinas situation');
    expect(plain).toContain('Det är faktiskt just därför jag brukar lyfta fram fyra positiva fördelar med en sådan här tjänst');
    // Gamla fördelarna är borttagna
    expect(plain).not.toContain('Tidig upptäckt');
    expect(plain).not.toContain('Trygghet i vardagen');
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

describe('Säljstrategier — global sökning', () => {
  it('hittar manusavsnitt, invändningar och konkurrenter med kontext', () => {
    // "försäkring" → invändning + manusdelar
    const fHits = searchStrategies('försäkring', COMPETITORS);
    expect(fHits.some((h) => h.kind === 'invandning')).toBe(true);
    expect(fHits.some((h) => h.kind === 'manus')).toBe(true);
    expect(fHits.every((h) => h.context.length > 0)).toBe(true);

    // "Mysafety" → konkurrentprofil med navigationsmål
    const mHits = searchStrategies('mysafety', COMPETITORS);
    const konk = mHits.find((h) => h.kind === 'konkurrent');
    expect(konk).toBeDefined();
    expect(konk!.competitorId).toBe('mysafety');
    expect(konk!.viewId).toBe('konk');
    expect(konk!.serviceId).toBe('konsumentkollen');

    // Sektionsträff pekar på rätt manus + avsnitt
    const gHits = searchStrategies('ELLEHUR', COMPETITORS);
    const g = gHits.find((h) => h.scriptId === 'manus-grunden');
    expect(g).toBeDefined();
    expect(g!.sectionIndex).toBe(4); // 05. Skapa ekonomisk förståelse

    // Kort/meningslös sökning ger inget
    expect(searchStrategies('x', COMPETITORS)).toEqual([]);
    expect(searchStrategies('finnsintexyz', COMPETITORS)).toEqual([]);
  });

  it('sökfältet i sidhuvudet navigerar direkt till träffen', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    // Sök "mysafety" → välj konkurrentträffen → Konk öppnas med profilen
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i Säljstrategier/ }), { target: { value: 'mysafety' } });
    const hit = view.getAllByRole('option').find((o) => o.textContent?.includes('Konkurrent: mySafety'))!;
    fireEvent.mouseDown(hit);
    await waitFor(() => expect(view.container.textContent).toContain('ATT KÄNNA TILL INFÖR SAMTALET'));
    expect(view.container.textContent).toContain('mySafety Försäkringar');
  });
});

describe('Säljstrategier — arbetsyta (TOC, favoriter, jämförelse)', () => {
  it('manusets innehållsnavigation listar avsnitten och hoppar rätt', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    const toc = view.container.querySelector('.script-toc');
    expect(toc).not.toBeNull();
    // Tio avsnitt i Grunden
    expect(toc!.querySelectorAll('.script-toc-item').length).toBe(10);
    expect(toc!.textContent).toContain('01. Inledning');
    expect(toc!.textContent).toContain('10. Inspelning');

    // Klick markerar avsnittet aktivt (scrollIntoView mockas av jsdom)
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
    fireEvent.click(within(toc as HTMLElement).getByRole('button', { name: '07. Paket och pris' }));
    expect(scrollSpy).toHaveBeenCalled();
    expect(within(toc as HTMLElement).getByRole('button', { name: '07. Paket och pris' }).className).toContain('on');
  });

  it('favoriter: stjärnmarkera manus och konkurrent — pinnas och sparas per användare', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    // Stjärnmarkera Stille – Lugn
    fireEvent.click(view.getByRole('button', { name: 'Stille – Lugn' }));
    fireEvent.click(view.getByRole('button', { name: /Favoritmarkera manuset/ }));
    expect(window.localStorage.getItem('ll_favs_v1:stille')).toContain('script:manus-id-skydd');

    // Pinnen syns i manusväljaren och favoriten ligger först
    const picker = view.container.querySelector('.script-picker')!;
    expect(picker.querySelectorAll('.content-pill')[0].textContent).toContain('Stille – Lugn');

    // Konkurrent: favoritmarkera Riksskydd i listan utan att öppna profilen
    fireEvent.click(view.getByRole('button', { name: 'Konk' }));
    const favBtn = view.getByRole('button', { name: /Favoritmarkera Riksskydd/ });
    fireEvent.click(favBtn);
    expect(window.localStorage.getItem('ll_favs_v1:stille')).toContain('konk:riksskydd');
    // Riksskydd pinnas överst i listan
    const rows = view.container.querySelectorAll('.konk-row');
    expect(rows[0].textContent).toContain('Riksskydd');
  });

  it('konkurrentjämförelse: välj motståndare och jämför sida vid sida', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    fireEvent.click(view.getByRole('button', { name: 'Konk' }));
    // Klicka raden direkt (fav-knappens aria-label matchar också /mySafety/)
    const myRow = [...view.container.querySelectorAll('.konk-row')].find((r) =>
      r.textContent?.includes('mySafety Försäkringar'),
    )!;
    fireEvent.click(myRow);
    expect(view.container.textContent).toContain('ATT KÄNNA TILL INFÖR SAMTALET');

    // Välj jämförelse mot UC
    fireEvent.change(view.getByRole('combobox', { name: /Jämför med annan konkurrent/ }), { target: { value: 'uc' } });
    const cmp = view.container.querySelector('.konk-compare')!;
    expect(cmp).not.toBeNull();
    expect(cmp.textContent).toContain('mySafety Försäkringar');
    expect(cmp.textContent).toContain('UC');
    expect(cmp.textContent).toContain('Pris');
    expect(cmp.textContent).toContain('Bindning & uppsägning');
  });
});

describe('Säljstrategier — rendering', () => {
  it('Manus-fliken: Konsumentkollen är förvald med Grunden (nya huvudmanuset)', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Grunden'));
    const headings = [...view.container.querySelectorAll('.script-section-heading')].map((h) => h.textContent);
    expect(headings).toContain('01. Inledning');
    // Premiumrubriker: siffran renderas som accent-element men texten är intakt
    const first = view.container.querySelector('.script-section-heading')!;
    expect(first.querySelector('.sec-num')!.textContent).toBe('01.');
    expect(first.textContent).toBe('01. Inledning');
    expect(headings).toContain('07. Paket och pris');
    expect(headings).toContain('10. Inspelning');
    const strongs = [...view.container.querySelectorAll('.script-body strong')].map((s) => s.textContent);
    expect(strongs).toContain('149 kr/månaden');
    expect(strongs).toContain('ELLEHUR?');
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
    // Konk öppnar direkt i tjänstens kategori (Konsumentkollen → ID-skydd)
    expect(view.container.textContent).toContain('mySafety Försäkringar');
    // Bytarmanuset ligger kvar som egen post och öppnas i manusvyn
    fireEvent.click(view.getByRole('button', { name: /Manus: Byte från Mysafety/ }));
    expect(view.container.textContent).toContain('Samma typ av tjänst');
    fireEvent.click(view.getByRole('button', { name: /Till konkurrentbanken/ }));
    expect(view.container.textContent).toContain('mySafety Försäkringar');
    // "Alla kategorier" → startsidan med tre kategorikort
    fireEvent.click(view.getByRole('button', { name: /Alla kategorier/ }));
    expect(view.container.textContent).toContain('Slå upp bolaget kunden nämner');
    expect(view.container.textContent).not.toContain('mySafety Försäkringar');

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
    expect(view.container.textContent).toContain('ELLEHUR?');
  });

  it('samtalsläge: större text, tydlig toggle och sparat val mellan manus', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    const card = () => view.container.querySelector('.script-card')!;
    expect(card().className).not.toContain('call-mode');

    // Slå på samtalsläget
    fireEvent.click(view.getByRole('button', { name: /Samtalsläge/ }));
    expect(card().className).toContain('call-mode');
    expect(window.localStorage.getItem('ll_callmode_v1')).toBe('1');

    // Läget följer med när man byter manus (samma samtal, annan text)
    fireEvent.click(view.getByRole('button', { name: 'Stille – Lugn' }));
    expect(card().className).toContain('call-mode');
    expect(view.container.textContent).toContain('Tjena (kundens namn)');

    // Slå av
    fireEvent.click(view.getByRole('button', { name: /Samtalsläge/ }));
    expect(card().className).not.toContain('call-mode');
    expect(window.localStorage.getItem('ll_callmode_v1')).toBe('0');
  });

  it('tjänsteväljaren: tre tjänster, ingen separat ID-skydd-rubrik, rätt manus per tjänst', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Grunden'));

    // Exakt tre tjänstekort — "ID-skydd" finns inte längre som egen rubrik
    const tabs = view.container.querySelectorAll('.svc-card');
    expect(tabs.length).toBe(3);
    expect([...tabs].map((t) => t.querySelector('strong')!.textContent)).toEqual(['Konsumentkollen', 'Brandkollen', 'Bolagskollen']);

    // Konsumentkollen (förvald) visar Grunden och ID-skyddsmanusen
    for (const t of ['Grunden', 'Stille', 'Stille – Lugn', 'Stille – Damp', 'Stille – Senaste']) {
      expect(view.getByRole('button', { name: t })).toBeDefined();
    }
    expect(view.container.textContent).toContain('ELLEHUR?');

    // Brandkollen → verbatim-manus med sju numrerade avsnitt
    fireEvent.click(view.getByRole('button', { name: 'Brandkollen' }));
    expect(view.container.textContent).toContain('01. Öppning');
    expect(view.container.textContent).toContain('07. Avslut');
    expect(view.container.textContent).toContain('julen äör runt hörnet'); // stavfel bevarat — verbatim
    expect(view.container.textContent).toContain('23 000 bränder årligen');
    expect(view.container.textContent).toContain('upptagar så kännsligt som huvudvärksnivåer av kolmonoxid');
    expect(view.container.textContent).toContain('sänks från 350 kr / mån till endast 199.');
    expect(view.container.textContent).not.toContain('Tjena (kundens namn)');
    expect(view.container.textContent).not.toContain('ELLEHUR?');

    // Bolagskollen har nu sitt eget manus (verifierad faktagrund, prisplatshållare)
    fireEvent.click(view.getByRole('button', { name: 'Bolagskollen' }));
    expect(view.container.textContent).toContain('01. Inledning');
    expect(view.container.textContent).toContain('Bolagsverket, Kronofogden, Tingsrätt, SPAR och PoIT');
    expect(view.container.textContent).toContain('Platshållare');
    expect(view.container.textContent).not.toContain('ELLEHUR?');
  });

  it('manusväljaren: Konsumentkollen-manus, separata och isolerade ändringar', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ELLEHUR?'));

    // Alla val finns; Grunden är förvalt (första med innehåll)
    for (const t of ['Grunden', 'Stille', 'Stille – Lugn', 'Stille – Damp', 'Stille – Senaste']) {
      expect(view.getByRole('button', { name: t })).toBeDefined();
    }

    // Stille – Lugn har kvar exakt samma innehåll som tidigare
    fireEvent.click(view.getByRole('button', { name: 'Stille – Lugn' }));
    expect(view.container.textContent).toContain('Tjena (kundens namn)');
    expect(view.container.textContent).toContain('två Bregottpaket på ICA Maxi');
    expect(view.container.textContent).not.toContain('ELLEHUR?');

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

    // Lugn och Grunden påverkas inte
    fireEvent.click(view.getByRole('button', { name: 'Stille – Lugn' }));
    expect(view.container.textContent).toContain('Tjena (kundens namn)');
    expect(view.container.textContent).not.toContain('Damps egen text');
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:manus-id-skydd')).toBeNull();
    expect(window.localStorage.getItem('ll_strategy_scripts_v2:manus-grunden')).toBeNull();
  });

  it('konkurrentbanken: sök, kategorifilter och detaljvy med källor', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Grunden'));
    fireEvent.click(view.getByRole('button', { name: 'Konk' }));

    // Konk öppnar tjänstens kategori (Konsumentkollen → ID-skydd-bolag)
    expect(view.container.textContent).toContain('mySafety Försäkringar');
    expect(view.container.textContent).toContain('Riksskydd');
    expect(view.container.textContent).not.toContain('Sector Alarm'); // brand-bolag visas inte här

    // Sök "verisure" → sökningen går över alla kategorier, bara relevant träff
    const search = view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ });
    fireEvent.change(search, { target: { value: 'verisure' } });
    expect(view.container.textContent).toContain('Verisure');
    expect(view.container.textContent).not.toContain('UC Håll Koll');
    expect(view.container.textContent).not.toContain('mySafety Försäkringar');

    // Detaljvy: styrkor, begränsningar, att känna till, källor
    // (sökningen träffar både Verisure-larm och Verisure ID-skydd — välj larmprofilen)
    const verisureRow = view
      .getAllByRole('button', { name: /Verisure/ })
      .find((b) => b.textContent?.includes('Verisure') && !b.textContent?.includes('Verisure ID-skydd'))!;
    fireEvent.click(verisureRow);
    expect(view.container.textContent).toContain('ATT KÄNNA TILL INFÖR SAMTALET');
    expect(view.container.textContent).toContain('Begränsningar & svagheter');
    expect(view.container.textContent).toContain('Bra frågor att ställa kunden');
    expect(view.container.textContent).toContain('KÄLLOR');
    expect(view.container.textContent).toContain('Kontrollerad: 2026-12-01');

    // Tillbaka till sökresultatet (sökningen ligger kvar)
    fireEvent.click(view.getByRole('button', { name: /Tillbaka till listan/ }));
    expect(view.container.textContent).toContain('Verisure');

    // Nya konkurrenter från Grunden-manuset går att söka fram
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ }), { target: { value: 'riksskydd' } });
    expect(view.container.textContent).toContain('Riksskydd');
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ }), { target: { value: 'sinfrid' } });
    expect(view.container.textContent).toContain('Sinfrid');
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ }), { target: { value: 'keycode' } });
    expect(view.container.textContent).toContain('Key Code Security');

    // Rensa → tillbaka i tjänstens kategori; "Alla kategorier" → startsidan
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ }), { target: { value: '' } });
    expect(view.container.textContent).toContain('mySafety Försäkringar');
    fireEvent.click(view.getByRole('button', { name: /Alla kategorier/ }));
    // Kategorikortet (inte tjänstekortet) — scopa till konkurrentbankens grid
    const catGrid = view.container.querySelector('.konk-cat-grid')!;
    fireEvent.click(within(catGrid as HTMLElement).getByRole('button', { name: /Bolagskollen/ }));
    expect(view.container.textContent).toContain('UC Håll Koll');
    expect(view.container.textContent).not.toContain('Verisure');

    // Sök inom kategorin
    fireEvent.change(view.getByRole('searchbox', { name: /Sök i konkurrentbanken/ }), { target: { value: 'bolagskapning' } });
    expect(view.container.textContent).toContain('UC Håll Koll');

    // Tillbaka till startsidan
    fireEvent.click(view.getByRole('button', { name: /Alla kategorier/ }));
    expect(view.container.textContent).toContain('Slå upp bolaget kunden nämner');
  });
});
