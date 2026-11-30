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

export const DAILY_MISSION_EMAIL_SUBJECT = 'Label Lab — Dagens Daily Mission';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i;

export function isValidRealEmail(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!EMAIL_RE.test(trimmed)) return false;
  if (trimmed.toLowerCase().endsWith('@labellab.local')) return false;
  return true;
}

export async function resolveAndreenRecipientEmail(): Promise<{
  email: string | null;
  source: 'app_users' | 'env_fallback' | 'missing';
}> {
  const db = admin();
  const { data } = await db
    .from('app_users')
    .select('username,email')
    .eq('username', 'affe')
    .limit(1);
  const row = (data || [])[0] as { username?: string; email?: string | null } | undefined;
  if (isValidRealEmail(row?.email)) {
    return { email: row!.email!.trim(), source: 'app_users' };
  }
  const envFallback = process.env.ANDREEN_EMAIL;
  if (isValidRealEmail(envFallback)) {
    return { email: envFallback!.trim(), source: 'env_fallback' };
  }
  return { email: null, source: 'missing' };
}

export type EmailSendResult = {
  ok: boolean;
  status: 'sent' | 'failed' | 'skipped_already_sent' | 'skipped_weekend' | 'skipped_before_10' | 'skipped_missing_email' | 'skipped_unconfigured';
  missionDate: string;
  recipientEmail: string | null;
  providerMessageId: string | null;
  attempts: number;
  message: string;
  isTestSample?: boolean;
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
  isTestSample?: boolean;
}): Promise<string> {
  const appUrl = params.appUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://stilleaffe.vercel.app';
  return render(
    React.createElement(DailyMissionEmail, {
      mission: params.mission,
      appUrl,
      recipientName: 'Andreen',
      isTestSample: params.isTestSample,
    }),
  );
}

/**
 * Skickar dagens automatiska 10:00-mejl till Andreen (måndag–fredag).
 * - Garanterar europeisk/svensk sommar- och vintertid (Europe/Stockholm >= 10:00).
 * - Garanterar max 1 automatiskt utskick per datum via DB-check + Resend idempotencyKey.
 * - Kör upp till 3 försök vid tillfälliga fel och loggar utfallet i mission_email_logs.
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
      message: `Helg (${missionDate}) — inget Daily Mission skickas lördag eller söndag.`,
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
  // Kolla idempotenslås: har dagens automatiska mejl redan skickats eller är det på väg?
  const { data: existingLogs } = await db
    .from('mission_email_logs')
    .select('*')
    .eq('mission_date', missionDate)
    .eq('delivery_kind', 'daily_cron')
    .limit(1);

  const existing = (existingLogs || [])[0] as
    | { id: number; status: string; provider_message_id?: string | null; attempt_count?: number }
    | undefined;
  if (existing && (existing.status === 'sent' || existing.status === 'sending')) {
    return {
      ok: true,
      status: 'skipped_already_sent',
      missionDate,
      recipientEmail: null,
      providerMessageId: existing.provider_message_id || null,
      attempts: existing.attempt_count || 1,
      message: `Morgonmejl för ${missionDate} har redan status "${existing.status}" — dubblett stoppad.`,
    };
  }

  const { row: mission } = await ensureMissionForDate({
    missionDate,
    sellerUsername: 'stille',
    actorUsername: 'system',
    now,
  });

  const recipient = await resolveAndreenRecipientEmail();
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  // Om mottagarens riktiga mejl saknas -> logga ärligt utan att skicka eller gissa
  if (!recipient.email) {
    await logDailyAttempt(db, existing?.id, {
      mission_date: missionDate,
      delivery_kind: 'daily_cron',
      recipient_username: 'affe',
      recipient_email: null,
      subject: DAILY_MISSION_EMAIL_SUBJECT,
      status: 'skipped_missing_email',
      attempt_count: 0,
      last_error: 'Andreens riktiga e-postadress saknas i app_users.email / ANDREEN_EMAIL.',
    });
    return {
      ok: false,
      status: 'skipped_missing_email',
      missionDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message: 'Andreens e-postadress saknas i systemet. Spara den under Inställningar eller Administration & Mejl.',
    };
  }

  if (!options?.resendClient && (!resendKey || !fromEmail)) {
    const missing = [
      !resendKey ? 'RESEND_API_KEY' : null,
      !fromEmail ? 'RESEND_FROM_EMAIL' : null,
    ].filter(Boolean);
    await logDailyAttempt(db, existing?.id, {
      mission_date: missionDate,
      delivery_kind: 'daily_cron',
      recipient_username: 'affe',
      recipient_email: recipient.email,
      subject: DAILY_MISSION_EMAIL_SUBJECT,
      status: 'skipped_unconfigured',
      attempt_count: 0,
      last_error: `Saknar miljövariabel: ${missing.join(', ')}`,
    });
    return {
      ok: false,
      status: 'skipped_unconfigured',
      missionDate,
      recipientEmail: recipient.email,
      providerMessageId: null,
      attempts: 0,
      message: `E-postutskick väntar på konfiguration i Vercel: ${missing.join(', ')}.`,
    };
  }

  // Sätt låsrad till 'sending' så parallella triggers (t.ex. GitHub + Vercel) krockar säkert
  const logRow = await logDailyAttempt(db, existing?.id, {
    mission_date: missionDate,
    delivery_kind: 'daily_cron',
    recipient_username: 'affe',
    recipient_email: recipient.email,
    subject: DAILY_MISSION_EMAIL_SUBJECT,
    status: 'sending',
    attempt_count: existing?.attempt_count || 0,
    last_error: null,
  });

  const html = await renderDailyMissionHtml({ mission, isTestSample: false });
  const client: ResendSendClient = options?.resendClient || new Resend(resendKey!);
  const delays = options?.retryDelayMs ?? [350, 900];
  let attempts = 0;
  let lastErr = '';
  let messageId: string | null = null;

  for (let i = 0; i < 3; i++) {
    attempts += 1;
    try {
      const resp = await client.emails.send(
        {
          from: fromEmail || 'Label Lab <mission@labellab.se>',
          to: recipient.email,
          subject: DAILY_MISSION_EMAIL_SUBJECT,
          html,
        },
        { idempotencyKey: `daily-mission-${missionDate}` },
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
    recipient_username: 'affe',
    recipient_email: recipient.email,
    subject: DAILY_MISSION_EMAIL_SUBJECT,
    status: finalStatus,
    attempt_count: attempts,
    provider_message_id: messageId,
    last_error: messageId ? null : lastErr,
    sent_at: messageId ? new Date().toISOString() : null,
  });

  return {
    ok: Boolean(messageId),
    status: finalStatus,
    missionDate,
    recipientEmail: recipient.email,
    providerMessageId: messageId,
    attempts,
    message: messageId
      ? `Dagens Daily Mission skickades till ${recipient.email} (ID ${messageId}).`
      : `Utskick misslyckades efter ${attempts} försök: ${lastErr}`,
  };
}

/**
 * Manuellt admin-testutskick: skickar dagens riktiga mission om klockan är >= 10:00 (vardag),
 * annars en säker exempelmal så admin kan verifiera leverans utan att avslöja dagens mission före 10:00!
 */
