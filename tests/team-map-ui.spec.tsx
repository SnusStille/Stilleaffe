// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeamMapCard } from '@/components/team-map';
import type { Entry } from '@/lib/types';

afterEach(cleanup);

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

const SELLERS = [
  { username: 'zelda', display_name: 'Zelda' },
  { username: 'adam', display_name: 'Adam' },
  { username: 'kim', display_name: 'Kim' },
];

const ENTRIES: Entry[] = [
  e('adam', '2026-12-01', { sales: 5, brandkollen_sales: 5, tb_sek: 2000 }),
  e('adam', '2026-12-02', { sales: 5, brandkollen_sales: 5, tb_sek: 2000 }),
  e('adam', '2026-12-03', { sales: 5, brandkollen_sales: 5, tb_sek: 2000 }),
  e('zelda', '2026-12-01', { sales: 2, brandkollen_sales: 2 }),
  e('zelda', '2026-12-02', { sales: 2, brandkollen_sales: 2 }),
  e('zelda', '2026-12-03', { sales: 2, brandkollen_sales: 2 }),
  // Kim: bara 1 dag, under minsta underlag
  e('kim', '2026-12-01', { sales: 9 }),
];

const PREVIOUS: Entry[] = [
  e('adam', '2026-11-01', { sales: 2 }),
  e('adam', '2026-11-02', { sales: 2 }),
  e('adam', '2026-11-03', { sales: 2 }),
];

describe('TeamMapCard', () => {
  it('visar säljare alfabetiskt med sex mått vardera', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    const rows = screen.getAllByRole('article');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Adam', 'Kim', 'Zelda']);
    const adam = screen.getByRole('article', { name: 'Adam' });
    expect(adam.querySelectorAll('.tm-dim').length).toBe(6);
  });

  it('visar index mot teamsnitt och styrka för den starka säljaren', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    const adam = screen.getByRole('article', { name: 'Adam' });
    const sales = adam.querySelector('.tm-dim.strong') as HTMLElement;
    expect(sales).toBeTruthy();
    expect(within(sales).getByText('Styrka')).toBeTruthy();
  });

  it('säljare under minsta underlag visar inget index, bara förklaring', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    const kim = screen.getByRole('article', { name: 'Kim' });
    expect(kim.querySelectorAll('.tm-dim.thin').length).toBe(6);
    expect(within(kim).queryByText(/kr\/dag|kr\/st|st\/dag/)).toBeNull();
    expect(within(kim).getByText(/1 dag · under 3/)).toBeTruthy();
    expect(kim.querySelectorAll('.tm-tone').length).toBe(6);
    kim.querySelectorAll('.tm-tone').forEach((t) => expect(t.textContent).toBe('För lite underlag'));
    const indexCells = kim.querySelectorAll('.tm-dim-index');
    expect(indexCells.length).toBe(6);
    indexCells.forEach((c) => expect(c.textContent).toBe('—'));
  });

  it('visar Ingen registrerad än för TB när ingen TB finns, aldrig 0 kr', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    const zelda = screen.getByRole('article', { name: 'Zelda' });
    const tb = zelda.querySelector('.tm-dim.none') as HTMLElement;
    expect(tb).toBeTruthy();
    expect(within(tb).getAllByText('Ingen registrerad än').length).toBeGreaterThan(0);
    expect(zelda.textContent).not.toContain('0 kr');
  });

  it('visar trend mot föregående period när underlaget finns', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={PREVIOUS} sellers={SELLERS} periodLabel="dec. 2026" />);
    const adam = screen.getByRole('article', { name: 'Adam' });
    expect(within(adam).getByText(/\+150 % sälj\/dag mot förra/)).toBeTruthy();
  });

  it('tomt läge visar en förklaring utan dubbel notis', () => {
    render(<TeamMapCard entries={[]} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    expect(screen.getAllByText('Ingen registrering i perioden ännu.').length).toBe(1);
    expect(screen.queryAllByRole('article').length).toBe(0);
  });

  it('visar förklaring av index och skalan', () => {
    render(<TeamMapCard entries={ENTRIES} previousEntries={[]} sellers={SELLERS} periodLabel="dec. 2026" />);
    expect(screen.getByText(/index 100 = teamets snitt per registrerad säljardag/)).toBeTruthy();
    expect(screen.getByText('Styrka ≥ 115')).toBeTruthy();
  });
});
