// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PeriodCompareCard } from '@/components/period-compare';
import type { Entry } from '@/lib/types';

afterEach(cleanup);

function e(date: string, p: Partial<Entry>): Entry {
  return {
    id: Math.floor(Math.random() * 1e9),
    seller_username: 'stille',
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

const TODAY = '2026-12-02';

function rowStartingWith(table: HTMLElement, text: string): HTMLElement {
  const row = Array.from(table.querySelectorAll<HTMLElement>('[role="row"]')).find((r) => r.textContent?.startsWith(text));
  if (!row) throw new Error(`Ingen rad börjar med "${text}"`);
  return row;
}

const ENTRIES: Entry[] = [
  e('2026-12-01', { sales: 6, tb_sek: 2400, brandkollen_sales: 2, brandkollen_tb: 960, konsumentkollen_sales: 4, konsumentkollen_tb: 1440 }),
  e('2026-11-03', { sales: 4, tb_sek: 1200, brandkollen_sales: 4, brandkollen_tb: 1200 }),
];

describe('PeriodCompareCard', () => {
  it('jämför förvald period A (denna månad) mot B (förra månaden)', () => {
    render(<PeriodCompareCard entries={ENTRIES} today={TODAY} scopeLabel="Dina registreringar" />);
    const card = screen.getByRole('region', { name: 'Jämför perioder' });
    const table = within(card).getByRole('table', { name: 'Jämförelse av nyckeltal' });
    const sales = rowStartingWith(table, 'Sälj totalt');
    expect(within(sales).getByText('6 st')).toBeTruthy();
    expect(within(sales).getByText('4 st')).toBeTruthy();
    expect(within(sales).getByText(/\+2 st \(\+50 %\)/)).toBeTruthy();
  });

  it('visar Ingen registrerad än när perioden saknar TB', () => {
    const rows = [e('2026-12-01', { sales: 3, tb_sek: null as unknown as number }), e('2026-11-03', { sales: 2, tb_sek: 800 })];
    render(<PeriodCompareCard entries={rows} today={TODAY} scopeLabel="Test" />);
    const table = screen.getByRole('table', { name: 'Jämförelse av nyckeltal' });
    const tb = rowStartingWith(table, 'TB totalt');
    expect(within(tb).getByText('Ingen registrerad än')).toBeTruthy();
    expect(within(tb).getByText('Ingen jämförelse')).toBeTruthy();
    expect(within(tb).queryByText('0 kr')).toBeNull();
  });

  it('listar förbättringar och försämringar', () => {
    render(<PeriodCompareCard entries={ENTRIES} today={TODAY} scopeLabel="Test" />);
    const card = screen.getByRole('region', { name: 'Jämför perioder' });
    expect(within(card).getByText(/Sälj per dag ökade \(\+50 %\)/)).toBeTruthy();
    expect(within(card).getByText(/Brandkollen: sälj per dag minskade med 2,0 st/)).toBeTruthy();
    expect(within(card).getByText(/Konsumentkollen: sälj per dag ökade med 4,0 st/)).toBeTruthy();
  });

  it('byter period A till Idag och visar att perioden saknar registreringar', () => {
    render(<PeriodCompareCard entries={ENTRIES} today={TODAY} scopeLabel="Test" />);
    fireEvent.change(screen.getByLabelText('Period A'), { target: { value: 'today' } });
    expect(screen.getByText('Ingen registrering i perioden')).toBeTruthy();
  });

  it('tidslinjen har en bucket per dag för period A', () => {
    render(<PeriodCompareCard entries={ENTRIES} today={TODAY} scopeLabel="Test" />);
    const timeline = screen.getByLabelText('Tidslinje för period A');
    expect(within(timeline).getAllByRole('listitem').length).toBe(2); // 1–2 dec
  });

  it('ogiltigt eget datumintervall visar tydligt felmeddelande', () => {
    render(<PeriodCompareCard entries={ENTRIES} today={TODAY} scopeLabel="Test" />);
    fireEvent.change(screen.getByLabelText('Period A'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('Period A från'), { target: { value: '2026-12-02' } });
    fireEvent.change(screen.getByLabelText('Period A till'), { target: { value: '2026-11-01' } });
    expect(screen.getByText(/Ogiltigt datumintervall/)).toBeTruthy();
  });
});
