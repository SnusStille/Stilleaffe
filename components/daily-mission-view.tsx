'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Modal } from '@/components/ui';
import { dateLabel, monthBounds, monthLabel, parseISO } from '@/lib/calc';
import type { MonthlyPaceAnalysis, PaceStatus } from '@/lib/mission-pace';

export type ClientMission = {
  missionDate: string;
  sellerUsername: string;
  revealed: boolean;
  locked: boolean;
  openedBySellerAt?: string | null;
  startHour: number | null;
  endHour: number | null;
  workHours: number | null;
  shiftLabel: string | null;
  salesTarget: number | null;
  focusKey: string | null;
  focusTitle: string | null;
  focusDescription: string | null;
  concreteAction: string | null;
  challengeText?: string | null;
  motivationLine?: string | null;
  goalExplanation?: string | null;
  paceStatus: PaceStatus | null;
  paceReason?: string | null;
  prepFocus?: string | null;
  prepDifferent?: string | null;
  prepBeforeStart?: string | null;
  revealedToManagersAt: string | null;
  lockedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  hasCustomOverride: boolean;
};

export type MissionDashboardData = {
  viewerRole: 'seller' | 'manager';
  viewerUsername: string;
  viewerEmail?: string | null;
  emailConfigured?: boolean;
  stockholmNow: {
    isoDate: string;
    hour: number;
    minute: number;
    second: number;
    weekdayIso: number;
    timeLabel: string;
    isWorkday: boolean;
    isAfterRevealCutoff: boolean;
  };
  unlockInfo: {
    unlockDate: string;
    unlockIsoUtc: string;
    isTodayWorkday: boolean;
    isTodayUnlocked: boolean;
    remainingSeconds: number;
  };
  primaryDate: string;
  primaryMission: ClientMission | null;
  todayMission: ClientMission | null;
  missions: ClientMission[];
  pace: MonthlyPaceAnalysis;
  admin: {
    andreenEmail: string | null;
    stilleEmail?: string | null;
    emailConfigured: boolean;
    hasResendKey: boolean;
    hasFromEmail: boolean;
    hasCronSecret: boolean;
    auditLog: Array<{
      id: number;
      mission_date: string;
      action: string;
      actor_username: string;
      was_revealed: boolean;
      reason: string;
      created_at: string;
    }>;
    emailLogs: Array<{
      id: number;
      mission_date: string;
      delivery_kind: string;
      recipient_email: string | null;
      status: string;
      attempt_count: number;
      provider_message_id: string | null;
      last_error: string | null;
      sent_at: string | null;
      created_at: string;
    }>;
  } | null;
};

const FOCUS_OPTIONS = [
  { key: 'oppningen', label: 'Öppningen' },
  { key: 'behovsanalys', label: 'Behovsanalys' },
  { key: 'invandningshantering', label: 'Invändningshantering' },
  { key: 'avslut', label: 'Avslut' },
  { key: 'tempo_aktivitet', label: 'Tempo och aktivitet' },
  { key: 'kvalitet_fore_stress', label: 'Kvalitet framför stress' },
  { key: 'sjalvfortroende', label: 'Självförtroende' },
  { key: 'aterhamtning_disciplin', label: 'Återhämtning och disciplin' },
];

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function isMonToFri(iso: string): boolean {
  const wd = parseISO(iso).getUTCDay();
  return wd >= 1 && wd <= 5;
}

function dayNumberOf(iso: string): number {
  return Number(iso.slice(8, 10));
}

function weekdayShortLabel(iso: string): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(parseISO(iso));
  } catch {
    return '';
  }
}

