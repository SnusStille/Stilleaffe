// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  analyzeTeamConnections,
  buildDailyBrain,
  buildGapAnalysis,
  buildPredictivePerformance,
  computeDayPlan,
  computeMomentumProfile,
} from '@/lib/ascension';
import { buildDynamicPersonAndPeriodCommands, searchCommands } from '@/lib/command';
import { DailyBrainCard } from '@/components/daily-brain-card';
import { SmartDayPlannerCard } from '@/components/smart-day-planner';
import {
  GapAnalyzerCard,
  MomentumCard,
  PredictivePerformanceCard,
  TeamConnectionsCard,
} from '@/components/ascension-panels';
import type { Entry, Goals, TeamMember } from '@/lib/types';

afterEach(() => cleanup());

const GOALS: Goals = {
  daily_sales: 7,
  daily_tb: 3000,
  weekly_sales: 35,
  weekly_tb: 15000,
  monthly_sales: 140,
  monthly_tb: 60000,
  planned_hours: 150,
};

function mkEntry(date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
    entry_date: date,
    sales,
    tb_sek: sales * 450,
    hours: 7.5,
    calls: 60,
    contacts: 20,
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

describe('Project Ascension — Core Intelligence & UI Suite', () => {
  it('Daily Brain caps default view to max 3 insights and reveals verified datapoints on demand', () => {
    const sellers: TeamMember[] = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller',
        goals: GOALS,
        entries: [
          mkEntry('2026-11-02', 4, { tb_sek: 1600 }),
          mkEntry('2026-11-03', 4, { tb_sek: 1600 }),
          mkEntry('2026-11-04', 4, { tb_sek: 1600 }),
          mkEntry('2026-11-16', 10, { tb_sek: 5200 }),
          mkEntry('2026-11-17', 11, { tb_sek: 5800 }),
          mkEntry('2026-11-18', 11, { tb_sek: 6000 }),
        ],
      },
    ];

    const brain = buildDailyBrain({
      viewerRole: 'seller',
      viewerUsername: 'stille',
      sellers,
      myEntries: sellers[0].entries as Entry[],
      monthlyGoals: [],
      today: '2026-11-18',
    });

    expect(brain.topInsights.length).toBeLessThanOrEqual(3);
    expect(brain.topInsights.length).toBeGreaterThanOrEqual(1);

    render(<DailyBrainCard report={brain} />);
    const toggleButtons = screen.getAllByRole('button', { name: 'Visa data' });
    expect(toggleButtons.length).toBe(brain.topInsights.length);
    fireEvent.click(toggleButtons[0]);
    expect(screen.getByText('Dölj data')).toBeTruthy();

    if (brain.extraInsights.length > 0) {
      fireEvent.click(screen.getByText(`Visa ${brain.extraInsights.length} fler insikter`));
      expect(screen.getByText('Visa topp 3')).toBeTruthy();
    }
  });

  it('Predictive Performance reports insufficient data honestly and shows range + disclaimer when enough data exists', () => {
    const sparse = buildPredictivePerformance({
      sellers: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [mkEntry('2026-11-10', 8)] }],
      monthlyGoals: [],
      monthKey: '2026-11',
      today: '2026-11-15',
    });
    expect(sparse.team.confidence).toBe('insufficient');
    expect(sparse.team.projectedSales).toBeNull();

    const richEntries = [
      mkEntry('2026-11-02', 7, { hours: 7.5 }),
      mkEntry('2026-11-03', 8, { hours: 7.5 }),
      mkEntry('2026-11-04', 7, { hours: 7.5 }),
      mkEntry('2026-11-05', 8, { hours: 7.5 }),
      mkEntry('2026-11-06', 8, { hours: 7.5 }),
      mkEntry('2026-11-09', 7, { hours: 7.5 }),
    ];
    const rich = buildPredictivePerformance({
      sellers: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: richEntries }],
      monthlyGoals: [],
      monthKey: '2026-11',
      today: '2026-11-10',
    });

    expect(rich.team.confidence).toBe('high');
    expect(rich.team.hoursModeUsed).toBe('hours_capacity');
    expect(rich.team.rangeLowSales).toBeLessThanOrEqual(rich.team.projectedSales!);
    expect(rich.team.rangeHighSales).toBeGreaterThanOrEqual(rich.team.projectedSales!);

    const { container } = render(<PredictivePerformanceCard report={rich} focusUsername="stille" />);
    expect(container.textContent).toContain('aldrig ett garanterat utfall');
    expect(container.textContent).toContain('Hög datatäckning');
  });

  it('Gap Analyzer calculates remaining deals, TB, required pace and remaining planned hours cleanly', () => {
    const gap = buildGapAnalysis({
      actualSales: 70,
      targetSales: 140,
      actualTb: 31000,
      targetTb: 60000,
      remainingWorkdays: 10,
      workedHours: 70,
      plannedHours: 140,
    });
    expect(gap.remainingSales).toBe(70);
    expect(gap.remainingTb).toBe(29000);
    expect(gap.neededSalesPerDay).toBe(7);
    expect(gap.remainingPlannedHours).toBe(70);
    expect(gap.neededSalesPerHour).toBe(1);

    const { container } = render(<GapAnalyzerCard gap={gap} />);
    expect(container.textContent).toContain('GAP ANALYZER');
    expect(container.textContent).toContain('70 st');
    expect(container.textContent).toContain('70 h');
  });

  it('Smart Day Planner dynamically adjusts required pace when remaining hours change', () => {
    const plan = computeDayPlan({
      dailySalesGoal: 8,
      dailyTbGoal: 3600,
      todaySales: 4,
      todayTb: 1800,
      remainingHoursToday: 4,
      historicalSalesPerHour: 1.0,
      historicalCallsPerSale: 8,
      historicalAvgTb: 450,
    });
    expect(plan.remainingSales).toBe(4);
    expect(plan.neededSalesPerHour).toBe(1);
    expect(plan.suggestedCallTarget).toBe(32);

    const { container } = render(
      <SmartDayPlannerCard
        dailySalesGoal={8}
        dailyTbGoal={3600}
        todaySales={4}
        todayTb={1800}
        historicalSalesPerHour={1.0}
        historicalCallsPerSale={8}
        historicalAvgTb={450}
      />,
    );
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    expect(slider).toBeTruthy();
    fireEvent.change(slider, { target: { value: '2' } });
    expect(container.textContent).toContain('2/h');
    fireEvent.change(slider, { target: { value: '2.5' } });
    expect(container.textContent).toContain('1,6/h');
  });

  it('Team Connections enforces small-sample caution and never equates correlation with causation', () => {
    const small = analyzeTeamConnections({
      sellers: [{ username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [mkEntry('2026-11-10', 5)] }],
      viewerRole: 'manager',
      viewerUsername: 'affe',
    });
    expect(small.signals.every((s) => s.strengthLabel === 'För lite data')).toBe(true);
    expect(small.disclaimer).toContain('Korrelation är aldrig bevis för orsakssamband');

    const { container } = render(<TeamConnectionsCard report={small} />);
    expect(container.textContent).toContain('Korrelation ≠ orsakssamband');
    expect(container.textContent).toContain('För lite data');
  });

  it('Momentum Engine measures genuine personal progression without arbitrary point systems', () => {
    const entries = [
      mkEntry('2026-10-15', 4, { hours: 8, tb_sek: 1600 }),
      mkEntry('2026-10-16', 4, { hours: 8, tb_sek: 1600 }),
      mkEntry('2026-10-17', 4, { hours: 8, tb_sek: 1600 }),
      mkEntry('2026-11-15', 8, { hours: 8, tb_sek: 4000 }),
      mkEntry('2026-11-16', 8, { hours: 8, tb_sek: 4000 }),
      mkEntry('2026-11-17', 8, { hours: 8, tb_sek: 4000 }),
    ];
    const prof = computeMomentumProfile({
      username: 'stille',
      displayName: 'Stille',
      entries,
      today: '2026-11-18',
    });
    expect(prof.direction).toBe('improving');
    expect(prof.salesPerDayDeltaPct).toBe(100);
    expect(prof.avgTbDeltaPct).toBe(25);

    const { container } = render(<MomentumCard profiles={[prof]} />);
    expect(container.textContent).toContain('Förbättrad prestation');
    expect(container.textContent).toContain('Inga påhittade poäng');
  });

  it('Universal Command supports seller search, period switches, and respects RBAC per role', () => {
    const members: TeamMember[] = [
      { username: 'stille', display_name: 'Stille', role: 'seller', goals: GOALS, entries: [mkEntry('2026-11-10', 6)] },
      { username: 'affe', display_name: 'Andreen', role: 'manager', goals: GOALS, entries: [] },
    ];

    const sellerCmds = buildDynamicPersonAndPeriodCommands({
      role: 'seller',
      teamMembers: members,
      today: '2026-11-29',
    });
    expect(sellerCmds.some((c) => c.label.includes('Smart Day Planner'))).toBe(true);
    expect(searchCommands('seller dna', sellerCmds)[0]?.action).toEqual({
      type: 'navigate',
      href: '/month?view=analys',
    });
    expect(searchCommands('statistikperiod', sellerCmds).length).toBeGreaterThanOrEqual(2);

    const managerCmds = buildDynamicPersonAndPeriodCommands({
      role: 'manager',
      teamMembers: members,
      today: '2026-11-29',
    });
    expect(managerCmds.some((c) => c.label.includes('Smart Day Planner'))).toBe(false);
    expect(managerCmds.some((c) => c.id === 'seller:affe')).toBe(false);
    expect(searchCommands('stille', managerCmds)[0]?.action).toEqual({
      type: 'navigate',
      href: '/tools?tool=twin',
    });
  });
});
