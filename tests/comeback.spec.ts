import { describe, expect, it } from 'vitest';
import { computeTeamRecords, detectComeback } from '@/lib/records';

const entry = (date: string, sales: number) => ({ entry_date: date, sales, tb_sek: sales * 100, seller_username: 'stille' });

describe('detectComeback', () => {
  it('returnerar null med färre än 6 registrerade dagar', () => {
    const entries = [entry('2026-11-24', 8), entry('2026-11-25', 2), entry('2026-11-26', 1), entry('2026-11-27', 9)];
    expect(detectComeback(entries, '2026-11-27')).toBeNull();
  });

  it('upptäcker comeback efter två svaga dagar', () => {
    // snitt ≈ 7.1 → svag dag < 3.6
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7), // baseline ~7.8
      entry('2026-11-24', 2), entry('2026-11-25', 1), // två svaga dagar
      entry('2026-11-26', 9), // comeback (≥ baseline)
    ];
    const signal = detectComeback(entries, '2026-11-26');
    expect(signal).not.toBeNull();
    expect(signal!.date).toBe('2026-11-26');
    expect(signal!.sales).toBe(9);
    expect(signal!.weakDays).toBe(2);
    expect(signal!.baseline).toBeCloseTo(6.6, 0);
  });

  it('kräver minst två svaga dagar i rad', () => {
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7),
      entry('2026-11-24', 2), // bara EN svag dag
      entry('2026-11-25', 9),
    ];
    expect(detectComeback(entries, '2026-11-25')).toBeNull();
  });

  it('kräver att comeback-dagen når eget snitt', () => {
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7),
      entry('2026-11-24', 1), entry('2026-11-25', 2),
      entry('2026-11-26', 4), // bättre men fortfarande under snittet
    ];
    expect(detectComeback(entries, '2026-11-26')).toBeNull();
  });

  it('accepterar comeback-dag inom tre kalenderdagar (helg)', () => {
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7),
      entry('2026-11-24', 1), entry('2026-11-25', 2),
      entry('2026-11-26', 10), // torsdag; idag = söndag (3 dagar senare)
    ];
    const signal = detectComeback(entries, '2026-11-29');
    expect(signal).not.toBeNull();
    expect(signal!.date).toBe('2026-11-26');
  });

  it('ignorerar gammal comeback (mer än 3 dagar sedan)', () => {
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7),
      entry('2026-11-24', 1), entry('2026-11-25', 2),
      entry('2026-11-26', 10),
    ];
    expect(detectComeback(entries, '2026-12-01')).toBeNull();
  });

  it('returnerar null när snittet är för lågt för att vara meningsfullt', () => {
    const entries = [
      entry('2026-11-16', 0), entry('2026-11-17', 1), entry('2026-11-18', 0), entry('2026-11-19', 1),
      entry('2026-11-20', 0), entry('2026-11-21', 0), entry('2026-11-24', 0), entry('2026-11-25', 1),
    ];
    expect(detectComeback(entries, '2026-11-25')).toBeNull();
  });

  it('behandlar aldrig en saknad dag som 0 — endast registrerade dagar räknas', () => {
    // Lucka i registreringarna (2026-11-24 saknas) får inte skapa falsk comeback
    const entries = [
      entry('2026-11-16', 8), entry('2026-11-17', 9), entry('2026-11-18', 7), entry('2026-11-19', 8),
      entry('2026-11-20', 8), entry('2026-11-23', 7),
      // 24:e saknas helt (ej registrerad)
      entry('2026-11-25', 8), // normal dag, ingen svag period
    ];
    expect(detectComeback(entries, '2026-11-25')).toBeNull();
  });
});

describe('computeTeamRecords (orörd befintlig motor)', () => {
  it('hittar bästa dagen och livstidssummor', () => {
    const records = computeTeamRecords(
      [entry('2026-11-20', 5), entry('2026-11-21', 12), entry('2026-11-22', 3)],
      { stille: 'Stille' },
    );
    expect(records.bestDay?.sales).toBe(12);
    expect(records.bestDay?.display_name).toBe('Stille');
    expect(records.lifetime.sales).toBe(20);
    expect(records.lifetime.days).toBe(3);
  });
});
