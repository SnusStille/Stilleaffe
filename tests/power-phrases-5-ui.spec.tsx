/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastMock = vi.fn();

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({ me: { username: 'stille', role: 'seller' }, toast: toastMock }),
}));

import { PowerPhrasesView } from '@/components/power-phrases';
import { LiveCallAssist } from '@/components/live-call-assist';
import { compassItems } from '@/lib/section-compass';
import { __resetPhraseStoresForTests } from '@/lib/power-phrases-store';
import { PP_LIBRARY } from '@/lib/power-phrases';

const EMPTY = { own: [], recent: [], copies: {}, daily: null };

type Put = { body: any };
let puts: Put[] = [];
let qualityStatus = 503;

beforeEach(() => {
  window.localStorage.clear();
  __resetPhraseStoresForTests();
  toastMock.mockClear();
  puts = [];
  qualityStatus = 503;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/api/power-phrases/quality')) {
        return new Response(JSON.stringify({ error: 'AI-kontroll är inte aktiverad i den här miljön.' }), { status: qualityStatus });
      }
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        puts.push({ body });
        return new Response(JSON.stringify({ data: body.data }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: EMPTY }), { status: 200 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openTools() {
  render(<PowerPhrasesView />);
  await screen.findByLabelText('Dagens Power Phrase');
  return screen.getByLabelText('Verktyg för samtalet');
}

describe('Power Phrases 5.0 — verktyg i vyn', () => {
  it('visar fem verktygsflikar under dagens formulering', async () => {
    const tools = await openTools();
    const tabs = within(tools).getByRole('tablist', { name: 'Välj verktyg' });
    for (const label of ['Situation', 'Följdfråga', 'Flöden', 'Samlingar', 'Kvalitet']) {
      expect(within(tabs).getByRole('tab', { name: label })).toBeTruthy();
    }
  });

  it('Situation Radar visar tre formuleringar, följdfråga, övergång och tonläge', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('button', { name: /skeptisk/i }));
    const list = tools.querySelector('.pp-radar-list') as HTMLElement;
    expect(within(list).getAllByRole('button', { name: 'Kopiera formulering' })).toHaveLength(3);
    const extra = tools.querySelector('.pp-radar-extra') as HTMLElement;
    expect(extra.querySelector('.pp-label')?.textContent).toBe('Följdfråga');
    expect(extra.textContent).toContain('Övergång');
    expect(extra.textContent).toContain('Tonläge:');
  });

  it('Följdfrågor: fri text ger bekräftelse, fördjupning och följdfråga', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Följdfråga' }));
    fireEvent.change(screen.getByLabelText('Kundens replik'), { target: { value: 'Jag har redan hemförsäkring.' } });
    fireEvent.click(within(tools).getByRole('button', { name: /Ta fram/ }));
    expect(await screen.findByText('Ämne: Har redan hemförsäkring')).toBeTruthy();
    expect(screen.getByText('Bekräftelse')).toBeTruthy();
    expect(screen.getByText('Fördjupande fråga')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Kopiera/ }).length).toBeGreaterThanOrEqual(3);
  });

  it('Flöden: välja ett flöde visar en ihopsatt text som kan kopieras', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Flöden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vill avsluta samtalet' }));
    expect(await screen.findByText('Ihopsatt')).toBeTruthy();
    const out = tools.querySelector('.pp-combo-out') as HTMLElement;
    expect(out.textContent).not.toContain('Välj minst en del.');
  });

  it('Flöden: en överhoppad del tas bort ur den ihopsatta texten', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Flöden' }));
    const out = tools.querySelector('.pp-combo-out') as HTMLElement;
    const before = out.querySelector('.pp-text')!.textContent!;
    const firstToggle = tools.querySelector('.pp-combo-toggle input') as HTMLInputElement;
    fireEvent.click(firstToggle);
    const after = out.querySelector('.pp-text')!.textContent!;
    expect(after.length).toBeLessThan(before.length);
  });

  it('Samlingar: skapar en samling från förslag och sparar den i användarens data', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Samlingar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mina bästa öppningar' }));
    await waitFor(() => expect(puts.some((p) => p.body.data?.collections?.[0]?.name === 'Mina bästa öppningar')).toBe(true));
    // Biblioteket är oförändrat.
    expect(PP_LIBRARY.length).toBeGreaterThan(100);
    const saved = puts[puts.length - 1].body.data;
    expect(saved.own).toEqual([]);
  });

  it('Samlingar: lägger till en formulering och visar antalet', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Samlingar' }));
    fireEvent.change(screen.getByLabelText('Namn på ny samling'), { target: { value: 'Att öva på' } });
    fireEvent.click(within(tools).getByRole('button', { name: 'Skapa' }));
    const search = await screen.findByPlaceholderText('Sök i biblioteket');
    fireEvent.change(search, { target: { value: 'Helt rimligt' } });
    const addButtons = await screen.findAllByRole('button', { name: /Lägg till/ });
    fireEvent.click(addButtons[0]);
    await waitFor(() => expect(puts.some((p) => p.body.data?.collections?.[0]?.items?.length === 1)).toBe(true));
    expect(screen.getByText(/Lägg till \(1\//)).toBeTruthy();
  });

  it('Kvalitet: snabbkontroll flaggar obekräftade produktpåståenden', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Kvalitet' }));
    fireEvent.change(screen.getByLabelText('Formulering att granska'), { target: { value: 'Vi ger dig full garanti på allt.' } });
    fireEvent.click(within(tools).getByRole('button', { name: /Snabbkontroll/ }));
    expect(await screen.findByText(/Obekräftat produktpåstående/)).toBeTruthy();
  });

  it('Kvalitet: utan AI-nyckel visas ett tydligt fel och inget förslag', async () => {
    const tools = await openTools();
    fireEvent.click(within(tools).getByRole('tab', { name: 'Kvalitet' }));
    fireEvent.change(screen.getByLabelText('Formulering att granska'), { target: { value: 'Vad är det som gör dig tveksam just nu?' } });
    fireEvent.click(within(tools).getByRole('button', { name: /AI-granskning/ }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Förbättrat alternativ')).toBeNull();
  });
});

describe('Power Phrases 5.0 — Naturaliseraren', () => {
  it('visar sju tonlägen och sparar en variant som favorit utan att skriva över biblioteket', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes('/api/power-phrases/remix')) {
          return new Response(
            JSON.stringify({
              variants: ['Vad tycker du om det här?', 'Hur ser det ut för dig just nu?', 'Vad är din bild av det?'],
              rejected: 0,
              style: 'naturlig',
              model: 'test',
            }),
            { status: 200 },
          );
        }
        if (init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          puts.push({ body });
          return new Response(JSON.stringify({ data: body.data }), { status: 200 });
        }
        return new Response(JSON.stringify({ data: EMPTY }), { status: 200 });
      }),
    );
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    const remixBtn = screen.getAllByRole('button', { name: /Gör om/ })[0];
    fireEvent.click(remixBtn);
    const panel = await screen.findByLabelText(/Gör om:/);
    for (const label of ['Mer naturlig', 'Mer personlig', 'Mer avslappnad', 'Mer humoristisk', 'Mer professionell', 'Mer empatisk', 'Mer självsäker', 'Kortare och tydligare', 'Mer Oliver/Stille']) {
      expect(within(panel).getByRole('button', { name: label })).toBeTruthy();
    }
    fireEvent.click(within(panel).getByRole('button', { name: 'Mer naturlig' }));
    const favBtn = (await within(panel).findAllByRole('button', { name: 'Favoritmarkera' }))[0];
    fireEvent.click(favBtn);
    await waitFor(() => expect(puts.some((p) => (p.body.data?.own ?? []).length === 1)).toBe(true));
    const saved = puts[puts.length - 1].body.data;
    expect(saved.own[0].text).toBe('Vad tycker du om det här?');
    expect(saved.own[0].id).toMatch(/^egen-/);
    expect(saved.copies).toEqual({});
    expect(PP_LIBRARY.some((p) => p.text === 'Vad tycker du om det här?')).toBe(false);
  });
});

