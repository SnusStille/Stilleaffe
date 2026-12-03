/* @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastMock = vi.fn();

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({ me: { username: 'stille', role: 'seller' }, toast: toastMock }),
}));

import { PowerPhrasesView } from '@/components/power-phrases';
import { __resetPhraseStoresForTests } from '@/lib/power-phrases-store';

const EMPTY = { own: [], recent: [], copies: {}, daily: null };

beforeEach(() => {
  window.localStorage.clear();
  __resetPhraseStoresForTests();
  toastMock.mockClear();
  // Servern svarar med användarens egna (tomma) data.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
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

describe('PowerPhrasesView', () => {
  it('visar dagens formulering, kategorier och sökfält', async () => {
    render(<PowerPhrasesView />);
    expect(await screen.findByLabelText('Dagens Power Phrase')).toBeTruthy();
    expect(screen.getByLabelText('Sök bland formuleringar')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Kategorier' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Invändningar/ })).toBeTruthy();
  });

  it('sökning på ett naturligt språkläge ger resultat och sorteringsinfo', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.change(screen.getByLabelText('Sök bland formuleringar'), { target: { value: 'kunden tycker det är dyrt' } });
    expect(await screen.findByText(/sorterade efter bäst träff/)).toBeTruthy();
  });

  it('öppnar en kategori och visar tomt läge när inget matchar', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.click(screen.getByRole('button', { name: /Avslut/ }));
    expect(await screen.findByRole('button', { name: 'Alla kategorier' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Sök bland formuleringar'), { target: { value: 'zzqxv' } });
    expect(await screen.findByText(/Inget matchar just nu/)).toBeTruthy();
  });

  it('sparar en ny egen formulering med användarnamnet från sessionen (via PUT utan username i body)', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.click(screen.getByRole('button', { name: /Ny formulering/ }));
    fireEvent.change(screen.getByLabelText('Formulering'), { target: { value: 'Min egen testformulering här.' } });
    fireEvent.click(screen.getByRole('button', { name: /Spara/ }));

    await waitFor(() => expect(toastMock).toHaveBeenCalledWith('Formuleringen är sparad.'));
    await waitFor(
      () => {
        const puts = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c: unknown[]) => (c[1] as RequestInit | undefined)?.method === 'PUT');
        expect(puts.length).toBeGreaterThan(0);
        const body = JSON.parse(String((puts[puts.length - 1][1] as RequestInit).body));
        expect(body.username).toBeUndefined();
        expect(body.data.own[0].text).toBe('Min egen testformulering här.');
      },
      { timeout: 2000 },
    );
  });

  it('visar högst 30 formuleringar åt gången och \"Visa fler\" lägger till resten', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    // Visningen börjar på filter. Behovsfrågor har 36 formuleringar, så paginering måste synas.
    fireEvent.click(screen.getByRole('button', { name: /Behovsfrågor/ }));
    const more = await screen.findByRole('button', { name: /Visa fler/ });
    const countCards = () => document.querySelectorAll('.pp-card').length;
    const before = countCards();
    expect(before).toBe(30);
    fireEvent.click(more);
    await waitFor(() => expect(countCards()).toBe(36));
    expect(screen.queryByRole('button', { name: /Visa fler/ })).toBeNull();
  });

  it('visar felmeddelande vid för kort formulering', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.click(screen.getByRole('button', { name: /Ny formulering/ }));
    fireEvent.change(screen.getByLabelText('Formulering'), { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: /Spara/ }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('minst');
  });

  it('kopiering räknas i användningsdata', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    const daily = screen.getByLabelText('Dagens Power Phrase');
    await act(async () => {
      fireEvent.click(within(daily).getByRole('button', { name: /Kopiera/ }));
    });
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith('Formuleringen är kopierad.'));
  });

  it('samtalsläge visar vägledning och ansvarsfriskrivning utan att etikettera kunden', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    const mode = screen.getByLabelText('Samtalsläge');
    fireEvent.click(within(mode).getByRole('button', { name: 'Den skeptiska' }));
    expect(await screen.findByText(/Det här är ett stöd för hur du formulerar dig/)).toBeTruthy();
    expect(screen.getByText(/Ge tid för frågor och visa underlag/)).toBeTruthy();
  });

  it('övergångar visar naturliga alternativ och byter urval', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    const section = screen.getByLabelText('Övergångar i samtalet');
    expect(within(section).getByText('Innan jag berättar mer vill jag fråga hur det ser ut för dig i dag.')).toBeTruthy();
    fireEvent.change(within(section).getByLabelText('Välj övergång'), { target: { value: 'invandning-avslut' } });
    expect(within(section).getByText(/Tack för att du lyssnade på allt det här/)).toBeTruthy();
  });

  it('utvecklingsöversikten visar en lugn startpunkt utan data', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    expect(screen.getByLabelText('Min utveckling')).toBeTruthy();
    expect(screen.getByText(/Här syns hur din vecka ser ut/)).toBeTruthy();
  });

  it('träningen startar utan att skicka något till AI förrän säljaren skriver', async () => {
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.click(screen.getByRole('button', { name: /Öppna träning/ }));
    expect(await screen.findByText(/Samtalet sparas inte/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Starta träning/ }));
    expect(await screen.findByLabelText('Ditt svar')).toBeTruthy();
    const calls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c: unknown[]) => String(c[0]).includes('/trainer'));
    expect(calls).toHaveLength(0);
  });
});
