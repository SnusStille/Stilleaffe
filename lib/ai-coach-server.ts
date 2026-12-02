import { admin, getKeys, keyStatus } from '@/lib/secrets';
import { getAllGoals, getUsers, normalizeGoals } from '@/lib/users';
import { normalizeMonthlyGoalRow } from '@/lib/monthly-goals';
import { listDailyFocus } from '@/lib/daily-focus';
import { getHeroBaseConfig } from '@/lib/herobase';
import { addDays, isWorkday, monthBounds, monthOf, todayISO, workdaysBetween, workdaysInMonth } from '@/lib/calc';
import { computeMonthlyForecast } from '@/lib/analytics';
import {
  buildAiCoachContext,
  buildAiCoachSystemPrompt,
  formatAiCoachStatus,
  resolveAnthropicModelCandidates,
  sanitizeAnthropicModel,
} from '@/lib/ai-coach';
import type {
  AiCoachStatus,
  DailyFocus,
  Entry,
  Goals,
  HeroBaseVerificationStatus,
  HourlyMap,
  MonthlyGoalRow,
  PublicEntry,
  Role,
  TeamMember,
} from '@/lib/types';

export function getConfiguredAnthropicModel(): string {
  return sanitizeAnthropicModel(process.env.ANTHROPIC_MODEL);
}

export function getAnthropicModelCandidates(): string[] {
  return resolveAnthropicModelCandidates(process.env.ANTHROPIC_MODEL);
}

export async function getServerAiCoachStatus(): Promise<AiCoachStatus> {
  const status = await keyStatus();
  return formatAiCoachStatus({
    configured: status.configured,
    model: getConfiguredAnthropicModel(),
    source: status.source,
  });
}

