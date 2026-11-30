// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { AppProvider } from '@/components/app-provider';
import { WhatIfSimulator } from '@/components/what-if-simulator';
import type { AuthUser, Entry, Goals } from '@/lib/types';

vi.mock('next/navigation', () => ({
  usePathname: () => '/radar',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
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

function makeEntry(date: string, sales: number, hours = 6): Entry {
  return {
    id: Number(date.replace(/-/g, '')),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 450,
    hours,
    calls: 50,
    contacts: 18,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
  };
}

describe('Label Lab Calm Radar & Verktyg UI', () => {
  it('SalesRadarPage renders an uncluttered radar overview without 3D claims and max 3 focus signals', async () => {
    const today = '2026-11-15';
    const entries = [makeEntry('2026-11-10', 8, 6), makeEntry('2026-11-12', 7, 6)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            me: MANAGER_ME,
            team: [
              { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries },
              { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
            ],
            myEntries: [],
            monthlyGoals: [],
            activity: [],
            now: `${today}T12:00:00.000Z`,
          }),
        ),
      ),
    );

    const { default: SalesRadarPage } = await import('@/app/(app)/radar/page');
    const mgrView = render(<AppProvider user={MANAGER_ME}><SalesRadarPage /></AppProvider>);
    await waitFor(() => expect(mgrView.container.textContent).toContain('RADAR'));
    expect(mgrView.container.textContent).toContain('Tydlig lägesbild i 6 dimensioner');
    expect(mgrView.container.textContent).not.toContain('3D');
    expect(mgrView.container.textContent).not.toContain('Öppna Verktyg');
    expect(mgrView.container.textContent).toContain('Fokus just nu');
    expect(mgrView.container.querySelectorAll('article').length).toBeLessThanOrEqual(3);
    expect(mgrView.container.querySelector('.radar-hero-card')).toBeTruthy();
    expect(mgrView.container.querySelector('.command-orb-wrap')).toBeTruthy();
    expect(mgrView.container.textContent).not.toContain('MANAGER LENS');
    expect(mgrView.container.textContent).not.toContain('COMMAND CENTER');
    expect(mgrView.container.textContent).not.toContain('SELLER DNA');
    cleanup();
    vi.unstubAllGlobals();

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
            now: `${today}T12:00:00.000Z`,
          }),
        ),
      ),
    );

    const sellerView = render(<AppProvider user={SELLER_ME}><SalesRadarPage /></AppProvider>);
    await waitFor(() => expect(sellerView.container.textContent).toContain('RADAR'));
    expect(sellerView.container.querySelectorAll('article').length).toBeLessThanOrEqual(3);
    cleanup();
    vi.unstubAllGlobals();
  });

  it('WhatIfSimulator updates Hours & Capacity projection live without overwriting real results', () => {
    const view = render(
      <WhatIfSimulator
        defaultCallsPerDay={50}
        defaultContactRatePct={35}
        defaultConversionPct={30}
        defaultAvgTb={450}
        workdays={20}
        salesTarget={100}
        tbTarget={45000}
        actualSales={40}
        actualTb={18000}
        defaultRemainingWorkdays={10}
        defaultFutureHours={60}
        defaultDealsPerHour={1.0}
      />,
    );

    expect(view.container.textContent).toContain('Timmar & Kapacitet');
    expect(view.container.textContent).toContain('100 / 100 sälj');
    const sliders = view.container.querySelectorAll('input[type="range"]');
    expect(sliders.length).toBe(4);
    fireEvent.change(sliders[0], { target: { value: '80' } });
    expect(view.container.textContent).toContain('120 / 100 sälj');
    cleanup();
  });

  it('CommandOrb3D renders crisp SVG telemetry without WebGL/Three.js overhead', async () => {
    const { CommandOrb3D } = await import('@/components/three/command-orb');
    const view = render(<CommandOrb3D quiet={false} score={84} />);
    expect(view.container.querySelector('svg.command-orb-svg')).toBeTruthy();
    expect(view.container.querySelector('canvas')).toBeNull();
    expect(() => view.unmount()).not.toThrow();
  });

  it('TelemetryCore3D renders goal-hit SVG ring and SpotlightSurface renders crisp optical glass rim', async () => {
    const { TelemetryCore3D } = await import('@/components/three/telemetry-core-3d');
    const { SpotlightSurface } = await import('@/components/experience-primitives');

    const core = render(<TelemetryCore3D quiet score={105} size={84} />);
    expect(core.container.querySelector('.telemetry-core-wrap.goal-hit')).toBeTruthy();
    expect(core.container.querySelector('svg.command-orb-svg')).toBeTruthy();
    cleanup();

    const surface = render(
      <SpotlightSurface className="card" beam>
        <span>Innehåll</span>
      </SpotlightSurface>,
    );
    expect(surface.container.querySelector('.ll-glass-rim')).toBeTruthy();
    expect(surface.container.querySelector('.ll-border-beam')).toBeNull();
    expect(surface.container.textContent).toContain('Innehåll');
    cleanup();
  });
});
