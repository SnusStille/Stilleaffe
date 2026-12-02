// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ServiceIntelligenceCard } from '@/components/service-intelligence';
import type { Entry } from '@/lib/types';

afterEach(cleanup);

function e(seller: string, date: string, p: Partial<Entry>): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: seller,
    entry_date: date,
    sales: 0,
    tb_sek: 0,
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
  { username: 'stille', display_name: 'Stille' },
  { username: 'kvist', display_name: 'Kvist' },
];

const ENTRIES: Entry[] = [
  // December (aktuell månad)
  e('stille', '2026-12-01', { sales: 6, tb_sek: 2400, brandkollen_sales: 2, brandkollen_tb: 960, konsumentkollen_sales: 4, konsumentkollen_tb: 1440 }),
  e('kvist', '2026-12-02', { sales: 3, tb_sek: 900, bolagskollen_sales: 3, bolagskollen_tb: null }),
  // November (föregående)
  e('stille', '2026-11-03', { sales: 4, tb_sek: 1200, brandkollen_sales: 4, brandkollen_tb: 1200 }),
];

describe('ServiceIntelligenceCard', () => {
  it('visar alla tre tjänster och teamets totalsiffror för vald månad', () => {
    render(<ServiceIntelligenceCard entries={ENTRIES} sellers={SELLERS} monthKey="2026-12" />);
    const card = screen.getByRole('region', { name: 'Tjänsteintelligens' });
    for (const name of ['Brandkollen', 'Konsumentkollen', 'Bolagskollen']) {
      expect(within(card).getByRole('article', { name })).toBeTruthy();
    }
    expect(within(card).getByText(/Totalt 9 sälj\./)).toBeTruthy();
  });

  it('visar Ingen registrerad än för Bolagskollen-TB i stället för 0 kr', () => {
    render(<ServiceIntelligenceCard entries={ENTRIES} sellers={SELLERS} monthKey="2026-12" />);
    const bolag = screen.getByRole('article', { name: 'Bolagskollen' });
    expect(within(bolag).getAllByText('Ingen registrerad än').length).toBe(2);
    expect(within(bolag).queryByText('0 kr')).toBeNull();
  });

  it('filter per säljare byter underlaget', () => {
    render(<ServiceIntelligenceCard entries={ENTRIES} sellers={SELLERS} monthKey="2026-12" />);
    fireEvent.click(screen.getByRole('button', { name: 'Kvist' }));
    const card = screen.getByRole('region', { name: 'Tjänsteintelligens' });
    expect(within(card).getByText(/Kvist · dec/)).toBeTruthy();
    expect(within(card).getByText(/Totalt 3 sälj/)).toBeTruthy();
    const kons = screen.getByRole('article', { name: 'Konsumentkollen' });
    expect(within(kons).getByText('0')).toBeTruthy();
  });

  it('tom månad visar förklaring utan nollsiffror', () => {
    render(<ServiceIntelligenceCard entries={ENTRIES} sellers={SELLERS} monthKey="2027-01" />);
    expect(screen.getByText(/Ingen försäljning registrerad/)).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Brandkollen' })).toBeNull();
  });

  it('markerar vald säljare som aktiv i filtret', () => {
    render(<ServiceIntelligenceCard entries={ENTRIES} sellers={SELLERS} monthKey="2026-12" />);
    const team = screen.getByRole('button', { name: 'Team' });
    expect(team.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Stille' }));
    expect(screen.getByRole('button', { name: 'Stille' }).getAttribute('aria-pressed')).toBe('true');
    expect(team.getAttribute('aria-pressed')).toBe('false');
  });
});
