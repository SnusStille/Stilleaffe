import {
  compareMonths,
  f1,
  fmt,
  fmtMoney,
  isWorkday,
  monthBounds,
  monthLabel,
  pct,
  previousMonthKey,
  todayISO,
  workdaysBetween,
  workdaysInMonth,
} from './calc';
import { buildSalesRadarData, buildSmartGoalEngine } from './evolution-engine';
import { buildWeekdayDna } from './heatmap';
import { resolveMonthGoals } from './monthly-goals';
import { detectSalesAnomalies } from './next-evolution';
import type { Entry, Goals, HeroBaseVerificationStatus, MonthlyGoalRow, TeamMember } from './types';

export type AskDataPoint = {
  label: string;
  value: string;
  kind: 'FAKTISK DATA' | 'BERÄKNING' | 'PROGNOS' | 'DATATÄCKNING';
};

export type AskAnswer = {
  id: string;
  question: string;
  headline: string;
  summary: string;
  bullets: string[];
  period: string;
  coverageLabel: 'Verifierad data' | 'Partiell datatäckning' | 'Saknad data';
  dataPoints: AskDataPoint[];
  followUps: string[];
};

export const ASK_SUGGESTED_QUESTIONS: readonly string[] = [
  'Vem har förbättrat sig mest denna månad?',
  'Hur ligger teamet till mot målet?',
  'Vilken säljare har bäst TB per avtal?',
  'Hur många avtal behöver vi sälja idag?',
  'Vilken veckodag har varit starkast?',
  'Hur ser prognosen ut för månadens slut?',
  'Vad är teamets största förbättringsmöjlighet?',
];

