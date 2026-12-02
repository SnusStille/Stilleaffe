import { describe, expect, it } from 'vitest';
import { TEAM_MAP_MIN_DAYS, buildTeamMap } from '@/lib/team-map';
import type { Entry } from '@/lib/types';

function e(seller: string, date: string, p: Partial<Entry>): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: seller,
    entry_date: date,
    sales: 0,
    tb_sek: null as unknown as number,
    hours: null,
    note: null,
    rating: null,
    mood: null,
    tags: [],
    brandkollen_sales: null,
    konsumentkollen_sales: null,
    bolagskollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    bolagskollen_tb: null,
    ...p,
  } as Entry;
}

const days = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`);

const SELLERS = [
  { username: 'adam', displayName: 'Adam' },
  { username: 'zelda', displayName: 'Zelda' },
];

describe('buildTeamMap — normalisering per registrerad dag', () => {
  it('jämför per säljardag, inte totalt, så att olika arbetade dagar inte ger fel ranking', () => {
    const adam = days('2026-12', 3).map((d) => e('adam', d, { sales: 5, tb_sek: 2000 }));
    const zelda = days('2026-11', 10).map((d) => e('zelda', d, { sales: 3, tb_sek: 1200 }));
    const r = buildTeamMap({ entries: [...adam, ...zelda], sellers: SELLERS });
    const a = r.sellers.find((s) => s.username === 'adam')!;
    const z = r.sellers.find((s) => s.username === 'zelda')!;
    expect(a.activeDays).toBe(3);
    expect(z.activeDays).toBe(10);
    const aSales = a.dims.find((d) => d.key === 'sales')!;
    const zSales = z.dims.find((d) => d.key === 'sales')!;
    expect(aSales.rate).toBe(5);
    expect(zSales.rate).toBe(3);
    expect(aSales.index).toBeGreaterThan(zSales.index!);
    expect(aSales.tone).toBe('strong');
    expect(zSales.tone).toBe('even');
  });

  it('visar varken snitt eller index under minsta antal registrerade dagar', () => {
    const rows = days('2026-12', TEAM_MAP_MIN_DAYS - 1).map((d) => e('adam', d, { sales: 9 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const a = r.sellers[0];
    expect(a.sufficient).toBe(false);
    expect(a.dims.every((d) => d.index === null && d.rate === null && d.tone === 'thin')).toBe(true);
    expect(r.notes.some((n) => n.includes(`färre än ${TEAM_MAP_MIN_DAYS}`))).toBe(true);
  });

  it('sorterar säljare alfabetiskt, inte efter prestation', () => {
    const rows = [
      ...days('2026-12', 3).map((d) => e('zelda', d, { sales: 9 })),
      ...days('2026-12', 3).map((d) => e('adam', d, { sales: 1 })),
    ];
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    expect(r.sellers.map((s) => s.displayName)).toEqual(['Adam', 'Zelda']);
  });

  it('exkluderar säljare utan registreringar i perioden', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 2 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    expect(r.sellers.map((s) => s.username)).toEqual(['adam']);
  });
});

describe('buildTeamMap — tjänster och TB', () => {
  it('ger tjänstindex per dag med uppdelning, inte per alla dagar', () => {
    const e1 = days('2026-12', 3).map((d) => e('adam', d, { sales: 4, brandkollen_sales: 4 }));
    const f1 = days('2026-12', 3).map((d) => e('zelda', d, { sales: 2, brandkollen_sales: 2 }));
    const r = buildTeamMap({ entries: [...e1, ...f1], sellers: SELLERS });
    const adamBrand = r.sellers.find((s) => s.username === 'adam')!.dims.find((d) => d.key === 'brandkollen')!;
    const zeldaBrand = r.sellers.find((s) => s.username === 'zelda')!.dims.find((d) => d.key === 'brandkollen')!;
    expect(adamBrand.rate).toBe(4);
    expect(zeldaBrand.rate).toBe(2);
    expect(adamBrand.tone).toBe('strong');
    expect(zeldaBrand.tone).toBe('weak');
  });

  it('visar tjänst utan uppdelning som Ingen registrerad än (null), aldrig 0', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 3 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const kons = r.sellers[0].dims.find((d) => d.key === 'konsumentkollen')!;
    expect(kons.rate).toBeNull();
    expect(kons.index).toBeNull();
    expect(kons.tone).toBe('none');
  });

  it('visar TB och snitt-TB som Ingen registrerad än när ingen TB finns', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 3 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const tb = r.sellers[0].dims.find((d) => d.key === 'tb')!;
    const avg = r.sellers[0].dims.find((d) => d.key === 'avgTb')!;
    expect(tb.tone).toBe('none');
    expect(avg.tone).toBe('none');
    expect(tb.rate).toBeNull();
    expect(avg.rate).toBeNull();
  });

  it('snitt-TB räknas bara på sålda enheter med registrerad TB', () => {
    const rows = [
      e('adam', '2026-12-01', { sales: 2, tb_sek: 1000 }),
      e('adam', '2026-12-02', { sales: 2, tb_sek: 1000 }),
      e('adam', '2026-12-03', { sales: 5 }),
    ];
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const avg = r.sellers[0].dims.find((d) => d.key === 'avgTb')!;
    expect(avg.rate).toBe(500); // 2 000 kr över 4 sålda enheter med TB
  });
});

describe('buildTeamMap — trend och jämnhet', () => {
  it('beräknar trend mot föregående period när båda har tillräckligt underlag', () => {
    const cur = days('2026-12', 3).map((d) => e('adam', d, { sales: 2 }));
    const prev = days('2026-11', 3).map((d) => e('adam', d, { sales: 1 }));
    const r = buildTeamMap({ entries: cur, previousEntries: prev, sellers: SELLERS });
    expect(r.sellers[0].trendPct).toBeCloseTo(1);
  });

  it('ingen trend när föregående period saknar underlag', () => {
    const cur = days('2026-12', 3).map((d) => e('adam', d, { sales: 2 }));
    const prev = [e('adam', '2026-11-01', { sales: 1 })];
    const r = buildTeamMap({ entries: cur, previousEntries: prev, sellers: SELLERS });
    expect(r.sellers[0].trendPct).toBeNull();
  });

  it('jämn dagsprestation ger even, stora dagsvariationer ger varied', () => {
    const even = [1, 2, 3, 4].map((n, i) => e('adam', `2026-12-0${i + 1}`, { sales: 5 }));
    const varied = [1, 9, 1, 9].map((n, i) => e('zelda', `2026-12-0${i + 1}`, { sales: n }));
    const r = buildTeamMap({ entries: [...even, ...varied], sellers: SELLERS });
    expect(r.sellers.find((s) => s.username === 'adam')!.consistency).toBe('even');
    expect(r.sellers.find((s) => s.username === 'zelda')!.consistency).toBe('varied');
  });
});

describe('buildTeamMap — tomt läge', () => {
  it('ger inga NaN och förklarande notis när ingen registrering finns', () => {
    const r = buildTeamMap({ entries: [], sellers: SELLERS });
    expect(r.sellers).toEqual([]);
    expect(Object.values(r.reference).every((v) => v === null)).toBe(true);
    expect(r.notes).toContain('Ingen registrering i perioden ännu.');
  });
});

describe('buildTeamMap — saknad tjänstedelning', () => {
  it('räknar inte ett null-fält i en split-rad som 0 för tjänsten', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 4, brandkollen_sales: 4, bolagskollen_sales: null }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const bolag = r.sellers[0].dims.find((d) => d.key === 'bolagskollen')!;
    expect(bolag.rate).toBeNull();
    expect(bolag.tone).toBe('none');
  });

  it('registrerad nolla i en split-rad är en riktig 0 och visas som 0', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 4, brandkollen_sales: 4, bolagskollen_sales: 0 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    const bolag = r.sellers[0].dims.find((d) => d.key === 'bolagskollen')!;
    expect(bolag.rate).toBe(0);
  });

  it('en enda säljare med underlag ger notis om att index jämförs mot sig själv', () => {
    const rows = days('2026-12', 3).map((d) => e('adam', d, { sales: 4 }));
    const r = buildTeamMap({ entries: rows, sellers: SELLERS });
    expect(r.notes.some((n) => n.includes('Bara en säljare'))).toBe(true);
  });
});