describe('Power Phrases 5.0 — Live Call-stöd (uppdaterad i 6.0)', () => {
  const items = compassItems([{ heading: '01. Inledning' }, { heading: '02. Skapa förståelse' }, { heading: '03. Invändningar' }]);
  const base = { items, activeIndex: 0, marked: null as number | null, onMark: () => {}, onJump: () => {} };

  it('är stängt som standard och öppnas med Samtalsstöd', async () => {
    render(<LiveCallAssist {...base} />);
    const toggle = await screen.findByRole('button', { name: /Samtalsstöd/ });
    expect(screen.queryByRole('region', { name: 'Samtalsstöd' })).toBeNull();
    fireEvent.click(toggle);
    expect(await screen.findByRole('region', { name: 'Samtalsstöd' })).toBeTruthy();
    expect(screen.getByText(/Du är i: 01\. Inledning/)).toBeTruthy();
  });

  it('stänger med knappen', async () => {
    render(<LiveCallAssist {...base} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Stäng samtalsstöd' }));
    expect(screen.queryByRole('region', { name: 'Samtalsstöd' })).toBeNull();
    expect(screen.getByRole('button', { name: /Samtalsstöd/ })).toBeTruthy();
  });

  it('manus utan numrerade avsnitt visar en tydlig text i stället för att gissa', async () => {
    render(<LiveCallAssist {...base} items={[]} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    expect(screen.getByText(/Manuset har inga numrerade avsnitt/)).toBeTruthy();
  });
});
