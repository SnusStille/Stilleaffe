// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import {
  KONK_SCRIPT,
  LOOP_SCRIPT,
  MANUS_SCRIPT,
  STORY_SCRIPT,
  STRATEGY_TABS,
  markdownToParagraphs,
  paragraphsToMarkdown,
  resolveScript,
  scriptToPlainText,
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
  window.history.replaceState(null, '', '/strategies');
});

describe('Säljstrategier — manusdata', () => {
  it('Loop-manuset återger exakt text — nyckelformuleringar ord för ord', () => {
    const plain = scriptToPlainText(LOOP_SCRIPT);
    expect(plain.startsWith('ViPo – Företagspresentation & Nej vid avslut')).toBe(true);
    expect(plain).toContain('Jag fattar, så långt som mitt företag går..');
    expect(plain).toContain('ViPo Säkerhetstjänster grundades 2016 här nere i Helsingborg.');
    expect(plain).toContain('100 000 personnummer');
    expect(plain).toContain('ICA Maxi och MIO');
    expect(plain).toContain('25–30 anställda');
    expect(plain).toContain('det är mig du söker är det Oliver Stille');
    expect(plain).toContain('alla-känner-alla-företag');
    expect(plain).toContain('SäkerhetsBranschen');
    expect(plain).toContain('det enda företaget som sysslar med den här typen av tjänst som är godkänt hos dem');
    expect(plain).toContain('inte ska vara en kostnadsfråga att vara skyddad');
    expect(plain).toContain('ALDRIG haft en enda kund som blivit återbetalningsskyldig');
    expect(plain).toContain('800 kapningar dagligen');
    expect(plain).toContain('0,8 % av fallen faktiskt blir utredda');
    expect(plain).toContain('6–7 år på 150.000kr');
    expect(plain).toContain('mig chansen, företaget men framför allt dig själv chansen');
    expect(plain).toContain('Du får mig som handläggare!');
    expect(plain).toContain('Så jag hoppas att (kundens adress) låter bekant?');
  });

  it('plaintext-kopian innehåller inga markdown-tecken', () => {
    const plain = scriptToPlainText(LOOP_SCRIPT);
    expect(plain).not.toContain('**');
  });

  it('exakt fyra flikar i rätt ordning: Manus, Loop, Story telling, Konk', () => {
    expect(STRATEGY_TABS.map((t) => t.label)).toEqual(['Manus', 'Loop', 'Story telling', 'Konk']);
  });

  it('redigering bevarar fetmarkeringar och styckeindelning (round-trip)', () => {
    const md = paragraphsToMarkdown(LOOP_SCRIPT.paragraphs);
    expect(md).toContain('**2016 här nere i Helsingborg**');
    expect(md).toContain('**Du får mig som handläggare!**');
    const back = markdownToParagraphs(md);
    expect(back).toEqual(LOOP_SCRIPT.paragraphs);
  });

  it('anpassat manus ersätter standard vid visning, original kan återställas', () => {
    const custom = 'Första stycket med **fet fras**.\n\nAndra stycket.';
    const resolved = resolveScript(LOOP_SCRIPT, custom);
    expect(resolved.paragraphs).toHaveLength(2);
    expect(resolved.paragraphs[0][1]).toEqual({ t: 'fet fras', b: true });
    expect(resolveScript(LOOP_SCRIPT, null)).toBe(LOOP_SCRIPT);
    expect(resolveScript(LOOP_SCRIPT, '   ')).toBe(LOOP_SCRIPT);
  });

  it('Manus — Första presentationen återger exakt text', () => {
    const plain = scriptToPlainText(MANUS_SCRIPT);
    expect(plain.startsWith('Första presentationen')).toBe(true);
    expect(plain).toContain('Jag ska vara lite rak med dig.');
    expect(plain).toContain('inte hålla någon lång föreläsning om ID-kapningar');
    expect(plain).toContain('Har du någon gång funderat på vad som faktiskt skulle hända om någon började använda dina personuppgifter utan din vetskap?');
    expect(plain).toContain('handla, ta krediter eller ingå avtal i ditt namn');
    expect(plain).toContain('man inte alltid märker det direkt');
    expect(plain).toContain('Det är där ViPo kommer in.');
    expect(plain).toContain('en extra uppsättning ögon på sin identitet');
    expect(plain).toContain('Låter det som en rimlig plan?');
    expect(plain).not.toContain('**');
  });

  it('Story telling — Kristina börjar exakt rätt och är utan påhittade händelser', () => {
    const plain = scriptToPlainText(STORY_SCRIPT);
    expect(plain).toContain('Jag hade tidigare en kund som hette Kristina.');
    expect(plain).toContain('Det där händer säkert andra, men inte mig.');
    expect(plain).toContain('Man installerar brandvarnare utan att förvänta sig en brand.');
    expect(plain).toContain('det känns bättre att ha tänkt på det innan.');
    // Ingen påhittad dramatik: inga förluster, belopp eller inträffade händelser
    expect(plain).not.toMatch(/kapad|stulet|förlorade|kronor|kr\b/i);
    // Viktig användarpåminnelse följer med manuset
    expect(STORY_SCRIPT.notes?.join(' ')).toContain('inte ett verifierat kundvittnesmål');
  });

  it('Konk — manus, invändningar och checklista komplett', () => {
    const plain = scriptToPlainText(KONK_SCRIPT);
    expect(plain).toContain('men då är du ju redan lite före mig här!');
    expect(plain).toContain('Är du helt nöjd med det du har idag');
    expect(plain).toContain('en bredare bevakning');
    expect(plain).toContain('en lägre månadskostnad');
    expect(plain).toContain('de tre första månaderna');
    expect(plain).toContain('hjälper vi dig med uppsägningen');
    expect(plain).toContain('Ska vi jämföra vad du har idag med vad vi kan erbjuda');
    expect(KONK_SCRIPT.objections).toHaveLength(3);
    expect(KONK_SCRIPT.objections![0].q).toBe('Jag har redan en tjänst och är nöjd.');
    expect(KONK_SCRIPT.objections![1].q).toBe('Jag vill inte byta.');
    expect(KONK_SCRIPT.objections![2].q).toBe('Jag vill inte krångla med uppsägningen.');
    const notesText = KONK_SCRIPT.notes!.join(' ');
    expect(notesText).toContain('Lova aldrig att en annan aktör är uppsagd innan det är bekräftat.');
    expect(notesText).toContain('tre kostnadsfria månaderna');
  });

  it('Säljstrategier finns i VERKTYG-sektionen i navigationen', () => {
    const item = NAV_ITEMS.find((n) => n.href === '/strategies');
    expect(item).toBeDefined();
    expect(item!.section).toBe('VERKTYG');
    expect(item!.label).toBe('Säljstrategier');
  });
});

