// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '@/components/app-provider';
import { EntryForm } from '@/components/entry-form';
import { TrendChart } from '@/components/charts';
import { CommandPalette } from '@/components/command-palette';
import { ConversionFunnelCard } from '@/components/conversion-funnel';
import { DailySalesRhythmCard } from '@/components/daily-rhythm';
import { DailyFocusSection } from '@/components/daily-focus';
import { AnimatedNumber } from '@/components/animated-number';
import { AiCoachPrism } from '@/components/platinum-backdrop';
import DashboardPage from '@/app/(app)/page';
import MonthPage from '@/app/(app)/month/page';
import HistoryPage from '@/app/(app)/history/page';
import AiCoachPage from '@/app/(app)/ai-coach/page';
import TeamPage from '@/app/(app)/team/page';
import TeamStatsPage from '@/app/(app)/team/stats/page';
import TeamChatPage from '@/app/(app)/team/chat/page';
import SettingsPage from '@/app/(app)/settings/page';
import LoginPage from '@/app/login/page';
import { HourlyPerformanceCard } from '@/components/hourly-heatmap';
import { MonthlyForecastCard } from '@/components/monthly-forecast';
import { TeamVsMeCard } from '@/components/team-vs-me';
import { SwedenJerseysStage } from '@/components/three/sweden-jerseys';
import { KpiSparkCard } from '@/components/kpi-spark-card';
import { GoalGauge } from '@/components/goal-gauge';
import { NotificationCenter } from '@/components/notification-center';
import { computeAdaptiveFunnel, computeMonthlyForecast, computeTeamVsMe } from '@/lib/analytics';
import { buildCommands, commandsFor } from '@/lib/command';
import { FALLBACK_USERS } from '@/lib/users';
import { todayISO, type Entry, type Goals } from '@/lib/calc';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => '/',
}));

const GOALS: Goals = { daily_sales: 7, daily_tb: 3000, weekly_sales: 35, weekly_tb: 15000, monthly_sales: 140, monthly_tb: 60000 };
const ME = { username: 'stille', display_name: 'Stille', role: 'seller' as const };

function entry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 400,
    hours: null,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    ...extra,
  };
}

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 400; } });
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as any;
  }
});

afterEach(() => cleanup());

describe('<TrendChart/>', () => {
  it('draws one line per contiguous segment and breaks on missing days', () => {
    const { container } = render(
      <TrendChart points={[{ label: 'mån', value: 3 }, { label: 'tis', value: null }, { label: 'ons', value: 5 }, { label: 'tor', value: 7 }]} goal={5} height={160} />,
    );
    const svg = container.querySelector('svg')!;
    expect(svg).toBeTruthy();
    const lines = [...svg.querySelectorAll('path[fill="none"]')];
    expect(lines).toHaveLength(2);
    expect(svg.textContent).toContain('Mål 5');
    expect(container.querySelectorAll('circle').length).toBe(3);
  });

  it('shows a tooltip with the hovered value', () => {
    const { container } = render(<TrendChart points={[{ label: 'mån', value: 2 }, { label: 'tis', value: 8 }]} height={160} />);
    const svg = container.querySelector('svg')!;
    fireEvent.mouseMove(svg, { clientX: 400, clientY: 50 });
    expect(container.querySelector('.chart-tip')?.textContent).toContain('8');
  });
});

