import * as React from 'react';
import { render } from '@react-email/render';
import { Resend } from 'resend';
import { DailyMissionEmail } from '@/emails/DailyMissionEmail';
import {
  buildRecommendedMission,
  ensureMissionForDate,
  nextMondayToFriday,
  stockholmNowParts,
  type StoredMissionRow,
} from './mission';
import { isMondayToFriday, type MonthlyPaceAnalysis } from './mission-pace';
import { admin } from './secrets';

export const DAILY_MISSION_EMAIL_SUBJECT =
  'Label Lab — Projekt Rädda de som räddas kan · Daila 13–18 · 1 pinne innan 15:00';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i;

export type DailyEmailRecipientUsername = 'affe' | 'stille';

export type ResolvedEmailRecipient = {
  username: DailyEmailRecipientUsername;
  displayName: string;
  role: 'manager' | 'seller';
  email: string | null;
  source: 'app_users' | 'env_fallback' | 'missing';
};

export function isValidRealEmail(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!EMAIL_RE.test(trimmed)) return false;
  if (trimmed.toLowerCase().endsWith('@labellab.local')) return false;
  return true;
}

export async function resolveDailyMissionRecipients(): Promise<ResolvedEmailRecipient[]> {
  const db = admin();
  const { data } = await db
    .from('app_users')
    .select('username,display_name,role,email');
  const rows = (data || []) as Array<{
    username: string;
    display_name?: string | null;
    role?: string | null;
    email?: string | null;
  }>;

  const specs: Array<{
    username: DailyEmailRecipientUsername;
    displayName: string;
    role: 'manager' | 'seller';
    envKey: 'ANDREEN_EMAIL' | 'STILLE_EMAIL';
  }> = [
    { username: 'affe', displayName: 'Andreen', role: 'manager', envKey: 'ANDREEN_EMAIL' },
    { username: 'stille', displayName: 'Stille', role: 'seller', envKey: 'STILLE_EMAIL' },
  ];

  return specs.map((spec) => {
    const row = rows.find((r) => r.username === spec.username);
    if (isValidRealEmail(row?.email)) {
      return {
        username: spec.username,
        displayName: row?.display_name || spec.displayName,
        role: spec.role,
        email: row!.email!.trim(),
        source: 'app_users',
      };
    }
    const envFallback = process.env[spec.envKey];
    if (isValidRealEmail(envFallback)) {
      return {
        username: spec.username,
        displayName: row?.display_name || spec.displayName,
        role: spec.role,
        email: envFallback!.trim(),
        source: 'env_fallback',
      };
    }
    return {
      username: spec.username,
      displayName: row?.display_name || spec.displayName,
      role: spec.role,
      email: null,
      source: 'missing',
    };
  });
}

export async function resolveAndreenRecipientEmail(): Promise<{
  email: string | null;
  source: 'app_users' | 'env_fallback' | 'missing';
}> {
  const recipients = await resolveDailyMissionRecipients();
  const affe = recipients.find((r) => r.username === 'affe');
  return { email: affe?.email ?? null, source: affe?.source ?? 'missing' };
}

export type RecipientEmailOutcome = {
  username: DailyEmailRecipientUsername;
  displayName: string;
  email: string | null;
  status: 'sent' | 'failed' | 'skipped_already_sent' | 'skipped_missing_email' | 'skipped_unconfigured';
  providerMessageId: string | null;
  attempts: number;
  error?: string | null;
};

export type EmailSendResult = {
  ok: boolean;
  status: 'sent' | 'failed' | 'skipped_already_sent' | 'skipped_weekend' | 'skipped_before_10' | 'skipped_missing_email' | 'skipped_unconfigured';
  missionDate: string;
  recipientEmail: string | null;
  providerMessageId: string | null;
  attempts: number;
  message: string;
  isTestSample?: boolean;
  recipients?: RecipientEmailOutcome[];
};

export type ResendSendClient = {
  emails: {
    send: (
      payload: {
        from: string;
        to: string;
        subject: string;
        html: string;
      },
      options?: { idempotencyKey?: string },
    ) => Promise<{ data: { id: string } | null; error: { message?: string; name?: string } | null }>;
  };
};

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function renderDailyMissionHtml(params: {
  mission: StoredMissionRow;
  appUrl?: string;
  recipientName?: string;
  recipientRole?: 'seller' | 'manager';
  isTestSample?: boolean;
}): Promise<string> {
  const appUrl = params.appUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://stilleaffe.vercel.app';
  return render(
    React.createElement(DailyMissionEmail, {
      mission: params.mission,
      appUrl,
      recipientName: params.recipientName || 'Andreen',
      recipientRole: params.recipientRole || 'manager',
      isTestSample: params.isTestSample,
    }),
  );
}

