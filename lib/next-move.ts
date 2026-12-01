/**
 * Next Best Move — intelligent rekommendationsyta för Dashboard.
 *
 * Ren, deterministisk regelmotor: varje råd bygger ENBART på verifierad data
 * (dagens siffror, kalenderstyrt dagsmål, planerade dialtimmar, veckomål).
 * Inga generiska AI-texter, inga påhittade siffror — saknas data säger rådet det.
 */

export type NextBestMove = {
  /** Ikonnyckel ur icons.tsx-paletten */
  icon: 'zap' | 'check' | 'clock' | 'target' | 'calendar' | 'team' | 'flame' | 'arrow-right';
  /** Kort handlingsrubrik, t.ex. "2 avtal kvar — håll tempot" */
  title: string;
  /** Datadriven detaljrad, t.ex. "Din takt 1,4/h räcker — målet nås ca 16:20." */
  detail: string;
  tone: 'mint' | 'aqua' | 'gold';
};

export type NextBestMoveInput = {
  isManager: boolean;
  todayIsWorkday: boolean;
  /** Dagens avtal (egen, eller teamets i chefsläge) */
  daySales: number;
  /** Dagens mål (kalenderstyrt för säljare, teamfördelat för chef) */
  daySalesTarget: number;
  /** Planerade dialtimmar idag (Julkalendern) — null om okänt */
  workHours: number | null;
  /** Stockholm-timme som decimaltal (t.ex. 13.5) */
  nowHour: number;
  /** Veckans försäljning (teamet) */
  weekSales: number;
  /** Veckans mål (teamet) */
  weekTarget: number;
  /** Nästa arbetsdag (yyyy-mm-dd) om idag är ledigt — null om okänt */
  nextWorkday: string | null;
  /** Etikett för nästa arbetsdag, t.ex. "måndag 2 dec" */
  nextWorkdayLabel?: string | null;
};

