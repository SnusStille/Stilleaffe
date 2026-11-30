'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Icon } from '@/components/icons';
import { Badge, Modal } from '@/components/ui';
import { dateLabel, monthBounds, parseISO } from '@/lib/calc';
import type { MonthlyPaceAnalysis, PaceStatus } from '@/lib/mission-pace';

export type ClientMission = {
  missionDate: string;
  sellerUsername: string;
  revealed: boolean;
  locked: boolean;
  startHour: number | null;
  endHour: number | null;
  workHours: number | null;
  shiftLabel: string | null;
  salesTarget: number | null;
  focusKey: string | null;
  focusTitle: string | null;
  focusDescription: string | null;
  concreteAction: string | null;
  challengeText: string | null;
  motivationLine: string | null;
  goalExplanation: string | null;
  paceStatus: PaceStatus | null;
  paceReason: string | null;
  prepFocus: string | null;
  prepDifferent: string | null;
  prepBeforeStart: string | null;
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

function paceBadgeTone(status: PaceStatus | null | undefined): 'mint' | 'ice' | 'gold' | 'red' {
  if (status === 'AHEAD_OF_TARGET') return 'mint';
  if (status === 'NEEDS_MORE_PACE') return 'gold';
  if (status === 'BEHIND_TARGET') return 'red';
  return 'ice';
}

function isMonToFri(iso: string): boolean {
  const wd = parseISO(iso).getUTCDay();
  return wd >= 1 && wd <= 5;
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

  const [subTab, setSubTab] = useState<'today' | 'calendar' | 'admin'>('today');
  const [selectedDate, setSelectedDate] = useState<string>(data.primaryDate);
  const [inspectMission, setInspectMission] = useState<ClientMission | null>(null);

  // Live 1-sekunds nedräkning till nästa 10:00 Europe/Stockholm utan omladdning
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

  // Admin state
  const [editDate, setEditDate] = useState<string>(data.primaryDate);
  const [editHours, setEditHours] = useState<number>(5);
  const [editSales, setEditSales] = useState<number>(3);
  const [editFocus, setEditFocus] = useState<string>('avslut');
  const [editChallenge, setEditChallenge] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('');
  const [savingMission, setSavingMission] = useState(false);

  const [emailInput, setEmailInput] = useState<string>(data.admin?.andreenEmail || '');
  const [savingEmail, setSavingEmail] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    if (data.admin?.andreenEmail) setEmailInput(data.admin.andreenEmail);
  }, [data.admin?.andreenEmail]);

  const missionMap = useMemo(() => {
    const m = new Map<string, ClientMission>();
    for (const item of data.missions) m.set(item.missionDate, item);
    return m;
  }, [data.missions]);

  // Synka redigeringsformuläret när chef väljer ett avslöjat datum
  useEffect(() => {
    const m = missionMap.get(editDate);
    if (m?.revealed && m.workHours && m.salesTarget && m.focusKey) {
      setEditHours(m.workHours);
      setEditSales(m.salesTarget);
      setEditFocus(m.focusKey);
      setEditChallenge(m.challengeText || '');
    }
  }, [editDate, missionMap]);

  // Bygg kalenderrutnät för aktuell månad (enbart måndag–fredag)
  const calendarWeeks = useMemo(() => {
    const { start, end } = monthBounds(data.pace.monthKey);
    const workdays: string[] = [];
    let d = start;
    while (d <= end) {
      if (isMonToFri(d)) workdays.push(d);
      const dt = parseISO(d);
      dt.setUTCDate(dt.getUTCDate() + 1);
      d = dt.toISOString().slice(0, 10);
    }
    if (workdays.length === 0) return [];
    const firstWd = parseISO(workdays[0]).getUTCDay(); // 1..5
    const leadingBlanks = Math.max(0, firstWd - 1);
    const cells: Array<{ date: string | null }> = [
      ...Array.from({ length: leadingBlanks }, () => ({ date: null })),
      ...workdays.map((iso) => ({ date: iso })),
    ];
    while (cells.length % 5 !== 0) cells.push({ date: null });
    return cells;
  }, [data.pace.monthKey]);

  const activeMission = missionMap.get(selectedDate) || data.primaryMission;
  const primaryRevealed = Boolean(data.primaryMission?.revealed);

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
          challengeText: editChallenge.trim() || undefined,
          reason: editReason.trim() || undefined,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara ändringen');
      toast('Uppdraget sparades och loggades.', 'ok');
      setEditReason('');
      await onReload();
    } catch (err: any) {
      toast(err?.message || 'Kunde inte uppdatera uppdraget.', 'err');
    } finally {
      setSavingMission(false);
    }
  }

  async function saveAndreenEmail(e: React.FormEvent) {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'save_andreen_email', email: emailInput }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara e-post');
      toast('Andreens e-postadress sparad.', 'ok');
      await onReload();
    } catch (err: any) {
      toast(err?.message || 'Ogiltig e-postadress.', 'err');
    } finally {
      setSavingEmail(false);
    }
  }

  async function triggerTestEmail() {
    setSendingTest(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'send_test_email' }),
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

  const pace = data.pace;

  return (
    <div className="stack" style={{ gap: 18 }}>
      {/* Sub-tabs */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="segmented" role="tablist" aria-label="Daily Mission vyer">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'today'}
            className={subTab === 'today' ? 'on' : ''}
            onClick={() => setSubTab('today')}
          >
            {isSeller ? 'Din nästa mission' : 'Dagens mission'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'calendar'}
            className={subTab === 'calendar' ? 'on' : ''}
            onClick={() => setSubTab('calendar')}
          >
            Kalender (Mån–Fre)
          </button>
          {isManager && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'admin'}
              className={subTab === 'admin' ? 'on' : ''}
              onClick={() => setSubTab('admin')}
            >
              Administration &amp; Mejl
            </button>
          )}
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={paceBadgeTone(pace.paceStatus)}>{pace.paceLabel}</Badge>
          <span className="muted" style={{ fontSize: 12 }}>
            Stockholm {data.stockholmNow.timeLabel.slice(0, 5)} · Mån–Fre
          </span>
        </div>
      </div>

      {/* TAB 1: DAGENS / NÄSTA MISSION + FÖRBERED DIG + SMART MONTHLY PACE */}
      {subTab === 'today' && (
        <div className="stack" style={{ gap: 18 }}>
          {/* 1A: Chef före 10:00 eller helg -> Låst nedräkning (noll läckage) */}
          {isManager && !primaryRevealed && !data.unlockInfo.isTodayUnlocked && (
            <section className="ll-mission-lock-card" aria-live="polite">
              <span className="ll-kicker aqua">LÅST TILL 10:00 SVENSK TID</span>
              <h2 style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>
                {data.stockholmNow.isWorkday
                  ? 'Dagens mission avslöjas automatiskt om'
                  : 'Nästa arbetsdags mission avslöjas om'}
              </h2>
              <div className="ll-countdown-digits">{formatCountdown(secondsLeft)}</div>
              <p className="muted" style={{ maxWidth: 460, margin: '0 auto', fontSize: 13.5, lineHeight: 1.55 }}>
                {data.stockholmNow.isWorkday
                  ? `Klockan 10:00 (${dateLabel(data.unlockInfo.unlockDate)}) låses dagens arbetstid, säljmål och fokusområde upp för teamet och mejlas automatiskt till Andreen.`
                  : `Idag är det helg — inga Daily Missions körs lördag eller söndag. Nästa avslöjande sker måndag kl 10:00 svensk tid (${dateLabel(data.unlockInfo.unlockDate)}).`}
              </p>
              <div className="row" style={{ justifyContent: 'center', marginTop: 16, gap: 10 }}>
                <Badge tone="ice">Avslöjas {dateLabel(data.unlockInfo.unlockDate)} kl 10:00</Badge>
              </div>
            </section>
          )}

          {/* 1B: Synlig Mission Card (antingen Säljarens nästa arbetsdag eller Chefens >= 10:00) */}
          {activeMission?.revealed && (
            <section
              className={`card ll-mission-hero ${justUnlocked ? 'll-mission-reveal' : ''}`}
              aria-label="Mission Card"
            >
              <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                <div>
                  <span className="ll-kicker aqua">
                    {isSeller
                      ? 'DIN NÄSTA MISSION · SÄLJARVY'
                      : activeMission.missionDate === data.stockholmNow.isoDate
                        ? 'DAGENS DAILY MISSION · UPPLÅST 10:00'
                        : `DAILY MISSION · ${dateLabel(activeMission.missionDate).toUpperCase()}`}
                  </span>
                  <h2 style={{ fontSize: 23, fontWeight: 750, letterSpacing: '-0.02em', marginTop: 4 }}>
                    {isSeller
                      ? 'Du har en ny utmaning imorgon.'
                      : `${dateLabel(activeMission.missionDate)} — Stilles uppdrag`}
                  </h2>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {activeMission.locked && <Badge tone="mint">Låst uppdrag</Badge>}
                  {activeMission.hasCustomOverride && <Badge tone="gold">Justerat av chef</Badge>}
                  <Badge tone={paceBadgeTone(activeMission.paceStatus)}>{pace.paceLabel}</Badge>
                </div>
              </div>

              <div className="ll-mission-kpis">
                <div className="ll-mission-stat">
                  <div className="ll-mission-stat-k">Arbetstid</div>
                  <div className="ll-mission-stat-v">{activeMission.shiftLabel}</div>
                  <div className="ll-mission-stat-sub">
                    Totalt {activeMission.workHours} h (Start {String(activeMission.startHour).padStart(2, '0')}:00 · Slut 17:00)
                  </div>
                </div>

                <div className="ll-mission-stat accent">
                  <div className="ll-mission-stat-k">Dagens mål</div>
                  <div className="ll-mission-stat-v" style={{ color: 'var(--aqua)' }}>
                    {activeMission.salesTarget} avtal
                  </div>
                  <div className="ll-mission-stat-sub">
                    Anpassat till {pace.remainingWorkdays} återstående arbetsdagar
                  </div>
                </div>

                <div className="ll-mission-stat">
                  <div className="ll-mission-stat-k">Fokusområde</div>
                  <div className="ll-mission-stat-v" style={{ fontSize: 19 }}>
                    {activeMission.focusTitle}
                  </div>
                  <div className="ll-mission-stat-sub">Utvalt utifrån aktuell månadstakt</div>
                </div>
              </div>

              <div className="grid g-2" style={{ gap: 14, marginTop: 16 }}>
                <div className="ll-prep-item">
                  <div className="ll-prep-item-k">Dagens utmaning &amp; konkreta handling</div>
                  <p style={{ fontSize: 14, color: 'var(--tx)', lineHeight: 1.55, margin: 0, fontWeight: 550 }}>
                    {activeMission.challengeText}
                  </p>
                  <p style={{ fontSize: 12.5, color: 'var(--tx-2)', lineHeight: 1.55, marginTop: 8, marginBottom: 0 }}>
                    {activeMission.concreteAction}
                  </p>
                </div>

                <div className="ll-prep-item">
                  <div className="ll-prep-item-k">Därför har du fått dagens uppdrag</div>
                  <p style={{ fontSize: 13.5, color: 'var(--tx-2)', lineHeight: 1.58, margin: 0 }}>
                    {activeMission.paceReason}
                  </p>
                  <p style={{ fontSize: 12.5, color: 'var(--aqua)', fontStyle: 'italic', marginTop: 8, marginBottom: 0 }}>
                    “{activeMission.motivationLine}”
                  </p>
                </div>
              </div>

              <div
                style={{
                  marginTop: 14,
                  padding: '11px 14px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.025)',
                  border: '1px solid var(--bd)',
                  fontSize: 12.5,
                  color: 'var(--tx-2)',
                }}
              >
                <strong style={{ color: 'var(--tx)' }}>Så hjälper fokuset dig att nå målet:</strong>{' '}
                {activeMission.goalExplanation}
              </div>
            </section>
          )}

          {/* 1C: Säljarens dedikerade "FÖRBERED DIG"-sektion */}
          {isSeller && activeMission?.revealed && (
            <section className="card" aria-label="Förbered dig">
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div>
                  <span className="ll-kicker mint">FÖRBERED DIG</span>
                  <h3 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
                    3 enkla steg före passet startar kl {String(activeMission.startHour).padStart(2, '0')}:00
                  </h3>
                </div>
                <Badge tone="mint">Säljarens fördel</Badge>
              </div>
              <div className="ll-prep-grid">
                <div className="ll-prep-item">
                  <div className="ll-prep-item-k">1. Vad du ska fokusera på</div>
                  <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.55 }}>
                    {activeMission.prepFocus}
                  </div>
                </div>
                <div className="ll-prep-item">
                  <div className="ll-prep-item-k">2. Gör detta annorlunda</div>
                  <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.55 }}>
                    {activeMission.prepDifferent}
                  </div>
                </div>
                <div className="ll-prep-item">
                  <div className="ll-prep-item-k">3. Direkt innan start</div>
                  <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.55 }}>
                    {activeMission.prepBeforeStart}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 1D: 5B. SMART MONTHLY PACE — Prognoskort & Trajektoriagraf */}
          <section className="card" aria-label="Smart Monthly Pace">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <span className="ll-kicker aqua">DIN MÅNADSTAKT · SMART MONTHLY PACE</span>
                <h3 style={{ fontSize: 18, fontWeight: 700, marginTop: 3 }}>{pace.paceHeadline}</h3>
              </div>
              <Badge tone={paceBadgeTone(pace.paceStatus)}>{pace.paceLabel}</Badge>
            </div>

            {(pace.uncertaintyNote || pace.unrealisticNote) && (
              <div className="ll-info-box" style={{ marginBottom: 14 }}>
                {pace.uncertaintyNote && <div>{pace.uncertaintyNote}</div>}
                {pace.unrealisticNote && <div style={{ marginTop: pace.uncertaintyNote ? 4 : 0 }}>{pace.unrealisticNote}</div>}
              </div>
            )}

            <div className="grid g-4" style={{ gap: 10, marginBottom: 16 }}>
              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">Loggade avtal</div>
                <div className="ll-mission-stat-v">
                  {pace.actualSales} <span style={{ fontSize: 14, color: 'var(--mu)' }}>/ {pace.targetSales}</span>
                </div>
                <div className="ll-mission-stat-sub">{pace.loggedDaysCount} registrerade arbetsdagar</div>
              </div>

              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">Krav per dag kvar</div>
                <div className="ll-mission-stat-v" style={{ color: 'var(--aqua)' }}>
                  {pace.requiredSalesPerRemainingDay}
                </div>
                <div className="ll-mission-stat-sub">{pace.remainingWorkdays} arbetsdagar kvar (mån–fre)</div>
              </div>

              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">Verklig sälj/timme</div>
                <div className="ll-mission-stat-v">
                  {pace.actualSalesPerHour != null ? pace.actualSalesPerHour : '—'}
                </div>
                <div className="ll-mission-stat-sub">
                  {pace.actualHoursLogged > 0
                    ? `${pace.actualHoursLogged} loggade timmar`
                    : 'Inga timmar loggade ännu'}
                </div>
              </div>

              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">Prognos vid månadsslut</div>
                <div className="ll-mission-stat-v">
                  {pace.expectedSalesAtCurrentPace != null ? `${pace.expectedSalesAtCurrentPace} avtal` : 'Osäker'}
                </div>
                <div className="ll-mission-stat-sub">
                  {pace.plannedFutureHours > 0
                    ? `${pace.plannedFutureHours} planerade kommande h`
                    : `${pace.totalWorkdays} arbetsdagar i månaden`}
                </div>
              </div>
            </div>

            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pace.chartPoints} margin={{ top: 8, right: 14, left: -14, bottom: 2 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} stroke="rgba(148,163,184,0.2)" />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} stroke="rgba(148,163,184,0.2)" />
                  <Tooltip
                    contentStyle={{
                      background: '#0C1219',
                      border: '1px solid #1E293B',
                      borderRadius: 10,
                      fontSize: 12,
                      color: '#F2F5F7',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="idealCumulative"
                    name="Målkurva"
                    stroke="#64748B"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="actualCumulative"
                    name="Verkligt utfall"
                    stroke="#55DDE0"
                    strokeWidth={2.75}
                    dot={{ r: 2.5, fill: '#55DDE0' }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="projectedCumulative"
                    name="Prognos (nuvarande takt)"
                    stroke="#4FD1A5"
                    strokeDasharray="6 4"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: KALENDER (MÅN–FRE) */}
      {subTab === 'calendar' && (
        <section className="card" aria-label="Arbetsdagskalender måndag till fredag">
          <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="ll-kicker aqua">ARBETS­DAGSKALENDER · MÅNDAG–FREDAG</span>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginTop: 3 }}>
                {isSeller
                  ? 'Historik & din nästa arbetsdag'
                  : 'Avslöjade dagar (framtida dagar dolda till 10:00)'}
              </h3>
            </div>
            <Badge tone="ice">Helger lör–sön exkluderade</Badge>
          </div>

          <div className="ll-cal-weekdays">
            <div className="ll-cal-wd">Mån</div>
            <div className="ll-cal-wd">Tis</div>
            <div className="ll-cal-wd">Ons</div>
            <div className="ll-cal-wd">Tor</div>
            <div className="ll-cal-wd">Fre</div>
          </div>

          <div className="ll-cal-grid">
            {calendarWeeks.map((cell, idx) => {
              if (!cell.date) {
                return <div key={`blank-${idx}`} className="ll-cal-cell empty" aria-hidden="true" />;
              }
              const m = missionMap.get(cell.date);
              const isToday = cell.date === data.stockholmNow.isoDate;
              const isSelected = cell.date === selectedDate;
              const isLockedFutureOrPre10 = !m || !m.revealed;

              return (
                <button
                  key={cell.date}
                  type="button"
                  className={`ll-cal-cell ${isSelected ? 'active' : ''} ${isLockedFutureOrPre10 ? 'locked' : ''}`}
                  onClick={() => {
                    if (m?.revealed) {
                      setSelectedDate(cell.date!);
                      setInspectMission(m);
                    } else {
                      toast(
                        isSeller
                          ? 'Framtida uppdrag visas tidigast 1 arbetsdag i förväg.'
                          : 'Låst för chefer tills kl 10:00 svensk tid på uppdragsdagen.',
                        'info',
                      );
                    }
                  }}
                >
                  <div className="row-between" style={{ width: '100%' }}>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>
                      {Number(cell.date.slice(8, 10))}
                    </span>
                    {isToday && <Badge tone="ice">Idag</Badge>}
                  </div>
                  {m?.revealed ? (
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--aqua)' }}>
                        {m.salesTarget} avtal · {m.workHours}h
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--tx-2)', marginTop: 2 }}>
                        {m.focusTitle}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 11, color: 'var(--mu)' }}>
                      {cell.date > data.stockholmNow.isoDate
                        ? 'Dold tills dag'
                        : 'Låst till 10:00'}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: ADMINISTRATION & MEJL (ENDAST CHEFER) */}
      {isManager && subTab === 'admin' && data.admin && (
        <div className="stack" style={{ gap: 16 }}>
          <section className="card">
            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="ll-kicker aqua">AUTOMATISKT 10:00-MEJL TILL ANDREEN</span>
                <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 3 }}>
                  Mottagare, status &amp; testutskick
                </h3>
              </div>
              <Badge tone={data.admin.emailConfigured && data.admin.andreenEmail ? 'green' : 'gold'}>
                {data.admin.emailConfigured && data.admin.andreenEmail ? 'Redo för utskick' : 'Kräver setup'}
              </Badge>
            </div>

            <div className="grid g-3" style={{ gap: 10, marginBottom: 14 }}>
              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">RESEND_API_KEY</div>
                <div className="ll-mission-stat-v" style={{ fontSize: 16 }}>
                  {data.admin.hasResendKey ? 'Konfigurerad' : 'Saknas i Vercel'}
                </div>
              </div>
              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">RESEND_FROM_EMAIL</div>
                <div className="ll-mission-stat-v" style={{ fontSize: 16 }}>
                  {data.admin.hasFromEmail ? 'Konfigurerad' : 'Saknas i Vercel'}
                </div>
              </div>
              <div className="ll-mission-stat">
                <div className="ll-mission-stat-k">CRON_SECRET</div>
                <div className="ll-mission-stat-v" style={{ fontSize: 16 }}>
                  {data.admin.hasCronSecret ? 'Konfigurerad' : 'Saknas i Vercel'}
                </div>
              </div>
            </div>

            <form onSubmit={saveAndreenEmail} className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <input
                type="email"
                className="input"
                style={{ flex: 1, minWidth: 240 }}
                placeholder="Ange Andreens riktiga e-postadress…"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-primary" disabled={savingEmail}>
                {savingEmail ? 'Sparar…' : 'Spara Andreens e-post'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={triggerTestEmail}
                disabled={sendingTest || !data.admin.emailConfigured || !data.admin.andreenEmail}
              >
                {sendingTest ? 'Skickar…' : 'Skicka testmejl'}
              </button>
            </form>
            <p className="muted" style={{ fontSize: 12 }}>
              Fredland är exkluderad från automatiska utskick i v1. Testmejl före kl 10:00 använder alltid en säker exempelvy utan att avslöja dagens riktiga mission.
            </p>

            {data.admin.emailLogs.length > 0 && (
              <div style={{ marginTop: 14, borderTop: '1px solid var(--bd)', paddingTop: 12 }}>
                <span className="ll-kicker">SENASTE MEJLLOGGAR</span>
                <div className="ll-kv-list" style={{ marginTop: 8 }}>
                  {data.admin.emailLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="ll-kv">
                      <span>
                        {log.mission_date} · {log.delivery_kind === 'daily_cron' ? 'Morgonmejl 10:00' : 'Testmejl'} ·{' '}
                        {log.recipient_email || 'Ingen adress'}
                      </span>
                      <Badge
                        tone={
                          log.status === 'sent'
                            ? 'green'
                            : log.status === 'failed'
                              ? 'red'
                              : 'gold'
                        }
                      >
                        {log.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <div style={{ marginBottom: 12 }}>
              <span className="ll-kicker aqua">JUSTERA ELLER KORRIGERA DAILY MISSION</span>
              <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 3 }}>
                Sätt manuellt uppdrag (4–7 h · 2–5 avtal · mån–fre)
              </h3>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                Alla redigeringar efter kl 10:00-avslöjandet loggas permanent med motivering i revisionsloggen.
              </p>
            </div>

            <form onSubmit={saveAdminMission} className="stack" style={{ gap: 12 }}>
              <div className="grid g-4" style={{ gap: 10 }}>
                <div>
                  <label className="label" htmlFor="dm-date">Datum (mån–fre)</label>
                  <input
                    id="dm-date"
                    type="date"
                    className="input"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="dm-hours">Arbetstid (4–7 h, slut 17:00)</label>
                  <select
                    id="dm-hours"
                    className="select"
                    value={editHours}
                    onChange={(e) => setEditHours(Number(e.target.value))}
                  >
                    <option value={4}>4 h (13:00–17:00)</option>
                    <option value={5}>5 h (12:00–17:00)</option>
                    <option value={6}>6 h (11:00–17:00)</option>
                    <option value={7}>7 h (10:00–17:00)</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="dm-sales">Dagsmål (2–5 avtal)</label>
                  <select
                    id="dm-sales"
                    className="select"
                    value={editSales}
                    onChange={(e) => setEditSales(Number(e.target.value))}
                  >
                    <option value={2}>2 avtal</option>
                    <option value={3}>3 avtal</option>
                    <option value={4}>4 avtal</option>
                    <option value={5}>5 avtal</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="dm-focus">Fokusområde</label>
                  <select
                    id="dm-focus"
                    className="select"
                    value={editFocus}
                    onChange={(e) => setEditFocus(e.target.value)}
                  >
                    {FOCUS_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="dm-challenge">Egen utmaningstext (valfri)</label>
                <input
                  id="dm-challenge"
                  type="text"
                  className="input"
                  placeholder="Lämna tomt för fokusområdets standardutmaning…"
                  value={editChallenge}
                  onChange={(e) => setEditChallenge(e.target.value)}
                />
              </div>

              <div>
                <label className="label" htmlFor="dm-reason">Anledning / revisionsnotering</label>
                <input
                  id="dm-reason"
                  type="text"
                  className="input"
                  placeholder="Krävs om uppdraget redan avslöjats…"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </div>

              <div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingMission}>
                  {savingMission ? 'Sparar…' : 'Spara uppdrag & skriv revisionslogg'}
                </button>
              </div>
            </form>

            {data.admin.auditLog.length > 0 && (
              <div style={{ marginTop: 16, borderTop: '1px solid var(--bd)', paddingTop: 12 }}>
                <span className="ll-kicker">REVISIONSLOGG</span>
                <div className="ll-kv-list" style={{ marginTop: 8 }}>
                  {data.admin.auditLog.slice(0, 8).map((a) => (
                    <div key={a.id} className="ll-kv">
                      <span>
                        {a.mission_date} · @{a.actor_username} · {a.reason}
                      </span>
                      <Badge tone={a.was_revealed ? 'gold' : 'ice'}>{a.action}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal för kalenderinspektion */}
      <Modal
        open={Boolean(inspectMission)}
        onClose={() => setInspectMission(null)}
        title={inspectMission ? `Daily Mission · ${dateLabel(inspectMission.missionDate)}` : ''}
      >
        {inspectMission && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row" style={{ gap: 8 }}>
              <Badge tone="ice">{inspectMission.shiftLabel} ({inspectMission.workHours} h)</Badge>
              <Badge tone="mint">Mål {inspectMission.salesTarget} avtal</Badge>
              <Badge tone={paceBadgeTone(inspectMission.paceStatus)}>{inspectMission.focusTitle}</Badge>
            </div>
            <div style={{ fontSize: 14, color: 'var(--tx)', lineHeight: 1.55 }}>
              <strong>Utmaning:</strong> {inspectMission.challengeText}
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--tx-2)', lineHeight: 1.55 }}>
              <strong>Konkret handling:</strong> {inspectMission.concreteAction}
            </div>
            {inspectMission.paceReason && (
              <div style={{ fontSize: 13, color: 'var(--mu)', lineHeight: 1.55 }}>
                {inspectMission.paceReason}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