export function DailyMissionView({
  data,
  onReload,
  toast,
}: {
  data: MissionDashboardData;
  onReload: () => Promise<void> | void;
  toast: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
}) {
  const isSeller = data.viewerRole === 'seller';
  const isManager = data.viewerRole === 'manager';

  const [inspectMission, setInspectMission] = useState<ClientMission | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [sellerEmailOpen, setSellerEmailOpen] = useState(false);
  const [openingDoor, setOpeningDoor] = useState(false);
  const [openedDates, setOpenedDates] = useState<Record<string, boolean>>({});

  // Live 1-sekunds nedräkning till 10:00 Europe/Stockholm utan omladdning
  const unlockTargetMs = useMemo(
    () => new Date(data.unlockInfo.unlockIsoUtc).getTime(),
    [data.unlockInfo.unlockIsoUtc],
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.ceil((unlockTargetMs - Date.now()) / 1000)),
  );
  const [justUnlocked, setJustUnlocked] = useState(false);
  const prevRevealedRef = useRef<boolean>(Boolean(data.primaryMission?.revealed));

  useEffect(() => {
    setSecondsLeft(Math.max(0, Math.ceil((unlockTargetMs - Date.now()) / 1000)));
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((unlockTargetMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0 && isManager && !data.unlockInfo.isTodayUnlocked) {
        void onReload();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [unlockTargetMs, isManager, data.unlockInfo.isTodayUnlocked, onReload]);

  useEffect(() => {
    const nowRevealed = Boolean(data.primaryMission?.revealed);
    if (!prevRevealedRef.current && nowRevealed && isManager) {
      setJustUnlocked(true);
      const t = window.setTimeout(() => setJustUnlocked(false), 2600);
      return () => window.clearTimeout(t);
    }
    prevRevealedRef.current = nowRevealed;
  }, [data.primaryMission?.revealed, isManager]);

  // Admin modal state (endast chefer)
  const [editDate, setEditDate] = useState<string>(data.primaryDate);
  const [editHours, setEditHours] = useState<number>(5);
  const [editSales, setEditSales] = useState<number>(3);
  const [editFocus, setEditFocus] = useState<string>('avslut');
  const [editReason, setEditReason] = useState<string>('');
  const [savingMission, setSavingMission] = useState(false);

  const [emailInput, setEmailInput] = useState<string>(data.admin?.andreenEmail || '');
  const [stilleEmailInput, setStilleEmailInput] = useState<string>(
    data.admin?.stilleEmail || (isSeller ? data.viewerEmail || '' : ''),
  );
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingStilleEmail, setSavingStilleEmail] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    if (data.admin?.andreenEmail) setEmailInput(data.admin.andreenEmail);
    if (data.admin?.stilleEmail) setStilleEmailInput(data.admin.stilleEmail);
    else if (isSeller && data.viewerEmail) setStilleEmailInput(data.viewerEmail);
  }, [data.admin?.andreenEmail, data.admin?.stilleEmail, isSeller, data.viewerEmail]);

  const missionMap = useMemo(() => {
    const m = new Map<string, ClientMission>();
    for (const item of data.missions) m.set(item.missionDate, item);
    return m;
  }, [data.missions]);

  useEffect(() => {
    const m = missionMap.get(editDate);
    if (m?.revealed && m.workHours && m.salesTarget && m.focusKey) {
      setEditHours(m.workHours);
      setEditSales(m.salesTarget);
      setEditFocus(m.focusKey);
    }
  }, [editDate, missionMap]);

  const calendarMonthKey = useMemo(
    () => (isSeller ? data.primaryDate.slice(0, 7) : data.stockholmNow.isoDate.slice(0, 7)),
    [isSeller, data.primaryDate, data.stockholmNow.isoDate],
  );

  // Kalenderrutnät Måndag–Fredag för aktuell månad (helger hanteras utan arbetsluckor)
  const calendarCells = useMemo(() => {
    const { start, end } = monthBounds(calendarMonthKey);
    const workdays: string[] = [];
    let d = start;
    while (d <= end) {
      if (isMonToFri(d)) workdays.push(d);
      const dt = parseISO(d);
      dt.setUTCDate(dt.getUTCDate() + 1);
      d = dt.toISOString().slice(0, 10);
    }
    if (!workdays.length) return [];
    const firstWd = parseISO(workdays[0]).getUTCDay(); // 1..5
    const leadingBlanks = Math.max(0, firstWd - 1);
    const cells: Array<{ date: string | null }> = [
      ...Array.from({ length: leadingBlanks }, () => ({ date: null })),
      ...workdays.map((iso) => ({ date: iso })),
    ];
    while (cells.length % 5 !== 0) cells.push({ date: null });
    return cells;
  }, [calendarMonthKey]);

  const primary = data.primaryMission;
  const primaryRevealed = Boolean(primary?.revealed);
  const sellerDoorOpened = Boolean(
    primary && (primary.openedBySellerAt || openedDates[primary.missionDate]),
  );

  async function openSellerDoor(missionDate: string) {
    setOpenedDates((prev) => ({ ...prev, [missionDate]: true }));
    setOpeningDoor(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'open_mission', missionDate }),
      });
      if (res.ok) {
        await onReload();
      }
    } catch {
      // redan öppnad lokalt om nätverket hackar till
    } finally {
      setOpeningDoor(false);
    }
  }

  async function saveAdminMission(e: React.FormEvent) {
    e.preventDefault();
    setSavingMission(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'update_mission',
          missionDate: editDate,
          workHours: editHours,
          salesTarget: editSales,
          focusKey: editFocus,
          reason: editReason.trim() || undefined,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara ändringen');
      toast('Luckan sparades och loggades.', 'ok');
      setEditReason('');
      setAdminOpen(false);
      await onReload();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte uppdatera luckan.', 'err');
    } finally {
      setSavingMission(false);
    }
  }

  async function saveRecipientEmail(username: 'affe' | 'stille', value: string, e: React.FormEvent) {
    e.preventDefault();
    if (username === 'affe') setSavingEmail(true);
    else setSavingStilleEmail(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'save_recipient_email', username, email: value.trim() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara e-post');
      toast(
        username === 'affe' ? 'Andreens e-postadress sparad.' : 'Stilles e-postadress sparad.',
        'ok',
      );
      await onReload();
    } catch (err: any) {
      toast(err?.message || 'Ogiltig e-postadress.', 'err');
    } finally {
      if (username === 'affe') setSavingEmail(false);
      else setSavingStilleEmail(false);
    }
  }

  async function triggerTestEmail(targetUsername: 'affe' | 'stille' | 'all' = 'all') {
    setSendingTest(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'send_test_email', targetUsername }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message || j.error || 'Testmejl misslyckades');
      toast(j.message || 'Testmejl skickat!', 'ok');
      await onReload();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte skicka testmejl.', 'err');
    } finally {
      setSendingTest(false);
    }
  }

  const isWeekendNow = !data.stockholmNow.isWorkday;
  const sellerShiftTitle =
    data.stockholmNow.weekdayIso === 5 || data.stockholmNow.weekdayIso === 6
      ? 'Nästa arbetspass'
      : 'Morgondagens arbetspass';

  return (
    <div className="stack" style={{ gap: 20 }}>
      {/* Diskret toppinfo & eventuell manager-hantering */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={isSeller || primaryRevealed ? 'aqua' : 'gold'}>
            {isSeller
              ? `1 arbetsdag i förväg · ${dateLabel(data.primaryDate)}`
              : primaryRevealed
                ? `Upplåst · ${dateLabel(data.primaryDate)}`
                : 'Låst till 10:00 svensk tid'}
          </Badge>
          {isWeekendNow && (
            <span className="muted" style={{ fontSize: 12.5 }}>
              Helg · Arbetsfria dagar — inga luckor lördag eller söndag
            </span>
          )}
        </div>

        {isSeller && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSellerEmailOpen(true)}
          >
            <Icon name="mail" size={14} /> {data.viewerEmail ? 'Mitt 10:00-mejl' : 'Aktivera 10:00-mejl'}
          </button>
        )}

        {isManager && data.admin && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setAdminOpen(true)}
          >
            <Icon name="settings" size={14} /> Hantera &amp; 10:00-mejl
          </button>
        )}
      </div>

      {/* HUVUDLUCKA */}
      {isManager && !primaryRevealed ? (
        <section
          className="card ll-cal-locked"
          aria-label="Stängd lucka före klockan 10:00 svensk tid"
        >
          <div className="ll-cal-lock-badge" aria-hidden="true">
            <Icon name="lock" size={24} />
          </div>
          <span className="ll-kicker gold">LÅST TILL 10:00 SVENSK TID</span>
          <h2 className="ll-cal-locked-title">
            {data.unlockInfo.isTodayWorkday
              ? `Dagens lucka (${dateLabel(data.unlockInfo.unlockDate)}) är stängd`
              : `Helg · Nästa lucka öppnas måndag ${dateLabel(data.unlockInfo.unlockDate)}`}
          </h2>
          <p className="ll-cal-locked-sub">
            {data.unlockInfo.isTodayWorkday
              ? 'Upplåsning sker automatiskt kl 10:00 (Europe/Stockholm) för både Fredland och Andreen.'
              : 'Julkalendern körs måndag–fredag. Nästa lucka låses upp automatiskt måndag kl 10:00.'}
          </p>

          <div className="ll-cal-countdown" aria-live="polite">
            <span className="ll-cal-countdown-lbl">Öppnas om</span>
            <span className="ll-cal-countdown-clock num">{formatCountdown(secondsLeft)}</span>
          </div>
        </section>
      ) : isSeller && primary && !sellerDoorOpened ? (
        <section
          className="card ll-cal-door-closed"
          aria-label="Morgondagens arbetspass — lucka att öppna"
        >
          <div className="ll-cal-door-num num">{dayNumberOf(primary.missionDate)}</div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <span className="ll-kicker aqua">{sellerShiftTitle}</span>
            <h2 className="ll-cal-hero-title" style={{ marginTop: 6 }}>
              Luckan för {dateLabel(primary.missionDate)} är redo att öppnas
            </h2>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 6, maxWidth: '52ch' }}>
              Öppna din lucka för att se arbetstid, dagens säljmål och fokusområde.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void openSellerDoor(primary.missionDate)}
            disabled={openingDoor}
          >
            <Icon name="sparkles" size={16} />
            {openingDoor ? 'Öppnar…' : 'Öppna lucka'}
          </button>
        </section>
      ) : primary && primaryRevealed ? (
        <section
          className={`card ll-cal-hero${justUnlocked ? ' just-unlocked' : ''}`}
          aria-label={isSeller ? sellerShiftTitle : 'Dagens öppna lucka'}
        >
          <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="ll-kicker aqua">
                {isSeller ? sellerShiftTitle : 'Dagens lucka · Öppen'}
              </span>
              <h2 className="ll-cal-hero-title" style={{ marginTop: 6 }}>
                {dateLabel(primary.missionDate)}
              </h2>
            </div>
            <div className="ll-cal-day-pill num">
              Lucka {dayNumberOf(primary.missionDate)}
            </div>
          </div>

          <div className="ll-cal-essentials">
            <div className="ll-cal-essential-card">
              <div className="ll-cal-essential-head">
                <Icon name="clock" size={15} />
                <span>Arbetstid</span>
              </div>
              <div className="ll-cal-essential-val num">{primary.workHours} timmar</div>
              <div className="ll-cal-essential-sub num">{primary.shiftLabel}</div>
            </div>

            <div className="ll-cal-essential-card accent">
              <div className="ll-cal-essential-head">
                <Icon name="target" size={15} />
                <span>Dagens säljmål</span>
              </div>
              <div className="ll-cal-essential-val num">{primary.salesTarget} avtal</div>
              <div className="ll-cal-essential-sub">Tydligt dagsfokus</div>
            </div>

            <div className="ll-cal-essential-card focus">
              <div className="ll-cal-essential-head">
                <Icon name="sparkles" size={15} />
                <span>Fokusområde</span>
              </div>
              <div className="ll-cal-essential-val">{primary.focusTitle}</div>
              <p className="ll-cal-focus-desc">{primary.focusDescription}</p>
              <div className="ll-cal-concrete">
                <span className="ll-cal-concrete-lbl">Att tänka på idag</span>
                <span>{primary.concreteAction}</span>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="card">
          <h2 style={{ fontSize: 17, fontWeight: 650 }}>Ingen lucka att visa ännu</h2>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>
            Nästa lucka skapas automatiskt för nästkommande arbetsdag måndag–fredag.
          </p>
        </section>
      )}

      {/* MÅNDAG–FREDAG KALENDERÖVERSIKT */}
      <section className="card" aria-label="Julkalendern måndag till fredag">
        <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="ll-kicker">Månadens luckor · Måndag–Fredag</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3, textTransform: 'capitalize' }}>
              {monthLabel(calendarMonthKey)}
            </h2>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            {isSeller
              ? 'Helger utelämnas · Morgondagens lucka öppen 1 dag i förväg'
              : 'Helger utelämnas · Varje arbetsdag öppnas kl 10:00'}
          </span>
        </div>

        <div className="ll-cal-weekdays" aria-hidden="true">
          <span>Mån</span>
          <span>Tis</span>
          <span>Ons</span>
          <span>Tor</span>
          <span>Fre</span>
        </div>

        <div className="ll-cal-grid">
          {calendarCells.map((cell, idx) => {
            if (!cell.date) {
              return <div key={`blank-${idx}`} className="ll-cal-cell empty" aria-hidden="true" />;
            }

            const iso = cell.date;
            const dayNum = dayNumberOf(iso);
            const m = missionMap.get(iso);
            const isPrimary = iso === data.primaryDate;
            const isToday = iso === data.stockholmNow.isoDate;
            const isFuture = iso > data.stockholmNow.isoDate;

            const isLockedBefore10 = m && !m.revealed;
            const isAccessible = Boolean(
              m?.revealed && (!isSeller || !isPrimary || sellerDoorOpened),
            );
            const isUnopenedSellerPrimary = Boolean(
              isSeller && isPrimary && m?.revealed && !sellerDoorOpened,
            );
            const isFutureSealed =
              !m && (isFuture || (isManager && isToday && !data.stockholmNow.isAfterRevealCutoff));

            return (
              <button
                key={iso}
                type="button"
                className={[
                  'll-cal-cell',
                  isPrimary ? 'primary' : '',
                  isAccessible ? 'open' : '',
                  isUnopenedSellerPrimary ? 'ready' : '',
                  isLockedBefore10 || isFutureSealed ? 'locked' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  if (isUnopenedSellerPrimary) {
                    void openSellerDoor(iso);
                    return;
                  }
                  if (isAccessible && m) {
                    setInspectMission(m);
                  } else if (isLockedBefore10) {
                    toast(`Luckan för ${dateLabel(iso)} öppnas kl 10:00 svensk tid.`, 'info');
                  } else if (isFutureSealed) {
                    toast(
                      isSeller
                        ? 'Du kan öppna nästa arbetsdags lucka tidigast 1 dag i förväg.'
                        : 'Luckan låses upp kl 10:00 på aktuell arbetsdag.',
                      'info',
                    );
                  }
                }}
                aria-label={`${weekdayShortLabel(iso)} ${dateLabel(iso)}`}
              >
                <div className="ll-cal-cell-top">
                  <span className="ll-cal-cell-num num">{dayNum}</span>
                  {isToday && <span className="ll-cal-cell-dot" title="Idag" />}
                  {isLockedBefore10 && <Icon name="lock" size={12} />}
                </div>

                {isAccessible && m ? (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-kpi num">
                      {m.workHours}h · {m.salesTarget} avtal
                    </span>
                    <span className="ll-cal-cell-focus">{m.focusTitle}</span>
                  </div>
                ) : isUnopenedSellerPrimary ? (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-ready">Öppna lucka</span>
                  </div>
                ) : isLockedBefore10 ? (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-muted">Låst 10:00</span>
                  </div>
                ) : isFutureSealed ? (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-muted">Kommande</span>
                  </div>
                ) : (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-muted">—</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* MINIMALISTISK MODAL FÖR VALD LUCKA */}
      <Modal
        open={Boolean(inspectMission)}
        onClose={() => setInspectMission(null)}
        title={inspectMission ? `Lucka ${dayNumberOf(inspectMission.missionDate)} · ${dateLabel(inspectMission.missionDate)}` : ''}
      >
        {inspectMission && inspectMission.revealed && (
          <div className="stack" style={{ gap: 14 }}>
            <div className="grid-2" style={{ gap: 10 }}>
              <div className="ll-cal-modal-box">
                <div className="ll-kicker">Arbetstid</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }} className="num">
                  {inspectMission.workHours} timmar
                </div>
                <div className="muted num" style={{ fontSize: 12.5 }}>{inspectMission.shiftLabel}</div>
              </div>
              <div className="ll-cal-modal-box">
                <div className="ll-kicker aqua">Dagens säljmål</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }} className="num">
                  {inspectMission.salesTarget} avtal
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>Mål för passet</div>
              </div>
            </div>

            <div className="ll-cal-modal-box">
              <div className="ll-kicker">Fokusområde</div>
              <div style={{ fontSize: 16, fontWeight: 650, marginTop: 4 }}>{inspectMission.focusTitle}</div>
              <p className="muted" style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.5 }}>
                {inspectMission.focusDescription}
              </p>
              <div className="ll-cal-concrete" style={{ marginTop: 10 }}>
                <span className="ll-cal-concrete-lbl">Att tänka på idag</span>
                <span>{inspectMission.concreteAction}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* DISKRET SÄLJAR-MODAL FÖR EGET 10:00-MEJL */}
      {isSeller && (
        <Modal
          open={sellerEmailOpen}
          onClose={() => setSellerEmailOpen(false)}
          title="Mitt 10:00-morgonmejl"
        >
          <div className="stack" style={{ gap: 14 }}>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
              Varje vardag kl 10:00 svensk tid skickas dagens lucka i Julkalendern (arbetstid, säljmål &amp; fokusområde) automatiskt till din mejl.
            </p>
            <form onSubmit={(e) => void saveRecipientEmail('stille', stilleEmailInput, e)} className="stack" style={{ gap: 10 }}>
              <label className="field">
                <span className="field-label">Din e-postadress (Stille)</span>
                <input
                  type="email"
                  className="input"
                  placeholder="stille@exempel.se"
                  value={stilleEmailInput}
                  onChange={(e) => setStilleEmailInput(e.target.value)}
                />
              </label>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingStilleEmail}>
                  {savingStilleEmail ? 'Sparar…' : 'Spara min mejl'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => void triggerTestEmail('stille')}
                  disabled={sendingTest || !data.emailConfigured || !data.viewerEmail}
                >
                  {sendingTest ? 'Skickar…' : 'Skicka testmejl'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* DISKRET CHEFSHANTERING & 10:00-MEJL MODAL */}
      {isManager && data.admin && (
        <Modal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          title="Julkalendern · Hantering & 10:00-mejl"
        >
          <div className="stack" style={{ gap: 18 }}>
            <div className="stack" style={{ gap: 12 }}>
              <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <div className="ll-kicker aqua">Automatiskt 10:00-mejl (Andreen &amp; Stille)</div>
                  <div style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 4 }}>
                    Andreen: <b style={{ color: 'var(--tx)' }}>{data.admin.andreenEmail || 'Ej angiven'}</b>
                    {' · '}
                    Stille: <b style={{ color: 'var(--tx)' }}>{data.admin.stilleEmail || 'Ej angiven'}</b>
                  </div>
                </div>
                <Badge tone={data.admin.emailConfigured ? 'mint' : 'gold'}>
                  {data.admin.emailConfigured ? 'Resend redo' : 'Resend ej konfigurerad'}
                </Badge>
              </div>

              <form onSubmit={(e) => void saveRecipientEmail('affe', emailInput, e)} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="email"
                  className="input"
                  style={{ flex: 1, minWidth: 210 }}
                  placeholder="Ange Andreens riktiga e-postadress"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingEmail}>
                  {savingEmail ? 'Sparar…' : 'Spara Andreen'}
                </button>
              </form>

              <form onSubmit={(e) => void saveRecipientEmail('stille', stilleEmailInput, e)} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="email"
                  className="input"
                  style={{ flex: 1, minWidth: 210 }}
                  placeholder="Ange Stilles riktiga e-postadress"
                  value={stilleEmailInput}
                  onChange={(e) => setStilleEmailInput(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingStilleEmail}>
                  {savingStilleEmail ? 'Sparar…' : 'Spara Stille'}
                </button>
              </form>

              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => void triggerTestEmail('all')}
                  disabled={sendingTest || !data.admin.emailConfigured}
                >
                  {sendingTest ? 'Skickar…' : 'Testmejl till sparade mottagare'}
                </button>
              </div>
            </div>

            <div className="divider" />

            <form onSubmit={saveAdminMission} className="stack" style={{ gap: 10 }}>
              <div className="ll-kicker">Loggad justering (mån–fre)</div>
              <div className="grid-2" style={{ gap: 10 }}>
                <label className="field">
                  <span className="field-label">Datum</span>
                  <input
                    type="date"
                    className="input"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span className="field-label">Fokusområde</span>
                  <select
                    className="select"
                    value={editFocus}
                    onChange={(e) => setEditFocus(e.target.value)}
                  >
                    {FOCUS_OPTIONS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Arbetstid (4–7h, slut 17:00)</span>
                  <select
                    className="select"
                    value={editHours}
                    onChange={(e) => setEditHours(Number(e.target.value))}
                  >
                    {[4, 5, 6, 7].map((h) => (
                      <option key={h} value={h}>
                        {h} timmar ({17 - h}:00–17:00)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Säljmål (2–5 avtal)</span>
                  <select
                    className="select"
                    value={editSales}
                    onChange={(e) => setEditSales(Number(e.target.value))}
                  >
                    {[2, 3, 4, 5].map((s) => (
                      <option key={s} value={s}>
                        {s} avtal
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span className="field-label">Anledning (krävs om luckan redan låsts upp)</span>
                <input
                  type="text"
                  className="input"
                  placeholder="T.ex. schemaändring"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={savingMission}>
                {savingMission ? 'Sparar…' : 'Spara ändring'}
              </button>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}

export const JulkalenderView = DailyMissionView;