/** Avrundning till en decimal, svensk presentation sker i komponenten. */
function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function buildNextBestMove(input: NextBestMoveInput): NextBestMove {
  const {
    isManager,
    todayIsWorkday,
    daySales,
    daySalesTarget,
    workHours,
    nowHour,
    weekSales,
    weekTarget,
    nextWorkdayLabel,
  } = input;

  const subject = isManager ? 'Teamet' : 'Du';

  // 1. Ledig dag — ladda om, peka på nästa arbetsdag
  if (!todayIsWorkday) {
    return {
      icon: 'calendar',
      title: 'Ledig dag — ladda batterierna',
      detail: nextWorkdayLabel
        ? `Nästa arbetsdag är ${nextWorkdayLabel}. Luckan öppnas 10:00.`
        : 'Nästa arbetsdag väntar. Luckan öppnas 10:00.',
      tone: 'aqua',
    };
  }

  const remaining = Math.max(0, daySalesTarget - daySales);

  // 2. Dagsmålet nått
  if (daySalesTarget > 0 && remaining === 0) {
    const weekLeft = Math.max(0, weekTarget - weekSales);
    return {
      icon: 'check',
      title: `${isManager ? 'Teamets' : 'Dagens'} mål är nått`,
      detail:
        weekLeft > 0
          ? `Starkt. Veckomålet har ${weekLeft} avtal kvar — varje extra avtal i dag bygger marginal.`
          : 'Starkt — både dagens mål och veckomålet är säkrade.',
      tone: 'mint',
    };
  }

  // 3. Passet har inte börjat ännu (kalenderstyrda dialtimmar)
  const paceStart = workHours != null && workHours > 0 ? 17 - workHours : null;
  if (paceStart != null && nowHour < paceStart) {
    const perHour = workHours! > 0 ? r1(daySalesTarget / workHours!) : null;
    return {
      icon: 'clock',
      title: `Dagen startar ${String(paceStart).padStart(2, '0')}:00`,
      detail:
        perHour != null
          ? `Mål: ${daySalesTarget} avtal på ${r1(workHours!)} h — det betyder ${perHour} avtal/h.`
          : `Mål: ${daySalesTarget} avtal idag.`,
      tone: 'aqua',
    };
  }

  // 4. Under passet — konkret taktrekommendation
  if (paceStart != null) {
    const hoursLeft = Math.max(0, 17 - nowHour);
    const elapsed = Math.max(0, nowHour - paceStart);
    if (hoursLeft <= 0.25) {
      return {
        icon: 'flame',
        title: `${remaining} avtal kvar — sista minuterna`,
        detail: 'Lägg sista energin på varma återköp. Oavsett utfall: registrera dagen så låses morgondagens lucka upp 20:00.',
        tone: 'gold',
      };
    }
    const requiredPerHour = r1(remaining / hoursLeft);
    const currentPerHour = elapsed > 0.5 ? r1(daySales / elapsed) : null;

    if (currentPerHour == null) {
      return {
        icon: 'target',
        title: `${remaining} avtal kvar på ${r1(hoursLeft)} h`,
        detail: `Sikta på ${requiredPerHour} avtal/h. Första affären sätter tempot — börja med den varmaste listan.`,
        tone: 'aqua',
      };
    }
    if (currentPerHour >= requiredPerHour) {
      return {
        icon: 'zap',
        title: `${remaining} avtal kvar — tempot räcker`,
        detail: `${subject} ligger på ${currentPerHour}/h och behöver ${requiredPerHour}/h. Fortsätt exakt så här.`,
        tone: 'mint',
      };
    }
    if (requiredPerHour <= currentPerHour * 1.6) {
      return {
        icon: 'target',
        title: `${remaining} avtal kvar — höj tempot lite`,
        detail: `Nu ${currentPerHour}/h, behövs ${requiredPerHour}/h på ${r1(hoursLeft)} h. Ett kvalitativt möte till vänder dagen.`,
        tone: 'gold',
      };
    }
    return {
      icon: 'flame',
      title: `${remaining} avtal kvar på ${r1(hoursLeft)} h`,
      detail: `Det krävs ${requiredPerHour}/h mot nuvarande ${currentPerHour}/h. Prioritera varma återuppringningar — högst sannolikhet per minut.`,
      tone: 'gold',
    };
  }

  // 5. Arbetsdag utan kända dialtimmar — ärligt behovsbaserat råd
  if (remaining > 0) {
    return {
      icon: 'target',
      title: `${remaining} avtal kvar till dagens mål`,
      detail: 'Bryt ner det: fokusera på nästa enda avtal, inte hela målet. Varma kontakter först.',
      tone: 'aqua',
    };
  }

  return {
    icon: 'arrow-right',
    title: 'Registrera dagens första affär',
    detail: 'När första avtalet är inne visar pulsen din takt timme för timme.',
    tone: 'aqua',
  };
}

/** Veckotrend: denna vecka (mån–idag) mot förra veckans samma veckodagar. Null = för lite data. */
export function computeWeeklyTrend(
  entries: { entry_date: string; sales: number }[],
  today: string,
): { deltaPct: number | null; current: number; previous: number } {
  // Måndag denna vecka
  const d = new Date(today + 'T12:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // 0=mån
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - dow);
  const mondayISO = monday.toISOString().slice(0, 10);
  const prevMonday = new Date(monday);
  prevMonday.setUTCDate(monday.getUTCDate() - 7);
  const prevSunday = new Date(monday);
  prevSunday.setUTCDate(monday.getUTCDate() - 1);

  let current = 0;
  let previous = 0;
  for (const e of entries) {
    const day = e.entry_date;
    const s = Number(e.sales || 0);
    if (day >= mondayISO && day <= today) current += s;
    else if (day >= prevMonday.toISOString().slice(0, 10) && day <= prevSunday.toISOString().slice(0, 10)) previous += s;
  }
  if (previous <= 0) return { deltaPct: null, current, previous };
  return { deltaPct: Math.round(((current - previous) / previous) * 100), current, previous };
}
