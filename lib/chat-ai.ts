import { getAnthropicModelCandidates, getKeys } from '@/lib/ai-coach-server';
import { admin } from '@/lib/secrets';
import { sendChatMessage } from '@/lib/chat-store';
import { getAllGoals, getUser } from '@/lib/users';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { f1, fmt, fmtMoney, monthBounds, monthOf, pct, todayISO, workdaysInMonth } from '@/lib/calc';
import type { ChatChannelId } from '@/lib/chat-constants';
import type { Goals } from '@/lib/types';

async function generateQuickAiLine(systemPrompt: string, userPrompt: string): Promise<string | null> {
  try {
    const keys = await getKeys();
    const apiKey = keys[0];
    if (!apiKey) return null;
    const models = getAnthropicModelCandidates();
    const model = models[0] || 'claude-sonnet-4-5-20250929';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(3500),
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 180,
        temperature: 0.65,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = Array.isArray(json?.content)
      ? json.content
          .filter((b: any) => b?.type === 'text' && typeof b?.text === 'string')
          .map((b: any) => b.text)
          .join('')
          .trim()
      : '';
    return text || null;
  } catch {
    return null;
  }
}

export async function notifySaleRegisteredInChat(params: {
  sellerUsername: string;
  entryDate: string;
  prevSales: number;
  newSales: number;
  prevTb: number;
  newTb: number;
  hours?: number | null;
  calls?: number | null;
}): Promise<void> {
  const { sellerUsername, entryDate, prevSales, newSales, prevTb, newTb, hours, calls } = params;
  const deltaSales = newSales - prevSales;
  if (deltaSales <= 0) return;
  const today = todayISO();
  // Only post live sales pulse notifications for today's date
  if (entryDate !== today) return;

  const sb = admin();
  const seller = await getUser(sellerUsername);
  const displayName = seller?.display_name || sellerUsername;
  const monthKey = monthOf(today);
  const workdays = Math.max(1, workdaysInMonth(monthKey));

  let dailyTarget = 7;
  let monthSalesTotal = newSales;
  let monthTarget = 140;
  let allTimeBestDaySales = 0;

  try {
    const [allGoals, monthlyRes, entriesRes] = await Promise.all([
      getAllGoals(),
      sb.from('monthly_goals').select('*').eq('month_key', monthKey),
      sb.from('sales_entries').select('entry_date,sales').eq('seller_username', sellerUsername),
    ]);
    const userGoals = allGoals[sellerUsername];
    const baselineByUser: Record<string, Goals> = {};
    for (const [u, g] of Object.entries(allGoals)) baselineByUser[u] = g;
    const resolved = resolveMonthGoals(
      (monthlyRes?.data || []) as any[],
      monthKey,
      seller ? [{ username: seller.username, role: seller.role }] : [],
      baselineByUser,
    );
    monthTarget = resolved.personal[sellerUsername]?.sales_target ?? userGoals?.monthly_sales ?? 140;
    dailyTarget = userGoals?.daily_sales && userGoals.daily_sales > 0
      ? userGoals.daily_sales
      : Math.max(1, Math.round(monthTarget / workdays));

    const bounds = monthBounds(monthKey);
    const rows = entriesRes?.data || [];
    monthSalesTotal = rows
      .filter((r: any) => String(r.entry_date) >= bounds.start && String(r.entry_date) <= bounds.end)
      .reduce((s: number, r: any) => s + Number(r.sales || 0), 0);
    for (const r of rows) {
      if (String(r.entry_date) !== today) {
        allTimeBestDaySales = Math.max(allTimeBestDaySales, Number(r.sales || 0));
      }
    }
  } catch {}

  const deltaTb = Math.max(0, Math.round(newTb - prevTb));
  const avgTb = newSales > 0 ? Math.round(newTb / newSales) : 0;
  const dayPct = pct(newSales, dailyTarget);
  const remaining = Math.max(0, dailyTarget - newSales);
  const sphLine = hours && hours > 0 ? ` · ${f1(newSales / hours)} sälj/h` : '';
  const callsLine = calls && calls > 0 ? ` · ${fmt(calls)} samtal` : '';

  const fallbackComment =
    newSales >= dailyTarget
      ? `Dagsmålet på ${fmt(dailyTarget)} sälj är redan nått (${dayPct}%)! Snitt-TB ligger på ${fmtMoney(avgTb)}/affär${sphLine} — fortsätt rida på tempot.`
      : remaining === 1
        ? `Endast 1 affär kvar till dagsmålet (${fmt(newSales)}/${fmt(dailyTarget)} · ${dayPct}%). Snitt ${fmtMoney(avgTb)}/sälj${sphLine}.`
        : `${fmt(newSales)}/${fmt(dailyTarget)} sälj idag (${dayPct}%) med snitt ${fmtMoney(avgTb)}/affär${sphLine}${callsLine}. ${fmt(remaining)} kvar till dagsmål!`;

  const aiLine = await generateQuickAiLine(
    'Du är Label Labs live Sälj-AI i teamchatten #sälj. Skriv 1–2 korta, energiska och faktabaserade meningar på svenska utan påhittade siffror.',
    `Säljare: ${displayName}. Nyregistrerat: +${deltaSales} sälj (${deltaTb > 0 ? `+${deltaTb} kr TB, ` : ''}totalt ${newSales}/${dailyTarget} sälj och ${Math.round(newTb)} kr TB idag, snitt ${avgTb} kr/affär, månad ${monthSalesTotal}/${monthTarget}). Skriv en peppande analyskommentar till #sälj.`,
  );

  const saleHeadline =
    deltaSales === 1
      ? `NYTT SÄLJ: ${displayName} stängde just ett nytt sälj (${fmt(newSales)}/${fmt(dailyTarget)} idag · ${fmtMoney(newTb)} TB)`
      : `NYTT SÄLJ: ${displayName} loggade +${fmt(deltaSales)} sälj (${fmt(newSales)}/${fmt(dailyTarget)} idag · ${fmtMoney(newTb)} TB)`;

  await sendChatMessage({
    sender_username: sellerUsername,
    channel: 'salj',
    bot_name: 'Sälj-AI',
    body: `${saleHeadline}\n${aiLine || fallbackComment}`,
  });

  // Auto milestone post in #mål-takt when hitting daily goal
  if (prevSales < dailyTarget && newSales >= dailyTarget) {
    await sendChatMessage({
      sender_username: sellerUsername,
      channel: 'mal',
      bot_name: 'Mål-AI',
      body: `DAGSMÅL NÅTT: ${displayName} nådde ${fmt(newSales)}/${fmt(dailyTarget)} sälj idag (${fmtMoney(newTb)} TB) — totalt ${fmt(monthSalesTotal)}/${fmt(monthTarget)} denna månad.`,
    });
  }

  // Auto milestone post in #rekord-pepp when beating personal daily high or reaching 10+ in a day
  if ((allTimeBestDaySales > 0 && newSales > allTimeBestDaySales && prevSales <= allTimeBestDaySales) || (prevSales < 10 && newSales >= 10)) {
    const reason =
      allTimeBestDaySales > 0 && newSales > allTimeBestDaySales
        ? `Nytt personbästa för en enskild dag (${fmt(newSales)} sälj — slog tidigare ${fmt(allTimeBestDaySales)}).`
        : `Dubbelsiffrigt idag (${fmt(newSales)} sälj & ${fmtMoney(newTb)} TB).`;
    await sendChatMessage({
      sender_username: sellerUsername,
      channel: 'pepp',
      bot_name: 'Rekord-AI',
      body: `REKORD · ${displayName}: ${reason} Starkt jobbat @team!`,
    });
  }
}

