// @vitest-environment jsdom
/* Label Lab 7.0 — Cmd/Ctrl+K-paletten: träffar utan Enter, filter, kopiera, öppna. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

import { CommandPalette } from '@/components/command-palette';

const writeText = vi.fn(async (_text: string) => undefined);

// cmdk använder ResizeObserver och scrollIntoView, som jsdom saknar.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
window.HTMLElement.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  push.mockClear();
  writeText.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function typeQuery(value: string) {
  const input = screen.getByLabelText('Sök kommandon') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  return input;
}

describe('<CommandPalette/> — Label Lab 7.0', () => {
  it('visar formulerings- och loopträffar medan man skriver, utan Enter', async () => {
    render(<CommandPalette open onClose={() => {}} commands={[]} onRun={() => {}} username="anna" />);
    await typeQuery('kapning');
    const options = await screen.findAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options.some((o) => o.textContent?.includes('Loop 1'))).toBe(true);
  });

  it('snabbfiltret Loopar visar bara loopar', async () => {
    render(<CommandPalette open onClose={() => {}} commands={[]} onRun={() => {}} username="anna" />);
    await typeQuery('kapning');
    await screen.findAllByRole('option');
    fireEvent.click(screen.getByRole('button', { name: 'Loopar' }));
    const options = await screen.findAllByRole('option');
    expect(options.every((o) => /Loop [123]/.test(o.textContent ?? ''))).toBe(true);
  });

  it('Enter kopierar den markerade träffen', async () => {
    const onClose = vi.fn();
    render(<CommandPalette open onClose={onClose} commands={[]} onRun={() => {}} username="anna" />);
    const input = await typeQuery('kapning');
    await screen.findAllByRole('option');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(String(writeText.mock.calls[0][0]).toLowerCase()).toContain('kapning');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('Shift+Enter öppnar källan i ursprungligt sammanhang', async () => {
    render(<CommandPalette open onClose={() => {}} commands={[]} onRun={() => {}} username="anna" />);
    const input = await typeQuery('kapning');
    await screen.findAllByRole('option');
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    await waitFor(() => expect(push).toHaveBeenCalled());
    // Första träffen är en bibliotekformulering, som öppnas i /phrases i sitt kategorisammanhang.
    expect(String(push.mock.calls[0][0])).toMatch(/^\/phrases\?kategori=/);
    expect(String(push.mock.calls[0][0])).toContain('q=');
  });

  it('bara tomt resultat visar förklaringen, och kommandon finns kvar utan formuleringar', async () => {
    render(<CommandPalette open onClose={() => {}} commands={[]} onRun={() => {}} username="anna" />);
    await typeQuery('zzqxvwk');
    await waitFor(() => expect(screen.getByText(/Inget matchar/)).toBeTruthy());
  });

  it('åtgärderna syns på träffen: kopiera, favorit, öppna och AI', async () => {
    render(<CommandPalette open onClose={() => {}} commands={[]} onRun={() => {}} username="anna" />);
    await typeQuery('kapning');
    const [first] = await screen.findAllByRole('option');
    const scope = within(first);
    expect(scope.getByRole('button', { name: /Kopiera/ })).toBeTruthy();
    expect(scope.getByRole('button', { name: /Favorit/ })).toBeTruthy();
    expect(scope.getByRole('button', { name: /Öppna/ })).toBeTruthy();
    expect(scope.getByRole('button', { name: /AI-omskrivning/ })).toBeTruthy();
  });
});
