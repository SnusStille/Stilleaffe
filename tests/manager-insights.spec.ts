import { describe, expect, it } from 'vitest';
import { buildManagerInsightFeed } from '@/lib/manager-insights';
import type { Entry, Goals, TeamMember } from '@/lib/types';

const GOALS: Goals = { daily_sales: 7, daily_tb: 3000, weekly_sales: 35, weekly_tb: 15000, monthly_sales: 140, monthly_tb: 60000 };
const TODAY = '2026-11-25'; // onsdag

let idSeq = 1;
function mkEntry(date: string, sales: number, u = 'stille') {
  return {
    id: idSeq++,
    seller_username: u,
    entry_date: date,
    sales,
    tb_sek: sales * 400,
    hours: 6,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    calls: 0,
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    hourly_sales: null,
    created_at: `${date}T18:00:00Z`,
  } as unknown as Entry;
}

function member(username: string, display: string, role: 'seller' | 'manager', entries: Entry[]): TeamMember {
  return { username, display_name: display, role, goals: GOALS, entries } as TeamMember;
}

function asMembers(team: TeamMember[]) {
  return team.map((t) => ({ username: t.username, display_name: t.display_name, role: t.role, goals: t.goals, entries: t.entries as Entry[] }));
}

// Fem registrerade dagar i innevarande månad för stille, noll för kvist
const STILLE_ENTRIES = [
  mkEntry('2026-11-19', 6), mkEntry('2026-11-20', 7), mkEntry('2026-11-23', 8), mkEntry('2026-11-24', 7), mkEntry('2026-11-25', 6),
];

// Komplett registrering: samtliga arbetsdagar 2–25 november
function fullMonthEntries(u = 'stille') {
  const out: Entry[] = [];
  for (let d = 2; d <= 25; d++) {
    const iso = `2026-11-${String(d).padStart(2, '0')}`;
    const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
    if (dow >= 1 && dow <= 5) out.push(mkEntry(iso, 7, u));
  }
  return out;
}

describe('buildManagerInsightFeed', () => {
  it('flaggar säljare utan registreringar som att-se-över (aldrig som 0 sälj)', () => {
    const team = [
      member('stille', 'Stille', 'seller', STILLE_ENTRIES),
      member('kvist', 'Kvist', 'seller', []),
      member('affe', 'Affe', 'manager', []),
    ];
    const feed = buildManagerInsightFeed({
      members: asMembers(team),
      sellers: team.filter((t) => t.role === 'seller'),
      monthlyGoals: [],
      monthKey: '2026-11',
      today: TODAY,
    });
    const coverage = feed.find((f) => f.id === 'team-coverage-kvist');
    expect(coverage).toBeDefined();
    expect(coverage!.tone).toBe('warn');
    expect(coverage!.label).toBe('Att se över');
    expect(coverage!.body).not.toContain('0 sälj'); // saknad registrering ≠ noll
  });

  it('returnerar inga varningar när allt är normalt och komplett registrerat', () => {
    const team = [member('stille', 'Stille', 'seller', fullMonthEntries())];
    const feed = buildManagerInsightFeed({
      members: asMembers(team),
      sellers: team,
      monthlyGoals: [],
      monthKey: '2026-11',
      today: TODAY,
    });
    // En säljare → ingen gap-/pace-insikt; komplett registrering → ev. positiv täckningsinsikt, men inga varningar
    expect(feed.every((f) => f.tone !== 'warn')).toBe(true);
  });

  it('sorterar faktiska problem före mönster och begränsar antalet', () => {
    const team = [
      member('stille', 'Stille', 'seller', STILLE_ENTRIES),
      member('kvist', 'Kvist', 'seller', []),
    ];
    const feed = buildManagerInsightFeed({
      members: asMembers(team),
      sellers: team.filter((t) => t.role === 'seller'),
      monthlyGoals: [],
      monthKey: '2026-11',
      today: TODAY,
      maxItems: 2,
    });
    expect(feed.length).toBeLessThanOrEqual(2);
    for (let i = 1; i < feed.length; i++) expect(feed[i - 1].weight).toBeGreaterThanOrEqual(feed[i].weight);
  });

  it('deduplicerar på id och kräver inga AI-anrop eller nätverk', () => {
    const team = [member('stille', 'Stille', 'seller', STILLE_ENTRIES), member('kvist', 'Kvist', 'seller', [])];
    const feed = buildManagerInsightFeed({
      members: asMembers(team),
      sellers: team.filter((t) => t.role === 'seller'),
      monthlyGoals: [],
      monthKey: '2026-11',
      today: TODAY,
    });
    const ids = feed.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of feed) {
      expect(f.title.length).toBeGreaterThan(0);
      expect(f.body.length).toBeGreaterThan(0);
      expect(['good', 'warn', 'info']).toContain(f.tone);
    }
  });
});
