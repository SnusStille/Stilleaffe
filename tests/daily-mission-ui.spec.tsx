// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DailyMissionView, type MissionDashboardData } from '@/components/daily-mission-view';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const basePace = {
  monthKey: '2026-12',
  referenceDate: '2026-12-03',
  targetSales: 100,
  targetTb: 50000,
  actualSales: 18,
  actualTb: 8200,
  totalWorkdays: 21,
  elapsedWorkdays: 3,
  remainingWorkdays: 18,
  loggedDaysCount: 3,
  actualHoursLogged: 16,
  actualSalesPerHour: 1.13,
  plannedFutureHours: 5,
  currentPacePerDay: 6,
  requiredSalesPerRemainingDay: 4.6,
  expectedSalesAtCurrentPace: 126,
  expectedCumulativeToday: 14.3,
  paceDeltaSales: 3.7,
  paceStatus: 'AHEAD_OF_TARGET' as const,
  paceLabel: 'AHEAD OF TARGET',
  paceHeadline: 'Du ligger 4 avtal före planerad takt.',
  isReliableForecast: true,
  uncertaintyNote: null,
  unrealisticTarget: false,
  unrealisticNote: null,
  chartPoints: [
    { date: '2026-12-01', label: '1', idealCumulative: 4.8, actualCumulative: 6, projectedCumulative: null },
    { date: '2026-12-02', label: '2', idealCumulative: 9.5, actualCumulative: 12, projectedCumulative: null },
  ],
};

function makeData(overrides?: Partial<MissionDashboardData>): MissionDashboardData {
  const unlockUtc = new Date(Date.now() + 3600_000).toISOString();
  return {
    viewerRole: 'seller',
    viewerUsername: 'stille',
    stockholmNow: {
      isoDate: '2026-12-03',
      hour: 8,
      minute: 45,
      second: 0,
      weekdayIso: 4,
      timeLabel: '08:45:00',
      isWorkday: true,
      isAfterRevealCutoff: false,
    },
    unlockInfo: {
      unlockDate: '2026-12-03',
      unlockIsoUtc: unlockUtc,
      isTodayWorkday: true,
      isTodayUnlocked: false,
      remainingSeconds: 3600,
    },
    primaryDate: '2026-12-04',
    primaryMission: {
      missionDate: '2026-12-04',
      sellerUsername: 'stille',
      revealed: true,
      locked: false,
      openedBySellerAt: '2026-12-03T07:45:00.000Z',
      startHour: 12,
      endHour: 17,
      workHours: 5,
      shiftLabel: '12:00–17:00',
      salesTarget: 3,
      focusKey: 'avslut',
      focusTitle: 'Avslut',
      focusDescription: 'Våga be om affären tydligt.',
      concreteAction: 'Summera värdet och ställ en rak fråga.',
      challengeText: 'Ställ en konkret avslutsfråga i minst fem samtal.',
      motivationLine: 'Led affären hela vägen över linjen.',
      goalExplanation: 'Tydligare avslut lyfter dagskvoten.',
      paceStatus: 'AHEAD_OF_TARGET',
      paceReason: 'Du ligger före planerad takt.',
      prepFocus: 'Tydligt och varmt avslut.',
      prepDifferent: 'Sluta prata direkt efter frågan.',
      prepBeforeStart: 'Bestäm exakt avslutningsmening.',
      revealedToManagersAt: null,
      lockedAt: null,
      createdBy: 'system',
      updatedBy: null,
      createdAt: null,
      updatedAt: null,
      hasCustomOverride: false,
    },
    todayMission: null,
    missions: [],
    pace: basePace,
    admin: null,
    ...overrides,
  };
}

