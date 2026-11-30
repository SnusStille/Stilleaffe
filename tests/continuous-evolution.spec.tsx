// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { Shell } from '@/components/shell';
import { FocusModeView } from '@/components/focus-mode';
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
  it('Shell houses Ask AI & Command trigger in topbar without any floating bottom-left FAB obstacle', async () => {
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

    await waitFor(() => expect(view.container.querySelector('.ll-topbar-ask-btn')).toBeTruthy());
    // Zero bottom-left floating obstacle
    expect(view.container.querySelector('.ll-ask-fab')).toBeNull();
    // Clean topbar Command trigger without .topbar-cmd-pill legacy text
    expect(view.container.querySelector('button[aria-label="Globalt kommandocenter (⌘K)"]')).toBeTruthy();

    // Clicking Topbar Ask AI opens the verified AI drawer
    fireEvent.click(view.container.querySelector('.ll-topbar-ask-btn')!);
    await waitFor(() => expect(view.container.textContent).toContain('ASK LABEL LAB · VERIFIERAD AI'));

    // Esc closes the drawer cleanly
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(view.container.querySelector('.ll-ask-drawer')).toBeNull());
  });

  it('Dashboard removes SALES RADAR & FÖRDJUPNING and organizes overview into Verktyg-style clickable tabs', async () => {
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

    await waitFor(() => expect(view.container.textContent).toContain('Översikt'));
    expect(view.container.textContent).not.toContain('SALES RADAR & FÖRDJUPNING');
    expect(view.container.textContent).not.toContain('Öppna Sales Radar');
    expect(view.container.textContent).not.toContain('SMART DAY PLANNER');
    expect(view.container.querySelector('.ll-dash-radar-drawer')).toBeNull();

    // Switch to Säljare & Händelser tab
    fireEvent.click(view.getByRole('tab', { name: /Säljare & Händelser/i }));
    await waitFor(() => expect(view.container.textContent).toContain('Säljarnas månadsstatus'));

    // Switch to Dagens prioriteringar tab
    fireEvent.click(view.getByRole('tab', { name: /Dagens prioriteringar/i }));
    await waitFor(() => expect(view.container.textContent).toContain('Dagens prioriteringar'));
  });

  it('ToolsHubPage keeps Team Digital Twin out of seller tool bar while surfacing What-If Simulator, Dagsplanerare & Fokusläge', async () => {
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

    await waitFor(() => expect(view.container.textContent).toContain('Label Lab Verktyg'));
    expect(view.container.textContent).toContain('What-If Simulator');
    expect(view.container.textContent).toContain('Dagsplanerare');
    expect(view.container.textContent).toContain('Fokusläge');
    // Seller tab bar excludes manager-only Team Digital Twin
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
  });

  it('FocusModeView renders live avg TB per sale cue, fits 68px CommandOrb3D, and guards Esc against open modals', () => {
    const onExit = vi.fn();
    const view = render(
      <FocusModeView
        displayName="Stille"
        today="2026-11-18"
        isSeller
        dailySalesTarget={7}
        dailyTbTarget={3000}
        todaySales={4}
        todayTb={2000}
        todayHours={4}
        plannedTodayHours={7.5}
        monthWorkedHours={48}
        monthPlannedHours={120}
        monthRemainingPlannedHours={72}
        hoursSourceLabel="Manuell"
        monthlyRemainingDays={8}
        monthlyNeedPerDay={5.5}
        quietMotion
        soundEnabled={false}
        onExit={onExit}
      />,
    );
    expect(view.container.textContent).toContain('Snitt-TB idag:');
    expect(view.container.textContent).toContain('500');
    const orb = view.container.querySelector('.command-orb-wrap') as HTMLElement;
    expect(orb?.style.width).toBe('68px');
    expect(orb?.style.height).toBe('68px');

    // Esc does not close Focus Mode when a modal is open
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    document.body.appendChild(modal);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).not.toHaveBeenCalled();

    modal.remove();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('Shell gates .is-focus-mode strictly to Dashboard route (/) and resets focus mode when leaving /', async () => {
    mockPathname = '/';
    const today = '2026-11-18';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: SELLER_ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
            myEntries: [],
            monthlyGoals: [],
            activity: [],
            now: `${today}T12:00:00Z`,
          }),
        ),
      ),
    );

    const view = render(
      <AppProvider user={SELLER_ME}>
        <Shell>
          <div>Dashboard body</div>
        </Shell>
      </AppProvider>,
    );

    // Toggle focus mode via F key on /
    fireEvent.keyDown(window, { key: 'f' });
    await waitFor(() => expect(view.container.querySelector('.app-shell')?.classList.contains('is-focus-mode')).toBe(true));

    // Navigating away from / ensures navigation is never trapped hidden
    mockPathname = '/tools';
    view.rerender(
      <AppProvider user={SELLER_ME}>
        <Shell>
          <div>Tools body</div>
        </Shell>
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.querySelector('.app-shell')?.classList.contains('is-focus-mode')).toBe(false));
  });
});
