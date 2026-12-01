// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import type { AuthUser, Entry, Goals } from '@/lib/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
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

let idSeq = 1;
function makeEntry(seller: string, date: string, sales: number, tbPerSale = 440): Entry {
  return {
    id: idSeq++,
    seller_username: seller,
    entry_date: date,
    sales,
    tb_sek: sales * tbPerSale,
    hours: 6.5,
    calls: 58,
    contacts: 19,
    note: null,
    rating: 4,
    mood: 'great',
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
  } as Entry;
}

function stubData(me: AuthUser, team: any[], myEntries: Entry[], now: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          me,
          team,
          myEntries,
          monthlyGoals: [],
          activity: [],
          heroBaseStatus: { configured: false, verifiedSyncedDays: 0, hasHourlyData: false, lastSyncedAt: null },
          now,
        }),
      ),
    ),
  );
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
});

describe('Intelligence Phase — Dashboard', () => {
  it('visar morgonraden med gårdagens facit, veckoläge och månadsläge för säljare', async () => {
    const today = '2026-11-26'; // torsdag
    const entries: Entry[] = [
      makeEntry('stille', '2026-11-23', 8),
      makeEntry('stille', '2026-11-24', 7),
      makeEntry('stille', '2026-11-25', 6, 400), // i går: 6 st · 2 400 kr
      makeEntry('stille', today, 4),
    ];
    stubData(
      SELLER_ME,
      [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries }],
      entries,
      `${today}T13:00:00.000Z`,
    );
    const { default: DashboardPage } = await import('@/app/(app)/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <DashboardPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.querySelector('.dash-brief')).not.toBeNull());
    const text = view.container.querySelector('.dash-brief')!.textContent!;
    expect(text).toContain('I går');
    expect(text).toContain('6 st');
    expect(text).toContain('Veckan');
    expect(text).toContain('Min månad');
    // Chefsinsikter får ALDRIG synas för säljare
    expect(view.container.textContent).not.toContain('CHEFSINSIKTER');
  });

  it('visar comeback-notis för säljare efter två svaga dagar följt av stark dag', async () => {
    const today = '2026-11-26';
    const entries: Entry[] = [
      makeEntry('stille', '2026-11-16', 8), makeEntry('stille', '2026-11-17', 9),
      makeEntry('stille', '2026-11-18', 8), makeEntry('stille', '2026-11-19', 8),
      makeEntry('stille', '2026-11-20', 8), makeEntry('stille', '2026-11-23', 7),
      makeEntry('stille', '2026-11-24', 1), makeEntry('stille', '2026-11-25', 2),
      makeEntry('stille', today, 9), // comeback idag
    ];
    stubData(
      SELLER_ME,
      [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries }],
      entries,
      `${today}T19:30:00.000Z`,
    );
    const { default: DashboardPage } = await import('@/app/(app)/page');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <DashboardPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.querySelector('.dash-form-note')).not.toBeNull());
    expect(view.container.textContent).toContain('Comeback!');
    expect(view.container.textContent).toContain('svaga dagar');
  });

  it('visar chefsinsikter för manager med täckningsvarning — aldrig som "0 sälj"', async () => {
    const today = '2026-11-26';
    const stilleEntries: Entry[] = [
      makeEntry('stille', '2026-11-24', 7), makeEntry('stille', '2026-11-25', 8), makeEntry('stille', today, 5),
    ];
    stubData(
      MANAGER_ME,
      [
        { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: stilleEntries },
        { username: 'kvist', display_name: 'Kvist', role: 'seller', goals: GOALS, entries: [] },
        { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
      ],
      [],
      `${today}T13:00:00.000Z`,
    );
    const { default: DashboardPage } = await import('@/app/(app)/page');
    const view = render(
      <AppProvider user={MANAGER_ME}>
        <DashboardPage />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('CHEFSINSIKTER'));
    // Täckningsvarning för Kvist — formulerad som saknad registrering, aldrig som nollresultat
    expect(view.container.textContent).toContain('har inte registrerat än');
    const insights = view.container.querySelector('.mgr-insights')!.textContent!;
    expect(insights).toContain('Att se över');
    // Morgonradens chefvariant visar teamets månadsläge
    const brief = view.container.querySelector('.dash-brief')!.textContent!;
    expect(brief).toContain('Månaden');
  });
});

describe('Intelligence Phase — Team-sidan (behörigheter)', () => {
  const today = '2026-11-26';
  const stilleEntries: Entry[] = [
    makeEntry('stille', '2026-11-24', 7), makeEntry('stille', '2026-11-25', 8), makeEntry('stille', today, 5),
  ];
  const teamMembers = () => [
    { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: stilleEntries },
    { username: 'kvist', display_name: 'Kvist', role: 'seller', goals: GOALS, entries: [] },
    { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
  ];

  it('manager ser chefsinsikter på Team/översikt', async () => {
    stubData(MANAGER_ME, teamMembers(), [], `${today}T13:00:00.000Z`);
    const { TeamWorkspace } = await import('@/components/team-workspace');
    const view = render(
      <AppProvider user={MANAGER_ME}>
        <TeamWorkspace defaultView="overview" />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('CHEFSINSIKTER'), { timeout: 4000 });
    expect(view.container.textContent).toContain('har inte registrerat än');
  });

  it('säljare ser ALDRIG chefsinsikter på Team/översikt', async () => {
    stubData(SELLER_ME, teamMembers(), stilleEntries, `${today}T13:00:00.000Z`);
    const { TeamWorkspace } = await import('@/components/team-workspace');
    const view = render(
      <AppProvider user={SELLER_ME}>
        <TeamWorkspace defaultView="overview" />
      </AppProvider>,
    );
    await waitFor(() => expect(view.container.textContent).toContain('RANKING'), { timeout: 4000 });
    expect(view.container.textContent).not.toContain('CHEFSINSIKTER');
    expect(view.container.querySelector('.mgr-insights')).toBeNull();
  });
});
