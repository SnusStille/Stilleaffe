import { describe, expect, it, vi, beforeEach } from 'vitest';
import { computeMonthlyPaceAnalysis, isMondayToFriday } from '@/lib/mission-pace';

// Mock 'server-only' & secrets/Supabase i unit-tester så vi kan testa hela
// serverlogiken, RBAC, DST, 5B Monthly Pace och Resend-idempotens isolerat & blixtsnabbt.
vi.mock('server-only', () => ({}));

type MockDbState = {
  app_users: Array<Record<string, any>>;
  daily_missions: Array<Record<string, any>>;
  mission_audit_log: Array<Record<string, any>>;
  mission_email_logs: Array<Record<string, any>>;
  sales_entries: Array<Record<string, any>>;
  monthly_goals: Array<Record<string, any>>;
  goals: Array<Record<string, any>>;
  user_goals: Array<Record<string, any>>;
};

function createMemoryDb(seed?: Partial<MockDbState>): MockDbState {
  return {
    app_users: seed?.app_users || [
      { username: 'stille', display_name: 'Stille', role: 'seller', is_active: true, email: null },
      { username: 'affe', display_name: 'Andreen', role: 'manager', is_active: true, email: 'andreen@example.com' },
      { username: 'fredland', display_name: 'Fredland', role: 'manager', is_active: true, email: 'fredland@example.com' },
    ],
    daily_missions: seed?.daily_missions || [],
    mission_audit_log: seed?.mission_audit_log || [],
    mission_email_logs: seed?.mission_email_logs || [],
    sales_entries: seed?.sales_entries || [],
    monthly_goals: seed?.monthly_goals || [
      { month_key: '2026-12', scope: 'personal', username: 'stille', sales_target: 100, tb_target: 50000, goal_note: '' },
      { month_key: '2026-07', scope: 'personal', username: 'stille', sales_target: 100, tb_target: 50000, goal_note: '' },
      { month_key: '2026-01', scope: 'personal', username: 'stille', sales_target: 100, tb_target: 50000, goal_note: '' },
    ],
    goals: seed?.goals || [{ id: 1, monthly_sales: 100, monthly_tb: 50000 }],
    user_goals: seed?.user_goals || [{ username: 'stille', monthly_sales: 100, monthly_tb: 50000 }],
  };
}

let activeDb: MockDbState = createMemoryDb();

function buildQuery(table: keyof MockDbState) {
  const filters: Array<(r: Record<string, any>) => boolean> = [];
  let sortCol: string | null = null;
  let sortAsc = true;
  let limitN: number | null = null;
  let mode: 'select' | 'insert' | 'update' | 'upsert' = 'select';
  let payload: any = null;
  let upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};

  const applyFilters = (rows: Record<string, any>[]) => {
    let out = rows.filter((r) => filters.every((fn) => fn(r)));
    if (sortCol) {
      const col = sortCol;
      out = [...out].sort((a, b) => {
        const av = a[col];
        const bv = b[col];
        const cmp = av == null ? -1 : bv == null ? 1 : av > bv ? 1 : av < bv ? -1 : 0;
        return sortAsc ? cmp : -cmp;
      });
    }
    if (limitN != null) out = out.slice(0, limitN);
    return out;
  };

  const execute = async () => {
    const arr = activeDb[table];
    if (mode === 'insert') {
      const items = Array.isArray(payload) ? payload : [payload];
      const inserted = items.map((item) => {
        const row = { id: arr.length + 1, created_at: new Date().toISOString(), ...item };
        arr.push(row);
        return { ...row };
      });
      return { data: inserted, error: null };
    }
    if (mode === 'update') {
      const matching = applyFilters(arr);
      for (const r of matching) Object.assign(r, payload);
      return { data: matching.map((r) => ({ ...r })), error: null };
    }
    if (mode === 'upsert') {
      const items = Array.isArray(payload) ? payload : [payload];
      const cols = (upsertOpts.onConflict || 'id').split(',').map((s) => s.trim());
      const out: Record<string, any>[] = [];
      for (const item of items) {
        const existingIdx = arr.findIndex((r) => cols.every((c) => r[c] === item[c]));
        if (existingIdx >= 0) {
          if (upsertOpts.ignoreDuplicates) {
            out.push({ ...arr[existingIdx] });
          } else {
            arr[existingIdx] = { ...arr[existingIdx], ...item };
            out.push({ ...arr[existingIdx] });
          }
        } else {
          const row = { id: arr.length + 1, created_at: new Date().toISOString(), ...item };
          arr.push(row);
          out.push({ ...row });
        }
      }
      return { data: out, error: null };
    }
    return { data: applyFilters(arr).map((r) => ({ ...r })), error: null };
  };

  const q: any = {
    select: () => q,
    eq: (col: string, val: any) => {
      filters.push((r) => r[col] === val);
      return q;
    },
    lt: (col: string, val: any) => {
      filters.push((r) => r[col] != null && r[col] < val);
      return q;
    },
    gte: (col: string, val: any) => {
      filters.push((r) => r[col] != null && r[col] >= val);
      return q;
    },
    lte: (col: string, val: any) => {
      filters.push((r) => r[col] != null && r[col] <= val);
      return q;
    },
    order: (col: string, opts?: { ascending?: boolean }) => {
      sortCol = col;
      sortAsc = opts?.ascending !== false;
      return q;
    },
    limit: (n: number) => {
      limitN = n;
      return q;
    },
    insert: (p: any) => {
      mode = 'insert';
      payload = p;
      return q;
    },
    update: (p: any) => {
      mode = 'update';
      payload = p;
      return q;
    },
    upsert: (p: any, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) => {
      mode = 'upsert';
      payload = p;
      upsertOpts = opts || {};
      return q;
    },
    then: (resolve: any, reject: any) => execute().then(resolve, reject),
  };
  return q;
}