describe('<EntryForm/> inside the app', () => {
  function setup() {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => {
        if (url === '/api/data') {
          return {
            me: ME,
            team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
            myEntries: [entry('2026-11-20', 4, { tags: ['ny kund'] })],
            monthlyGoals: [],
            activity: [],
            now: todayISO(),
          };
        }
        return { ok: true };
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('stepper, split helper, tag suggestions and two-step delete work', async () => {
    const fetchMock = setup();
    const onSaved = vi.fn();
    render(
      <AppProvider user={ME}>
        <EntryForm initial={entry('2026-11-20', 4, { id: 7 })} onSaved={onSaved} onCancel={() => {}} />
      </AppProvider>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/data', expect.anything()));
    const plus = screen.getByLabelText('Öka med 1');
    await act(async () => { fireEvent.click(plus); });
    await act(async () => { fireEvent.click(plus); });
    const salesInput = screen.getByLabelText('Antal sälj') as HTMLInputElement;
    expect(salesInput.value).toBe('6');
    fireEvent.click(screen.getByText('Allt → Konsumentkollen'));
    expect((screen.getByLabelText(/Konsumentkollen — sälj/) as HTMLInputElement).value).toBe('6');
    fireEvent.click(screen.getByText('Ta bort'));
    expect(screen.getByText('Tryck igen för att ta bort')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText('Tryck igen för att ta bort')); });
    const post = fetchMock.mock.calls.find(([u, i]) => u === '/api/entries' && (i as any)?.method === 'POST');
    expect(JSON.parse((post![1] as any).body)).toEqual({ action: 'delete', id: 7 });
    expect(onSaved).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('forbids saving when Brandkollen + Konsumentkollen exceeds total sales', async () => {
    setup();
    render(
      <AppProvider user={ME}>
        <EntryForm date="2026-11-21" onSaved={() => {}} onCancel={() => {}} />
      </AppProvider>,
    );
    fireEvent.change(screen.getByLabelText('Antal sälj'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Brandkollen — sälj/), { target: { value: '5' } });
    fireEvent.click(screen.getByText('Spara registrering'));
    expect(await screen.findByText(/Summan får inte överstiga totalt antal sälj/i)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe('<CommandPalette/>', () => {
  it('filters, navigates with the keyboard and runs on Enter', () => {
    const onRun = vi.fn();
    const commands = commandsFor(buildCommands(), 'seller');
    render(<CommandPalette open onClose={() => {}} commands={commands} onRun={onRun} />);
    const input = screen.getByLabelText('Sök kommandon') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'julkalender' } });
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThanOrEqual(1);
    expect(options[0].textContent).toContain('Julkalendern');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ action: expect.objectContaining({ type: 'navigate', href: '/advent' }) }));
    cleanup();
    render(<CommandPalette open onClose={() => {}} commands={commands} onRun={onRun} />);
    const input2 = screen.getByLabelText('Sök kommandon');
    fireEvent.change(input2, { target: { value: 'zzzz' } });
    expect(screen.getByText(/Inget matchar/)).toBeTruthy();
  });
});

describe('<SwedenJerseysStage/> & Smart Analytics Components', () => {
  it('renders jerseys cleanly with SVG fallback when WebGL is absent and allows player selection + flip', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const onSelectUser = vi.fn();
    render(<SwedenJerseysStage selectedUser="stille" onSelectUser={onSelectUser} />);
    expect(screen.getByLabelText('Välj FREDLAND')).toBeTruthy();
    expect(screen.getByLabelText('Välj STILLE')).toBeTruthy();
    expect(screen.getByLabelText('Välj ANDREEN')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Välj ANDREEN'));
    expect(onSelectUser).toHaveBeenCalledWith('affe');
    fireEvent.click(screen.getByText('Vänd fram'));
    expect(screen.getByText('Visa rygg')).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('<ConversionFunnelCard/> hides missing calls/contacts stages honestly and renders full funnel when data exists', () => {
    const empty = computeAdaptiveFunnel([entry('2026-11-20', 4)]);
    const { rerender } = render(<ConversionFunnelCard funnel={empty} />);
    expect(screen.getByText(/Inga samtals- eller kontaktdata loggade/i)).toBeTruthy();

    const full = computeAdaptiveFunnel([entry('2026-11-20', 6, { calls: 60, contacts: 24 })]);
    rerender(<ConversionFunnelCard funnel={full} />);
    expect(screen.getByText('Samtal')).toBeTruthy();
    expect(screen.getByText('Kontakter')).toBeTruthy();
    expect(screen.getByText('Avslut (sälj)')).toBeTruthy();
    expect(screen.getByText(/TB \/ samtal:/i)).toBeTruthy();

    const answeredOnly = computeAdaptiveFunnel([entry('2026-11-20', 6, { calls: 60, answered_calls: 30 })]);
    rerender(<ConversionFunnelCard funnel={answeredOnly} />);
    expect(screen.getByText('Besvarade samtal')).toBeTruthy();
  });

  it('<HourlyPerformanceCard/> shows honest waiting message without hourly timestamps and filters Team vs Seller + Konv.%', () => {
    const rows = [
      entry('2026-11-23', 5),
      entry('2026-11-24', 3, { seller_username: 'fredland' }),
    ];
    const { rerender } = render(
      <HourlyPerformanceCard
        teamEntries={rows}
        sellers={[
          { username: 'stille', display_name: 'Stille' },
          { username: 'fredland', display_name: 'Fredland' },
        ]}
        today="2026-11-25"
        dailyGoalSales={7}
      />,
    );
    expect(screen.getByText(/Kräver timstämplar från HeroBase03/i)).toBeTruthy();
    const filter = screen.getByLabelText('Filtrera heatmap på lag eller säljare') as HTMLSelectElement;
    fireEvent.change(filter, { target: { value: 'stille' } });
    expect(screen.getByText(/Heatmap · Stille/)).toBeTruthy();

    rerender(
      <HourlyPerformanceCard
        teamEntries={[
          entry('2026-11-23', 4, {
            hourly_sales: {
              '09': { calls: 20, contacts: 10, sales: 2 },
              '14': { calls: 10, contacts: 4, sales: 2 },
            },
          }),
        ]}
        sellers={[{ username: 'stille', display_name: 'Stille' }]}
        today="2026-11-25"
        dailyGoalSales={7}
      />,
    );
    expect(screen.getByText(/FM 2 vs EM 2 sälj/)).toBeTruthy();
    fireEvent.click(screen.getByText('Konv.%'));
    expect(screen.getByText('20%')).toBeTruthy();
  });

  it('<TeamVsMeCard/> compares personal vs team average honestly', () => {
    const summary = computeTeamVsMe({
      subjectUsername: 'stille',
      start: '2026-11-01',
      end: '2026-11-30',
      members: [
        { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [entry('2026-11-10', 12, { hours: 6 })] },
        { username: 'emma', display_name: 'Emma', role: 'seller', goals: GOALS, entries: [entry('2026-11-10', 8, { hours: 4 })] },
      ],
    });
    render(<TeamVsMeCard summary={summary} monthLabelText="November 2026" targetSales={140} />);
    expect(screen.getByText('+20% mot teamsnitt')).toBeTruthy();
    expect(screen.getByText('Placering #1 av 2')).toBeTruthy();
  });

  it('<MonthlyForecastCard/> renders current -> projected · target cleanly and toggles scope', () => {
    const personalEntries = Array.from({ length: 14 }, (_, i) => entry(`2026-11-${String(i + 2).padStart(2, '0')}`, i < 4 ? 3 : 2));
    // 4*3 + 10*2 = 32 sold across 14 workdays of 21 -> ~48 projected vs target 50
    const personalForecast = computeMonthlyForecast({
      entries: personalEntries,
      currentSales: 32,
      currentTb: 14400,
      targetSales: 50,
      targetTb: 25000,
      elapsedWorkdays: 14,
      totalWorkdays: 21,
      remainingWorkdays: 7,
    });
    const teamForecast = computeMonthlyForecast({
      entries: personalEntries,
      currentSales: 64,
      currentTb: 28800,
      targetSales: 100,
      targetTb: 50000,
      elapsedWorkdays: 14,
      totalWorkdays: 21,
      remainingWorkdays: 7,
    });

    render(
      <MonthlyForecastCard
        teamForecast={teamForecast}
        personalForecast={personalForecast}
        personalLabel="Stille"
        monthLabelText="November 2026"
        defaultScope="personal"
      />,
    );
    expect(screen.getByText('32')).toBeTruthy();
    expect(screen.getByText('48')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('~48')).toBeTruthy();
    expect(screen.getByText('I fas med mål')).toBeTruthy();
    fireEvent.click(screen.getByText('Lag'));
    expect(screen.getByText('64')).toBeTruthy();
    expect(screen.getByText('96')).toBeTruthy();
    expect(screen.getByText('100')).toBeTruthy();
    expect(screen.getByText('~96')).toBeTruthy();
  });

  it('<DailySalesRhythmCard/> plots real hourly bars, reveals peak hour and switches Idag / Period', () => {
    const todayRow = entry('2026-11-25', 3, {
      hourly_sales: {
        '09': { calls: 10, contacts: 4, sales: 1 },
        '14': { calls: 14, contacts: 7, sales: 2 },
      },
    });
    const prevRow = entry('2026-11-24', 5, {
      hourly_sales: {
        '10': { calls: 16, contacts: 8, sales: 5 },
      },
    });

    render(
      <DailySalesRhythmCard
        todayEntries={[todayRow]}
        periodEntries={[todayRow, prevRow]}
        periodLabel="Nov"
      />,
    );
    expect(screen.getByText('kl 14:00–15:00')).toBeTruthy();
    expect(screen.getByText('FM 33% · EM 67%')).toBeTruthy();
    fireEvent.click(screen.getByText('Nov'));
    expect(screen.getByText('kl 10:00–11:00')).toBeTruthy();
    expect(screen.getByText('FM 75% · EM 25%')).toBeTruthy();
  });

  it('<DailyFocusSection/> renders saved focus and lets user edit without duplicate prompt', async () => {
    const today = todayISO();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        me: ME,
        team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
        myEntries: [],
        monthlyGoals: [],
        activity: [],
        dailyFocusToday: {
          id: 10,
          username: 'stille',
          focus_date: today,
          sales_target: 7,
          tb_target: 3000,
          goal_text: 'Nå 7 avslut innan 16:30',
          focus_area: 'Avslutsfrekvens',
          reminders_muted: false,
        },
        now: today,
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <AppProvider user={ME}>
        <DailyFocusSection todaySales={3} todayTb={1200} defaultSalesTarget={7} defaultTbTarget={3000} />
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText('Sparad för idag')).toBeTruthy());
    expect(screen.getAllByText('Avslutsfrekvens').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('3 / 7')).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('<AnimatedNumber/> and <AiCoachPrism/> render cleanly in quiet/JSDOM fallback mode', () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ me: ME, team: [], myEntries: [], monthlyGoals: [], activity: [], now: todayISO() }) }));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(
      <AppProvider user={ME}>
        <AnimatedNumber value={42} />
        <AiCoachPrism quiet />
      </AppProvider>,
    );
    expect(container.textContent).toContain('42');
    expect(container.querySelector('.ai-prism-svg')).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('mounts every Platinum page cleanly in JSDOM with zero client errors', async () => {
    const today = todayISO();
    const curMonth = today.slice(0, 7);
    const dataPayload = {
      me: ME,
      team: [
        { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [entry(today, 5, { calls: 40, contacts: 14, hours: 6 })] },
        { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
      ],
      myEntries: [entry(today, 5, { calls: 40, contacts: 14, hours: 6 })],
      monthlyGoals: [{ month_key: curMonth, scope: 'team', username: '', sales_target: 140, tb_target: 60000, goal_note: 'Kör hårt' }],
      activity: [],
      dailyFocusToday: {
        id: 1,
        username: 'stille',
        focus_date: today,
        sales_target: 7,
        tb_target: 3000,
        goal_text: '7 starka avslut',
        focus_area: 'Avslutsfrekvens',
        reminders_muted: false,
      },
      dailyFocusHistory: [],
      chatUnreadCount: 1,
      now: today,
    };
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => {
        if (url === '/api/chat') {
          return {
            messages: [{ id: 1, sender_username: 'affe', sender_name: 'Andreen', sender_role: 'manager', body: 'Hej laget!', reply_to_id: null, reactions: {}, created_at: new Date().toISOString() }],
            presence: [{ username: 'stille', display_name: 'Stille', role: 'seller', online: true, typing: false, last_seen_at: new Date().toISOString(), last_read_id: 0 }],
            unreadCount: 1,
            lastReadId: 0,
            muted: false,
          };
        }
        if (url === '/api/account/password') return { provider: 'env-secret', email: 'stille@labellab.local' };
        if (url === '/api/health') return { ok: true, db: 'ok' };
        return dataPayload;
      },
    }));
    vi.stubGlobal('fetch', fetchMock);
    window.HTMLElement.prototype.scrollIntoView = vi.fn();

    for (const [label, Comp] of [
      ['Dashboard', DashboardPage],
      ['Month', MonthPage],
      ['History', HistoryPage],
      ['AiCoach', AiCoachPage],
      ['Team', TeamPage],
      ['TeamStats', TeamStatsPage],
      ['TeamChat', TeamChatPage],
      ['Settings', SettingsPage],
    ] as const) {
      const { container } = render(
        <AppProvider user={ME}>
          <Comp />
        </AppProvider>,
      );
      await waitFor(() => expect(container.textContent?.length, label).toBeGreaterThan(20));
      cleanup();
    }
    vi.unstubAllGlobals();
  });
});

