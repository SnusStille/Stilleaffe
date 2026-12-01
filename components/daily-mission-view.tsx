'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Modal } from '@/components/ui';
import { dateLabel, isWorkday, monthBounds, monthLabel, parseISO } from '@/lib/calc';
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

export type SellerNextDoorGate = {
  missionDate: string;
  referenceDate: string;
  unlocked: boolean;
  entryRegistered: boolean;
  timeReached: boolean;
  unlockAtIsoUtc: string;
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
  nextDoor?: SellerNextDoorGate | null;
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
  // Arbetsdagar i kalendern = mån–fre minus svenska helgdagar (delad logik)
  return isWorkday(iso);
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
  onRegisterToday,
}: {
  data: MissionDashboardData;
  onReload: () => Promise<void> | void;
  toast: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
  onRegisterToday?: () => void;
}) {
  const isSeller = data.viewerRole === 'seller';
  const isManager = data.viewerRole === 'manager';

  const [inspectMission, setInspectMission] = useState<ClientMission | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [sellerEmailOpen, setSellerEmailOpen] = useState(false);
  const [openingDoor, setOpeningDoor] = useState(false);
  const [openedDates, setOpenedDates] = useState<Record<string, boolean>>({});

  // Live 1-sekunds nedräkning (chef: 10:00-regel, säljare: 20:00-gate) utan omladdning
  const gate = data.nextDoor ?? null;
  const sellerGateLocked = isSeller && Boolean(gate && !gate.unlocked);
  const unlockTargetMs = useMemo(
    () =>
      new Date(
        sellerGateLocked && gate ? gate.unlockAtIsoUtc : data.unlockInfo.unlockIsoUtc,
      ).getTime(),
    [sellerGateLocked, gate, data.unlockInfo.unlockIsoUtc],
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
      if (
        rem === 0 &&
        ((isManager && !data.unlockInfo.isTodayUnlocked) ||
          (sellerGateLocked && gate?.entryRegistered))
      ) {
        void onReload();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [unlockTargetMs, isManager, data.unlockInfo.isTodayUnlocked, sellerGateLocked, gate?.entryRegistered, onReload]);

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
          <Badge tone={isSeller ? (sellerGateLocked ? 'gold' : 'aqua') : primaryRevealed ? 'aqua' : 'gold'}>
            {isSeller
              ? sellerGateLocked
                ? `Nästa lucka låst · ${dateLabel(data.primaryDate)}`
                : `Nästa lucka redo · ${dateLabel(data.primaryDate)}`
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
      ) : isSeller && primary && !primaryRevealed ? (
        <section
          className="card ll-cal-gate"
          aria-label="Nästa lucka är låst tills villkoren är uppfyllda"
        >
          <div className="ll-cal-lock-badge" aria-hidden="true">
            <Icon name="lock" size={22} />
          </div>
          <span className="ll-kicker gold">
            NÄSTA LUCKA · {dateLabel(primary.missionDate).toUpperCase()}
          </span>
          <h2 className="ll-cal-locked-title">
            Lucka {dayNumberOf(primary.missionDate)} låses upp ikväll
          </h2>
          <p className="ll-cal-locked-sub">
            Nästa arbetsdags lucka öppnas automatiskt när båda villkoren är uppfyllda:
          </p>

          <div className="ll-cal-gate-conds">
            <div className={`ll-cal-gate-cond${gate?.entryRegistered ? ' done' : ''}`}>
              <span className="ll-cal-gate-ic" aria-hidden="true">
                <Icon name={gate?.entryRegistered ? 'check' : 'edit'} size={14} />
              </span>
              <div style={{ minWidth: 0 }}>
                <strong>Dagens siffror sparade</strong>
                <span className="muted">
                  {gate?.entryRegistered
                    ? `Registrerade för ${dateLabel(gate.referenceDate)}`
                    : `Registrera resultatet för ${gate ? dateLabel(gate.referenceDate) : 'idag'} först`}
                </span>
              </div>
            </div>
            <div className={`ll-cal-gate-cond${gate?.timeReached ? ' done' : ''}`}>
              <span className="ll-cal-gate-ic" aria-hidden="true">
                <Icon name={gate?.timeReached ? 'check' : 'clock'} size={14} />
              </span>
              <div style={{ minWidth: 0 }}>
                <strong>Klockan 20:00 svensk tid</strong>
                <span className="muted">
                  {gate?.timeReached ? 'Tiden är passerad' : 'Luckan öppnas automatiskt vid 20:00'}
                </span>
              </div>
            </div>
          </div>

          {gate && !gate.entryRegistered && onRegisterToday && (
            <div style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={onRegisterToday}>
                <Icon name="edit" size={14} /> Registrera dagens siffror
              </button>
            </div>
          )}
          {gate?.entryRegistered && !gate.timeReached && (
            <div className="ll-cal-countdown" aria-live="polite">
              <span className="ll-cal-countdown-lbl">Öppnas om</span>
              <span className="ll-cal-countdown-clock num">{formatCountdown(secondsLeft)}</span>
            </div>
          )}
        </section>
      ) : isSeller && primary && !sellerDoorOpened ? (
        <section
          className="card ll-cal-door-closed is-compact"
          aria-label="Morgondagens arbetspass — lucka att öppna"
        >
          <div className="ll-cal-door-num num">{dayNumberOf(primary.missionDate)}</div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <span className="ll-kicker aqua">{sellerShiftTitle} · {primary.missionDate}</span>
            <h2 className="ll-cal-hero-title" style={{ marginTop: 3 }}>
              Lucka {dayNumberOf(primary.missionDate)} är redo att öppnas
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => void openSellerDoor(primary.missionDate)}
            disabled={openingDoor}
          >
            <Icon name="sparkles" size={14} />
            {openingDoor ? 'Öppnar…' : 'Öppna lucka'}
          </button>
        </section>
      ) : primary && primaryRevealed ? (
        <section
          className={`card ll-cal-hero is-compact${justUnlocked ? ' just-unlocked' : ''}`}
          aria-label={isSeller ? sellerShiftTitle : 'Dagens öppna lucka'}
        >
          <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="ll-cal-day-pill num">Lucka {dayNumberOf(primary.missionDate)}</span>
              <span className="ll-kicker aqua" style={{ margin: 0 }}>
                {isSeller ? sellerShiftTitle : 'Dagens lucka'} · {primary.missionDate}
              </span>
            </div>
            <span className="muted" style={{ fontSize: 12 }}>
              {primary.concreteAction}
            </span>
          </div>

          <div className="ll-cal-compact-bar">
            <div className="ll-cal-compact-stat">
              <span className="ll-cal-compact-k"><Icon name="clock" size={13} /> Arbetstid</span>
              <strong className="num">{primary.workHours}h · {primary.shiftLabel}</strong>
            </div>
            <div className="ll-cal-compact-stat accent">
              <span className="ll-cal-compact-k"><Icon name="target" size={13} /> Säljmål</span>
              <strong className="num">{primary.salesTarget} avtal</strong>
            </div>
            <div className="ll-cal-compact-stat">
              <span className="ll-cal-compact-k"><Icon name="sparkles" size={13} /> Fokus</span>
              <strong>{primary.focusTitle}</strong>
            </div>
          </div>
        </section>
      ) : (
        <section className="card is-compact" style={{ padding: '14px 18px' }}>
          <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 14.5 }}>Ingen lucka att visa ännu</strong>
            <span className="muted" style={{ fontSize: 12.5 }}>
              Nästa lucka skapas automatiskt måndag–fredag.
            </span>
          </div>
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
              ? 'Helger & helgdagar utelämnas · Nästa lucka öppnas kl 20:00 när dagens siffror är sparade'
              : 'Helger & helgdagar utelämnas · Varje arbetsdag öppnas kl 10:00'}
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
            const isSellerGated = Boolean(
              isSeller && m && !m.revealed && gate && iso === gate.missionDate,
            );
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
                  isSellerGated ? 'gated' : '',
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
                  } else if (isSellerGated && gate) {
                    toast(
                      gate.entryRegistered
                        ? 'Dagens siffror är sparade — luckan öppnas automatiskt kl 20:00 svensk tid.'
                        : `Registrera dagens siffror (${dateLabel(gate.referenceDate)}) först — luckan öppnas tidigast kl 20:00.`,
                      'info',
                    );
                  } else if (isLockedBefore10) {
                    toast(`Luckan för ${dateLabel(iso)} öppnas kl 10:00 svensk tid.`, 'info');
                  } else if (isFutureSealed) {
                    toast(
                      isSeller
                        ? 'Framtida luckor låses upp en i taget — nästa lucka öppnas kl 20:00 när dagens siffror är sparade.'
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
                ) : isSellerGated ? (
                  <div className="ll-cal-cell-body">
                    <span className="ll-cal-cell-muted">Låst · 20:00</span>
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