/**
 * Skickar dagens automatiska 10:00-morgonmejl ("Projekt Rädda de som räddas kan") till
 * konfigurerade mottagare (Andreen & Stille, mån–fre).
 * - Garanterar europeisk/svensk sommar- och vintertid (Europe/Stockholm >= 10:00).
 * - Garanterar max 1 automatiskt utskick per mottagare och datum via DB-check + Resend idempotencyKey.
 * - Kör upp till 3 försök vid tillfälliga fel och loggar utfallet per mottagare i mission_email_logs.
 */
export async function dispatchDailyMissionCronEmail(options?: {
  now?: Date;
  forceIgnoreTimeWindow?: boolean;
  resendClient?: ResendSendClient;
  retryDelayMs?: number[];
}): Promise<EmailSendResult> {
  const now = options?.now || new Date();
  const parts = stockholmNowParts(now);
  const missionDate = parts.isoDate;

  if (!parts.isWorkday || !isMondayToFriday(missionDate)) {
    return {
      ok: true,
      status: 'skipped_weekend',
      missionDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message: `Helg (${missionDate}) — inget morgonmejl skickas lördag eller söndag.`,
    };
  }

  if (!options?.forceIgnoreTimeWindow && parts.hour < 10) {
    return {
      ok: true,
      status: 'skipped_before_10',
      missionDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message: `Klockan är ${parts.timeLabel} i Europe/Stockholm (väntar till 10:00).`,
    };
  }

  const db = admin();
  const { data: existingLogs } = await db
    .from('mission_email_logs')
    .select('*')
    .eq('mission_date', missionDate)
    .eq('delivery_kind', 'daily_cron');

  const logByRecipient = new Map<
    string,
    { id: number; recipient_username: string; status: string; provider_message_id?: string | null; attempt_count?: number }
  >();
  for (const row of (existingLogs || []) as Array<{
    id: number;
    recipient_username?: string;
    status: string;
    provider_message_id?: string | null;
    attempt_count?: number;
  }>) {
    const uname = row.recipient_username || 'affe';
    logByRecipient.set(uname, {
      id: row.id,
      recipient_username: uname,
      status: row.status,
      provider_message_id: row.provider_message_id,
      attempt_count: row.attempt_count,
    });
  }

  const recipients = await resolveDailyMissionRecipients();
  const activeRecipients = recipients.filter((r) => Boolean(r.email));

  // Om ingen mottagare har någon e-postadress alls -> logga tydligt för affe
  if (activeRecipients.length === 0) {
    const { row: _m } = await ensureMissionForDate({
      missionDate,
      sellerUsername: 'stille',
      actorUsername: 'system',
      now,
    });
    const affeExisting = logByRecipient.get('affe');
    await logDailyAttempt(db, affeExisting?.id, {
      mission_date: missionDate,
      delivery_kind: 'daily_cron',
      recipient_username: 'affe',
      recipient_email: null,
      subject: DAILY_MISSION_EMAIL_SUBJECT,
      status: 'skipped_missing_email',
      attempt_count: 0,
      last_error: 'Riktig e-postadress saknas för Andreen och Stille i app_users.email.',
    });
    return {
      ok: false,
      status: 'skipped_missing_email',
      missionDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message: 'E-postadress saknas för både Andreen och Stille. Spara under Inställningar eller Julkalendern.',
    };
  }

  // Om ALLA konfigurerade mottagare redan fått (eller skickar) dagens mejl -> dubblettstopp
  const pendingRecipients = activeRecipients.filter((r) => {
    const ex = logByRecipient.get(r.username);
    return !ex || (ex.status !== 'sent' && ex.status !== 'sending');
  });

  if (pendingRecipients.length === 0) {
    const firstSent = logByRecipient.get(activeRecipients[0].username);
    return {
      ok: true,
      status: 'skipped_already_sent',
      missionDate,
      recipientEmail: activeRecipients.map((r) => r.email).join(', '),
      providerMessageId: firstSent?.provider_message_id || null,
      attempts: firstSent?.attempt_count || 1,
      message: `Morgonmejl för ${missionDate} har redan skickats till alla konfigurerade mottagare — dubblett stoppad.`,
    };
  }

  const { row: mission } = await ensureMissionForDate({
    missionDate,
    sellerUsername: 'stille',
    actorUsername: 'system',
    now,
  });

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  if (!options?.resendClient && (!resendKey || !fromEmail)) {
    const missing = [
      !resendKey ? 'RESEND_API_KEY' : null,
      !fromEmail ? 'RESEND_FROM_EMAIL' : null,
    ].filter(Boolean);
    for (const r of pendingRecipients) {
      await logDailyAttempt(db, logByRecipient.get(r.username)?.id, {
        mission_date: missionDate,
        delivery_kind: 'daily_cron',
        recipient_username: r.username,
        recipient_email: r.email,
        subject: DAILY_MISSION_EMAIL_SUBJECT,
        status: 'skipped_unconfigured',
        attempt_count: 0,
        last_error: `Saknar miljövariabel: ${missing.join(', ')}`,
      });
    }
    return {
      ok: false,
      status: 'skipped_unconfigured',
      missionDate,
      recipientEmail: pendingRecipients.map((r) => r.email).join(', '),
      providerMessageId: null,
      attempts: 0,
      message: `E-postutskick väntar på konfiguration i Vercel: ${missing.join(', ')}.`,
    };
  }

  const client: ResendSendClient = options?.resendClient || new Resend(resendKey!);
  const delays = options?.retryDelayMs ?? [350, 900];
  const outcomes: RecipientEmailOutcome[] = [];

  for (const r of recipients) {
    if (!r.email) {
      outcomes.push({
        username: r.username,
        displayName: r.displayName,
        email: null,
        status: 'skipped_missing_email',
        providerMessageId: null,
        attempts: 0,
      });
      continue;
    }

    const existing = logByRecipient.get(r.username);
    if (existing && (existing.status === 'sent' || existing.status === 'sending')) {
      outcomes.push({
        username: r.username,
        displayName: r.displayName,
        email: r.email,
        status: 'skipped_already_sent',
        providerMessageId: existing.provider_message_id || null,
        attempts: existing.attempt_count || 1,
      });
      continue;
    }

    const logRow = await logDailyAttempt(db, existing?.id, {
      mission_date: missionDate,
      delivery_kind: 'daily_cron',
      recipient_username: r.username,
      recipient_email: r.email,
      subject: DAILY_MISSION_EMAIL_SUBJECT,
      status: 'sending',
      attempt_count: existing?.attempt_count || 0,
      last_error: null,
    });

    const html = await renderDailyMissionHtml({
      mission,
      recipientName: r.displayName,
      recipientRole: r.role,
      isTestSample: false,
    });

    let attempts = 0;
    let lastErr = '';
    let messageId: string | null = null;
    const idempotencyKey =
      r.username === 'affe'
        ? `daily-mission-${missionDate}`
        : `daily-mission-${missionDate}-${r.username}`;

    for (let i = 0; i < 3; i++) {
      attempts += 1;
      try {
        const resp = await client.emails.send(
          {
            from: fromEmail || 'Label Lab <mission@labellab.se>',
            to: r.email,
            subject: DAILY_MISSION_EMAIL_SUBJECT,
            html,
          },
          { idempotencyKey },
        );
        if (!resp.error && resp.data?.id) {
          messageId = resp.data.id;
          break;
        }
        lastErr = resp.error?.message || 'Okänt svar från e-postleverantören';
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
      }
      if (i < 2) {
        await sleep(delays[i] ?? 200);
      }
    }

    const finalStatus = messageId ? 'sent' : 'failed';
    await logDailyAttempt(db, logRow?.id ?? existing?.id, {
      mission_date: missionDate,
      delivery_kind: 'daily_cron',
      recipient_username: r.username,
      recipient_email: r.email,
      subject: DAILY_MISSION_EMAIL_SUBJECT,
      status: finalStatus,
      attempt_count: attempts,
      provider_message_id: messageId,
      last_error: messageId ? null : lastErr,
      sent_at: messageId ? new Date().toISOString() : null,
    });

    outcomes.push({
      username: r.username,
      displayName: r.displayName,
      email: r.email,
      status: finalStatus,
      providerMessageId: messageId,
      attempts,
      error: messageId ? null : lastErr,
    });
  }

  const sentOutcomes = outcomes.filter((o) => o.status === 'sent');
  const failedOutcomes = outcomes.filter((o) => o.status === 'failed');
  const totalAttempts = outcomes.reduce((sum, o) => sum + o.attempts, 0);
  const firstSent = sentOutcomes[0] || failedOutcomes[0];
  const anySuccess = sentOutcomes.length > 0;
  const sentEmailsText = sentOutcomes.map((o) => o.email).filter(Boolean).join(' & ');

  return {
    ok: anySuccess && failedOutcomes.length === 0,
    status: anySuccess ? 'sent' : 'failed',
    missionDate,
    recipientEmail: sentEmailsText || firstSent?.email || null,
    providerMessageId: sentOutcomes[0]?.providerMessageId || null,
    attempts: sentOutcomes[0]?.attempts ?? totalAttempts,
    recipients: outcomes,
    message: anySuccess
      ? failedOutcomes.length > 0
        ? `Skickades till ${sentEmailsText}, men misslyckades till ${failedOutcomes.map((f) => f.email).join(', ')}: ${failedOutcomes[0].error}`
        : `Morgonmejlet (Projekt Rädda de som räddas kan) skickades till ${sentEmailsText}${sentOutcomes.length === 1 && sentOutcomes[0].providerMessageId ? ` (ID ${sentOutcomes[0].providerMessageId})` : ''}.`
      : `Utskick misslyckades efter ${totalAttempts} försök: ${failedOutcomes[0]?.error || 'Okänt fel'}`,
  };
}