export async function sendManualTestMissionEmail(options?: {
  now?: Date;
  overrideRecipientEmail?: string;
  resendClient?: ResendSendClient;
}): Promise<EmailSendResult> {
  const now = options?.now || new Date();
  const parts = stockholmNowParts(now);
  const recipient = options?.overrideRecipientEmail && isValidRealEmail(options.overrideRecipientEmail)
    ? { email: options.overrideRecipientEmail.trim() }
    : await resolveAndreenRecipientEmail();

  if (!recipient.email) {
    return {
      ok: false,
      status: 'skipped_missing_email',
      missionDate: parts.isoDate,
      recipientEmail: null,
      providerMessageId: null,
      attempts: 0,
      message: 'Ingen giltig e-postadress hittades för Andreen.',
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
      recipientEmail: recipient.email,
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

  const html = await renderDailyMissionHtml({
    mission: missionForEmail,
    isTestSample,
  });

  const client: ResendSendClient = options?.resendClient || new Resend(resendKey!);
  const db = admin();

  let messageId: string | null = null;
  let errMsg = '';
  try {
    const resp = await client.emails.send({
      from: fromEmail || 'Label Lab <mission@labellab.se>',
      to: recipient.email,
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
    recipient_username: 'affe',
    recipient_email: recipient.email,
    subject: isTestSample
      ? `${DAILY_MISSION_EMAIL_SUBJECT} (Testutskick)`
      : DAILY_MISSION_EMAIL_SUBJECT,
    status: messageId ? 'sent' : 'failed',
    attempt_count: 1,
    provider_message_id: messageId,
    last_error: messageId ? null : errMsg,
    sent_at: messageId ? new Date().toISOString() : null,
  });

  return {
    ok: Boolean(messageId),
    status: messageId ? 'sent' : 'failed',
    missionDate: missionForEmail.mission_date,
    recipientEmail: recipient.email,
    providerMessageId: messageId,
    attempts: 1,
    isTestSample,
    message: messageId
      ? `Testmejl skickat till ${recipient.email}${isTestSample ? ' (säker exempelvy före 10:00)' : ''}.`
      : `Testutskick misslyckades: ${errMsg}`,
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