describe('Säljstrategier — rendering', () => {
  it('visar Loop-manuset med fetmarkerade nyckelformuleringar som <strong>', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Första presentationen'));
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    await waitFor(() => expect(view.container.textContent).toContain('ViPo – Företagspresentation & Nej vid avslut'));
    const strongs = [...view.container.querySelectorAll('.script-body strong')].map((s) => s.textContent);
    expect(strongs).toContain('2016 här nere i Helsingborg');
    expect(strongs).toContain('ALDRIG haft en enda kund som blivit återbetalningsskyldig');
    expect(strongs).toContain('(kundens adress)');
    expect(view.container.querySelector('.script-copy-btn')).not.toBeNull();
  });

  it('Story telling visar Kristina-manuset och Konk visar invändningarna', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Första presentationen'));

    fireEvent.click(view.getByRole('button', { name: 'Story telling' }));
    expect(view.container.textContent).toContain('Jag hade tidigare en kund som hette Kristina.');
    expect(view.container.textContent).toContain('inte ett verifierat kundvittnesmål');
    expect(view.container.querySelector('.script-body')).not.toBeNull();

    fireEvent.click(view.getByRole('button', { name: 'Konk' }));
    expect(view.container.textContent).toContain('VANLIGA INVÄNDNINGAR');
    expect(view.container.textContent).toContain('Jag har redan en tjänst och är nöjd.');
    expect(view.container.textContent).toContain('Jag vill inte krångla med uppsägningen.');
    expect(view.container.textContent).toContain('ATT TÄNKA PÅ');

    // Tillbaka till Loop — ViPo-manuset är orört
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.textContent).toContain('Oliver Stille');
  });

  it('Manus-fliken: redigera → spara → badge → återställ, utan att Loop påverkas', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Första presentationen'));

    // Öppna editorn, ändra en formulering, spara
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    fireEvent.change(textarea, {
      target: { value: 'Ett helt nytt första stycke med **viktig fras**.\n\nAndra stycket står kvar.' },
    });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));

    // Anpassat-badge syns och texten är uppdaterad
    expect(view.container.textContent).toContain('Anpassat');
    expect(view.container.textContent).toContain('Ett helt nytt första stycke');
    expect(view.container.textContent).not.toContain('Jag ska vara lite rak med dig');

    // Loop påverkas inte — ViPo-manuset är orört
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.textContent).toContain('Jag fattar, så långt');
    expect(view.container.textContent).not.toContain('Ett helt nytt första stycke');

    // Återställ Manus till original
    fireEvent.click(view.getByRole('button', { name: 'Manus' }));
    fireEvent.click(view.getByRole('button', { name: /Återställ/ }));
    expect(view.container.textContent).not.toContain('Anpassat');
    expect(view.container.textContent).toContain('Jag ska vara lite rak med dig');
  });
});