/**
 * Manuellt testutskick: skickar dagens riktiga lucka om klockan är >= 10:00 (vardag),
 * annars en säker exempelvy så man kan verifiera leverans utan att avslöja dagens lucka före 10:00.
 */
export async function sendManualTestMissionEmail(options?: {
  now?: Date;
  overrideRecipientEmail?: string;
  targetUsername?: DailyEmailRecipientUsername | 'all';
  resendClient?: ResendSendClient;
}): Promise<EmailSendResult> {
  const now = options?.now || new Date();
  const parts = stockholmNowParts(now);
  const target = options?.targetUsername || 'affe';

  let targetList: Array<{ username: DailyEmailRecipientUsername; displayName: string; role: 'manager' | 'seller'; email: string }> = [];

  if (options?.overrideRecipientEmail && isValidRealEmail(options.overrideRecipientEmail)) {
    const uname: DailyEmailRecipientUsername = target === 'stille' ? 'stille' : 'affe';
    targetList = [
      {
        username: uname,
        displayName: uname === 'stille' ? 'Stille' : 'Andreen',
        role: uname === 'stille' ? 'seller' : 'manager',
        email: options.overrideRecipientEmail.trim(),
      },
    ];
  } else {
    const all = await resolveDailyMissionRecipients();
    targetList = all
      .filter((r) => Boolean(r.email) && (target === 'all' || r.username === target))
      .map((r) => ({
        username: r.username,
        displayName: r.displayName,
        role: r.role,
        email: r.email!,
      }));
  }

  if (targetList.length === 0) {
    return {
      ok: false,
      status: 'skipped_missing_email',
      missionDate: parts.isoDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message:
        target === 'stille'
          ? 'Ingen giltig e-postadress hittades för Stille.'
          : target === 'all'
            ? 'Ingen giltig e-postadress hittades för Andreen eller Stille.'
            : 'Ingen giltig e-postadress hittades för Andreen.',
    };
  }

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!options?.resendClient && (!resendKey || !fromEmail)) {
    const missing = [!resendKey ? 'RESEND_API_KEY' : null, !fromEmail ? 'RESEND_FROM_EMAIL' : null].filter(Boolean);
    return {
      ok: false,
      status: 'skipped_unconfigured',
      missionDate: parts.isoDate,
      recipientEmail: targetList.map((t) => t.email).join(', '),
      providerMessageId: null,
      attempts: 0,
      message: `Kan inte skicka testmejl förrän ${missing.join(' & ')} är konfigurerat i Vercel.`,
    };
  }

  const canRevealToday = parts.isWorkday && parts.isAfterRevealCutoff;
  let missionForEmail: StoredMissionRow;
  let isTestSample = false;

  if (canRevealToday) {
    const { row } = await ensureMissionForDate({
      missionDate: parts.isoDate,
      sellerUsername: 'stille',
      now,
    });
    missionForEmail = row;
  } else {
    isTestSample = true;
    const sampleDate = parts.isWorkday ? parts.isoDate : nextMondayToFriday(parts.isoDate);
    const dummyPace: MonthlyPaceAnalysis = {
      monthKey: sampleDate.slice(0, 7),
      referenceDate: sampleDate,
      targetSales: 140,
      targetTb: 60000,
      actualSales: 48,
      actualTb: 21000,
      totalWorkdays: 21,
      elapsedWorkdays: 7,
      remainingWorkdays: 14,
      loggedDaysCount: 7,
      actualHoursLogged: 36,
      actualSalesPerHour: 1.33,
      plannedFutureHours: 0,
      currentPacePerDay: 6.8,
      requiredSalesPerRemainingDay: 3.5,
      expectedSalesAtCurrentPace: 143,
      expectedCumulativeToday: 46.7,
      paceDeltaSales: 1.3,
      paceStatus: 'ON_TRACK',
      paceLabel: 'ON TRACK',
      paceHeadline: 'Exempeldata för säker testvisning före kl 10:00.',
      isReliableForecast: true,
      uncertaintyNote: null,
      unrealisticTarget: false,
      unrealisticNote: null,
      chartPoints: [],
    };
    missionForEmail = buildRecommendedMission({
      missionDate: '2026-12-07',
      sellerUsername: 'stille',
      pace: dummyPace,
      createdBy: 'test-sample',
    });
    missionForEmail.mission_date = sampleDate;
  }

  const client: ResendSendClient = options?.resendClient || new Resend(resendKey!);
  const db = admin();
  const sentEmails: string[] = [];
  const errors: string[] = [];
  let firstMsgId: string | null = null;

  for (const r of targetList) {
    const html = await renderDailyMissionHtml({
      mission: missionForEmail,
      recipientName: r.displayName,
      recipientRole: r.role,
      isTestSample,
    });

    let messageId: string | null = null;
    let errMsg = '';
    try {
      const resp = await client.emails.send({
        from: fromEmail || 'Label Lab <mission@labellab.se>',
        to: r.email,
        subject: isTestSample
          ? `${DAILY_MISSION_EMAIL_SUBJECT} (Testutskick)`
          : DAILY_MISSION_EMAIL_SUBJECT,
        html,
      });
      if (!resp.error && resp.data?.id) messageId = resp.data.id;
      else errMsg = resp.error?.message || 'Kunde inte skicka via Resend';
    } catch (e) {
      errMsg = e instanceof Error ? e.message : String(e);
    }

    await db.from('mission_email_logs').insert({
      mission_date: missionForEmail.mission_date,
      delivery_kind: 'manual_test',
      recipient_username: r.username,
      recipient_email: r.email,
      subject: isTestSample
        ? `${DAILY_MISSION_EMAIL_SUBJECT} (Testutskick)`
        : DAILY_MISSION_EMAIL_SUBJECT,
      status: messageId ? 'sent' : 'failed',
      attempt_count: 1,
      provider_message_id: messageId,
      last_error: messageId ? null : errMsg,
      sent_at: messageId ? new Date().toISOString() : null,
    });

    if (messageId) {
      sentEmails.push(r.email);
      if (!firstMsgId) firstMsgId = messageId;
    } else {
      errors.push(`${r.email}: ${errMsg}`);
    }
  }

  const ok = sentEmails.length > 0 && errors.length === 0;
  return {
    ok,
    status: ok ? 'sent' : 'failed',
    missionDate: missionForEmail.mission_date,
    recipientEmail: sentEmails.join(', ') || targetList[0].email,
    providerMessageId: firstMsgId,
    attempts: targetList.length,
    isTestSample,
    message: ok
      ? `Testmejl skickat till ${sentEmails.join(' & ')}${isTestSample ? ' (säker exempelvy före 10:00)' : ''}.`
      : `Testutskick misslyckades: ${errors.join('; ')}`,
  };
}

async function logDailyAttempt(
  db: ReturnType<typeof admin>,
  existingId: number | undefined,
  payload: Record<string, unknown>,
): Promise<{ id?: number } | null> {
  if (existingId) {
    const { data } = await db
      .from('mission_email_logs')
      .update(payload)
      .eq('id', existingId)
      .select('id');
    return ((data || [])[0] as { id?: number } | undefined) || { id: existingId };
  }
  const { data } = await db.from('mission_email_logs').insert(payload).select('id');
  return ((data || [])[0] as { id?: number } | undefined) || null;
}