describe('<DailyMissionView/> (Julkalendern)', () => {
  it('lets seller click "Öppna lucka" on unopened tomorrow pass and persists open_mission', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const onReload = vi.fn();

    const data = makeData();
    data.primaryMission!.openedBySellerAt = null;
    data.missions = [data.primaryMission!];

    render(<DailyMissionView data={data} onReload={onReload} toast={() => {}} />);

    // Before clicking: closed door state without spoiling shift hours/sales target
    expect(screen.getByText(/Morgondagens arbetspass/i)).toBeTruthy();
    expect(screen.getByText(/Luckan för .* är redo att öppnas/i)).toBeTruthy();
    expect(screen.queryByText('12:00–17:00')).toBeNull();

    // Click to open door
    fireEvent.click(screen.getByRole('button', { name: /Öppna lucka/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String((fetchMock.mock.calls[0] as any)[1].body))).toEqual({
      action: 'open_mission',
      missionDate: '2026-12-04',
    });
    expect(screen.getByText('12:00–17:00')).toBeTruthy();
    expect(screen.getByText('3 avtal')).toBeTruthy();
    expect(screen.getAllByText('Avslut').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Hantera & 10:00-mejl/i)).toBeNull();
  });

  it('renders minimalist 3-part card and Mon-Fri calendar grid when seller door is opened', () => {
    const data = makeData();
    data.missions = [data.primaryMission!];
    render(<DailyMissionView data={data} onReload={() => {}} toast={() => {}} />);

    expect(screen.getAllByText(/Morgondagens arbetspass/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('5 timmar')).toBeTruthy();
    expect(screen.getByText('12:00–17:00')).toBeTruthy();
    expect(screen.getByText('3 avtal')).toBeTruthy();
    expect(screen.getAllByText('Avslut').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Summera värdet och ställ en rak fråga/i)).toBeTruthy();
    expect(screen.getByText(/Månadens luckor · Måndag–Fredag/i)).toBeTruthy();
    // Weekends omitted
    expect(screen.queryByText('Lör')).toBeNull();
    expect(screen.queryByText('Sön')).toBeNull();
  });

  it('renders live locked countdown for managers before 10:00 and opens discreet settings modal', () => {
    const data = makeData({
      viewerRole: 'manager',
      viewerUsername: 'fredland',
      primaryDate: '2026-12-03',
      primaryMission: {
        missionDate: '2026-12-03',
        sellerUsername: 'stille',
        revealed: false,
        locked: false,
        openedBySellerAt: null,
        startHour: null,
        endHour: null,
        workHours: null,
        shiftLabel: null,
        salesTarget: null,
        focusKey: null,
        focusTitle: null,
        focusDescription: null,
        concreteAction: null,
        challengeText: null,
        motivationLine: null,
        goalExplanation: null,
        paceStatus: null,
        paceReason: null,
        prepFocus: null,
        prepDifferent: null,
        prepBeforeStart: null,
        revealedToManagersAt: null,
        lockedAt: null,
        createdBy: null,
        updatedBy: null,
        createdAt: null,
        updatedAt: null,
        hasCustomOverride: false,
      },
      admin: {
        andreenEmail: null,
        emailConfigured: false,
        hasResendKey: false,
        hasFromEmail: false,
        hasCronSecret: false,
        auditLog: [],
        emailLogs: [],
      },
    });

    render(<DailyMissionView data={data} onReload={() => {}} toast={() => {}} />);
    expect(screen.getAllByText(/LÅST TILL 10:00 SVENSK TID/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Dagens lucka .* är stängd/i)).toBeTruthy();
    expect(screen.getByText(/Öppnas om/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Hantera & 10:00-mejl/i }));
    expect(screen.getByText(/Automatiskt 10:00-mejl \(Andreen & Stille\)/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/Ange Andreens riktiga e-postadress/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/Ange Stilles riktiga e-postadress/i)).toBeTruthy();
  });

  it('lets seller configure their own 10:00 morning email inside Julkalendern', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, email: 'stille@stilledev.se' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const onReload = vi.fn();

    const data = makeData({ viewerEmail: null, emailConfigured: true });
    data.missions = [data.primaryMission!];

    render(<DailyMissionView data={data} onReload={onReload} toast={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /Aktivera 10:00-mejl/i }));
    const input = screen.getByPlaceholderText(/stille@exempel\.se/i);
    fireEvent.change(input, { target: { value: 'stille@stilledev.se' } });
    fireEvent.click(screen.getByRole('button', { name: /Spara min mejl/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String((fetchMock.mock.calls[0] as any)[1].body))).toEqual({
      action: 'save_recipient_email',
      username: 'stille',
      email: 'stille@stilledev.se',
    });
  });
});
