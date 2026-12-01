import { describe, expect, it } from 'vitest';
import { buildNextBestMove, computeWeeklyTrend, type NextBestMoveInput } from '@/lib/next-move';

const base: NextBestMoveInput = {
  isManager: false,
  todayIsWorkday: true,
  daySales: 3,
  daySalesTarget: 8,
  workHours: 6,
  nowHour: 13,
  weekSales: 18,
  weekTarget: 40,
  nextWorkday: null,
  nextWorkdayLabel: null,
};

describe('buildNextBestMove', () => {
  it('ledig dag: pekar på nästa arbetsdag, inga takt-siffror hittas på', () => {
    const m = buildNextBestMove({ ...base, todayIsWorkday: false, nextWorkdayLabel: 'tisdag 2 dec' });
    expect(m.title).toContain('Ledig dag');
    expect(m.detail).toContain('tisdag 2 dec');
    expect(m.tone).toBe('aqua');
  });

  it('dagsmål nått: firar och pekar på veckomålets marginal', () => {
    const m = buildNextBestMove({ ...base, daySales: 8 });
    expect(m.title).toContain('mål är nått');
    expect(m.detail).toContain('22 avtal kvar'); // 40-18
    expect(m.tone).toBe('mint');
  });

  it('dagsmål + veckomål nådda: äkta fullträff', () => {
    const m = buildNextBestMove({ ...base, daySales: 9, weekSales: 41 });
    expect(m.detail).toContain('veckomålet är säkrade');
  });

  it('före passstart: visar mål per timme från verkliga dialtimmar', () => {
    const m = buildNextBestMove({ ...base, nowHour: 9 }); // pass startar 11:00 (17-6)
    expect(m.title).toBe('Dagen startar 11:00');
    expect(m.detail).toContain('8 avtal på 6 h');
    expect(m.detail).toContain('1.3 avtal/h');
  });

  it('mitt i passet med takt som räcker: mint, uppmuntrar', () => {
    // start 11:00, nu 15:00 → 4h gått, 2h kvar. 6 sålda → 1.5/h. Kvar 2 → behöver 1/h.
    const m = buildNextBestMove({ ...base, daySales: 6, nowHour: 15 });
    expect(m.title).toContain('tempot räcker');
    expect(m.detail).toContain('1.5/h');
    expect(m.detail).toContain('1/h');
    expect(m.tone).toBe('mint');
  });

  it('lite efter: konkret behov, inga överdrifter', () => {
    // start 11:00, nu 15:30 → 4.5h gått. 2 sålda → 0.4/h. Kvar 6 på 1.5h → 4/h. 4 > 0.4*1.6 → tufft-läge
    const m = buildNextBestMove({ ...base, daySales: 2, nowHour: 15.5 });
    expect(m.title).toContain('6 avtal kvar');
    expect(m.tone).toBe('gold');
  });

  it('strax efter: "ett kvalitativt möte till"-rekommendation', () => {
    // start 11:00, nu 15:00 → 4h gått, 2h kvar. 4 sålda → 1/h. Kvar 3 på 2h → 1.5/h (≤1.6×)
    const m = buildNextBestMove({ ...base, daySales: 4, daySalesTarget: 7, nowHour: 15 });
    expect(m.title).toContain('höj tempot lite');
    expect(m.detail).toContain('kvalitativt möte');
  });

  it('passets slut: påminner om registrering för morgondagens lucka', () => {
    const m = buildNextBestMove({ ...base, daySales: 4, nowHour: 16.9 });
    expect(m.title).toContain('sista minuterna');
    expect(m.detail).toContain('20:00');
  });

  it('utan dialtimmar: ärligt behovsbaserat råd utan påhittade takt-siffror', () => {
    const m = buildNextBestMove({ ...base, workHours: null });
    expect(m.title).toBe('5 avtal kvar till dagens mål');
    expect(m.detail).not.toMatch(/\d\/h/); // inga påhittade takt-siffror
  });

  it('chef-variant: talar om teamet', () => {
    const m = buildNextBestMove({ ...base, isManager: true, daySales: 6, nowHour: 15 });
    expect(m.detail).toContain('Teamet');
  });

  it('tidigt i passet utan mätbar takt: inga påhittade snitt', () => {
    const m = buildNextBestMove({ ...base, nowHour: 11.2 }); // 0.2h in — för tidigt för snitt
    expect(m.detail).not.toMatch(/ligger på/);
    expect(m.detail).toContain('avtal/h'); // men väl målet per timme
  });
});

describe('computeWeeklyTrend', () => {
  const entries = [
    // Förra veckan (mån 24 nov – sön 30 nov)
    { entry_date: '2026-11-24', sales: 4 },
    { entry_date: '2026-11-25', sales: 6 },
    { entry_date: '2026-11-26', sales: 2 },
    // Denna vecka (mån 30 nov – idag tis 1 dec)
    { entry_date: '2026-11-30', sales: 5 },
    { entry_date: '2026-12-01', sales: 7 },
  ];

  it('jämför denna vecka mot förra veckan', () => {
    const t = computeWeeklyTrend(entries, '2026-12-01'); // tisdag
    expect(t.current).toBe(12);
    expect(t.previous).toBe(12);
    expect(t.deltaPct).toBe(0);
  });

  it('positivt delta beräknas korrekt', () => {
    const t = computeWeeklyTrend([...entries, { entry_date: '2026-12-01', sales: 6 }], '2026-12-01');
    expect(t.deltaPct).toBe(50); // 18 vs 12
  });

  it('utan förra veckans data: deltaPct null, aldrig påhittat', () => {
    const t = computeWeeklyTrend([{ entry_date: '2026-12-01', sales: 5 }], '2026-12-01');
    expect(t.deltaPct).toBeNull();
    expect(t.current).toBe(5);
  });

  it('räknar inte in framtida eller för gamla datum', () => {
    const t = computeWeeklyTrend(
      [...entries, { entry_date: '2026-12-15', sales: 99 }, { entry_date: '2026-11-10', sales: 99 }],
      '2026-12-01',
    );
    expect(t.current).toBe(12);
    expect(t.previous).toBe(12);
  });
});
