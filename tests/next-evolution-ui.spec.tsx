// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { LabelLabRadio } from '@/components/label-lab-radio';
import { AskLabelLabWorkspace } from '@/components/ask-label-lab';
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

function makeEntry(seller: string, date: string, sales: number, tbPerSale = 440): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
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
});

describe('Label Lab Next Evolution UI Suite', () => {
  it('LabelLabRadio renders a single official Spotify embed, preserves minimize/expand without autoplay, and auto-hides on /motivation', async () => {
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
            now: '2026-11-18T12:00:00.000Z',
          }),
        ),
      ),
    );

    mockPathname = '/';
    const view = render(
      <AppProvider user={SELLER_ME}>
        <LabelLabRadio />
      </AppProvider>,
    );
    expect(view.container.textContent).toContain('Label Lab Radio');
    expect(view.container.querySelector('.ll-radio-dock.is-pill')).toBeTruthy();

    // Trigger Spotify Embed IFrame API script error -> should fall back gracefully to official Spotify embed iframe
    const script = document.querySelector<HTMLScriptElement>('script[data-ll-spotify-api="1"]');
    expect(script).toBeTruthy();
    fireEvent.error(script!);

    // Click the compact pill to open the tiny control menu (Play/Pause, Nästa, Stopp)
    const expandBtn = view.container.querySelector('button[aria-label="Expandera Label Lab Radio"]') as HTMLButtonElement;
    expect(expandBtn).toBeTruthy();
    fireEvent.click(expandBtn);
    expect(view.container.querySelector('.ll-radio-dock.is-expanded')).toBeTruthy();
    expect(view.container.textContent).toContain('Spela');
    expect(view.container.textContent).toContain('Nästa');
    expect(view.container.textContent).toContain('Stopp');
    expect(view.container.querySelector('a[aria-label="Öppna spellistan i Spotify"]')).toBeTruthy();

    await waitFor(() => {
      const iframe = view.container.querySelector('iframe');
      expect(iframe).toBeTruthy();
      expect(iframe?.getAttribute('src')).toContain('https://open.spotify.com/embed/playlist/3SvjoGoo8opOcxKzgijuyE');
      expect(iframe?.getAttribute('src')).not.toContain('autoplay=1');
    });

    // Auto-hide on /motivation to strictly prevent duplicate Spotify embeds
    cleanup();
    mockPathname = '/motivation';
    const motView = render(
      <AppProvider user={SELLER_ME}>
        <LabelLabRadio />
      </AppProvider>,
    );
    expect(motView.container.querySelector('.ll-radio-dock')).toBeNull();
    expect(motView.container.querySelector('.ll-radio-launcher')).toBeNull();
    expect(motView.container.querySelector('iframe')).toBeNull();
  });

  it('Dashboard toggles cleanly into distraction-free Focus Mode and exits back', async () => {
    const today = '2026-11-18';
    const entries = [
      makeEntry('stille', '2026-11-10', 8, 450),
      makeEntry('stille', today, 5, 460),
    ];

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
            now: `${today}T13:00:00.000Z`,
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

    await waitFor(() => expect(view.container.textContent).toContain('Focus Mode'));
    const focusBtn = view.container.querySelector('button[aria-label="Aktivera Focus Mode"]') as HTMLButtonElement;
    expect(focusBtn).toBeTruthy();
    fireEvent.click(focusBtn);

    await waitFor(() => expect(view.container.textContent).toContain('FOCUS MODE · ARBETSSTATION'));
    expect(view.container.textContent).toContain('Återstående avtal');
    expect(view.container.textContent).toContain('Arbetade / Kvar timmar');
    expect(view.container.textContent).toContain('SAMTALSBLOCK · FOCUS SPRINT');

    const exitBtn = view.container.querySelector('button[aria-label="Lämna Focus Mode"]') as HTMLButtonElement;
    expect(exitBtn).toBeTruthy();
    fireEvent.click(exitBtn);

    await waitFor(() => expect(view.container.textContent).toContain('ÖVERSIKT'));
    expect(view.container.textContent).toContain('Hej Stille');
  });

  it('AskLabelLabWorkspace answers questions with explicit period and data provenance', async () => {
    const today = '2026-11-18';
    const entries = [
      makeEntry('stille', '2026-11-12', 7, 450),
      makeEntry('stille', today, 9, 480),
    ];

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
            now: `${today}T14:00:00.000Z`,
          }),
        ),
      ),
    );

    const view = render(
      <AppProvider user={MANAGER_ME}>
        <AskLabelLabWorkspace monthKey="2026-11" />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('ASK LABEL LAB · VERIFIERAD AI'));
    const input = view.container.querySelector('input[aria-label="Ställ en fråga till Ask Label Lab"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Vem har bäst TB idag?' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => expect(view.container.textContent).toContain('Stille leder dagens TB'));
    expect(view.container.textContent).toContain('Period:');
    expect(view.container.textContent).toContain('FAKTISK DATA');
  });

  it('SalesRadarPage switches cleanly across Digital Twin, Day Replay, Anomaly/Impact, and CRM Ops Suite', async () => {
    mockPathname = '/radar';
    const today = '2026-11-18';
    const entries = [
      makeEntry('stille', '2026-11-12', 7, 450),
      makeEntry('stille', today, 10, 490),
    ];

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
            now: `${today}T14:00:00.000Z`,
          }),
        ),
      ),
    );

    const { default: SalesRadarPage } = await import('@/app/(app)/radar/page');
    const view = render(
      <AppProvider user={MANAGER_ME}>
        <SalesRadarPage />
      </AppProvider>,
    );

    await waitFor(() => expect(view.container.textContent).toContain('Team Digital Twin'));
    const tabBtns = [...view.container.querySelectorAll('.ll-radar-tab')];
    const clickTab = (label: string) => {
      const btn = tabBtns.find((b) => b.textContent?.includes(label)) as HTMLButtonElement;
      expect(btn).toBeTruthy();
      fireEvent.click(btn);
    };

    clickTab('Team Digital Twin');
    await waitFor(() => expect(view.container.textContent).toContain('Simulerat scenario · Påverkar ej verklig data'));

    clickTab('Day Replay');
    await waitFor(() => expect(view.container.textContent).toContain('DAY REPLAY · HISTORISK TIMELINE'));

    clickTab('Anomalier & Impact');
    await waitFor(() => expect(view.container.textContent).toContain('ANOMALY DETECTOR'));
    expect(view.container.textContent).toContain('REVENUE IMPACT');

    clickTab('CRM & Ops Suite');
    await waitFor(() => expect(view.container.textContent).toContain('AUTOMATION & CRM INTELLIGENCE SUITE'));
    expect(view.container.textContent).toContain('Snabbare beslut & automatiserad vardagsanalys');
  });
});
