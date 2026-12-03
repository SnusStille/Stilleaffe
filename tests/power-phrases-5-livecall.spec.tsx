// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { ScriptView } from '@/components/script-view';
import { STILLE_SCRIPT } from '@/lib/strategies';
import type { AuthUser } from '@/lib/types';
import { __resetPhraseStoresForTests } from '@/lib/power-phrases-store';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/strategies',
  useSearchParams: () => new URLSearchParams(),
}));

const ME: AuthUser = { username: 'stille', display_name: 'Stille', role: 'seller' };
const CALLMODE_KEY = 'll_callmode_v1';

beforeEach(() => {
  window.localStorage.clear();
  __resetPhraseStoresForTests();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          me: ME,
          team: [],
          myEntries: [],
          monthlyGoals: [],
          activity: [],
          now: '2026-12-01T13:00:00.000Z',
          data: { own: [], recent: [], copies: {}, daily: null },
        }),
        { status: 200 },
      ),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderScript() {
  return render(
    <AppProvider user={ME}>
      <ScriptView base={STILLE_SCRIPT} kicker="MANUS · TEST" />
    </AppProvider>,
  );
}

describe('Power Phrases 5.0 — Live Call-stöd i manusvyn', () => {
  it('syns inte utanför Samtalsläget', async () => {
    const view = renderScript();
    await waitFor(() => expect(view.container.querySelector('.script-card')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Samtalsstöd/ })).toBeNull();
  });

  it('syns i Samtalsläget, och manustexten är oförändrad när det öppnas', async () => {
    window.localStorage.setItem(CALLMODE_KEY, '1');
    const view = renderScript();
    const toggle = await screen.findByRole('button', { name: /Samtalsstöd/ });
    const bodyBefore = view.container.querySelector('.script-card')!.querySelector('.script-body')?.textContent ?? '';
    fireEvent.click(toggle);
    expect(await screen.findByRole('region', { name: 'Samtalsstöd' })).toBeTruthy();
    const bodyAfter = view.container.querySelector('.script-card')!.querySelector('.script-body')?.textContent ?? '';
    expect(bodyAfter).toBe(bodyBefore);
  });

  it('döljs under redigering så att manuset inte skyms', async () => {
    window.localStorage.setItem(CALLMODE_KEY, '1');
    renderScript();
    await screen.findByRole('button', { name: /Samtalsstöd/ });
    fireEvent.click(screen.getByRole('button', { name: /Redigera/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Samtalsstöd/ })).toBeNull());
  });
});
