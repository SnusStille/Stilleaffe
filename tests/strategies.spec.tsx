// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { LOOP_SCRIPT, STRATEGY_TABS, markdownToParagraphs, paragraphsToMarkdown, resolveScript, scriptToPlainText } from '@/lib/strategies';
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
    await waitFor(() => expect(view.container.textContent).toContain('ViPo – Företagspresentation & Nej vid avslut'));
    const strongs = [...view.container.querySelectorAll('.script-body strong')].map((s) => s.textContent);
    expect(strongs).toContain('2016 här nere i Helsingborg');
    expect(strongs).toContain('ALDRIG haft en enda kund som blivit återbetalningsskyldig');
    expect(strongs).toContain('(kundens adress)');
    expect(view.container.querySelector('.script-copy-btn')).not.toBeNull();
  });

  it('Story telling och Konk är tomma lägen utan hittat-på-innehåll', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('ViPo'));

    fireEvent.click(view.getByRole('button', { name: 'Story telling' }));
    expect(view.container.textContent).toContain('berättelser och kundcase');
    expect(view.container.textContent).not.toContain('Kristina');
    expect(view.container.querySelector('.script-body')).toBeNull();

    fireEvent.click(view.getByRole('button', { name: 'Konk' }));
    expect(view.container.textContent).toContain('konkurrenthantering');
    expect(view.container.querySelector('.script-body')).toBeNull();

    // Tillbaka till Loop — manuset återställs
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.querySelector('.script-body')).not.toBeNull();
    expect(view.container.textContent).toContain('Oliver Stille');
  });

  it('Manus-fliken: redigera → spara → ändringen syns i Loop → återställ', async () => {
    stubData();
    const { default: StrategiesPage } = await import('@/app/(app)/strategies/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <StrategiesPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('Standardmanus'));

    // Öppna editorn, ändra en formulering, spara
    fireEvent.click(view.getByRole('button', { name: /Redigera/ }));
    const textarea = view.container.querySelector('.manus-textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    fireEvent.change(textarea, {
      target: { value: 'Ett helt nytt första stycke med **viktig fras**.\n\nAndra stycket står kvar.' },
    });
    fireEvent.click(view.getByRole('button', { name: /Spara/ }));

    // Anpassat läge syns i sidopanelen och texten är uppdaterad
    expect(view.container.textContent).toContain('Anpassat manus');
    expect(view.container.textContent).toContain('Ett helt nytt första stycke');

    // Loop-fliken visar samma sparade version
    fireEvent.click(view.getByRole('button', { name: 'Loop' }));
    expect(view.container.textContent).toContain('Ett helt nytt första stycke');
    expect(view.container.textContent).not.toContain('Jag fattar, så långt');

    // Återställ via Manus-fliken
    fireEvent.click(view.getByRole('button', { name: 'Manus' }));
    fireEvent.click(view.getByRole('button', { name: /Återställ till original/ }));
    expect(view.container.textContent).toContain('Standardmanus');
    expect(view.container.textContent).toContain('Jag fattar, så långt');
  });
});