function parseHourlyMap(raw: unknown): HourlyMap | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: HourlyMap = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,2}$/.test(k) || !val || typeof val !== 'object') continue;
    const h = Number(k);
    if (h < 0 || h > 23) continue;
    const v = val as Record<string, unknown>;
    out[String(h).padStart(2, '0')] = {
      calls: Math.max(0, Number(v.calls || 0)),
      contacts: Math.max(0, Number(v.contacts || 0)),
      sales: Math.max(0, Number(v.sales || 0)),
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

function toEntry(row: any): Entry {
  return {
    id: Number(row.id),
    seller_username: String(row.seller_username || 'stille'),
    entry_date: String(row.entry_date),
    sales: Number(row.sales || 0),
    tb_sek: Number(row.tb_sek || 0),
    hours: row.hours == null ? null : Number(row.hours),
    calls: row.calls == null ? null : Number(row.calls),
    contacts: row.contacts == null ? null : Number(row.contacts),
    avg_call_minutes: row.avg_call_minutes == null ? null : Number(row.avg_call_minutes),
    logged_in_minutes: row.logged_in_minutes == null ? null : Number(row.logged_in_minutes),
    active_talk_minutes: row.active_talk_minutes == null ? null : Number(row.active_talk_minutes),
    pause_minutes: row.pause_minutes == null ? null : Number(row.pause_minutes),
    answered_calls: row.answered_calls == null ? null : Number(row.answered_calls),
    unanswered_calls: row.unanswered_calls == null ? null : Number(row.unanswered_calls),
    hourly_sales: parseHourlyMap(row.hourly_sales),
    herobase_synced_at: row.herobase_synced_at ?? null,
    note: row.note ?? null,
    rating: row.rating == null ? null : Number(row.rating),
    mood: row.mood || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    brandkollen_sales: row.brandkollen_sales == null ? null : Number(row.brandkollen_sales),
    konsumentkollen_sales: row.konsumentkollen_sales == null ? null : Number(row.konsumentkollen_sales),
    bolagskollen_sales: row.bolagskollen_sales == null ? null : Number(row.bolagskollen_sales),
    brandkollen_tb: row.brandkollen_tb == null ? null : Number(row.brandkollen_tb),
    konsumentkollen_tb: row.konsumentkollen_tb == null ? null : Number(row.konsumentkollen_tb),
    bolagskollen_tb: row.bolagskollen_tb == null ? null : Number(row.bolagskollen_tb),
  };
}

function toPublicEntry(e: Entry): PublicEntry {
  return {
    id: e.id,
    seller_username: e.seller_username,
    entry_date: e.entry_date,
    sales: e.sales,
    tb_sek: e.tb_sek,
    hours: e.hours,
    calls: e.calls ?? null,
    contacts: e.contacts ?? null,
    avg_call_minutes: e.avg_call_minutes ?? null,
    logged_in_minutes: e.logged_in_minutes ?? null,
    active_talk_minutes: e.active_talk_minutes ?? null,
    pause_minutes: e.pause_minutes ?? null,
    answered_calls: e.answered_calls ?? null,
    unanswered_calls: e.unanswered_calls ?? null,
    hourly_sales: e.hourly_sales ?? null,
    herobase_synced_at: e.herobase_synced_at ?? null,
    brandkollen_sales: e.brandkollen_sales,
    konsumentkollen_sales: e.konsumentkollen_sales,
    bolagskollen_sales: e.bolagskollen_sales,
    brandkollen_tb: e.brandkollen_tb,
    konsumentkollen_tb: e.konsumentkollen_tb,
    bolagskollen_tb: e.bolagskollen_tb,
  };
}

export type ServerAiContextResult =
  | {
      ok: true;
      viewerDisplayName: string;
      viewerRole: Role;
      systemPrompt: string;
      verifiedDataJson: Record<string, unknown>;
    }
  | { ok: false; status: number; error: string };

export async function loadVerifiedAiCoachContext(params: {
  username: string;
  role: Role;
  requestedSubject?: string;
}): Promise<ServerAiContextResult> {
  const { username, role, requestedSubject } = params;

  let sb: ReturnType<typeof admin>;
  try {
    sb = admin();
  } catch {
    return { ok: false, status: 503, error: 'Databasen är inte korrekt konfigurerad.' };
  }

  const td = todayISO();
  const since = addDays(td, -140);

  try {
    const [users, goalsMap, salesRes, monthlyGoalsRes] = await Promise.all([
      getUsers(),
      getAllGoals(),
      sb
        .from('sales_entries')
        .select('*')
        .gte('entry_date', since)
        .lte('entry_date', td)
        .order('entry_date', { ascending: true }),
      sb.from('monthly_goals').select('*').order('month_key', { ascending: false }),
    ]);

    const me = users.find((u) => u.username === username);
    if (!me) {
      return { ok: false, status: 403, error: 'Ditt konto är inaktiverat eller saknas.' };
    }
    if (salesRes.error) {
      return { ok: false, status: 503, error: 'Kunde inte läsa säljunderlaget just nu.' };
    }

    const allEntries: Entry[] = (salesRes.data || []).map(toEntry);
    const sellers = users.filter((u) => u.role === 'seller');

    const monthlyGoals: MonthlyGoalRow[] = [];
    if (!monthlyGoalsRes.error && Array.isArray(monthlyGoalsRes.data)) {
      for (const item of monthlyGoalsRes.data) {
        const norm = normalizeMonthlyGoalRow(item);
        if (norm) monthlyGoals.push(norm);
      }
    }

    const teamMembers: TeamMember[] = users.map((u) => ({
      username: u.username,
      display_name: u.display_name,
      role: u.role,
      goals: goalsMap[u.username] || normalizeGoals({}),
      entries: allEntries.filter((e) => e.seller_username === u.username).map(toPublicEntry),
    }));

    const goalsByUser: Record<string, Goals> = {};
    for (const u of teamMembers) goalsByUser[u.username] = u.goals;

    let hbConfigured = false;
    try {
      hbConfigured = getHeroBaseConfig() !== null;
    } catch {
      hbConfigured = false;
    }
    const syncedDates = allEntries.filter((e) => Boolean(e.herobase_synced_at));
    const heroBaseStatus: HeroBaseVerificationStatus = {
      configured: hbConfigured,
      verifiedSyncedDays: new Set(syncedDates.map((e) => `${e.seller_username}:${e.entry_date}`)).size,
      hasHourlyData: allEntries.some((e) => Boolean(e.hourly_sales)),
      lastSyncedAt: syncedDates.map((e) => e.herobase_synced_at as string).sort().pop() || null,
    };

    // Strict RBAC: only sellers receive their own private entries & personal Daily Focus.
    // Managers never receive private seller notes, mood, rating, tags or daily focus.
    const isSeller = me.role === 'seller';
    const myEntries = isSeller ? allEntries.filter((e) => e.seller_username === me.username) : [];
    let dailyFocusHistory: DailyFocus[] = [];
    if (isSeller) {
      try {
        dailyFocusHistory = await listDailyFocus(me.username, 14);
      } catch {
        dailyFocusHistory = [];
      }
    }
    const dailyFocusToday = isSeller
      ? dailyFocusHistory.find((f) => f.focus_date === td) || null
      : null;

    const subject = isSeller ? me.username : requestedSubject || 'team';
    const summary = buildAiCoachContext({
      viewerRole: me.role,
      viewerUsername: me.username,
      viewerDisplayName: me.display_name,
      subjectUsername: subject,
      myEntries,
      teamMembers,
      monthlyGoals,
      goalsByUser,
      dailyFocusToday,
      heroBaseStatus,
      today: td,
    });

    // Monthly & recent day breakdown strictly within RBAC boundary
    const scopedRows = !isSeller
      ? (subject === 'team'
          ? sellers.flatMap((s) =>
              allEntries
                .filter((e) => e.seller_username === s.username)
                .map((e) => ({
                  seller: s.display_name,
                  entry_date: e.entry_date,
                  sales: e.sales,
                  tb_sek: e.tb_sek,
                  hours: e.hours,
                  calls: e.calls ?? null,
                  contacts: e.contacts ?? null,
                  brandkollen_sales: e.brandkollen_sales,
                  konsumentkollen_sales: e.konsumentkollen_sales,
                  bolagskollen_sales: e.bolagskollen_sales,
                })),
            )
          : allEntries
              .filter((e) => e.seller_username === (sellers.find((s) => s.username === subject)?.username || sellers[0]?.username))
              .map((e) => ({
                entry_date: e.entry_date,
                sales: e.sales,
                tb_sek: e.tb_sek,
                hours: e.hours,
                calls: e.calls ?? null,
                contacts: e.contacts ?? null,
                brandkollen_sales: e.brandkollen_sales,
                konsumentkollen_sales: e.konsumentkollen_sales,
                bolagskollen_sales: e.bolagskollen_sales,
              })))
      : myEntries.map((e) => ({
          entry_date: e.entry_date,
          sales: e.sales,
          tb_sek: e.tb_sek,
          hours: e.hours,
          calls: e.calls ?? null,
          contacts: e.contacts ?? null,
          brandkollen_sales: e.brandkollen_sales,
          konsumentkollen_sales: e.konsumentkollen_sales,
          bolagskollen_sales: e.bolagskollen_sales,
          note: e.note || null,
          mood: e.mood || null,
          tags: e.tags,
        }));

    // 5-month summary inside current RBAC boundary
    const monthlyRollup = new Map<string, { month: string; sales: number; tb_sek: number; logged_days: number }>();
    for (const r of scopedRows) {
      const m = monthOf(r.entry_date);
      const cur = monthlyRollup.get(m) || { month: m, sales: 0, tb_sek: 0, logged_days: 0 };
      cur.sales += Number(r.sales || 0);
      cur.tb_sek += Number(r.tb_sek || 0);
      cur.logged_days += 1;
      monthlyRollup.set(m, cur);
    }

    const curMonth = monthOf(td);
    const bounds = monthBounds(curMonth);
    const recent30Entries = scopedRows.slice(-30);

    // Månadsprognos ur samma delade, beprövade funktion som Dashboard & Månad-vyn.
    // Coachen får ALDRIG hitta på prognoser — denna är beräknad på verklig data.
    const scopedForecastEntries = scopedRows.map((r) => ({ entry_date: r.entry_date, sales: r.sales, tb_sek: r.tb_sek }));
    const fcTotalWd = Math.max(1, workdaysInMonth(curMonth));
    const fcElapsedWd = Math.max(0, td < bounds.start ? 0 : workdaysBetween(bounds.start, td > bounds.end ? bounds.end : td));
    const fcRemainingWd = Math.max(0, fcTotalWd - fcElapsedWd + (isWorkday(td) && td <= bounds.end ? 1 : 0));
    const monthForecast = computeMonthlyForecast({
      entries: scopedForecastEntries,
      currentSales: summary.sales,
      currentTb: summary.tb,
      targetSales: summary.salesTarget,
      targetTb: summary.tbTarget,
      elapsedWorkdays: fcElapsedWd,
      totalWorkdays: fcTotalWd,
      remainingWorkdays: fcRemainingWd,
    });

    const verifiedDataJson: Record<string, unknown> = {
      idag: td,
      veckodag: new Intl.DateTimeFormat('sv-SE', { weekday: 'long', timeZone: 'Europe/Stockholm' }).format(new Date()),
      arbetsdagar_kvar_i_manaden: workdaysBetween(td, bounds.end),
      aktiv_vy: summary.scopeLabel,
      behorighet: me.role,
      manadssammanfattning: {
        manad: summary.monthKey,
        salj: summary.sales,
        saljmal: summary.salesTarget,
        maluppfyllelse_salj_pct: summary.salesPct,
        tb_sek: summary.tb,
        tb_mal_sek: summary.tbTarget,
        maluppfyllelse_tb_pct: summary.tbPct,
        loggade_dagar: summary.loggedDaysInMonth,
        behov_salj_per_dag: summary.neededSalesPerDay,
        snitt_tb_per_affar: summary.avgTbPerSale,
        salj_per_timme: summary.salesPerHour,
        timkalla: summary.hoursSourceLabel,
        konvertering_pct: summary.hasReliableConversion ? summary.conversionPct : null,
        tillforlitlig_konvertering: summary.hasReliableConversion,
        senaste_30d_salj_per_dag: summary.recent30dSalesPerDay,
        trend_vs_foregaende_30d_pct: summary.salesPerDayDeltaPct,
        starkaste_veckodag: summary.bestWeekdayLabel,
        basta_tidpunkt: summary.peakHourLabel,
        idag_salj: summary.todaySales,
      },
      automatiska_fokussignaler: summary.recommendations.map((r) => ({
        omrade: r.area,
        rubrik: r.title,
        detalj: r.detail,
      })),
      manadshistorik: [...monthlyRollup.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-5),
      manadsprognos: {
        tillforlitlig: monthForecast.reliable,
        konfidens: monthForecast.confidence,
        status: monthForecast.status,
        prognos_salj: monthForecast.projectedSales,
        prognos_tb_sek: monthForecast.projectedTb,
        prognos_salj_pct_av_mal: monthForecast.salesForecastPct,
        nuvarande_takt_salj_per_dag: monthForecast.paceSalesPerDay,
        behov_salj_per_dag: monthForecast.neededSalesPerDay,
        bas: monthForecast.note,
        ar_uppskattning_inte_garanti: true,
      },
      senaste_registreringar: recent30Entries,
      ...(isSeller
        ? {
            dagens_fokus: dailyFocusToday
              ? {
                  saljmal: dailyFocusToday.sales_target,
                  tb_mal: dailyFocusToday.tb_target,
                  fokusomrade: dailyFocusToday.focus_area,
                  maltext: dailyFocusToday.goal_text,
                }
              : null,
          }
        : {}),
    };

    return {
      ok: true,
      viewerDisplayName: me.display_name,
      viewerRole: me.role,
      systemPrompt: buildAiCoachSystemPrompt({
        viewerDisplayName: me.display_name,
        viewerRole: me.role,
      }),
      verifiedDataJson,
    };
  } catch {
    return { ok: false, status: 503, error: 'Kunde inte sammanställa coachunderlaget just nu.' };
  }
}

export function classifyAnthropicError(status: number, detail: string, model: string): { status: number; message: string } {
  if (status === 401) {
    return {
      status: 502,
      message: 'Anthropic API-nyckeln avvisades (401). Kontrollera ANTHROPIC_API_KEY i Vercel.',
    };
  }
  if (status === 404) {
    return {
      status: 502,
      message: `Modellen "${model}" hittades inte hos Anthropic. Kontrollera ANTHROPIC_MODEL i Vercel.`,
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'Anthropic begränsar anropen tillfälligt – vänta en stund och försök igen.',
    };
  }
  if (/credit|balance|billing/i.test(detail)) {
    return {
      status: 502,
      message: 'Anthropic-kontot saknar aktiv kredit. Kontrollera Billing i Anthropic Console.',
    };
  }
  return {
    status: 502,
    message: `AI-anropet misslyckades (${status}). ${detail}`.trim(),
  };
}

export { getKeys };
