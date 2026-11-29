import { describe, expect, it } from 'vitest';
import {
  aggregateHeroBaseDailyStats,
  aggregateHeroBaseHourlyMap,
  extractProfitFromLead,
  mergeHourlyBucket,
  mergeMaxHourlyMaps,
  parseIsoDurationSeconds,
  stockholmDayFromIso,
  stockholmHourFromIso,
  timingSafeSecretMatch,
} from '@/lib/herobase';

describe('HeroBase03 parsers and aggregation', () => {
  it('parses ISO 8601 TimeSpan durations accurately', () => {
    expect(parseIsoDurationSeconds('PT4M30S')).toBe(270);
    expect(parseIsoDurationSeconds('PT1H15M')).toBe(4500);
    expect(parseIsoDurationSeconds('P1DT2H')).toBe(93600);
    expect(parseIsoDurationSeconds('PT3.5S')).toBe(3.5);
    expect(parseIsoDurationSeconds('P0D')).toBe(0);
    expect(parseIsoDurationSeconds(null)).toBe(0);
  });

  it('converts timestamps to Stockholm calendar day', () => {
    // 23:15 UTC on 2026-11-29 is 00:15 CET on 2026-11-30 in Stockholm
    expect(stockholmDayFromIso('2026-11-29T23:15:00Z')).toBe('2026-11-30');
    expect(stockholmDayFromIso('2026-11-29T14:00:00Z')).toBe('2026-11-29');
  });

  it('extracts Profit/TB from lead customData or data without guessing', () => {
    expect(extractProfitFromLead({ data: { Profit: '1 250,50' } })).toBe(1250.5);
    expect(extractProfitFromLead({ customData: { TB: '900' } })).toBe(900);
    expect(extractProfitFromLead({ data: { CustomerName: 'Anna' } })).toBeNull();
  });

  it('aggregates calls, ready periods, pauses and closed leads per seller and day', () => {
    const buckets = aggregateHeroBaseDailyStats({
      userMap: { 'hb-stille': 'stille' },
      calls: [
        {
          uniqueId: 'c1',
          uniqueLeadId: 'L1',
          connected: true,
          startTime: '2026-11-28T09:00:00Z',
          conversationDuration: 'PT6M',
          wrapUpDuration: 'PT1M',
          leadStatus: 'UserProcessed',
          leadClosure: 'Success',
          user: { orgCode: 'hb-stille' },
        },
        {
          uniqueId: 'c2',
          uniqueLeadId: 'L2',
          connected: false,
          startTime: '2026-11-28T09:10:00Z',
          conversationDuration: null,
          wrapUpDuration: null,
          leadStatus: 'RedialAutomatic',
          leadClosure: 'NotSet',
          user: { orgCode: 'hb-stille' },
        },
        {
          uniqueId: 'c3',
          uniqueLeadId: 'L3',
          connected: true,
          startTime: '2026-11-28T09:20:00Z',
          conversationDuration: 'PT4M',
          wrapUpDuration: 'PT1M',
          leadStatus: 'UserProcessed',
          leadClosure: 'NotInterested',
          user: { orgCode: 'hb-stille' },
        },
      ],
      readyPeriods: [
        { orgCode: 'hb-stille', startTime: '2026-11-28T08:00:00Z', seconds: 14400 }, // 4 hours ready
      ],
      pauses: [
        { user: { orgCode: 'hb-stille' }, pauseReason: 'Lunch', startTime: '2026-11-28T12:00:00Z', duration: 'PT30M' },
      ],
      leads: [
        {
          uniqueId: 'L1',
          status: 'UserProcessed',
          closure: 'Success',
          lastModifiedTime: '2026-11-28T09:07:00Z',
          lastModifiedByUser: { orgCode: 'hb-stille' },
          data: { Profit: '550' },
        },
      ],
    });

    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toEqual({
      labelUsername: 'stille',
      entryDate: '2026-11-28',
      calls: 3,
      answeredCalls: 2,
      unansweredCalls: 1,
      contacts: 2,
      avgCallMinutes: 5, // (6 + 4) / 2 answered calls
      activeTalkMinutes: 12, // 6+1 + 4+1
      loggedInMinutes: 240,
      pauseMinutes: 30,
      hours: 4,
      salesFromCalls: 1,
      salesFromLeads: 1,
      tbFromLeads: 550,
    });
  });

  it('validates webhook secret with timing-safe equality', () => {
    expect(timingSafeSecretMatch('abc123', 'abc123')).toBe(true);
    expect(timingSafeSecretMatch('abc124', 'abc123')).toBe(false);
    expect(timingSafeSecretMatch('', 'abc123')).toBe(false);
    expect(timingSafeSecretMatch(null, 'abc123')).toBe(false);
  });

  it('extracts Stockholm hour-of-day buckets cleanly for the hourly performance heatmap', () => {
    // 2026-11-28 is winter (CET = UTC+1) -> 09:15Z is 10 CET, 13:05Z is 14 CET
    expect(stockholmHourFromIso('2026-11-28T09:15:00Z')).toBe('10');
    const hourly = aggregateHeroBaseHourlyMap({
      userMap: { 'hb-stille': 'stille' },
      calls: [
        {
          uniqueId: 'c1',
          uniqueLeadId: 'L1',
          connected: true,
          startTime: '2026-11-28T09:10:00Z',
          leadStatus: 'UserProcessed',
          leadClosure: 'Success',
          user: { orgCode: 'hb-stille' },
        },
        {
          uniqueId: 'c2',
          uniqueLeadId: 'L1',
          connected: true,
          startTime: '2026-11-28T09:40:00Z',
          leadStatus: 'RedialAutomatic',
          user: { orgCode: 'hb-stille' },
        },
        {
          uniqueId: 'c3',
          uniqueLeadId: 'L2',
          connected: false,
          startTime: '2026-11-28T13:05:00Z',
          leadStatus: 'RedialAutomatic',
          user: { orgCode: 'hb-stille' },
        },
      ],
    });

    expect(hourly['stille::2026-11-28']).toEqual({
      '10': { calls: 2, contacts: 1, sales: 1 },
      '14': { calls: 1, contacts: 0, sales: 0 },
    });
  });

  it('merges incoming webhook hour buckets incrementally without clobbering existing hours', () => {
    const first = mergeHourlyBucket(null, '09', { calls: 1, contacts: 1, sales: 0 });
    const second = mergeHourlyBucket(first, '09', { calls: 2, contacts: 1, sales: 1 });
    const third = mergeHourlyBucket(second, '13', { calls: 1, contacts: 0, sales: 0 });
    expect(third).toEqual({
      '09': { calls: 3, contacts: 2, sales: 1 },
      '13': { calls: 1, contacts: 0, sales: 0 },
    });
  });

  it('enriches hourly map from Success leads without double-counting Calls and merges non-destructively', () => {
    const hourly = aggregateHeroBaseHourlyMap({
      userMap: { 'hb-stille': 'stille' },
      calls: [
        {
          uniqueId: 'c1',
          uniqueLeadId: 'L1',
          connected: true,
          startTime: '2026-11-28T09:10:00Z',
          leadStatus: 'UserProcessed',
          leadClosure: 'Success',
          user: { orgCode: 'hb-stille' },
        },
      ],
      leads: [
        {
          uniqueId: 'L1', // already counted in c1 -> skipped
          status: 'UserProcessed',
          closure: 'Success',
          lastModifiedTime: '2026-11-28T09:15:00Z',
          lastModifiedByUser: { orgCode: 'hb-stille' },
        },
        {
          uniqueId: 'L2', // new lead without call closure -> adds sale at 15 CET
          status: 'UserProcessed',
          closure: 'Success',
          lastModifiedTime: '2026-11-28T14:20:00Z',
          lastModifiedByUser: { orgCode: 'hb-stille' },
        },
      ],
    });
    expect(hourly['stille::2026-11-28']).toEqual({
      '10': { calls: 1, contacts: 1, sales: 1 },
      '15': { calls: 0, contacts: 0, sales: 1 },
    });

    const combined = mergeMaxHourlyMaps(
      { '10': { calls: 2, contacts: 1, sales: 2 }, '11': { calls: 0, contacts: 0, sales: 1 } },
      hourly['stille::2026-11-28'],
    );
    expect(combined).toEqual({
      '10': { calls: 2, contacts: 1, sales: 2 },
      '11': { calls: 0, contacts: 0, sales: 1 },
      '15': { calls: 0, contacts: 0, sales: 1 },
    });
  });
});
