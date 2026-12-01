// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { Shell } from '@/components/shell';
import type { AuthUser, Entry, Goals } from '@/lib/types';

let mockPathname = '/';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/components/charts/echarts-view', () => ({
  EChartsView: ({ height = 240 }: { height?: number }) => (
    <div data-testid="mock-echarts" style={{ height }} />
  ),
}));

const SELLER_ME: AuthUser = { username: 'stille', display_name: 'Stille', role: 'seller' };
const MANAGER_ME: AuthUser = { username: 'affe', display_name: 'Andreen', role: 'manager' };

const GOALS: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
  planned_hours: 120,
};

function makeEntry(seller: string, date: string, sales: number, tbPerSale = 450): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: seller,
    entry_date: date,
    sales,
    tb_sek: sales * tbPerSale,
    hours: 6.5,
    calls: 54,
    contacts: 18,
    note: null,
    rating: 4,
    mood: 'great',
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
  };
}

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 640; } });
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
  mockPathname = '/';
  localStorage.clear();
});

describe('Label Lab Continuous Evolution Invariants', () => {
  it('Shell topbar houses HeroBase03 status pill & Command trigger without Ask AI, Focus Mode or floating FAB', async () => {
    const today = '2026-11-18';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [makeEntry('stille', today, 4)] }],
            myEntries: [makeEntry('stille', today, 4)],
            monthlyGoals: [],
            activity: [],
            heroBaseStatus: { configured: false, verifiedSyncedDays: 0, hasHourlyData: false, lastSyncedAt: null },
            now: `${today}T12:00:00Z`,
          }),
        ),
      ),
    );

    const view = render(
      <AppProvider user={SELLER_ME}>
        <Shell>
          <div>Arbetsyta</div>
        </Shell>
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.querySelector('.topbar-hb-pill')).toBeTruthy());
    expect(view.container.querySelector('.topbar-hb-pill')?.textContent).toContain('HEROBASE03 · NOT CONNECTED');
    expect(view.container.querySelector('.ll-ask-fab')).toBeNull();
    expect(view.container.querySelector('.ll-topbar-ask-btn')).toBeNull();
    expect(view.container.querySelector('.ll-topbar-focus-btn')).toBeNull();
    expect(view.container.querySelector('button[aria-label="Globalt kommandocenter (⌘K)"]')).toBeTruthy();

    // Pressing F or A never traps Shell in focus mode or opens legacy AI drawer
    fireEvent.keyDown(window, { key: 'f' });
    expect(view.container.querySelector('.app-shell')?.classList.contains('is-focus-mode')).toBe(false);
    fireEvent.keyDown(window, { key: 'a' });
    expect(view.container.querySelector('.ll-ask-drawer')).toBeNull();
  });

  it('Dashboard renders an immediate control center answering personal progress, team pace, daily requirement, remaining target, and leader', async () => {
    const today = '2026-11-18';
    const entries = [makeEntry('stille', '2026-11-12', 7), makeEntry('stille', today, 5)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [
              { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries },
              { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
            ],
            myEntries: entries,
            monthlyGoals: [],
            activity: [],
            now: `${today}T13:00:00Z`,
          }),
        ),
      ),
    );

    const { default: DashboardPage } = await import('@/app/(app)/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <DashboardPage />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('KONTROLLCENTRAL'));
    expect(view.container.textContent).toContain('DAGENS MÅL');
    expect(view.container.textContent).toContain('DAGENS PRESTATION');
    expect(view.container.textContent).toContain('SÄLJTAKT');
    expect(view.container.textContent).toContain('TEAMETS UPPDRAG');
    expect(view.container.textContent).toContain('MIN MÅNAD');
    expect(view.container.textContent).toContain('VEM LEDER');
    expect(view.container.textContent).toContain('Leaderboard');
    expect(view.container.textContent).not.toContain('SALES RADAR & FÖRDJUPNING');
    expect(view.container.textContent).not.toContain('Totalt idag');
  });

  it('ToolsHubPage keeps Team Digital Twin out of seller tool bar and removes Focus Mode / Ask AI tabs', async () => {
    mockPathname = '/tools';
    const today = '2026-11-18';
    const entries = [makeEntry('stille', '2026-11-10', 8), makeEntry('stille', today, 6)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [
              { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries },
              { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
            ],
            myEntries: entries,
            monthlyGoals: [],
            activity: [],
            now: `${today}T14:00:00Z`,
          }),
        ),
      ),
    );

    const { default: ToolsHubPage } = await import('@/app/(app)/tools/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <ToolsHubPage />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('Verktyg'));
    expect(view.container.textContent).toContain('What-If Simulator');
    expect(view.container.textContent).toContain('Dagsplanerare');
    expect(view.container.textContent).not.toContain('Fokusläge');
    expect(view.container.textContent).not.toContain('Fråga Label Lab AI');

    const tabsText = [...view.container.querySelectorAll('.ll-radar-tab')].map((b) => b.textContent).join(' | ');
    expect(tabsText).not.toContain('Team Digital Twin');

    const plannerBtn = [...view.container.querySelectorAll('.ll-radar-tab')].find((b) => b.textContent?.includes('Dagsplanerare')) as HTMLButtonElement;
    expect(plannerBtn).toBeTruthy();
    fireEvent.click(plannerBtn);
    await waitFor(() => expect(view.container.textContent).toContain('SMART DAY PLANNER'));
  });

  it('SettingsPage puts technical HeroBase03 and System Database details inside collapsible disclosure cards', async () => {
    mockPathname = '/settings';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('/api/herobase/status')) {
          return new Response(JSON.stringify({ configured: false, tablesReady: true, baseUrl: 'https://hb.example', sellers: [], userMap: [], syncRuns: [] }));
        }
        if (u.includes('/api/health')) {
          return new Response(JSON.stringify({ ok: true, db: 'ok' }));
        }
        return new Response(
          JSON.stringify({
            me: MANAGER_ME,
            team: [{ username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] }],
            myEntries: [],
            monthlyGoals: [],
            activity: [],
            now: '2026-11-18T12:00:00Z',
          }),
        );
      }),
    );

    const { default: SettingsPage } = await import('@/app/(app)/settings/page');
    const view = render(
      <AppProvider user={MANAGER_ME}>
        <SettingsPage />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('Automatisk synk & telemetri'));
    const disclosures = [...view.container.querySelectorAll('details.ll-disclosure')];
    expect(disclosures.length).toBe(2);
    expect(disclosures.every((d) => !d.hasAttribute('open'))).toBe(true);
    expect(view.container.querySelector('#herobase')).toBeTruthy();
  });
});
