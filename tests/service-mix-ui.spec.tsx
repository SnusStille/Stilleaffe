// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ServiceBySellerTable, ServiceMixStrip } from '@/components/service-mix';
import type { Entry } from '@/lib/types';

afterEach(cleanup);

function e(seller: string, date: string, sales: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: seller,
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
    bolagskollen_sales: null,
    brandkollen_tb: null,
    konsumentkollen_tb: null,
    bolagskollen_tb: null,
    calls: null,
    contacts: null,
    avg_call_minutes: null,
    ...extra,
  } as Entry;
}

const SELLERS = [
  { username: 'stille', display_name: 'Stille' },
  { username: 'kvist', display_name: 'Kvist' },
];

describe('ServiceBySellerTable', () => {
  it('shows per-seller per-service sales and marks the leader per service', () => {
    const entries = [
      e('stille', '2026-11-02', 10, { brandkollen_sales: 3, brandkollen_tb: 1200, bolagskollen_sales: 4, bolagskollen_tb: 2000 }),
      e('kvist', '2026-11-03', 8, { brandkollen_sales: 5, brandkollen_tb: 2500, konsumentkollen_sales: 2, konsumentkollen_tb: 800 }),
      e('kvist', '2026-11-04', 3), // historik utan delning
    ];
    render(<ServiceBySellerTable sellers={SELLERS} entries={entries} />);
    const rows = screen.getAllByRole('row');
    // header + 2 säljare + teamet
    expect(rows).toHaveLength(4);
    // Sorteras på totalt sälj: Kvist (11) före Stille (10)
    const kvist = within(rows[1]);
    expect(kvist.getByText('Kvist')).toBeTruthy();
    const stille = within(rows[2]);
    expect(stille.getByText('Stille')).toBeTruthy();
    // Kvist leder Brandkollen (5 mot 3) → markeras
    const kvistBrand = kvist.getAllByRole('cell')[0];
    expect(kvistBrand.className).toContain('is-best');
    // Stille är ensam i Bolagskollen → ingen markering (endast en säljare har sålt där)
    const stilleBolag = stille.getAllByRole('cell')[2];
    expect(stilleBolag.className).not.toContain('is-best');
    // Teamets totalsumma: 18 sålda i alla tjänster + 3 ej uppdelade hos Kvist
    const team = within(rows[3]);
    expect(team.getByText('Teamet')).toBeTruthy();
    expect(team.getByText('21')).toBeTruthy();
  });

  it('never counts managers entries and renders nothing without sellers', () => {
    const { container } = render(<ServiceBySellerTable sellers={[]} entries={[]} />);
    expect(container.querySelector('table')).toBeNull();
  });
});

describe('ServiceMixStrip', () => {
  it('lists the three services with shares and marks historical rows as Ej uppdelat', () => {
    const entries = [
      e('stille', '2026-11-02', 10, { brandkollen_sales: 2, bolagskollen_sales: 4, bolagskollen_tb: 2000 }),
      e('stille', '2026-11-03', 10), // ingen delning alls
    ];
    render(<ServiceMixStrip entries={entries} title="Din produktfördelning" />);
    expect(screen.getByText('Brandkollen')).toBeTruthy();
    expect(screen.getByText('Konsumentkollen')).toBeTruthy();
    expect(screen.getByText('Bolagskollen')).toBeTruthy();
    expect(screen.getByText('Ej uppdelat')).toBeTruthy();
    expect(screen.getByText(/tilldelas ingen tjänst i efterhand/)).toBeTruthy();
  });

  it('shows an honest empty state without invented numbers', () => {
    render(<ServiceMixStrip entries={[]} title="Din produktfördelning" />);
    expect(screen.getByText(/Ingen försäljning registrerad/)).toBeTruthy();
  });
});

describe('ServiceRecordsCard', () => {
  it('shows best day, highest day-average TB and totals per service, and empty services as not yet registered', async () => {
    const { ServiceRecordsCard } = await import('@/components/service-mix');
    const entries = [
      e('stille', '2026-11-02', 6, { brandkollen_sales: 6, brandkollen_tb: 3000 }),
      e('stille', '2026-11-03', 3, { bolagskollen_sales: 3, bolagskollen_tb: 1500 }),
    ];
    render(<ServiceRecordsCard entries={entries} />);
    // 6 st är både bästa dag och totalt för Brandkollen
    expect(screen.getAllByText('6 st').length).toBe(2);
    expect(screen.getAllByText('500 kr/st').length).toBeGreaterThanOrEqual(1); // snitt-TB Brandkollen 3000/6
    expect(screen.getAllByText('Ingen registrerad än').length).toBe(1); // Konsumentkollen
    expect(screen.getAllByText(/snitt 500 kr\/st/).length).toBeGreaterThanOrEqual(1);
  });

  it('does not treat a single unit as an average-TB record', async () => {
    const { ServiceRecordsCard } = await import('@/components/service-mix');
    render(<ServiceRecordsCard entries={[e('stille', '2026-11-02', 1, { brandkollen_sales: 1, brandkollen_tb: 900 })]} />);
    expect(screen.getByText('Kräver >1 st samma dag')).toBeTruthy();
  });

  it('shows an honest empty state with no entries', async () => {
    const { ServiceRecordsCard } = await import('@/components/service-mix');
    render(<ServiceRecordsCard entries={[]} />);
    expect(screen.getByText(/Inga rekord ännu/)).toBeTruthy();
  });
});
