import { describe, expect, it } from 'vitest';
import { buildDailyPulseGeometry } from '@/components/daily-pulse';

const W = 200;
const BASE = 46;
const TOP = 8;
/** Samma formel som komponenten: yMax = max(target,total,1)*1.12, y = BASE - v/yMax*(BASE-TOP) */
function expectY(v: number, target: number, total: number) {
  const yMax = Math.max(target, total, 1) * 1.12;
  return BASE - (Math.min(v, yMax) / yMax) * (BASE - TOP);
}

describe('buildDailyPulseGeometry', () => {
  it('ritar alltid en planlinje från 0 till målet', () => {
    const g = buildDailyPulseGeometry({ hourly: {}, total: 0, target: 10, nowHour: 12 });
    expect(g.planPath).toBe(`M 0 46 L 200 ${expectY(10, 10, 0)}`);
    expect(g.hasData).toBe(false);
  });

  it('harData är falskt först vid total 0 utan timdata', () => {
    const g = buildDailyPulseGeometry({ hourly: null, total: 0, target: 5, nowHour: 15 });
    expect(g.hasData).toBe(false);
  });

  it('ackumulerar timbuckets som trappsteg i tidsordning', () => {
    const g = buildDailyPulseGeometry({
      hourly: { '13': { sales: 2 }, '10': { sales: 3 }, '11': { sales: 1 } },
      total: 6,
      target: 10,
      nowHour: 15,
    });
    expect(g.hasData).toBe(true);
    // Tre trappsteg: vardera "L x yPrev L x yNew"
    const steps = g.linePath.match(/L [\d.]+ [\d.]+ L [\d.]+ [\d.]+/g);
    expect(steps).toHaveLength(3);
    // Slutar vid "nu" (15:00 → x = (15-8)/13*200 ≈ 107.7) med totalen 6
    const yEnd = expectY(6, 10, 6);
    expect(g.linePath.endsWith(`L 107.7 ${yEnd.toFixed(1)}`)).toBe(true);
    expect(g.endY).toBeCloseTo(yEnd, 5);
  });

  it('ignorerar ogiltiga eller tomma timbuckets', () => {
    const g = buildDailyPulseGeometry({
      hourly: { 'x': { sales: 5 }, '25': { sales: 4 }, '12': { sales: 0 }, '13': { sales: 2 } },
      total: 2,
      target: 8,
      nowHour: 14,
    });
    const steps = g.linePath.match(/L [\d.]+ [\d.]+ L [\d.]+ [\d.]+/g);
    expect(steps).toHaveLength(1);
  });

  it('faller tillbaka på rak linje till total när timdata saknas', () => {
    const g = buildDailyPulseGeometry({ hourly: {}, total: 4, target: 10, nowHour: 12 });
    expect(g.hasData).toBe(true);
    // Ingen trappstegsmarkör — bara start + slutpunkt
    expect(g.linePath.startsWith('M 0 46 L')).toBe(true);
    expect(g.linePath.match(/L [\d.]+ [\d.]+ L/g)).toBeNull();
  });

  it('klämmer nowX inom fönstret 08–21', () => {
    const early = buildDailyPulseGeometry({ hourly: {}, total: 0, target: 10, nowHour: 6 });
    const late = buildDailyPulseGeometry({ hourly: {}, total: 0, target: 10, nowHour: 23 });
    expect(early.nowX).toBe(0);
    expect(late.nowX).toBe(W);
    expect(early.expectedNow).toBe(0);
    expect(late.expectedNow).toBe(10);
  });

  it('beräknar förväntad takt linjärt över fönstret', () => {
    const mid = buildDailyPulseGeometry({ hourly: {}, total: 5, target: 10, nowHour: 14.5 });
    // (14.5-8)/13 = 0.5 → hälften av målet
    expect(mid.expectedNow).toBeCloseTo(5, 5);
  });

  it('tål target 0 utan att krascha (division by zero-säkert)', () => {
    const g = buildDailyPulseGeometry({ hourly: {}, total: 0, target: 0, nowHour: 12 });
    expect(g.planPath).toContain('M 0 46');
    expect(Number.isFinite(g.endY)).toBe(true);
  });

  it('hoppar över buckets efter fönsterslutet (21:00)', () => {
    const g = buildDailyPulseGeometry({
      hourly: { '20': { sales: 2 }, '22': { sales: 5 } },
      total: 7,
      target: 10,
      nowHour: 21,
    });
    const steps = g.linePath.match(/L [\d.]+ [\d.]+ L [\d.]+ [\d.]+/g);
    expect(steps).toHaveLength(1); // endast 20:00-bucketen
  });
});