export function answerLabelLabQuestion(params: {
  question: string;
  sellers: TeamMember[];
  monthlyGoals: MonthlyGoalRow[];
  monthKey: string;
  viewerUsername: string;
  heroBaseStatus?: HeroBaseVerificationStatus;
  today?: string;
}): AskAnswer {
  const today = params.today || todayISO();
  const monthKey = params.monthKey;
  const prevMonth = previousMonthKey(monthKey);
  const { start, end } = monthBounds(monthKey);
  const q = params.question.trim();
  const ql = q.toLowerCase();

  const sellers = params.sellers;
  const baselineByUser: Record<string, Goals> = {};
  for (const s of sellers) baselineByUser[s.username] = s.goals;
  const resolved = resolveMonthGoals(params.monthlyGoals, monthKey, sellers, baselineByUser);

  const allEntries = sellers.flatMap((s) => s.entries as Entry[]);
  const monthEntries = allEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);

  const totalWorkdays = Math.max(1, workdaysInMonth(monthKey));
  const elapsed = Math.max(0, today < start ? 0 : workdaysBetween(start, today > end ? end : today));
  const remainingDays = Math.max(0, totalWorkdays - elapsed + (isWorkday(today) && today <= end ? 1 : 0));
  const periodText = `${monthLabel(monthKey)} (${start} – ${end}, dag ${elapsed} av ${totalWorkdays} arbetsdagar)`;

  const teamSmart = buildSmartGoalEngine({
    scope: 'team',
    username: 'team',
    displayName: 'Hela teamet',
    monthKey,
    entries: allEntries,
    targetSales: resolved.team.sales_target,
    targetTb: resolved.team.tb_target,
    explicitPlannedHours: resolved.team.planned_hours,
    heroBaseStatus: params.heroBaseStatus,
    today,
  });

  const sellerSmarts = sellers.map((s) => {
    const target = resolved.personal[s.username];
    const smart = buildSmartGoalEngine({
      scope: 'personal',
      username: s.username,
      displayName: s.display_name,
      monthKey,
      entries: s.entries as Entry[],
      targetSales: target?.sales_target ?? s.goals.monthly_sales,
      targetTb: target?.tb_target ?? s.goals.monthly_tb,
      explicitPlannedHours: target?.planned_hours ?? s.goals.planned_hours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
    const mom = compareMonths(s.entries as Entry[], monthKey, today);
    const radar = buildSalesRadarData({
      scope: 'personal',
      username: s.username,
      displayName: s.display_name,
      monthKey,
      allSellerEntries: allEntries,
      subjectEntries: s.entries as Entry[],
      targetSales: smart.targetSales,
      targetTb: smart.targetTb,
      plannedHours: smart.plannedHours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
    return { seller: s, smart, mom, radar };
  });

  const coverageLabel: AskAnswer['coverageLabel'] =
    monthEntries.length === 0
      ? 'Saknad data'
      : teamSmart.hoursLedger.sourceKind === 'missing'
        ? 'Partiell datatäckning'
        : 'Verifierad data';

  // 1. "Vem har förbättrat sig mest denna månad?"
  if (
    ql.includes('förbättrat') ||
    ql.includes('mest') && (ql.includes('ökat') || ql.includes('lyft') || ql.includes('bättre')) ||
    ql.includes('utvecklats')
  ) {
    const withMom = sellerSmarts
      .map((x) => ({
        name: x.seller.display_name,
        curSales: x.smart.currentSales,
        curTb: x.smart.currentTb,
        salesPct: x.mom?.salesPct ?? null,
        tbPct: x.mom?.tbPct ?? null,
        prevSales: x.mom?.previous.sales ?? 0,
        samePeriod: x.mom?.samePeriod ?? false,
      }))
      .sort((a, b) => (b.salesPct ?? -999) - (a.salesPct ?? -999));

    const comparable = withMom.filter((x) => x.salesPct != null);
    const winner = comparable[0] || withMom[0];
    const teamMom = compareMonths(allEntries, monthKey, today);

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline:
        comparable.length > 0 && winner
          ? `${winner.name} har förbättrat sig mest (${winner.salesPct! >= 0 ? '+' : ''}${winner.salesPct}% sälj MoM)`
          : 'För lite föregående månadsdata för att rangordna förbättring',
      summary:
        comparable.length > 0 && winner
          ? `Jämfört med motsvarande period i ${monthLabel(prevMonth, 'short')} har ${winner.name} förändrat säljvolymen från ${fmt(winner.prevSales)} till ${fmt(winner.curSales)} avtal (${winner.salesPct! >= 0 ? '+' : ''}${winner.salesPct}%).`
          : `Det finns inte tillräcklig historik från ${monthLabel(prevMonth, 'short')} för en rättvis sälj-mot-sälj-jämförelse ännu.`,
      bullets: withMom.map((x) =>
        x.salesPct != null
          ? `${x.name}: ${fmt(x.curSales)} sälj (${x.salesPct >= 0 ? '+' : ''}${x.salesPct}% vs ${fmt(x.prevSales)} i ${monthLabel(prevMonth, 'short')}) · TB ${x.tbPct != null ? `${x.tbPct >= 0 ? '+' : ''}${x.tbPct}%` : '—'}`
          : `${x.name}: ${fmt(x.curSales)} sälj denna månad (saknar jämförbar bas i ${monthLabel(prevMonth, 'short')})`,
      ),
      period: `${periodText} vs ${monthLabel(prevMonth)}`,
      coverageLabel: comparable.length > 0 ? 'Verifierad data' : 'Partiell datatäckning',
      dataPoints: [
        { label: 'Jämförd period', value: `${monthLabel(monthKey, 'short')} vs ${monthLabel(prevMonth, 'short')}`, kind: 'FAKTISK DATA' },
        { label: 'Teamets säljförändring', value: teamMom?.salesPct != null ? `${teamMom.salesPct >= 0 ? '+' : ''}${teamMom.salesPct}%` : 'Saknar föreg. månad', kind: 'BERÄKNING' },
        { label: 'Registrerade dagar denna månad', value: `${fmt(monthEntries.length)} rader`, kind: 'FAKTISK DATA' },
      ],
      followUps: [
        'Vilken säljare har bäst TB per avtal?',
        'Hur ser prognosen ut för månadens slut?',
      ],
    };
  }

  // 2. "Vilken säljare har bäst TB per avtal?"
  if ((ql.includes('tb') && (ql.includes('avtal') || ql.includes('sälj'))) || ql.includes('högst snitt')) {
    const ranked = sellerSmarts
      .filter((x) => x.smart.currentSales > 0 && x.smart.avgTbPerSale != null)
      .sort((a, b) => (b.smart.avgTbPerSale || 0) - (a.smart.avgTbPerSale || 0));
    const best = ranked[0];

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline: best
        ? `${best.seller.display_name} har bäst snitt-TB: ${fmtMoney(best.smart.avgTbPerSale!)} / avtal`
        : 'Inga avslut registrerade denna månad ännu',
      summary: best
        ? `${best.seller.display_name} genererar ${fmtMoney(best.smart.avgTbPerSale!)} i täckningsbidrag per affär (${fmtMoney(best.smart.currentTb)} TB över ${fmt(best.smart.currentSales)} sälj), jämfört med teamets snitt på ${teamSmart.avgTbPerSale != null ? fmtMoney(teamSmart.avgTbPerSale) : '—'}.`
        : `När sälj registreras i ${monthLabel(monthKey, 'short')} räknas snitt-TB per avtal automatiskt ut här.`,
      bullets: ranked.length
        ? ranked.map(
            (x, idx) =>
              `${idx + 1}. ${x.seller.display_name}: ${fmtMoney(x.smart.avgTbPerSale!)} / avtal (${fmtMoney(x.smart.currentTb)} på ${fmt(x.smart.currentSales)} sälj)`,
          )
        : ['Inga affärer i vald månad ännu.'],
      period: periodText,
      coverageLabel: ranked.length > 0 ? 'Verifierad data' : 'Saknad data',
      dataPoints: [
        { label: 'Teamets snitt-TB/avtal', value: teamSmart.avgTbPerSale != null ? fmtMoney(teamSmart.avgTbPerSale) : '—', kind: 'BERÄKNING' },
        { label: 'Totalt bokfört TB', value: fmtMoney(teamSmart.currentTb), kind: 'FAKTISK DATA' },
        { label: 'Totalt antal avtal', value: `${fmt(teamSmart.currentSales)} st`, kind: 'FAKTISK DATA' },
      ],
      followUps: [
        'Vad är teamets största förbättringsmöjlighet?',
        'Hur ligger teamet till mot målet?',
      ],
    };
  }

  // 2b. "Vem har bäst TB / flest sälj idag?"
  if ((ql.includes('vem') || ql.includes('vilken')) && (ql.includes('idag') || ql.includes('i dag'))) {
    const todayRowsBySeller = sellers
      .map((s) => {
        const rows = (s.entries as Entry[]).filter((e) => e.entry_date === today);
        return {
          name: s.display_name,
          sales: rows.reduce((sum, r) => sum + Number(r.sales || 0), 0),
          tb: rows.reduce((sum, r) => sum + Number(r.tb_sek || 0), 0),
        };
      })
      .sort((a, b) => b.tb - a.tb || b.sales - a.sales);
    const activeToday = todayRowsBySeller.filter((x) => x.sales > 0 || x.tb > 0);
    const leader = activeToday[0];

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline: leader
        ? `${leader.name} leder dagens TB med ${fmtMoney(leader.tb)} (${fmt(leader.sales)} sälj)`
        : `Ingen försäljning registrerad för ${today} ännu`,
      summary: leader
        ? `Baserat på registrerade dagsresultat för ${today} toppar ${leader.name} med ${fmtMoney(leader.tb)} TB över ${fmt(leader.sales)} affärer.`
        : `Det finns ännu inga bokförda affärer för dagens datum (${today}).`,
      bullets:
        activeToday.length > 0
          ? activeToday.map((x, idx) => `${idx + 1}. ${x.name}: ${fmtMoney(x.tb)} TB · ${fmt(x.sales)} sälj`)
          : [`0 registrerade avslut idag (${today}).`],
      period: `${today} · ${periodText}`,
      coverageLabel: activeToday.length > 0 ? 'Verifierad data' : 'Saknad data',
      dataPoints: [
        { label: 'Datum', value: today, kind: 'FAKTISK DATA' },
        { label: 'Dagens totala TB', value: fmtMoney(todayRowsBySeller.reduce((s, x) => s + x.tb, 0)), kind: 'FAKTISK DATA' },
        { label: 'Dagens totala avtal', value: `${fmt(todayRowsBySeller.reduce((s, x) => s + x.sales, 0))} st`, kind: 'FAKTISK DATA' },
      ],
      followUps: ['Hur många avtal behöver vi sälja idag?', 'Vilken säljare har bäst TB per avtal?'],
    };
  }

  // 3. "Hur många avtal behöver vi sälja idag?"
  if (ql.includes('idag') || ql.includes('behöver vi sälja') || ql.includes('dagsmål')) {
    const todayEntries = monthEntries.filter((e) => e.entry_date === today);
    const todaySales = todayEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const todayTb = todayEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const dailyGoal = Math.max(1, Math.round(teamSmart.targetSales / totalWorkdays));
    const remainingForDaily = Math.max(0, dailyGoal - todaySales);
    const pacePerDayNeeded = teamSmart.requiredSalesPerDay;

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline:
        teamSmart.remainingSales === 0
          ? 'Månadsmålet är redan nått!'
          : `Månadstakten kräver ${pacePerDayNeeded != null ? `${f1(pacePerDayNeeded)} sälj/dag` : `${fmt(teamSmart.remainingSales)} sälj`} (${fmt(remainingForDaily)} kvar till dagens riktvärde)`,
      summary: `Teamet har gjort ${fmt(todaySales)} avtal (${fmtMoney(todayTb)} TB) idag (${today}). För att ligga rakt mot månadsmålet (${fmt(teamSmart.targetSales)} sälj) krävs i snitt ${pacePerDayNeeded != null ? f1(pacePerDayNeeded) : fmt(teamSmart.remainingSales)} avtal per kvarvarande arbetsdag.`,
      bullets: [
        `Idag bokfört: ${fmt(todaySales)} sälj och ${fmtMoney(todayTb)} TB.`,
        `Dagens kalenderriktvärde (månadsmål / ${totalWorkdays} arbetsdagar): ${fmt(dailyGoal)} sälj/dag → ${fmt(remainingForDaily)} kvar idag.`,
        `Återstående till månadsmålet: ${fmt(teamSmart.remainingSales)} sälj fördelat på ${fmt(remainingDays)} kvarvarande arbetsdagar.`,
        ...sellerSmarts.map(
          (x) =>
            `${x.seller.display_name}: behöver ${x.smart.requiredSalesPerDay != null ? `${f1(x.smart.requiredSalesPerDay)}/dag` : `${fmt(x.smart.remainingSales)} kvar`} (${fmt(x.smart.remainingSales)} sälj till personligt mål).`,
        ),
      ],
      period: `${today} · ${periodText}`,
      coverageLabel,
      dataPoints: [
        { label: 'Sålt idag', value: `${fmt(todaySales)} st (${fmtMoney(todayTb)})`, kind: 'FAKTISK DATA' },
        { label: 'Återstående till månadsmål', value: `${fmt(teamSmart.remainingSales)} st`, kind: 'BERÄKNING' },
        { label: 'Kvarvarande arbetsdagar', value: `${fmt(remainingDays)} dgr`, kind: 'BERÄKNING' },
      ],
      followUps: [
        'Hur ligger teamet till mot målet?',
        'Hur ser prognosen ut för månadens slut?',
      ],
    };
  }

  // 4. "Vilken veckodag har varit starkast?"
  if (ql.includes('veckodag') || ql.includes('vilken dag')) {
    const wdDna = buildWeekdayDna(allEntries);
    const activeWds = wdDna.filter((w) => w.days > 0).sort((a, b) => b.avgSales - a.avgSales);
    const best = activeWds[0];
    const weakest = activeWds[activeWds.length - 1];

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline: best
        ? `${best.label} har varit starkast (${f1(best.avgSales)} sälj/dag i snitt)`
        : 'Ingen veckodagshistorik registrerad ännu',
      summary: best
        ? `Över samtliga ${fmt(allEntries.length)} historiska registreringar levererar ${best.label.toLowerCase()}ar högst utfall med ${f1(best.avgSales)} sälj och ${fmtMoney(best.avgTb)} TB per loggad dag${weakest && weakest.weekday !== best.weekday ? `, medan ${weakest.label.toLowerCase()}ar snittar ${f1(weakest.avgSales)} sälj/dag` : ''}.`
        : 'Registrera arbetsdagar för att bygga statistik per veckodag.',
      bullets: activeWds.map(
        (w, i) => `${i + 1}. ${w.label}: ${f1(w.avgSales)} sälj/dag · ${fmtMoney(w.avgTb)} TB/dag (${w.days} loggade dagar)`,
      ),
      period: `All tillgänglig historik (${allEntries.length} registreringar)`,
      coverageLabel: allEntries.length > 0 ? 'Verifierad data' : 'Saknad data',
      dataPoints: [
        { label: 'Starkaste dag', value: best ? `${best.label} (${f1(best.avgSales)}/dag)` : '—', kind: 'FAKTISK DATA' },
        { label: 'Svagaste aktiva dag', value: weakest ? `${weakest.label} (${f1(weakest.avgSales)}/dag)` : '—', kind: 'FAKTISK DATA' },
        { label: 'Analyserade dagar', value: `${fmt(allEntries.length)} rader`, kind: 'FAKTISK DATA' },
      ],
      followUps: [
        'Vem har förbättrat sig mest denna månad?',
        'Vad är teamets största förbättringsmöjlighet?',
      ],
    };
  }

  // 5. "Hur ser prognosen ut för månadens slut?"
  if (ql.includes('prognos') || ql.includes('slutet') || ql.includes('sluta')) {
    const fDays = teamSmart.forecastSalesByDays;
    const fHours = teamSmart.forecastSalesByHours;
    const fPct = fDays != null && teamSmart.targetSales > 0 ? pct(fDays, teamSmart.targetSales) : null;

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline:
        fDays != null
          ? `Månadsprognosen pekar på ~${fmt(fDays)} avtal (${fPct}% av mål) och ~${fmtMoney(teamSmart.forecastTb || 0)} TB`
          : 'För få arbetsdagar gångna för månadsprognos',
      summary:
        fDays != null
          ? `Om teamet behåller nuvarande dagstakt (${f1(teamSmart.currentSalesPerDay || 0)} sälj/dag) över kvarvarande ${remainingDays} arbetsdagar slutar månaden på cirka ${fmt(fDays)} sälj${fHours != null ? ` (timkapacitetsprognos: ~${fmt(fHours)} sälj)` : ''}.`
          : 'Lägg in minst 1 arbetsdag i månaden så beräknar prognosmotorn månadsutfallet.',
      bullets: [
        `Bokfört hittills: ${fmt(teamSmart.currentSales)} av ${fmt(teamSmart.targetSales)} sälj (${teamSmart.salesPct}%).`,
        `Dagstaktprognos: ~${fDays != null ? fmt(fDays) : '—'} sälj · TB-prognos ~${teamSmart.forecastTb != null ? fmtMoney(teamSmart.forecastTb) : '—'}.`,
        fHours != null
          ? `Timkapacitetsprognos (utifrån ${f1(teamSmart.workedHours)}h / ${f1(teamSmart.plannedHours || 0)}h planerat): ~${fmt(fHours)} sälj.`
          : 'Timkapacitetsprognos aktiveras när arbetade och planerade timmar finns registrerade.',
        ...sellerSmarts.map(
          (x) =>
            `${x.seller.display_name}: prognos ~${x.smart.forecastSalesByDays != null ? fmt(x.smart.forecastSalesByDays) : '—'} sälj (mål ${fmt(x.smart.targetSales)}).`,
        ),
      ],
      period: periodText,
      coverageLabel,
      dataPoints: [
        { label: 'Dagsprognos slutresultat', value: fDays != null ? `~${fmt(fDays)} sälj` : '—', kind: 'PROGNOS' },
        { label: 'Timprognos slutresultat', value: fHours != null ? `~${fmt(fHours)} sälj` : 'Saknar timplan', kind: 'PROGNOS' },
        { label: 'TB-prognos', value: teamSmart.forecastTb != null ? `~${fmtMoney(teamSmart.forecastTb)}` : '—', kind: 'PROGNOS' },
      ],
      followUps: [
        'Hur många avtal behöver vi sälja idag?',
        'Vad är teamets största förbättringsmöjlighet?',
      ],
    };
  }

  // 6. "Vad är teamets största förbättringsmöjlighet?"
  if (ql.includes('förbättringsmöjlighet') || ql.includes('tappar') || ql.includes('botten') || ql.includes('svagast')) {
    const teamRadar = buildSalesRadarData({
      scope: 'team',
      username: 'team',
      displayName: 'Hela teamet',
      monthKey,
      allSellerEntries: allEntries,
      subjectEntries: allEntries,
      targetSales: resolved.team.sales_target,
      targetTb: resolved.team.tb_target,
      plannedHours: resolved.team.planned_hours,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
    const availableAxes = teamRadar.axes.filter((a) => a.available).sort((a, b) => a.score - b.score);
    const weakestAxis = availableAxes[0];
    const anomalies = detectSalesAnomalies({
      sellers,
      monthlyGoals: params.monthlyGoals,
      monthKey,
      heroBaseStatus: params.heroBaseStatus,
      today,
    });
    const issues = anomalies.filter((a) => a.classification === 'actual_issue');

    const headline = issues[0]
      ? `Prioriterat fokus: ${issues[0].title}`
      : weakestAxis
        ? `Största hävstången finns i "${weakestAxis.label}" (${weakestAxis.score}/100)`
        : 'Största möjligheten är att logga komplett tids- och samtalsdata';

    return {
      id: `ask-${Date.now()}`,
      question: q,
      headline,
      summary: issues[0]
        ? `${issues[0].whyDetected} ${issues[0].actionTip}`
        : weakestAxis
          ? `Av teamets mätbara radaraxlar har ${weakestAxis.label} lägst index (${weakestAxis.score}/100 · ${weakestAxis.rawDisplay}). Att lyfta just den delen ger snabbast effekt på slutresultatet.`
          : 'Kompletta arbetstimmar och samtalsdata låser upp djupare flaskhalsanalys.',
      bullets: [
        ...availableAxes.slice(0, 3).map((a) => `${a.label}: ${a.score}/100 (${a.rawDisplay}) — ${a.detailText}`),
        ...issues.slice(0, 2).map((i) => `Flagga (${i.classificationLabel}): ${i.title} — ${i.actionTip}`),
      ],
      period: periodText,
      coverageLabel,
      dataPoints: [
        { label: 'Svagaste radaraxel', value: weakestAxis ? `${weakestAxis.shortLabel} (${weakestAxis.score}/100)` : '—', kind: 'BERÄKNING' },
        { label: 'Aktiva varningsflaggor', value: `${issues.length} st`, kind: 'BERÄKNING' },
        { label: 'Datatäckning timmar', value: teamSmart.hoursLedger.sourceLabel, kind: 'DATATÄCKNING' },
      ],
      followUps: [
        'Hur ligger teamet till mot målet?',
        'Hur ser prognosen ut för månadens slut?',
      ],
    };
  }

  // 7. Default / "Hur ligger teamet till mot målet?"
  const paceDiff = teamSmart.salesPct - teamSmart.calendarExpectedPct;
  return {
    id: `ask-${Date.now()}`,
    question: q,
    headline:
      teamSmart.salesPct >= 100
        ? `Teammålet är nått: ${fmt(teamSmart.currentSales)}/${fmt(teamSmart.targetSales)} sälj (${teamSmart.salesPct}%)`
        : `Teamet ligger på ${teamSmart.salesPct}% av säljmålet (${paceDiff >= 0 ? `+${paceDiff}% före` : `${paceDiff}% mot`} kalendertakt)`,
    summary: `Teamet har bokfört ${fmt(teamSmart.currentSales)} sälj (mål ${fmt(teamSmart.targetSales)}) och ${fmtMoney(teamSmart.currentTb)} TB (mål ${fmtMoney(teamSmart.targetTb)}) i ${monthLabel(monthKey, 'short')}.`,
    bullets: [
      `Kalenderförlopp: ${teamSmart.calendarExpectedPct}% av månadens arbetsdagar passerade (${elapsed}/${totalWorkdays} dgr).`,
      `TB-uppfyllelse: ${teamSmart.tbPct}% (${fmtMoney(teamSmart.currentTb)} av ${fmtMoney(teamSmart.targetTb)}), snitt-TB ${teamSmart.avgTbPerSale != null ? fmtMoney(teamSmart.avgTbPerSale) : '—'}/avtal.`,
      `Behov för målgång: ${teamSmart.requiredSalesPerDay != null ? `${f1(teamSmart.requiredSalesPerDay)} sälj/dag` : `${fmt(teamSmart.remainingSales)} sälj kvar`} (${fmt(remainingDays)} dgr kvar).`,
      ...sellerSmarts.map(
        (x) =>
          `${x.seller.display_name}: ${fmt(x.smart.currentSales)}/${fmt(x.smart.targetSales)} sälj (${x.smart.salesPct}%) · ${fmtMoney(x.smart.currentTb)} TB · Status: ${x.smart.statusLabel}`,
      ),
    ],
    period: periodText,
    coverageLabel,
    dataPoints: [
      { label: 'Teamets avtal', value: `${fmt(teamSmart.currentSales)} / ${fmt(teamSmart.targetSales)} (${teamSmart.salesPct}%)`, kind: 'FAKTISK DATA' },
      { label: 'Teamets TB', value: `${fmtMoney(teamSmart.currentTb)} / ${fmtMoney(teamSmart.targetTb)} (${teamSmart.tbPct}%)`, kind: 'FAKTISK DATA' },
      { label: 'Arbetade timmar (källa)', value: `${f1(teamSmart.workedHours)}h (${teamSmart.hoursLedger.sourceLabel})`, kind: 'DATATÄCKNING' },
    ],
    followUps: [
      'Vem har förbättrat sig mest denna månad?',
      'Hur många avtal behöver vi sälja idag?',
      'Hur ser prognosen ut för månadens slut?',
    ],
  };
}