export async function generateChatBotReply(params: {
  requesterUsername: string;
  channel: ChatChannelId;
  prompt: string;
}): Promise<string> {
  const { requesterUsername, channel, prompt } = params;
  const user = await getUser(requesterUsername);
  const name = user?.display_name || requesterUsername;
  const today = todayISO();
  const monthKey = monthOf(today);
  const bounds = monthBounds(monthKey);

  const sb = admin();
  const [entriesRes, allGoals] = await Promise.all([
    sb.from('sales_entries').select('seller_username,entry_date,sales,tb_sek,calls,contacts,hours').gte('entry_date', bounds.start).lte('entry_date', bounds.end),
    getAllGoals(),
  ]);
  const rows = entriesRes?.data || [];
  const todayRows = rows.filter((r: any) => String(r.entry_date) === today);
  const teamTodaySales = todayRows.reduce((s: number, r: any) => s + Number(r.sales || 0), 0);
  const teamTodayTb = todayRows.reduce((s: number, r: any) => s + Number(r.tb_sek || 0), 0);
  const monthSales = rows.reduce((s: number, r: any) => s + Number(r.sales || 0), 0);
  const monthTb = rows.reduce((s: number, r: any) => s + Number(r.tb_sek || 0), 0);
  const calls = rows.reduce((s: number, r: any) => s + Number(r.calls || 0), 0);
  const contacts = rows.reduce((s: number, r: any) => s + Number(r.contacts || 0), 0);
  const myTodaySales = todayRows
    .filter((r: any) => String(r.seller_username) === requesterUsername)
    .reduce((s: number, r: any) => s + Number(r.sales || 0), 0);
  const myDailyGoal = allGoals[requesterUsername]?.daily_sales || 7;

  const cleanPrompt = prompt.trim();
  const aiAnswer = await generateQuickAiLine(
    `Du är Label Lab AI i teamchattkanalen #${channel}. Svara kort, konkret och action-inriktat på svenska (max 4 meningar, utan emojis). Hitta aldrig på siffror.`,
    `Fråga från ${name} i #${channel}: "${cleanPrompt || 'Ge mig ett konkret fokus för nästa pass'}"\nRiktiga siffror: Teamet idag ${teamTodaySales} sälj (${Math.round(teamTodayTb)} kr TB). Månad totalt ${monthSales} sälj (${Math.round(monthTb)} kr TB). ${calls > 0 ? `Samtal ${calls}, kontakter ${contacts}.` : ''} ${user?.role === 'seller' ? `${name} idag: ${myTodaySales}/${myDailyGoal} sälj.` : ''}`,
  );

  if (aiAnswer) return aiAnswer;

  const avgTb = monthSales > 0 ? Math.round(monthTb / monthSales) : 0;
  if (channel === 'taktik') {
    return `TAKTIKRÅD (${name}): Med snitt-TB på ${fmtMoney(avgTb)}/affär denna månad ger varje extra avslut i dag stor hävstång. Öppna nästa 10 samtal med värdet först och stäng tydligt mot konkret beslut (${teamTodaySales} team-sälj loggade idag).`;
  }
  if (channel === 'mal') {
    return `MÅLPULS (${name}): Teamet har ${fmt(teamTodaySales)} sälj (${fmtMoney(teamTodayTb)} TB) idag och ${fmt(monthSales)} sälj denna månad.${user?.role === 'seller' ? ` Ditt dagsmål är ${fmt(myTodaySales)}/${fmt(myDailyGoal)} sälj — ${myTodaySales >= myDailyGoal ? 'redan nått!' : `${fmt(myDailyGoal - myTodaySales)} kvar idag.`}` : ''}`;
  }
  return `STATUS TEAM (${name}): Teamet står på ${fmt(teamTodaySales)} sälj (${fmtMoney(teamTodayTb)} TB) idag och ${fmt(monthSales)} sälj hittills denna månad. Håll blocken korta och fokuserade.`;
}