describe('Platinum Refinement 2.0 invariants', () => {
  it('uses Andreen as display name for affe in fallback users', () => {
    expect(FALLBACK_USERS.find((u) => u.username === 'affe')?.display_name).toBe('Andreen');
  });

  it('<LoginPage/> uses click-only account selection without a typed username input and submits affe when Andreen is clicked', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ user: { username: 'affe', display_name: 'Andreen', role: 'manager' } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<LoginPage />);
    expect(container.querySelector('input#username')).toBeNull();
    expect(screen.getByRole('radio', { name: /Fredland/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Stille/ })).toBeTruthy();
    const andreenBtn = screen.getByRole('radio', { name: /Andreen/ });
    expect(andreenBtn).toBeTruthy();
    await act(async () => { fireEvent.click(andreenBtn); });
    const pwInput = screen.getByLabelText(/Lösenord/) as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: 'Secret123!' } });
    await act(async () => {
      fireEvent.submit(pwInput.closest('form')!);
    });
    const loginCall = fetchMock.mock.calls.find(([u]) => u === '/api/login');
    expect(loginCall).toBeTruthy();
    expect(JSON.parse((loginCall![1] as RequestInit).body as string)).toEqual({
      username: 'affe',
      password: 'Secret123!',
    });
    vi.unstubAllGlobals();
  });

  it('Dashboard omits Senaste puls, Month omits duplicate Registrerade dagar table, and History renders clean emoji-free rows with dedicated Anteckning column and discreet empty Daily Focus archive', async () => {
    const today = todayISO();
    const curMonth = today.slice(0, 7);
    const prevD = new Date(`${curMonth}-15T12:00:00Z`);
    prevD.setUTCMonth(prevD.getUTCMonth() - 1);
    const prevMonth = prevD.toISOString().slice(0, 7);
    const histDate = `${prevMonth}-10`;

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        me: ME,
        team: [
          {
            username: 'stille',
            display_name: 'Stille',
            role: 'seller',
            goals: GOALS,
            entries: [
              entry(today, 4, { mood: 'fire', note: 'Idag text' }),
              entry(histDate, 6, { mood: 'fire', note: 'Kanonbra kundsamtal med tydligt avslut', hours: 7, calls: 38 }),
            ],
          },
          { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
        ],
        myEntries: [
          entry(today, 4, { mood: 'fire', note: 'Idag text' }),
          entry(histDate, 6, { mood: 'fire', note: 'Kanonbra kundsamtal med tydligt avslut', hours: 7, calls: 38 }),
        ],
        monthlyGoals: [],
        activity: [],
        dailyFocusToday: null,
        dailyFocusHistory: [],
        now: today,
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    // 1. Dashboard: no Senaste puls
    const dash = render(<AppProvider user={ME}><DashboardPage /></AppProvider>);
    await waitFor(() => expect(dash.container.textContent).toContain('Idag'));
    expect(dash.container.textContent).not.toContain('Senaste puls');
    expect(dash.container.textContent).not.toContain('Senaste registrerade dagarna');
    cleanup();

    // 2. Month: simplified workspace tabs (Resultat & TB / Personlig analys & DNA), without removed Historik, Mina mål, or CSV header controls
    const monthView = render(<AppProvider user={ME}><MonthPage /></AppProvider>);
    await waitFor(() => expect(monthView.container.textContent).toContain('Resultat & TB'));
    expect(monthView.container.textContent).toContain('Personlig analys & DNA');
    expect(monthView.container.textContent).not.toContain('Registrerade dagar i ');
    expect(monthView.container.querySelectorAll('a[href="/history"]').length).toBe(0);
    expect(monthView.container.querySelectorAll('a[href="/goals"]').length).toBe(0);
    expect(monthView.container.textContent).not.toContain('CSV');
    fireEvent.click(monthView.getByRole('tab', { name: 'Personlig analys & DNA' }));
    await waitFor(() => expect(monthView.container.textContent).toContain('Öppna What-If Simulator'));
    cleanup();

    // 3. History: clean columns (Datum, Sälj, TB, Timmar, Anteckning, Redigera), zero mood emojis, zero Historisk resultatutveckling & zero Daily Focus-arkiv
    const histView = render(<AppProvider user={ME}><HistoryPage /></AppProvider>);
    await waitFor(() => expect(histView.container.textContent).toContain('Kanonbra kundsamtal med tydligt avslut'));
    expect(histView.container.textContent).toContain('Registrerade dagar');
    expect(histView.container.textContent).not.toContain('Historisk resultatutveckling');
    expect(histView.container.textContent).not.toContain('Daily Focus-arkiv');
    expect(histView.container.textContent).not.toContain('0 sparade dagar');
    for (const emoji of ['🔥', '🙂', '😐', '😴', '😫']) {
      expect(histView.container.textContent).not.toContain(emoji);
    }
    vi.unstubAllGlobals();
  });

  it('enforces Continuous Evolution workspace rules across Dashboard, Team, AI Coach, Team Chat & WhatIfSimulator', async () => {
    const today = '2026-11-18';
    const ME = { username: 'stille', display_name: 'Stille', role: 'seller' as const };
    const MANAGER = { username: 'affe', display_name: 'Andreen', role: 'manager' as const };
    const { default: DashboardPage } = await import('@/app/(app)/page');
    const { default: TeamPage } = await import('@/app/(app)/team/page');
    const { default: AiCoachPage } = await import('@/app/(app)/ai-coach/page');
    const { default: TeamChatPage } = await import('@/app/(app)/team/chat/page');
    const { WhatIfSimulator } = await import('@/components/what-if-simulator');

    const sellerEntries = [
      {
        id: 1,
        seller_username: 'stille',
        entry_date: '2026-11-17',
        sales: 5,
        tb_sek: 2500,
        hours: 5,
        mood: 'great',
        rating: 4,
        tags: [],
        note: 'PRIVAT SÄLJARNOTIS',
      },
      {
        id: 2,
        seller_username: 'stille',
        entry_date: today,
        sales: 3,
        tb_sek: 1500,
        hours: 3,
        mood: 'ok',
        rating: 3,
        tags: [],
        note: '',
      },
    ];

    const payload = {
      me: ME,
      team: [
        {
          username: 'stille',
          display_name: 'Stille',
          role: 'seller',
          goals: { daily_sales: 6, daily_tb: 3000, weekly_sales: 30, weekly_tb: 15000, monthly_sales: 120, monthly_tb: 60000 },
          entries: sellerEntries.map(({ note: _n, rating: _r, mood: _m, tags: _t, ...pub }) => pub),
        },
        {
          username: 'affe',
          display_name: 'Andreen',
          role: 'manager',
          goals: { daily_sales: 6, daily_tb: 3000, weekly_sales: 30, weekly_tb: 15000, monthly_sales: 120, monthly_tb: 60000 },
          entries: [],
        },
      ],
      myEntries: sellerEntries,
      monthlyGoals: [{ id: 1, month_key: '2026-11', scope: 'team', username: '', sales_target: 120, tb_target: 60000, goal_note: 'Fokus på avslut i november' }],
      activity: [
        { id: 101, actor_username: 'stille', actor_name: 'Stille', event: 'entry_new', payload: { entry_date: today, sales: 3 }, created_at: new Date().toISOString() },
      ],
      dailyFocusToday: null,
      dailyFocusHistory: [],
      chatUnreadCount: 2,
      now: today,
    };

    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/chat')) {
        return new Response(JSON.stringify({
          messages: [
            { id: 1, sender_username: 'stille', sender_name: 'Stille', sender_role: 'seller', body: 'Hej laget!', reply_to_id: null, reactions: {}, created_at: '2026-11-18T09:00:00Z' },
          ],
          presence: [
            { username: 'stille', display_name: 'Stille', role: 'seller', online: true, typing: false, last_seen_at: '2026-11-18T09:05:00Z', last_read_id: 1 },
            { username: 'affe', display_name: 'Andreen', role: 'manager', online: true, typing: false, last_seen_at: '2026-11-18T09:06:00Z', last_read_id: 1 },
          ],
          unreadCount: 0,
          lastReadId: 1,
          muted: false,
        }));
      }
      return new Response(JSON.stringify(payload));
    });
    vi.stubGlobal('fetch', fetchMock);

    // Dashboard: clear top-level Month -> Week -> Day hierarchy, numeric date, rich Teamöversikt, no Daily Focus / Julkalendern boxes
    const dash = render(<AppProvider user={ME}><DashboardPage /></AppProvider>);
    await waitFor(() => expect(dash.container.textContent).toContain('Idag vs dagssnitt'));
    expect(dash.container.textContent).toContain(`ÖVERSIKT · ${today}`);
    expect(dash.container.textContent).toContain('SÅ GÅR MÅNADEN');
    expect(dash.container.textContent).toContain('Antal sälj');
    expect(dash.container.textContent).toContain('TB denna månad');
    expect(dash.container.textContent).toContain('Denna vecka');
    expect(dash.container.textContent).toContain('Ändra månadsmål');
    expect(dash.container.textContent).toContain('kvar till dagsmål');
    expect(dash.container.textContent).toContain('Teamöversikt');
    expect(dash.container.textContent).toContain('Idag i teamet');
    expect(dash.container.textContent).toContain('Krav sälj / dag');
    expect(dash.container.textContent).toContain('Snitt-TB / sälj');
    expect(dash.container.textContent).toContain('Gruppchatt (2 olästa)');
    expect(dash.container.textContent).toContain('Öppna Månad');
    expect(dash.container.textContent).toContain('Öppna Team');
    expect(dash.container.textContent).not.toContain('Ologgade arbetsdagar:');
    expect(dash.container.textContent).not.toContain('Morgonens check-in väntar');
    expect(dash.container.querySelector('.ll-mission-bridge')).toBeNull();
    expect(dash.container.querySelector('.modal-backdrop')).toBeNull();
    cleanup();

    // Manager on Dashboard: clean numeric date & team overview without Dagens Fokus box
    const mgrPayload = { ...payload, me: MANAGER, myEntries: [] };
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(mgrPayload)));
    const mgrDash = render(<AppProvider user={MANAGER}><DashboardPage /></AppProvider>);
    await waitFor(() => expect(mgrDash.container.textContent).toContain(`ÖVERSIKT · ${today}`));
    expect(mgrDash.container.textContent).not.toContain('Morgonens check-in väntar');
    cleanup();

    // Teamöversikt strictly displays whole-team metrics and excludes individual/per-seller breakdowns
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(payload)));
    const teamView = render(<AppProvider user={ME}><TeamPage /></AppProvider>);
    await waitFor(() => expect(teamView.container.textContent).toContain('Teamöversikt'));
    expect(teamView.container.textContent).toContain('Krav sälj / dag');
    expect(teamView.container.textContent).toContain('Snitt-TB / sälj');
    expect(teamView.container.textContent).toContain('Teamets arbetsvecka');
    expect(teamView.container.textContent).not.toContain('Säljare i teamet');
    expect(teamView.container.textContent).not.toContain('Säljranking');
    expect(teamView.container.textContent).not.toContain('Topplista');
    expect(teamView.container.textContent).not.toContain('Teamets fokus & aktivitet');
    expect(teamView.container.textContent).not.toContain('Team vs Jag');
    expect(teamView.container.textContent).not.toContain('INDIVIDUELL PRESTATIONSPROFIL');
    cleanup();

    // AI Coach: pure personal coaching chat, honest disconnected state when key is missing, 4 one-click starter questions, zero clutter sidebars
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/ai-coach') {
        return new Response(
          JSON.stringify({
            connected: false,
            provider: 'Anthropic Claude',
            model: 'claude-sonnet-4-5-20250929',
            source: 'none',
            reason: 'ANTHROPIC_API_KEY saknas i denna miljö.',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('/api/ai-coach/threads')) {
        return new Response(JSON.stringify({ ok: true, threads: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify(payload));
    });
    const aiView = render(<AppProvider user={ME}><AiCoachPage /></AppProvider>);
    await waitFor(() => expect(aiView.container.textContent).toContain('ANTHROPIC_API_KEY saknas'));
    expect(aiView.container.textContent).toContain('Din personliga säljcoach');
    expect(aiView.container.querySelectorAll('.ai-starter-btn').length).toBe(4);
    expect(aiView.container.textContent).not.toContain('Databaserade signaler');
    expect(aiView.container.textContent).not.toContain('Kopiera underlag');
    cleanup();

    // AI Coach Live Streaming Studio: connects when API reports connected: true, streams SSE Markdown reply & saves thread
    localStorage.clear();
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/ai-coach' && (!init || !init.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            connected: true,
            provider: 'Anthropic Claude',
            model: 'claude-sonnet-4-5-20250929',
            source: 'env',
            reason: 'Anthropic Claude (claude-sonnet-4-5-20250929) är ansluten och redo.',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.startsWith('/api/ai-coach/threads')) {
        return new Response(JSON.stringify({ ok: true, threads: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url === '/api/ai-coach' && init?.method === 'POST') {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode('data: {"type":"delta","text":"**Fokus idag:** "}\n\n'));
            controller.enqueue(encoder.encode('data: {"type":"delta","text":"Kör 15 kalla samtal före lunch."}\n\n'));
            controller.enqueue(encoder.encode('data: {"type":"done","model":"claude-sonnet-4-5-20250929","usage":{"input_tokens":100,"output_tokens":20}}\n\n'));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        });
      }
      return new Response(JSON.stringify(payload));
    });

    const aiLive = render(<AppProvider user={ME}><AiCoachPage /></AppProvider>);
    await waitFor(() => expect(aiLive.container.textContent).toContain('Ansluten · claude-sonnet-4-5'));
    const aiInput = aiLive.container.querySelector('.ai-textarea') as HTMLTextAreaElement;
    expect(aiInput).toBeTruthy();
    expect(aiInput.disabled).toBe(false);
    fireEvent.change(aiInput, { target: { value: 'Vad ska jag fokusera på idag?' } });
    fireEvent.click(aiLive.getByRole('button', { name: 'Skicka' }));
    await waitFor(() => expect(aiLive.container.textContent).toContain('Kör 15 kalla samtal före lunch.'));
    expect(aiLive.container.querySelector('.ai-md strong')?.textContent).toContain('Fokus idag');
    expect(aiLive.container.textContent).toContain('Kopiera');
    expect(aiLive.container.textContent).toContain('Regenerera');
    expect(aiLive.container.textContent).not.toContain('Enter skickar');
    cleanup();

    // Team Chat: multiline composer, read receipts
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({
      messages: [
        { id: 1, sender_username: 'stille', sender_name: 'Stille', sender_role: 'seller', body: 'Hej laget!', reply_to_id: null, reactions: {}, created_at: '2026-11-18T09:00:00Z' },
      ],
      presence: [
        { username: 'stille', display_name: 'Stille', role: 'seller', online: true, typing: false, last_seen_at: '2026-11-18T09:05:00Z', last_read_id: 1 },
        { username: 'affe', display_name: 'Andreen', role: 'manager', online: true, typing: false, last_seen_at: '2026-11-18T09:06:00Z', last_read_id: 1 },
      ],
      unreadCount: 0,
      lastReadId: 1,
      muted: false,
    })));
    const chatView = render(<AppProvider user={ME}><TeamChatPage /></AppProvider>);
    await waitFor(() => expect(chatView.container.textContent).toContain('Läst av Andreen'));
    expect(chatView.container.querySelector('textarea.chat-textarea')).toBeTruthy();
    expect(chatView.container.textContent).not.toContain('Enter skickar');
    cleanup();

    // WhatIfSimulator: syncs when props change & shows baseline badge
    const sim = render(
      <WhatIfSimulator
        defaultCallsPerDay={40}
        defaultContactRatePct={35}
        defaultConversionPct={30}
        defaultAvgTb={450}
        workdays={20}
        salesTarget={120}
        tbTarget={50000}
        hasHistoricalTelemetry={false}
      />,
    );
    expect(sim.container.textContent).toContain('Riktvärden');
    sim.rerender(
      <WhatIfSimulator
        defaultCallsPerDay={60}
        defaultContactRatePct={35}
        defaultConversionPct={30}
        defaultAvgTb={450}
        workdays={20}
        salesTarget={120}
        tbTarget={50000}
        hasHistoricalTelemetry={true}
      />,
    );
    expect(sim.container.textContent).toContain('Kalibrerad på historik');
    expect(sim.container.textContent).toContain('60 st');
    cleanup();

    // Next Level Development checks:
    // 1) EntryForm warns when switching to a date that already has an entry and lets the user load it
    sessionStorage.clear();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(payload)));
    const formView = render(
      <AppProvider user={ME}>
        <EntryForm date={today} />
      </AppProvider>,
    );
    await waitFor(() => expect(formView.container.querySelector('#ef-date')).toBeTruthy());
    fireEvent.change(formView.container.querySelector('#ef-date')!, { target: { value: '2026-11-18' } });
    await waitFor(() => expect(formView.container.textContent).toContain('har redan 3 sälj'));
    fireEvent.click(screen.getByRole('button', { name: 'Ladda befintlig dag' }));
    expect((formView.container.querySelector('#ef-sales') as HTMLInputElement).value).toBe('3');
    expect(formView.container.textContent).toContain('Uppdatera registrering');
    cleanup();

    // 2) Manager HistoryPage hides private note filter/column and Daily Focus archive, showing Snitt-TB/sälj instead
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(mgrPayload)));
    const mgrHist = render(<AppProvider user={MANAGER}><HistoryPage /></AppProvider>);
    await waitFor(() => expect(mgrHist.container.querySelector('select[aria-label="Välj historisk månad"]')).toBeTruthy());
    fireEvent.change(mgrHist.container.querySelector('select[aria-label="Välj historisk månad"]')!, { target: { value: '2026-11' } });
    await waitFor(() => expect(mgrHist.container.textContent).toContain('Snitt-TB/sälj'));
    expect(mgrHist.container.textContent).not.toContain('Med anteckning');
    expect(mgrHist.container.textContent).not.toContain('Daily Focus-arkiv');
    cleanup();

    // 3) Manager TeamPage shows team-only Lagets täckning while Seller TeamPage keeps it exclusive to managers & omits per-seller rows
    const mgrTeam = render(<AppProvider user={MANAGER}><TeamPage /></AppProvider>);
    await waitFor(() => expect(mgrTeam.container.textContent).toContain('Lagets täckning'));
    expect(mgrTeam.container.textContent).not.toContain('Säljare i teamet');
    cleanup();

    fetchMock.mockImplementation(async () => new Response(JSON.stringify(payload)));
    const sellerTeam = render(<AppProvider user={ME}><TeamPage /></AppProvider>);
    await waitFor(() => expect(sellerTeam.container.textContent).toContain('Teamets arbetsvecka'));
    expect(sellerTeam.container.textContent).not.toContain('Säljare i teamet');
    expect(sellerTeam.container.textContent).not.toContain('Säljranking');
    expect(sellerTeam.container.textContent).not.toContain('Topplista');
    expect(sellerTeam.container.textContent).not.toContain('Lagets täckning');
    cleanup();

    vi.unstubAllGlobals();
  });

  it('renders Studio 3.0 KpiSparkCard sparklines, GoalGauge pace ticks, NotificationCenter read-state, and History TanStack DataGrid controls', async () => {
    // 1) KpiSparkCard renders inline SVG sparkline when >= 2 points exist
    const kpi = render(
      <AppProvider user={ME}>
        <KpiSparkCard label="Sälj idag" value={8} delta="+14%" deltaTone="up" series={[3, 5, 6, 8]} />
      </AppProvider>,
    );
    expect(kpi.container.querySelector('.kpi-spark-svg path')).toBeTruthy();
    expect(kpi.container.textContent).toContain('+14%');
    cleanup();

    // 2) GoalGauge renders percentage & pace diff vs idealtakt
    const gauge = render(<GoalGauge value={90} target={140} expectedRatio={0.5} label="Månadstakt" />);
    expect(gauge.container.textContent).toContain('64%');
    expect(gauge.container.textContent).toContain('+14% vs idealtakt');
    cleanup();

    // 3) NotificationCenter builds categorized real alerts & persists read state
    localStorage.clear();
    const today = todayISO();
    const notifPayload = {
      me: ME,
      team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [] }],
      myEntries: [],
      monthlyGoals: [],
      activity: [],
      dailyFocusToday: null,
      dailyMissionBridge: {
        viewerRole: 'seller',
        missionDate: today,
        revealed: true,
        openedBySellerAt: null,
        unlockIsoUtc: `${today}T09:00:00Z`,
        remainingSeconds: 0,
        shiftLabel: '10:00–17:00',
        workHours: 7,
        salesTarget: 5,
        focusTitle: 'Tempo och aktivitet',
        paceStatus: null,
        paceLabel: null,
        paceHeadline: null,
      },
      heroBaseStatus: { configured: true, verifiedSyncedDays: 3, hasHourlyData: false, lastSyncedAt: `${today}T10:00:00Z` },
      chatUnreadCount: 2,
      now: `${today}T12:00:00Z`,
    };
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.startsWith('/api/data')) return new Response(JSON.stringify(notifPayload));
      return new Response('{}');
    });
    vi.stubGlobal('fetch', fetchMock);
    const nc = render(
      <AppProvider user={ME}>
        <NotificationCenter />
      </AppProvider>,
    );
    await waitFor(() => expect(nc.container.querySelector('.notif-dot-badge')).toBeTruthy());
    fireEvent.click(nc.getByTitle('Notifikationscenter'));
    expect(nc.container.textContent).toContain('Teamchatt');
    expect(nc.container.textContent).toContain('Mål & milstolpar');
    expect(nc.container.textContent).toContain('Glöm inte sätta dagens mål & fokus');
    expect(nc.container.textContent).toContain('Du har en lucka att öppna i Julkalendern');
    expect(nc.container.textContent).toContain('Markera allt som läst');
    fireEvent.click(nc.getByText('Markera allt som läst'));
    await waitFor(() => expect(nc.container.querySelector('.notif-dot-badge')).toBeNull());
    cleanup();

    // 4) HistoryPage clean table supports month filtering and column header sorting without DataGrid clutter
    const histPayload = {
      me: ME,
      team: [
        {
          username: 'stille',
          display_name: 'Stille',
          role: 'seller',
          goals: GOALS,
          entries: [
            entry('2026-11-18', 3, { tb_sek: 1200 }),
            entry('2026-11-20', 8, { tb_sek: 3400 }),
          ],
        },
      ],
      myEntries: [
        entry('2026-11-18', 3, { tb_sek: 1200 }),
        entry('2026-11-20', 8, { tb_sek: 3400 }),
      ],
      monthlyGoals: [],
      activity: [],
      now: '2026-11-25T12:00:00Z',
    };
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(histPayload)));
    const hist = render(<AppProvider user={ME}><HistoryPage /></AppProvider>);
    await waitFor(() => expect(hist.container.querySelector('select[aria-label="Välj historisk månad"]')).toBeTruthy());
    fireEvent.change(hist.container.querySelector('select[aria-label="Välj historisk månad"]')!, { target: { value: '2026-11' } });
    await waitFor(() => expect(hist.container.querySelector('.tbl-history')).toBeTruthy());
    expect(hist.container.textContent).toContain('Datum');
    expect(hist.container.textContent).toContain('2026-11-18');
    expect(hist.container.textContent).toContain('2026-11-20');
    expect(hist.container.textContent).toContain('Sälj');
    expect(hist.container.textContent).toContain('TB');
    expect(hist.container.textContent).toContain('Timmar');
    expect(hist.container.textContent).toContain('Anteckning');
    fireEvent.click(hist.getByRole('button', { name: /Sälj/ }));
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders clean 5-group navigation (ÖVERSIKT, PERSONLIGT, TEAM, VERKTYG, KONTO) in Shell and moves Shortcuts into Konto', async () => {
    const { Shell } = await import('@/components/shell');
    const today = todayISO();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ me: ME, team: [], myEntries: [], monthlyGoals: [], activity: [], now: today }))),
    );
    const view = render(
      <AppProvider user={ME}>
        <Shell>
          <div>Innehåll</div>
        </Shell>
      </AppProvider>,
    );
    const nav = view.container.querySelector('aside.sidebar nav');
    expect(nav).toBeTruthy();
    expect(nav?.textContent).toContain('ÖVERSIKT');
    expect(nav?.textContent).toContain('PERSONLIGT');
    expect(nav?.textContent).toContain('TEAM');
    expect(nav?.textContent).toContain('VERKTYG');
    expect(nav?.textContent).toContain('KONTO');
    expect(nav?.textContent).not.toContain('ARBETE');
    expect(nav?.querySelectorAll('a.nav-item').length).toBe(12);
    expect(nav?.querySelector('a[href="/radar"]')?.textContent).toContain('Sales Radar');
    expect(nav?.querySelector('a[href="/goals"]')?.textContent).toContain('Mina mål');
    expect(nav?.querySelector('a[href="/motivation"]')?.textContent).toContain('Motivation');
    expect(nav?.querySelector('a[href="/tools"]')?.textContent).toContain('Verktyg');
    expect(nav?.querySelector('a[href="/ai-coach"]')?.textContent).toContain('AI Coach');
    expect(nav?.querySelector('a[href="/settings"]')?.textContent).toContain('Konto');
    expect(nav?.querySelector('a[href="/stats"]')).toBeNull();
    expect(nav?.querySelector('a[href="/team/stats"]')).toBeNull();
    expect(view.container.querySelector('button[title="Kortkommandon (?)"]')).toBeNull();
    expect(view.container.querySelector('.topbar-cmd-pill')).toBeNull();
    expect(view.container.textContent).not.toContain('Sök eller hoppa till');
    expect(view.container.querySelector('.topbar-date')?.textContent).toContain(today);
    cleanup();

    const settingsView = render(<AppProvider user={ME}><SettingsPage /></AppProvider>);
    await waitFor(() => expect(settingsView.container.textContent).toContain('Kortkommandon'));
    const cols = settingsView.container.querySelectorAll('.grid.g-2 > .stack');
    expect(cols.length).toBe(2);
    expect(cols[0].textContent).not.toContain('Kortkommandon');
    expect(cols[1].textContent).toContain('Kortkommandon');
    cleanup();
    vi.unstubAllGlobals();
  });

  it('GoalsPage (/goals) places Smart måltakt first and limits Månad/Vecka/Dag inputs strictly to sales & TB', async () => {
    const today = todayISO();
    const { default: GoalsPage } = await import('@/app/(app)/goals/page');
    const calls: { url: string; body: any }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST') {
        calls.push({ url, body: JSON.parse(String(init.body || '{}')) });
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(
        JSON.stringify({
          me: ME,
          team: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [entry(today, 3)] }],
          myEntries: [entry(today, 3)],
          monthlyGoals: [],
          activity: [],
          dailyFocusToday: null,
          dailyFocusHistory: [],
          now: today,
        }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<AppProvider user={ME}><GoalsPage /></AppProvider>);
    await waitFor(() => expect(view.container.textContent).toContain('Planera din månad, vecka och arbetsdag på ett ställe.'));
    expect(view.container.textContent).toContain('Mina mål');
    expect(view.container.textContent).toContain('Smart måltakt');
    expect(view.container.textContent).not.toContain('STEG 1 · MÅNAD');
    expect(view.container.textContent).not.toContain('STEG 2 · VECKA');
    expect(view.container.textContent).not.toContain('STEG 3 · DAG');

    // Smart måltakt sits BEFORE Månad, vecka & dag in DOM order
    const paceCard = view.container.querySelector('.smart-pace-card')!;
    const formCard = view.container.querySelector('.goals-unified-card')!;
    expect(paceCard).toBeTruthy();
    expect(formCard).toBeTruthy();
    expect(paceCard.compareDocumentPosition(formCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Only sales & TB inputs exist (no Månadsfokus / Fokusområde / Dagens målanteckning)
    expect(view.container.querySelector('#goal-month-note')).toBeNull();
    expect(view.container.querySelector('#goal-day-focus')).toBeNull();
    expect(view.container.querySelector('#goal-day-text')).toBeNull();

    const monthSalesInput = view.container.querySelector('#goal-month-sales') as HTMLInputElement;
    const weekSalesInput = view.container.querySelector('#goal-week-sales') as HTMLInputElement;
    const daySalesInput = view.container.querySelector('#goal-day-sales') as HTMLInputElement;
    expect(monthSalesInput).toBeTruthy();
    expect(weekSalesInput).toBeTruthy();
    expect(daySalesInput).toBeTruthy();

    fireEvent.change(monthSalesInput, { target: { value: '160' } });
    fireEvent.change(weekSalesInput, { target: { value: '40' } });
    fireEvent.change(daySalesInput, { target: { value: '8' } });

    await act(async () => {
      fireEvent.click(view.getByText('Spara Mina mål'));
    });

    await waitFor(() => expect(calls.some((c) => c.url === '/api/monthly-goals')).toBe(true));
    expect(calls.some((c) => c.url === '/api/goals')).toBe(true);
    const goalsPayload = calls.find((c) => c.url === '/api/goals')!.body;
    expect(goalsPayload.monthly_sales).toBe(160);
    expect(goalsPayload.weekly_sales).toBe(40);
    expect(goalsPayload.daily_sales).toBe(8);

    cleanup();
    vi.unstubAllGlobals();
  });

  it('AiCoachPrism mounts WebGL canvas into an isolated childless host without React removeChild conflict', async () => {
    vi.resetModules();
    vi.doMock('three', () => {
      const dummyMesh = () => ({ rotation: { x: 0, y: 0, z: 0 } });
      class MockGeometry { dispose() {} }
      class MockMaterial { dispose() {} }
      class MockScene { add() {} }
      class MockCamera { position = { set() {} }; }
      class MockRenderer {
        domElement = document.createElement('canvas');
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() {}
      }
      return {
        Scene: MockScene,
        PerspectiveCamera: MockCamera,
        WebGLRenderer: MockRenderer,
        IcosahedronGeometry: MockGeometry,
        EdgesGeometry: MockGeometry,
        LineBasicMaterial: MockMaterial,
        LineSegments: function LineSegments() { return dummyMesh(); },
        OctahedronGeometry: MockGeometry,
        MeshBasicMaterial: MockMaterial,
        Mesh: function Mesh() { return dummyMesh(); },
        TorusGeometry: MockGeometry,
      };
    });

    const canvasProto = HTMLCanvasElement.prototype as any;
    const origGetContext = canvasProto.getContext;
    canvasProto.getContext = vi.fn(() => ({ getParameter: () => 1 }));

    try {
      const { AiCoachPrism } = await import('@/components/platinum-backdrop');
      const view = render(<AiCoachPrism quiet={false} />);

      await waitFor(() => {
        expect(view.container.querySelector('canvas.ai-prism-canvas')).toBeTruthy();
      });
      // When WebGL succeeds, the fallback <svg> should unmount cleanly without removeChild errors
      expect(view.container.querySelector('svg.ai-prism-svg')).toBeNull();

      // Unmounting must also complete cleanly with zero DOM errors
      expect(() => view.unmount()).not.toThrow();
    } finally {
      canvasProto.getContext = origGetContext;
      vi.doUnmock('three');
      vi.resetModules();
    }
  });
});


