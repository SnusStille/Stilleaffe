import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANTHROPIC_MODEL,
  buildAiCoachContext,
  buildAiCoachSystemPrompt,
  formatAiCoachStatus,
  getAiCoachStatus,
  getSuggestionsForRole,
} from '@/lib/ai-coach';
import type { DailyFocus, Entry, Goals, TeamMember } from '@/lib/types';

const GOALS: Goals = {
  daily_sales: 6,
  daily_tb: 2500,
  weekly_sales: 30,
  weekly_tb: 12500,
  monthly_sales: 120,
  monthly_tb: 50000,
};

const SELLER_ENTRIES: Entry[] = [
  {
    id: 1,
    seller_username: 'stille',
    entry_date: '2026-11-10',
    sales: 6,
    tb_sek: 3000,
    hours: 6,
    mood: 'fire',
    rating: 5,
    tags: ['vip'],
    note: 'HEMLIG PRIVAT ANTECKNING OM KUND',
    calls: 30,
    contacts: 12,
    brandkollen_sales: 3,
    konsumentkollen_sales: 3,
    brandkollen_tb: 1500,
    konsumentkollen_tb: 1500,
  },
  {
    id: 2,
    seller_username: 'stille',
    entry_date: '2026-11-12',
    sales: 4,
    tb_sek: 2000,
    hours: 4,
    mood: 'ok',
    rating: 3,
    tags: [],
    note: 'ANNAN PRIVAT ANTECKNING',
    calls: null,
    contacts: null,
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
  },
];

const TEAM: TeamMember[] = [
  {
    username: 'stille',
    display_name: 'Stille',
    role: 'seller',
    goals: GOALS,
    entries: SELLER_ENTRIES.map(({ note: _n, rating: _r, mood: _m, tags: _t, ...pub }) => pub),
  },
  {
    username: 'affe',
    display_name: 'Andreen',
    role: 'manager',
    goals: GOALS,
    entries: [],
  },
];

const FOCUS: DailyFocus = {
  id: 10,
  username: 'stille',
  focus_date: '2026-11-12',
  sales_target: 7,
  tb_target: 3500,
  goal_text: 'HEMLIGT PERSONLIGT MÅL',
  focus_area: 'Skärpa öppningen första 10 sek',
  reminders_muted: false,
};

describe('buildAiCoachContext, status & prompts', () => {
  it('marks client fallback status disconnected when key is absent and connected when configured', () => {
    const s = getAiCoachStatus();
    expect(s.connected).toBe(false);
    expect(s.model).toBeNull();
    expect(s.reason).toContain('ANTHROPIC_API_KEY');

    const live = formatAiCoachStatus({ configured: true, model: DEFAULT_ANTHROPIC_MODEL, source: 'env' });
    expect(live.connected).toBe(true);
    expect(live.provider).toBe('Anthropic Claude');
    expect(live.model).toBe('claude-sonnet-4-5-20250929');
  });

  it('includes personal focus and accurate metrics for seller', () => {
    const ctx = buildAiCoachContext({
      viewerRole: 'seller',
      viewerUsername: 'stille',
      viewerDisplayName: 'Stille',
      myEntries: SELLER_ENTRIES,
      teamMembers: TEAM,
      monthlyGoals: [],
      goalsByUser: { stille: GOALS, affe: GOALS },
      dailyFocusToday: FOCUS,
      today: '2026-11-12',
    });

    expect(ctx.sales).toBe(10);
    expect(ctx.tb).toBe(5000);
    expect(ctx.avgTbPerSale).toBe(500);
    expect(ctx.salesPerHour).toBe(1); // (6+4)/(6+4) = 1.0
    expect(ctx.hasReliableConversion).toBe(true);
    expect(ctx.conversionPct).toBe(20); // matched 6 sales / 30 calls = 20%
    expect(ctx.todayFocusText).toBe('Skärpa öppningen första 10 sek');
    expect(ctx.contextBriefText).toContain('Skärpa öppningen första 10 sek');
  });

  it('never leaks private seller notes, moods, ratings, or personal daily focus to managers', () => {
    const ctx = buildAiCoachContext({
      viewerRole: 'manager',
      viewerUsername: 'affe',
      viewerDisplayName: 'Andreen',
      subjectUsername: 'stille',
      myEntries: [],
      teamMembers: TEAM,
      monthlyGoals: [],
      goalsByUser: { stille: GOALS, affe: GOALS },
      dailyFocusToday: FOCUS,
      today: '2026-11-12',
    });

    expect(ctx.todayFocusText).toBeNull();
    const serialized = JSON.stringify(ctx);
    expect(serialized).not.toContain('HEMLIG');
    expect(serialized).not.toContain('Skärpa öppningen');
    expect(ctx.sales).toBe(10);
  });

  it('generates distinct role-appropriate system prompts and suggestions', () => {
    const sellerPrompt = buildAiCoachSystemPrompt({ viewerDisplayName: 'Stille', viewerRole: 'seller' });
    const managerPrompt = buildAiCoachSystemPrompt({ viewerDisplayName: 'Andreen', viewerRole: 'manager' });
    expect(sellerPrompt).toContain('säljare');
    expect(sellerPrompt).toContain('INTE 0 sälj');
    expect(managerPrompt).toContain('chef');
    expect(managerPrompt).toContain('skrivskyddad');

    expect(getSuggestionsForRole('seller')[0].categoryLabel).toBe('Morgonprep');
    expect(getSuggestionsForRole('manager')[0].categoryLabel).toBe('Teamtakt');
  });
});