vi.mock('@/lib/secrets', () => ({
  admin: () => ({
    from: (t: keyof MockDbState) => buildQuery(t),
  }),
}));

import {
  buildRecommendedMission,
  ensureMissionForDate,
  evaluateMissionAccess,
  getMissionDashboardPayload,
  nextManagerUnlockInfo,
  nextMondayToFriday,
  sanitizeMissionForViewer,
  stockholmLocalToEpochMs,
  stockholmNowParts,
  updateMissionWithAudit,
  type StoredMissionRow,
} from '@/lib/mission';
import {
  DAILY_MISSION_EMAIL_SUBJECT,
  dispatchDailyMissionCronEmail,
  isValidRealEmail,
  renderDailyMissionHtml,
  resolveAndreenRecipientEmail,
  sendManualTestMissionEmail,
  type ResendSendClient,
} from '@/lib/mission-email';

describe('The Daily Mission + 5B Smart Monthly Pace (All 15 Scenarios)', () => {
  beforeEach(() => {
    activeDb = createMemoryDb();
    process.env.RESEND_API_KEY = 're_test_123';
    process.env.RESEND_FROM_EMAIL = 'Label Lab <mission@labellab.se>';
    delete process.env.ANDREEN_EMAIL;
  });

  it('Scenario 1: Seller sees exactly 1 workday ahead (Mon->Tue and Fri->Mon)', () => {
    // Torsdag -> Fredag
    expect(nextMondayToFriday('2026-12-03')).toBe('2026-12-04');
    // Fredag -> Måndag (hoppar över lördag & söndag)
    expect(nextMondayToFriday('2026-12-04')).toBe('2026-12-07');

    // Torsdag 2026-12-03 kl 08:30 Stockholm — horisonten är öppen, men
    // kvällsgaten (20:00 + sparade siffror) maskerar innehållet på API-nivå
    const thursday = new Date(stockholmLocalToEpochMs('2026-12-03', 8, 30, 0));
    expect(evaluateMissionAccess({ missionDate: '2026-12-04', role: 'seller', now: thursday })).toEqual({
      visibleInCalendar: true,
      revealed: true,
    });
    // Två arbetsdagar framåt är dold även för säljare
    expect(evaluateMissionAccess({ missionDate: '2026-12-07', role: 'seller', now: thursday })).toEqual({
      visibleInCalendar: false,
      revealed: false,
    });
  });

  it('Scenario 2 & 3: Managers (Andreen & Fredland) are strictly locked before 10:00 Stockholm and unlocked at 10:00:00', async () => {
    const before10 = new Date(stockholmLocalToEpochMs('2026-12-03', 9, 59, 58));
    const at10 = new Date(stockholmLocalToEpochMs('2026-12-03', 10, 0, 0));

    const payloadLocked = await getMissionDashboardPayload({
      role: 'manager',
      username: 'fredland',
      now: before10,
    });
    expect(payloadLocked.primaryDate).toBe('2026-12-03');
    expect(payloadLocked.primaryMission?.revealed).toBe(false);
    // Inga hemligheter läcks före 10:00!
    expect(payloadLocked.primaryMission?.salesTarget).toBeNull();
    expect(payloadLocked.primaryMission?.workHours).toBeNull();
    expect(payloadLocked.primaryMission?.focusKey).toBeNull();
    expect(payloadLocked.primaryMission?.challengeText).toBeNull();
    // Säljaren kan aldrig se morgondagens uppdrag som chef heller:
    expect(payloadLocked.missions.some((m) => m.missionDate > '2026-12-03')).toBe(false);

    // Exakt 10:00:00 låses dagen upp för chefer
    const payloadUnlocked = await getMissionDashboardPayload({
      role: 'manager',
      username: 'affe',
      now: at10,
    });
    expect(payloadUnlocked.primaryMission?.revealed).toBe(true);
    expect(payloadUnlocked.primaryMission?.workHours).toBeGreaterThanOrEqual(4);
    expect(payloadUnlocked.primaryMission?.salesTarget).toBeGreaterThanOrEqual(2);
  });

  it('Scenario 4 & 5: Weekday 10:00 email goes to Andreen (never Fredland), matches dashboard & prevents duplicates', async () => {
    const sentPayloads: any[] = [];
    const mockResend: ResendSendClient = {
      emails: {
        send: async (payload, opts) => {
          sentPayloads.push({ payload, opts });
          return { data: { id: `msg_${sentPayloads.length}` }, error: null };
        },
      },
    };

    // Före 10:00 skickas inget cron-mejl
    const at0959 = new Date(stockholmLocalToEpochMs('2026-12-03', 9, 59, 0));
    const early = await dispatchDailyMissionCronEmail({ now: at0959, resendClient: mockResend });
    expect(early.status).toBe('skipped_before_10');
    expect(sentPayloads).toHaveLength(0);

    // Kl 10:00:01 skickas mejl till Andreen (aldrig till Fredland)
    const at1000 = new Date(stockholmLocalToEpochMs('2026-12-03', 10, 0, 1));
    const first = await dispatchDailyMissionCronEmail({ now: at1000, resendClient: mockResend });
    expect(first.ok).toBe(true);
    expect(first.status).toBe('sent');
    expect(first.recipientEmail).toBe('andreen@example.com');
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0].payload.to).toBe('andreen@example.com');
    expect(sentPayloads.some((p) => p.payload.to === 'fredland@example.com')).toBe(false);
    expect(sentPayloads[0].payload.subject).toBe(DAILY_MISSION_EMAIL_SUBJECT);
    expect(sentPayloads[0].opts.idempotencyKey).toBe('daily-mission-2026-12-03');

    // Jämför att mejlets siffror stämmer exakt med lagrat uppdrag i dashboarden
    const stored = activeDb.daily_missions.find((m) => m.mission_date === '2026-12-03')!;
    expect(sentPayloads[0].payload.html).toContain(`${stored.sales_target} avtal`);
    expect(sentPayloads[0].payload.html).toContain(`${stored.work_hours} h`);
    expect(sentPayloads[0].payload.html).toContain(stored.focus_title);

    // Scenario 5: Andra körningen samma dag skickar ALDRIG dubblett
    const second = await dispatchDailyMissionCronEmail({ now: at1000, resendClient: mockResend });
    expect(second.status).toBe('skipped_already_sent');
    expect(sentPayloads).toHaveLength(1);
  });

  it('Scenario 6: Reload stability & post-reveal audit logging', async () => {
    const t = new Date(stockholmLocalToEpochMs('2026-12-03', 11, 0, 0));
    const first = await ensureMissionForDate({ missionDate: '2026-12-03', now: t });
    // Ändra sales_entries kraftigt efter att uppdraget redan skapats & låsts
    activeDb.sales_entries.push({ seller_username: 'stille', entry_date: '2026-12-02', sales: 15, tb_sek: 7000, hours: 6 });
    const reloaded = await ensureMissionForDate({ missionDate: '2026-12-03', now: t });
    expect(reloaded.row.work_hours).toBe(first.row.work_hours);
    expect(reloaded.row.sales_target).toBe(first.row.sales_target);
    expect(reloaded.row.focus_key).toBe(first.row.focus_key);

    // Försök redigera avslöjat uppdrag utan motivering -> blockeras
    await expect(
      updateMissionWithAudit({
        missionDate: '2026-12-03',
        actorUsername: 'affe',
        workHours: 6,
        salesTarget: 4,
        focusKey: 'avslut',
        now: t,
      }),
    ).rejects.toThrow(/redan avslöjats/i);

    // Med tydlig motivering -> loggas som post_reveal_correction
    await updateMissionWithAudit({
      missionDate: '2026-12-03',
      actorUsername: 'affe',
      workHours: 6,
      salesTarget: 4,
      focusKey: 'avslut',
      reason: 'Sjukfrånvaro förmiddag, ny plan.',
      now: t,
    });
    expect(activeDb.mission_audit_log.some((a) => a.action === 'post_reveal_correction' && a.was_revealed === true)).toBe(true);
  });

  it('Scenario 7: Weekends (Saturday & Sunday) generate zero missions and skip cron emails', async () => {
    expect(isMondayToFriday('2026-12-05')).toBe(false); // Lördag
    expect(isMondayToFriday('2026-12-06')).toBe(false); // Söndag

    const pace = computeMonthlyPaceAnalysis({
      monthKey: '2026-12',
      referenceDate: '2026-12-05',
      entries: [],
      targetSales: 100,
      targetTb: 50000,
    });
    expect(() => buildRecommendedMission({ missionDate: '2026-12-05', pace })).toThrow(/måndag–fredag/);

    const sat = new Date(stockholmLocalToEpochMs('2026-12-05', 10, 0, 0));
    const unlock = nextManagerUnlockInfo(sat);
    expect(unlock.isTodayWorkday).toBe(false);
    expect(unlock.unlockDate).toBe('2026-12-07'); // Måndag!

    const res = await dispatchDailyMissionCronEmail({ now: sat });
    expect(res.status).toBe('skipped_weekend');
  });

  it('Scenario 8: DST winter (CET +1) and summer (CEST +2) both resolve 10:00 Europe/Stockholm accurately', () => {
    // Vintertid CET (+01:00): 09:00 UTC = 10:00 Stockholm
    const winterUtc = new Date('2026-01-15T09:00:00.000Z');
    const wp = stockholmNowParts(winterUtc);
    expect(wp.hour).toBe(10);
    expect(wp.isAfterRevealCutoff).toBe(true);
    expect(stockholmLocalToEpochMs('2026-01-15', 10, 0, 0)).toBe(winterUtc.getTime());

    // Sommartid CEST (+02:00): 08:00 UTC = 10:00 Stockholm
    const summerUtc = new Date('2026-07-15T08:00:00.000Z');
    const sp = stockholmNowParts(summerUtc);
    expect(sp.hour).toBe(10);
    expect(sp.isAfterRevealCutoff).toBe(true);
    expect(stockholmLocalToEpochMs('2026-07-15', 10, 0, 0)).toBe(summerUtc.getTime());
  });

  it('Scenario 9 & 10: Hard bounds enforced across all pace statuses (4-7h ending 17:00, 2-5 contracts)', () => {
    const scenarios = [
      { target: 20, actual: 25, label: 'AHEAD' },
      { target: 100, actual: 20, label: 'ON_TRACK' },
      { target: 500, actual: 2, label: 'EXTREME_DEFICIT' },
    ];
    for (const s of scenarios) {
      const entries = [
        { entry_date: '2026-12-01', sales: Math.floor(s.actual / 2), tb_sek: 3000, hours: 5 },
        { entry_date: '2026-12-02', sales: Math.ceil(s.actual / 2), tb_sek: 3000, hours: 5 },
      ];
      const pace = computeMonthlyPaceAnalysis({
        monthKey: '2026-12',
        referenceDate: '2026-12-02',
        entries,
        targetSales: s.target,
        targetTb: 40000,
      });
      for (const d of ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08']) {
        const m = buildRecommendedMission({ missionDate: d, pace });
        expect(m.work_hours).toBeGreaterThanOrEqual(4);
        expect(m.work_hours).toBeLessThanOrEqual(7);
        expect(m.end_hour).toBe(17);
        expect(m.start_hour).toBe(17 - m.work_hours);
        expect(m.sales_target).toBeGreaterThanOrEqual(2);
        expect(m.sales_target).toBeLessThanOrEqual(5);
      }
    }
  });

  it('Scenario 11: RBAC isolation hides manager-only admin data from sellers and masks unrevealed missions from managers', async () => {
    const thursMorning = new Date(stockholmLocalToEpochMs('2026-12-03', 8, 0, 0));
    const sellerView = await getMissionDashboardPayload({
      role: 'seller',
      username: 'stille',
      now: thursMorning,
    });
    expect(sellerView.admin).toBeNull();
    expect(sellerView.primaryDate).toBe('2026-12-04'); // Fredag
    // Kvällsgate: kl 08:00 utan sparade siffror är morgondagens lucka maskerad
    expect(sellerView.primaryMission?.revealed).toBe(false);
    expect(sellerView.nextDoor?.unlocked).toBe(false);
    expect(sellerView.nextDoor?.entryRegistered).toBe(false);
    expect(sellerView.nextDoor?.timeReached).toBe(false);

    // Chef får varken morgondagen eller dagens mission före 10:00
    const row: StoredMissionRow = buildRecommendedMission({
      missionDate: '2026-12-04',
      pace: sellerView.pace,
    });
    expect(sanitizeMissionForViewer(row, 'manager', thursMorning)).toBeNull();
  });

  it('5B Smart Monthly Pace: separates logged vs planned hours, flags <2 days uncertainty & realistic deficits', () => {
    const sparsePace = computeMonthlyPaceAnalysis({
      monthKey: '2026-12',
      referenceDate: '2026-12-03',
      entries: [{ entry_date: '2026-12-01', sales: 4, tb_sek: 1800, hours: null }],
      targetSales: 120,
      targetTb: 60000,
      plannedMissions: [{ mission_date: '2026-12-04', work_hours: 6 }],
    });
    expect(sparsePace.isReliableForecast).toBe(false);
    expect(sparsePace.uncertaintyNote).toMatch(/minst 2 arbetsdagar/i);
    expect(sparsePace.expectedSalesAtCurrentPace).toBeNull();
    expect(sparsePace.actualHoursLogged).toBe(0);
    expect(sparsePace.plannedFutureHours).toBe(6);

    const impossiblePace = computeMonthlyPaceAnalysis({
      monthKey: '2026-12',
      referenceDate: '2026-12-28',
      entries: [
        { entry_date: '2026-12-01', sales: 3, tb_sek: 1200, hours: 5 },
        { entry_date: '2026-12-02', sales: 3, tb_sek: 1200, hours: 5 },
      ],
      targetSales: 100,
      targetTb: 50000,
    });
    expect(impossiblePace.unrealisticTarget).toBe(true);
    expect(impossiblePace.unrealisticNote).toMatch(/max 5 avtal|5 avtal\/dag/i);
  });

  it('Scenario 14 & 15: Missing/synthetic email never guessed; transient errors retried up to 3 times', async () => {
    activeDb.app_users[1].email = null; // affe saknar mejl
    expect(isValidRealEmail('affe@labellab.local')).toBe(false);
    const missing = await resolveAndreenRecipientEmail();
    expect(missing).toEqual({ email: null, source: 'missing' });

    const at10 = new Date(stockholmLocalToEpochMs('2026-12-03', 10, 5, 0));
    const missingRes = await dispatchDailyMissionCronEmail({ now: at10 });
    expect(missingRes.status).toBe('skipped_missing_email');

    // Återställ Andreens riktiga mejl och testa retry 2 misslyckanden -> 3:e försöket lyckas
    activeDb.app_users[1].email = 'andreen@label.se';
    activeDb.mission_email_logs = [];
    let calls = 0;
    const flakyResend: ResendSendClient = {
      emails: {
        send: async () => {
          calls += 1;
          if (calls < 3) return { data: null, error: { message: 'Temporary 503' } };
          return { data: { id: 'ok_retry_3' }, error: null };
        },
      },
    };
    const retried = await dispatchDailyMissionCronEmail({
      now: at10,
      resendClient: flakyResend,
      retryDelayMs: [0, 0],
    });
    expect(retried.status).toBe('sent');
    expect(retried.attempts).toBe(3);
    expect(retried.providerMessageId).toBe('ok_retry_3');

    // Manuell test före 10:00 använder alltid säker exempelvy utan att avslöja dagens mission
    const before10 = new Date(stockholmLocalToEpochMs('2026-12-04', 8, 30, 0));
    let capturedHtml = '';
    const testRes = await sendManualTestMissionEmail({
      now: before10,
      resendClient: {
        emails: {
          send: async (p) => {
            capturedHtml = p.html;
            return { data: { id: 'test_safe' }, error: null };
          },
        },
      },
    });
    expect(testRes.ok).toBe(true);
    expect(testRes.isTestSample).toBe(true);
    expect(capturedHtml).toContain('Testutskick');

    // Render smoke test
    const sampleHtml = await renderDailyMissionHtml({
      mission: activeDb.daily_missions[0] as StoredMissionRow,
      isTestSample: false,
    });
    expect(sampleHtml).toContain('Öppna Julkalendern i Label Lab');
    expect(sampleHtml).toContain('JULKALENDERN');
    expect(sampleHtml).toContain('PROJEKT RÄDDA DE SOM RÄDDAS KAN');
    expect(sampleHtml).toContain('Daila effektivt 13:00–18:00');
    expect(sampleHtml).toContain('1 pinne');
    expect(sampleHtml).toContain('innan 15:00');
    expect(sampleHtml).toContain('hämtemat');
    expect(sampleHtml).toContain('#080B10');
    expect(sampleHtml).toContain('#55DDE0');
  });

  it('Scenario 16: Seller click-to-open persists opened_by_seller_at and hides it from managers', async () => {
    const thurs = new Date(stockholmLocalToEpochMs('2026-12-03', 8, 30, 0));
    const { markMissionOpenedBySeller } = await import('@/lib/mission');

    // Kl 08:30 utan sparade siffror blockerar kvällsgaten — tydligt fel
    await expect(
      markMissionOpenedBySeller({ missionDate: '2026-12-04', sellerUsername: 'stille', now: thurs }),
    ).rejects.toThrow(/20:00/);

    // Registrera dagens siffror + passera 20:00 → nästa lucka öppnas
    activeDb.sales_entries.push({ seller_username: 'stille', entry_date: '2026-12-03', sales: 5, tb_sek: 2500, hours: 6 });
    const thursEvening = new Date(stockholmLocalToEpochMs('2026-12-03', 21, 0, 0));

    const beforeOpen = await getMissionDashboardPayload({
      role: 'seller',
      username: 'stille',
      now: thursEvening,
    });
    expect(beforeOpen.primaryDate).toBe('2026-12-04');
    expect(beforeOpen.nextDoor?.unlocked).toBe(true);
    expect(beforeOpen.primaryMission?.openedBySellerAt).toBeNull();

    // Seller clicks "Öppna lucka" -> persists opened_by_seller_at
    const opened = await markMissionOpenedBySeller({ missionDate: '2026-12-04', sellerUsername: 'stille', now: thursEvening });
    expect(opened.openedAt).toBeTruthy();

    // Reloading confirms persisted opened_by_seller_at
    const afterOpen = await getMissionDashboardPayload({
      role: 'seller',
      username: 'stille',
      now: thursEvening,
    });
    expect(afterOpen.primaryMission?.openedBySellerAt).toBe(opened.openedAt);

    // Managers at 10:00 on 2026-12-04 still do not receive seller-only openedBySellerAt metadata
    const fridayAt10 = new Date(stockholmLocalToEpochMs('2026-12-04', 10, 5, 0));
    const managerView = await getMissionDashboardPayload({
      role: 'manager',
      username: 'affe',
      now: fridayAt10,
    });
    expect(managerView.primaryMission?.openedBySellerAt).toBeNull();
  });

  it('Scenario 17: Multi-recipient 10:00 email delivers tailored emails to BOTH Andreen & Stille (never Fredland) with per-recipient idempotency', async () => {
    activeDb.app_users[0].email = 'stille@example.com'; // Stille har angett mejl
    activeDb.app_users[1].email = 'andreen@example.com';

    const sent: Array<{ to: string; html: string; idempotencyKey?: string }> = [];
    const mockResend: ResendSendClient = {
      emails: {
        send: async (payload, opts) => {
          sent.push({ to: payload.to, html: payload.html, idempotencyKey: opts?.idempotencyKey });
          return { data: { id: `multi_${sent.length}` }, error: null };
        },
      },
    };

    const at10 = new Date(stockholmLocalToEpochMs('2026-12-03', 10, 1, 0));
    const first = await dispatchDailyMissionCronEmail({ now: at10, resendClient: mockResend });
    expect(first.ok).toBe(true);
    expect(first.status).toBe('sent');
    expect(sent.map((s) => s.to)).toEqual(['andreen@example.com', 'stille@example.com']);
    expect(sent.some((s) => s.to === 'fredland@example.com')).toBe(false);

    // Per-recipient idempotency keys & role-specific greeting/copy
    expect(sent[0].idempotencyKey).toBe('daily-mission-2026-12-03');
    expect(sent[0].html).toContain('Hej Andreen');
    expect(sent[0].html).toContain('Dagens riktning — Daila 13–18 · 1 pinne innan 15:00');
    expect(sent[0].html).toContain('Säljare: Stille');
    expect(sent[0].html).toContain('Projekt Rädda de som räddas kan');
    expect(sent[0].html).toContain('Daila');
    expect(sent[0].html).toContain('13:00–18:00');
    expect(sent[0].html).toContain('1 pinne');
    expect(sent[0].html).toContain('innan 15:00');
    expect(sent[0].html).toContain('hämtemat');

    expect(sent[1].idempotencyKey).toBe('daily-mission-2026-12-03-stille');
    expect(sent[1].html).toContain('Hej Stille');
    expect(sent[1].html).toContain('God morgon — Daila 13–18 · 1 pinne innan 15:00');
    expect(sent[1].html).toContain('Ditt arbetspass idag');
    expect(sent[1].html).toContain('Projekt Rädda de som räddas kan');

    // Second run same day sends ZERO duplicates
    const second = await dispatchDailyMissionCronEmail({ now: at10, resendClient: mockResend });
    expect(second.status).toBe('skipped_already_sent');
    expect(sent).toHaveLength(2);

    // If only affe had been sent earlier, adding Stille later sends ONLY to Stille without resending to affe
    activeDb.mission_email_logs = [
      {
        id: 99,
        mission_date: '2026-12-04',
        delivery_kind: 'daily_cron',
        recipient_username: 'affe',
        recipient_email: 'andreen@example.com',
        status: 'sent',
        attempt_count: 1,
        provider_message_id: 'msg_affe_already',
      },
    ];
    const nextDayAt10 = new Date(stockholmLocalToEpochMs('2026-12-04', 10, 1, 0));
    const catchup = await dispatchDailyMissionCronEmail({ now: nextDayAt10, resendClient: mockResend });
    expect(catchup.ok).toBe(true);
    expect(sent).toHaveLength(3);
    expect(sent[2].to).toBe('stille@example.com');
    expect(sent[2].idempotencyKey).toBe('daily-mission-2026-12-04-stille');
  });
});
