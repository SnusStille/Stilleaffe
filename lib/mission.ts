import { addDays, isWorkday, monthOf, parseISO } from './calc';
import {
  computeMonthlyPaceAnalysis,
  isMondayToFriday,
  type MonthlyPaceAnalysis,
  type PaceStatus,
} from './mission-pace';
import { resolveMonthGoals } from './monthly-goals';
import { admin } from './secrets';
import type { Entry, MonthlyGoalRow, Role, SellerNextDoorState } from './types';

export const MISSION_TZ = 'Europe/Stockholm';
export const MISSION_REVEAL_HOUR = 10;
export const MISSION_END_HOUR = 17;
export const SELLER_NEXT_DOOR_UNLOCK_HOUR = 20;
export const MIN_MISSION_HOURS = 4;
export const MAX_MISSION_HOURS = 7;
export const MIN_MISSION_SALES = 2;
export const MAX_MISSION_SALES = 5;

export type FocusKey =
  | 'oppningen'
  | 'behovsanalys'
  | 'invandningshantering'
  | 'avslut'
  | 'tempo_aktivitet'
  | 'kvalitet_fore_stress'
  | 'sjalvfortroende'
  | 'aterhamtning_disciplin';

export type FocusBlueprint = {
  key: FocusKey;
  title: string;
  shortDescription: string;
  concreteAction: string;
  challengeText: string;
  motivationLine: string;
  goalExplanation: string;
  prepFocus: string;
  prepDifferent: string;
  prepBeforeStart: string;
};

export const MISSION_FOCUS_AREAS: readonly FocusBlueprint[] = [
  {
    key: 'oppningen',
    title: 'Öppningen',
    shortDescription: 'Fånga uppmärksamheten inom de första femton sekunderna med lugn röst och tydligt syfte.',
    concreteAction: 'Gå rakt på varför du ringer efter första hej och ställ en naturlig ingångsfråga som skapar nyfikenhet.',
    challengeText: 'Sätt de första 15 sekunderna i varje nytt samtal med leende röst, tydligt namn och direkt anledning.',
    motivationLine: 'En stark öppning köper dig rätten till hela samtalet — vinn starten så följer resten.',
    goalExplanation: 'Fler öppningar som leder till riktiga samtal ökar direkt antalet avslutsbara affärer utan att du behöver ringa mer i blindo.',
    prepFocus: 'Skapa intresse i samtalets första 15 sekunder utan stress eller ursäkter.',
    prepDifferent: 'Sänk tempot något på ditt första ord och pausa kort innan din första öppna fråga.',
    prepBeforeStart: 'Skriv ner 2 rena öppningsmeningar och läs dem högt två gånger innan första ringningen.',
  },
  {
    key: 'behovsanalys',
    title: 'Behovsanalys',
    shortDescription: 'Låt kunden sätta ord på sitt nuvarande läge innan du presenterar någon lösning.',
    concreteAction: 'Ställ minst två följdfrågor på kundens svar innan du går över till pris eller upplägg.',
    challengeText: 'Stanna kvar i kundens situation med två genuina följdfrågor i varje längre samtal.',
    motivationLine: 'När kunden hör sin egen utmaning tydligt blir ditt förslag det självklara nästa steget.',
    goalExplanation: 'Djupare behovsanalys minskar motstånd sent i samtalet och gör att affären sitter med hög kvalitet.',
    prepFocus: 'Ställ frågor som får kunden att tänka till, istället för att själv prata för tidigt.',
    prepDifferent: 'Byt ut din snabbaste pitch-reflex mot ett enkelt: "Hur fungerar det för er i dag?"',
    prepBeforeStart: 'Välj tre följdfrågor som gräver ett steg djupare än bara ja/nej.',
  },
  {
    key: 'invandningshantering',
    title: 'Invändningshantering',
    shortDescription: 'Möt tvekan med nyfikenhet istället för försvar — bekräfta, utforska och styr lugnt vidare.',
    concreteAction: 'När första invändningen kommer: bekräfta kort, ställ en motfråga och håll linjen lugn.',
    challengeText: 'Vänd minst tre "ska fundera"-invändningar genom att bekräfta lugnt och fråga vad som konkret avgör.',
    motivationLine: 'En invändning betyder inte nej — det betyder att kunden fortfarande lyssnar och testar din trygghet.',
    goalExplanation: 'Att rädda bara ett eller två samtal per pass från tidiga nej lyfter dagskvoten direkt.',
    prepFocus: 'Stå kvar i första motståndet utan att tappa energi eller forcera ett svar.',
    prepDifferent: 'Ta två sekunder efter ett "nej/dyrt/har inte tid" innan du svarar, och ställ en lugn fråga tillbaka.',
    prepBeforeStart: 'Repetera ditt bästa lugna svar på "skicka mejl" och "det passar inte nu".',
  },
  {
    key: 'avslut',
    title: 'Avslut',
    shortDescription: 'Våga be om affären tydligt och naturligt när behovet är bekräftat — utan att babbla vidare.',
    concreteAction: 'Summera värdet i två meningar och ställ en rak avslutsfråga med direkt tystnad efteråt.',
    challengeText: 'Ställ en konkret och rak avslutsfråga i minst fem samtal där behovet finns på bordet.',
    motivationLine: 'Professionella säljare låter kunden slippa gissa nästa steg — led affären hela vägen över linjen.',
    goalExplanation: 'Tydligare avslut omvandlar samtal som annars rinner ut i sanden till registrerade avtal.',
    prepFocus: 'Tydligt, varmt och rakt avslut så fort kunden visat intresse.',
    prepDifferent: 'Sluta prata direkt efter din avslutsfråga och låt kunden svara först.',
    prepBeforeStart: 'Bestäm exakt vilken mening du använder när det är dags att binda ihop affären.',
  },
  {
    key: 'tempo_aktivitet',
    title: 'Tempo och aktivitet',
    shortDescription: 'Håll jämn samtalsrytm mellan klockslagen utan dödtid eller onödiga pauser mellan ringningar.',
    concreteAction: 'Kör fokuserade 45-minutersblock med direkt nästa samtal inom 20 sekunder efter varje avslutad anteckning.',
    challengeText: 'Eliminera dödtiden mellan samtal: påbörja nästa samtal inom 20 sekunder i dina första två ringblock.',
    motivationLine: 'Momentum skapar självförtroende — ju jämnare rytm du håller, desto lättare känns varje nästa samtal.',
    goalExplanation: 'Stabil volym i rätt block ger statistiskt sett fler träffar och gör dagsmålet naturligt nåbart.',
    prepFocus: 'Hög och jämn aktivitet från första minuten till sista blocket.',
    prepDifferent: 'Låt bli mobilen och sidospår helt under aktiva 45-minutersblock — mikro-pausa bara mellan blocken.',
    prepBeforeStart: 'Ställ in tre fasta ringblock fram till 17:00 innan du lyfter luren första gången.',
  },
  {
    key: 'kvalitet_fore_stress',
    title: 'Kvalitet framför stress',
    shortDescription: 'Andas mellan samtalen, sänk axlarna och bygg rena avtal som kunden känner sig stolt över.',
    concreteAction: 'Avsluta varje affär med en kristallklar sammanfattning av villkor, pris och nästa steg utan brådska.',
    challengeText: 'Leverera en lugn, tydlig bekräftelse i varje samtal så noll frågetecken kvarstår efter påläggning.',
    motivationLine: 'Lugn skapar auktoritet — kunden köper tryggheten i din röst långt före detaljerna.',
    goalExplanation: 'Hög kvalitet per affär stärker både snitt-TB och hållbarheten i dina resultat hela månaden.',
    prepFocus: 'Skärpa, lugn ton och hållbara avtal framför hastverk.',
    prepDifferent: 'Skriv en snabb enradig minnesnotis efter varje bra samtal istället för att rusa vidare i panik.',
    prepBeforeStart: 'Ta tre djupa andetag, räta upp hållningen och sätt en ren arbetsyta innan passet startar.',
  },
  {
    key: 'sjalvfortroende',
    title: 'Självförtroende',
    shortDescription: 'Tala som en självklar rådgivare — ditt erbjudande löser ett riktigt problem när det presenteras med ryggrad.',
    concreteAction: 'Bort med ursäktande fraser som "stör jag" eller "bara en snabb fråga" — äg varje samtal från start.',
    challengeText: 'Kör hela dagens pass helt utan förminskande ord — tala med stadig röst och tydligt värde.',
    motivationLine: 'Din övertygelse smittar snabbare än några argument — när du litar på värdet gör kunden det också.',
    goalExplanation: 'Ett tryggt tonfall lyfter svarsfrekvensen hos tveksamma kunder och stänger marginalaffärer.',
    prepFocus: 'Rak hållning, stadig röst och noll ursäktande språk.',
    prepDifferent: 'Byt "ursäkta att jag stör" mot "Hej, det här är Stille på Label Lab — anledningen till att jag ringer är..."',
    prepBeforeStart: 'Påminn dig själv om ditt starkaste kundsamtal från senaste månaden innan du startar.',
  },
  {
    key: 'aterhamtning_disciplin',
    title: 'Återhämtning och disciplin',
    shortDescription: 'Skydda energin smart: skarpa arbetspass kräver rena avbrott för vatten, rörelse och fokusomstart.',
    concreteAction: 'Res dig från stolen 3 minuter efter varje avslutat ringblock — noll telefonscroll på pausen.',
    challengeText: 'Håll full disciplin på dina planerade block och använd varje paus till riktig energiåterhämtning.',
    motivationLine: 'Toppresultat i slutet av passet avgörs av hur smart du vårdar fokus mellan blocken.',
    goalExplanation: 'Jämn energi fram till 17:00 gör att sena eftermiddagssamtal stänger lika starkt som de första.',
    prepFocus: 'Disciplin i blocken och riktig återhämtning mellan dem.',
    prepDifferent: 'Avsluta varje pass med en ärlig 2-minutersutvärdering av dagens bästa samtal.',
    prepBeforeStart: 'Ställ fram vattenflaskan och bestäm exakta tider för dina två korta pauser.',
  },
];

export type StoredMissionRow = {
  id?: number;
  mission_date: string;
  seller_username: string;
  start_hour: number;
  end_hour: number;
  work_hours: number;
  sales_target: number;
  focus_key: string;
  focus_title: string;
  focus_description: string;
  concrete_action: string;
  challenge_text: string;
  motivation_line: string;
  goal_explanation: string;
  pace_status: PaceStatus;
  pace_reason: string;
  pace_snapshot: Record<string, unknown>;
  revealed_to_managers_at: string | null;
  locked_at: string | null;
  opened_by_seller_at?: string | null;
  created_by: string;
  updated_by: string | null;
  created_at?: string;
  updated_at?: string;
};

export type PublicMissionView = {
  missionDate: string;
  sellerUsername: string;
  revealed: boolean;
  locked: boolean;
  openedBySellerAt: string | null;
  startHour: number | null;
  endHour: number | null;
  workHours: number | null;
  shiftLabel: string | null;
  salesTarget: number | null;
  focusKey: FocusKey | null;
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

export type StockholmTimeParts = {
  isoDate: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekdayIso: number; // 1 = måndag ... 7 = söndag
  timeLabel: string;
  isWorkday: boolean;
  isAfterRevealCutoff: boolean;
};

/**
 * Exakt lokal tid i Europe/Stockholm (hanterar sommartid CEST och vintertid CET automatiskt).
 */
export function stockholmNowParts(now: Date = new Date()): StockholmTimeParts {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: MISSION_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  let hour = Number(get('hour'));
  if (hour === 24) hour = 0;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const isoDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dow = parseISO(isoDate).getUTCDay();
  const weekdayIso = dow === 0 ? 7 : dow;
  return {
    isoDate,
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekdayIso,
    timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    isWorkday: weekdayIso >= 1 && weekdayIso <= 5,
    isAfterRevealCutoff: hour >= MISSION_REVEAL_HOUR,
  };
}

/**
 * Konverterar ett specifikt lokalt datum + klockslag i Europe/Stockholm till exakt UTC epoch-ms,
 * oberoende av sommar- eller vintertid (CET +01:00 vs CEST +02:00).
 */
export function stockholmLocalToEpochMs(isoDate: string, hour: number, minute = 0, second = 0): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  // Startgissning i UTC
  const guess = Date.UTC(y, m - 1, d, hour, minute, second);
  // Två iterationer garanterar exakt träff även kring sommartidsomställningen
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = stockholmNowParts(new Date(ts));
    const gotUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const wantUtc = Date.UTC(y, m - 1, d, hour, minute, second);
    ts += wantUtc - gotUtc;
  }
  return ts;
}

export function nextMondayToFriday(iso: string): string {
  let d = addDays(iso, 1);
  while (!isMondayToFriday(d)) d = addDays(d, 1);
  return d;
}

export function previousMondayToFriday(iso: string): string {
  let d = iso;
  if (isMondayToFriday(d)) return d;
  while (!isMondayToFriday(d)) d = addDays(d, -1);
  return d;
}

export function listUpcomingWorkdays(fromIso: string, count: number): string[] {
  const out: string[] = [];
  let cur = fromIso;
  while (out.length < count) {
    if (isMondayToFriday(cur)) out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function nextManagerUnlockInfo(now: Date = new Date()): {
  unlockDate: string;
  unlockIsoUtc: string;
  isTodayWorkday: boolean;
  isTodayUnlocked: boolean;
  remainingSeconds: number;
} {
  const p = stockholmNowParts(now);
  const isTodayWorkday = p.isWorkday;
  const isTodayUnlocked = isTodayWorkday && p.isAfterRevealCutoff;

  let unlockDate: string;
  if (isTodayWorkday && !p.isAfterRevealCutoff) {
    unlockDate = p.isoDate;
  } else {
    unlockDate = nextMondayToFriday(p.isoDate);
  }
  const unlockMs = stockholmLocalToEpochMs(unlockDate, MISSION_REVEAL_HOUR, 0, 0);
  const remainingSeconds = Math.max(0, Math.ceil((unlockMs - now.getTime()) / 1000));
  return {
    unlockDate,
    unlockIsoUtc: new Date(unlockMs).toISOString(),
    isTodayWorkday,
    isTodayUnlocked,
    remainingSeconds,
  };
}

/** Testklocka för lokal utveckling & E2E. Aktiveras ENBART när miljövariabeln
 *  LL_TEST_CLOCK === '1' (aldrig i produktion) — annars ignoreras headern helt
 *  och serverns riktiga klocka används. Gör det omöjligt att kringgå
 *  tidsgating genom att manipulera klientens klocka. */
export function resolveServerNow(req?: Request | null): Date {
  if (process.env.LL_TEST_CLOCK === '1' && req) {
    const raw = req.headers.get('x-ll-test-now');
    if (raw) {
      const t = new Date(raw);
      if (!Number.isNaN(t.getTime())) return t;
    }
  }
  return new Date();
}

/**
 * Säljarens kvällsgate för NÄSTA arbetsdags lucka. Båda villkor måste vara
 * uppfyllda (serververifierat):
 *   1. Referensdagens siffror är registrerade & sparade (sales_entries-rad).
 *   2. Klockan är minst 20:00 Europe/Stockholm.
 * Referensdagen är dagens datum om det är en arbetsdag, annars senast
 * passerade arbetsdag (t.ex. fredag under helgen). Framtida luckor bortom
 * nästa arbetsdag förblir alltid låsta — man kan aldrig hoppa över luckor.
 */
export function sellerNextDoorGate(params: {
  now?: Date;
  entryRegistered: boolean;
}): SellerNextDoorState {
  const now = params.now || new Date();
  const parts = stockholmNowParts(now);
  const referenceDate = isWorkday(parts.isoDate)
    ? parts.isoDate
    : previousMondayToFriday(parts.isoDate);
  const nextMissionDate = nextMondayToFriday(referenceDate);
  const unlockMs = stockholmLocalToEpochMs(referenceDate, SELLER_NEXT_DOOR_UNLOCK_HOUR, 0, 0);
  const timeReached = now.getTime() >= unlockMs;
  return {
    missionDate: nextMissionDate,
    referenceDate,
    unlocked: params.entryRegistered && timeReached,
    entryRegistered: params.entryRegistered,
    timeReached,
    unlockAtIsoUtc: new Date(unlockMs).toISOString(),
  };
}

export function formatShiftWindow(startHour: number, endHour: number): string {
  return `${String(startHour).padStart(2, '0')}:00–${String(endHour).padStart(2, '0')}:00`;
}

export function getFocusBlueprint(key: string): FocusBlueprint {
  return (
    MISSION_FOCUS_AREAS.find((f) => f.key === key) ||
    MISSION_FOCUS_AREAS[0]
  );
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function clampMissionHours(hours: number): number {
  return Math.min(MAX_MISSION_HOURS, Math.max(MIN_MISSION_HOURS, Math.round(hours)));
}

export function clampMissionSales(sales: number): number {
  return Math.min(MAX_MISSION_SALES, Math.max(MIN_MISSION_SALES, Math.round(sales)));
}

/**
 * Bygger ett smart, balanserat och varierat dagligt uppdrag (mån–fre, 4–7 h, 2–5 avtal)
 * direkt styrt av säljarens verkliga månadstakt (5B).
 */
export function buildRecommendedMission(params: {
  missionDate: string;
  sellerUsername?: string;
  pace: MonthlyPaceAnalysis;
  recentMissions?: Pick<StoredMissionRow, 'mission_date' | 'focus_key' | 'work_hours' | 'sales_target'>[];
  createdBy?: string;
}): StoredMissionRow {
  if (!isMondayToFriday(params.missionDate)) {
    throw new Error(`Daily Mission kan bara skapas för vardagar måndag–fredag (fick ${params.missionDate}).`);
  }

  const sellerUsername = params.sellerUsername || 'stille';
  const h = deterministicHash(`${params.missionDate}:${sellerUsername}`);
  const recent = (params.recentMissions || [])
    .filter((m) => m.mission_date < params.missionDate)
    .sort((a, b) => b.mission_date.localeCompare(a.mission_date));
  const lastFocus = recent[0]?.focus_key;
  const lastTwoFocuses = new Set(recent.slice(0, 2).map((m) => m.focus_key));
  const lastWorkHours = recent[0]?.work_hours;
  const pace = params.pace;

  // 1. Välj arbetstid (4–7 h, sluttid alltid 17:00) kopplat till månadstakt & historik
  let baseHours = 5;
  let baseSales = 3;

  switch (pace.paceStatus) {
    case 'AHEAD_OF_TARGET': {
      const hourPool = [4, 5, 4, 5];
      const targetPool = [2, 3, 3, 2];
      const idx = h % hourPool.length;
      baseHours = hourPool[idx];
      baseSales = targetPool[idx];
      break;
    }
    case 'ON_TRACK': {
      const hourPool = [4, 5, 6, 5];
      const targetPool = [3, 3, 4, 3];
      const idx = h % hourPool.length;
      baseHours = hourPool[idx];
      baseSales = targetPool[idx];
      break;
    }
    case 'NEEDS_MORE_PACE': {
      const hourPool = [5, 6, 6, 7];
      const targetPool = [3, 4, 4, 4];
      const idx = h % hourPool.length;
      baseHours = hourPool[idx];
      baseSales = targetPool[idx];
      if (pace.requiredSalesPerRemainingDay >= 4.2) {
        baseSales = 4;
        baseHours = Math.max(baseHours, 6);
      }
      break;
    }
    case 'BEHIND_TARGET': {
      const hourPool = [6, 7, 6, 7];
      const targetPool = [4, 5, 4, 5];
      const idx = h % hourPool.length;
      baseHours = hourPool[idx];
      baseSales = targetPool[idx];
      if (pace.requiredSalesPerRemainingDay >= 4.5) {
        baseSales = 5;
        baseHours = 7;
      }
      break;
    }
  }

  // Om historiskt snitt/timme är känt och realistiskt, justera passlängd varsamt så att tid och avtalsmål hänger ihop
  if (pace.actualSalesPerHour != null && pace.actualSalesPerHour > 0.25 && pace.loggedDaysCount >= 2) {
    const neededHoursAtCurrentRate = Math.ceil(baseSales / pace.actualSalesPerHour);
    if (pace.paceStatus === 'NEEDS_MORE_PACE' || pace.paceStatus === 'BEHIND_TARGET') {
      baseHours = clampMissionHours(Math.max(baseHours, Math.min(7, neededHoursAtCurrentRate)));
    }
  }

  // Variera från gårdagens längd om möjligt
  if (lastWorkHours === baseHours && pace.paceStatus === 'ON_TRACK') {
    baseHours = baseHours >= 6 ? 5 : baseHours + 1;
  }

  const workHours = clampMissionHours(baseHours);
  const endHour = MISSION_END_HOUR;
  const startHour = endHour - workHours;
  const salesTarget = clampMissionSales(baseSales);

  // 2. Välj lämpligt fokusområde utifrån paceStatus utan att upprepa senaste 2 dagarna
  const priorityByPace: Record<PaceStatus, FocusKey[]> = {
    AHEAD_OF_TARGET: ['kvalitet_fore_stress', 'behovsanalys', 'aterhamtning_disciplin', 'sjalvfortroende'],
    ON_TRACK: ['behovsanalys', 'oppningen', 'avslut', 'tempo_aktivitet', 'kvalitet_fore_stress', 'sjalvfortroende'],
    NEEDS_MORE_PACE: ['avslut', 'invandningshantering', 'oppningen', 'tempo_aktivitet'],
    BEHIND_TARGET: ['avslut', 'tempo_aktivitet', 'invandningshantering', 'sjalvfortroende'],
  };
  const candidates = priorityByPace[pace.paceStatus].filter((k) => !lastTwoFocuses.has(k));
  const fallbackCandidates = MISSION_FOCUS_AREAS.map((f) => f.key).filter((k) => k !== lastFocus);
  const pool = candidates.length > 0 ? candidates : fallbackCandidates;
  const focusKey = pool[h % pool.length];
  const focus = getFocusBlueprint(focusKey);

  // 3. Datadriven, ärlig och skarp förklaring ("Därför har du fått dagens uppdrag")
  const shiftStr = formatShiftWindow(startHour, endHour);
  let paceReason = '';
  if (pace.actualSales >= pace.targetSales && pace.targetSales > 0) {
    paceReason = `Du har redan klarat månadsmålet (${pace.actualSales}/${pace.targetSales} avtal). Dagens ${workHours}h-pass (${shiftStr}) har därför ett fokuserat mål på ${salesTarget} avtal med tonvikt på ${focus.title} för starkt avslut och hög kvalitet.`;
  } else if (!pace.isReliableForecast) {
    paceReason = `Eftersom färre än 2 arbetsdagar har registrerats i månaden bygger dagens plan (${workHours}h, ${shiftStr}, mål ${salesTarget} avtal) på jämn grundtakt och tydligt fokus på ${focus.title}.`;
  } else {
    const deltaRounded = Math.abs(Math.round(pace.paceDeltaSales));
    const sphText =
      pace.actualSalesPerHour != null
        ? ` Med ett uppmätt snitt på ${pace.actualSalesPerHour} avtal/h ger ${workHours}h ett realistiskt spelrum.`
        : '';
    if (pace.paceStatus === 'AHEAD_OF_TARGET') {
      paceReason = `Du ligger ${deltaRounded} avtal före din planerade månadstakt (${pace.actualSales}/${pace.targetSales} avtal). Därför räcker ett skärpt ${workHours}h-pass (${shiftStr}) med mål på ${salesTarget} avtal och fokus på ${focus.title}.${sphText}`;
    } else if (pace.paceStatus === 'ON_TRACK') {
      paceReason = `Du ligger i fas med månadsmålet (${pace.actualSales}/${pace.targetSales} avtal, ${pace.requiredSalesPerRemainingDay} avtal/arbetsdag krävs). Dagens ${workHours}h-pass (${shiftStr}) siktar på ${salesTarget} avtal genom ${focus.title}.${sphText}`;
    } else {
      const unrealisticAdd = pace.unrealisticNote ? ` ${pace.unrealisticNote}` : '';
      paceReason = `Du ligger för närvarande ${deltaRounded} avtal efter planerad månadstakt (${pace.actualSales}/${pace.targetSales} avtal, ${pace.requiredSalesPerRemainingDay}/dag krävs). Dagens pass utökas till ${workHours}h (${shiftStr}) med ett tydligt mål på ${salesTarget} avtal och fokus på ${focus.title}.${sphText}${unrealisticAdd}`;
    }
  }

  return {
    mission_date: params.missionDate,
    seller_username: sellerUsername,
    start_hour: startHour,
    end_hour: endHour,
    work_hours: workHours,
    sales_target: salesTarget,
    focus_key: focus.key,
    focus_title: focus.title,
    focus_description: focus.shortDescription,
    concrete_action: focus.concreteAction,
    challenge_text: focus.challengeText,
    motivation_line: focus.motivationLine,
    goal_explanation: focus.goalExplanation,
    pace_status: pace.paceStatus,
    pace_reason: paceReason,
    pace_snapshot: {
      actualSales: pace.actualSales,
      targetSales: pace.targetSales,
      remainingWorkdays: pace.remainingWorkdays,
      requiredSalesPerRemainingDay: pace.requiredSalesPerRemainingDay,
      actualSalesPerHour: pace.actualSalesPerHour,
      loggedDaysCount: pace.loggedDaysCount,
    },
    revealed_to_managers_at: null,
    locked_at: null,
    opened_by_seller_at: null,
    created_by: params.createdBy || 'system',
    updated_by: null,
  };
}

/**
 * Avgör på serversidan om betraktaren överhuvudtaget får läsa missionens innehåll.
 * Ingen chef (varken Fredland eller Andreen) kan se före 10:00 svensk tid eller framtida dagar.
 * Säljaren (stille) ser högst fram till och med nästa arbetsdag (mån–fre).
 */
export function evaluateMissionAccess(params: {
  missionDate: string;
  role: Role;
  now?: Date;
}): { visibleInCalendar: boolean; revealed: boolean } {
  const parts = stockholmNowParts(params.now || new Date());
  const todayIso = parts.isoDate;

  if (params.role === 'seller') {
    const sellerHorizon = nextMondayToFriday(todayIso);
    if (params.missionDate > sellerHorizon) {
      return { visibleInCalendar: false, revealed: false };
    }
    return { visibleInCalendar: true, revealed: true };
  }

  // Managers (affe/Andreen & fredland): strikt 10:00 Europe/Stockholm-spärr
  if (params.missionDate > todayIso) {
    return { visibleInCalendar: false, revealed: false };
  }
  if (params.missionDate === todayIso && !parts.isAfterRevealCutoff) {
    return { visibleInCalendar: true, revealed: false };
  }
  return { visibleInCalendar: true, revealed: true };
}

export function sanitizeMissionForViewer(
  row: StoredMissionRow,
  role: Role,
  now: Date = new Date(),
  opts?: { sellerNextDoorLocked?: boolean },
): PublicMissionView | null {
  const access = evaluateMissionAccess({
    missionDate: row.mission_date,
    role,
    now,
  });

  if (!access.visibleInCalendar) return null;

  // Säljarens kvällsgate: morgondagens (framtida) lucka förblir maskerad tills
  // dagens siffror är sparade OCH klockan passerat 20:00 svensk tid.
  const sellerFutureLocked =
    role === 'seller' &&
    Boolean(opts?.sellerNextDoorLocked) &&
    row.mission_date > stockholmNowParts(now).isoDate;

  if (!access.revealed || sellerFutureLocked) {
    // Strikt server-side maskering före 10:00: läck aldrig mål, timmar eller fokus
    return {
      missionDate: row.mission_date,
      sellerUsername: row.seller_username,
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
    };
  }

  const focus = getFocusBlueprint(row.focus_key);
  return {
    missionDate: row.mission_date,
    sellerUsername: row.seller_username,
    revealed: true,
    locked: Boolean(row.locked_at || row.revealed_to_managers_at),
    openedBySellerAt: role === 'seller' ? (row.opened_by_seller_at ?? null) : null,
    startHour: row.start_hour,
    endHour: row.end_hour,
    workHours: row.work_hours,
    shiftLabel: formatShiftWindow(row.start_hour, row.end_hour),
    salesTarget: row.sales_target,
    focusKey: focus.key,
    focusTitle: row.focus_title,
    focusDescription: row.focus_description,
    concreteAction: row.concrete_action,
    challengeText: row.challenge_text,
    motivationLine: row.motivation_line,
    goalExplanation: row.goal_explanation,
    paceStatus: row.pace_status,
    paceReason: row.pace_reason,
    prepFocus: focus.prepFocus,
    prepDifferent: focus.prepDifferent,
    prepBeforeStart: focus.prepBeforeStart,
    revealedToManagersAt: row.revealed_to_managers_at,
    lockedAt: row.locked_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    hasCustomOverride: row.created_by !== 'system' || Boolean(row.updated_by),
  };
}

export async function loadPaceInputsForSeller(
  sellerUsername = 'stille',
  referenceDate?: string,
): Promise<{
  entries: Entry[];
  monthlyGoal: { salesTarget: number; tbTarget: number; source: string };
  pace: MonthlyPaceAnalysis;
}> {
  const db = admin();
  const refDate = referenceDate || stockholmNowParts().isoDate;
  const monthKey = monthOf(refDate);

  const [entriesRes, monthlyRes, goalsRes, userGoalsRes, missionsRes] = await Promise.all([
    db.from('sales_entries').select('*').eq('seller_username', sellerUsername).order('entry_date', { ascending: true }),
    db.from('monthly_goals').select('*').eq('month_key', monthKey),
    db.from('goals').select('*').limit(1),
    db.from('user_goals').select('*').eq('username', sellerUsername),
    db
      .from('daily_missions')
      .select('mission_date,work_hours')
      .eq('seller_username', sellerUsername)
      .gte('mission_date', `${monthKey}-01`)
      .order('mission_date', { ascending: true }),
  ]);

  const entries = (entriesRes.data || []) as Entry[];
  const mgRows = (monthlyRes.data || []) as MonthlyGoalRow[];
  const legacyGoal = (goalsRes.data || [])[0] as { monthly_sales?: number; monthly_tb?: number } | undefined;
  const uGoal = (userGoalsRes.data || [])[0] as { monthly_sales?: number; monthly_tb?: number } | undefined;
  const baseline = {
    daily_sales: 0,
    daily_tb: 0,
    weekly_sales: 0,
    weekly_tb: 0,
    monthly_sales: uGoal?.monthly_sales ?? legacyGoal?.monthly_sales ?? 140,
    monthly_tb: uGoal?.monthly_tb ?? legacyGoal?.monthly_tb ?? 60000,
  };
  const resolved = resolveMonthGoals(
    mgRows,
    monthKey,
    [{ username: sellerUsername, role: 'seller' }],
    { [sellerUsername]: baseline },
  );
  const personalTarget = resolved.personal[sellerUsername] || {
    sales_target: baseline.monthly_sales,
    tb_target: baseline.monthly_tb,
    isExplicit: false,
  };

  const plannedMissions = (missionsRes.data || []) as { mission_date: string; work_hours: number }[];
  const pace = computeMonthlyPaceAnalysis({
    monthKey,
    referenceDate: refDate,
    entries,
    targetSales: personalTarget.sales_target,
    targetTb: personalTarget.tb_target,
    plannedMissions,
  });

  return {
    entries,
    monthlyGoal: {
      salesTarget: personalTarget.sales_target,
      tbTarget: personalTarget.tb_target,
      source: personalTarget.isExplicit ? 'monthly_goals' : 'baseline',
    },
    pace,
  };
}

/**
 * Hämtar ett bestämt uppdrag för `missionDate` från databasen eller skapar det deterministiskt
 * och låser det permanent så att det aldrig ändras vid omladdning.
 */
export async function ensureMissionForDate(params: {
  missionDate: string;
  sellerUsername?: string;
  actorUsername?: string;
  now?: Date;
}): Promise<{ row: StoredMissionRow; pace: MonthlyPaceAnalysis }> {
  const sellerUsername = params.sellerUsername || 'stille';
  if (!isMondayToFriday(params.missionDate)) {
    throw new Error(`Helgdag har ingen lucka i Julkalendern (${params.missionDate}).`);
  }

  const db = admin();
  const now = params.now || new Date();
  const parts = stockholmNowParts(now);

  const [{ data: existing }, { data: recentRows }, paceBundle] = await Promise.all([
    db
      .from('daily_missions')
      .select('*')
      .eq('mission_date', params.missionDate)
      .eq('seller_username', sellerUsername)
      .limit(1),
    db
      .from('daily_missions')
      .select('mission_date,focus_key,work_hours,sales_target')
      .eq('seller_username', sellerUsername)
      .lt('mission_date', params.missionDate)
      .order('mission_date', { ascending: false })
      .limit(5),
    loadPaceInputsForSeller(sellerUsername, parts.isoDate),
  ]);

  const found = (existing || [])[0] as StoredMissionRow | undefined;
  if (found) {
    // Markera officiellt avslöjande för chefer när klockan passerat 10:00 på uppdragsdagen (eller tidigare dagar)
    const shouldStampReveal =
      !found.revealed_to_managers_at &&
      (found.mission_date < parts.isoDate ||
        (found.mission_date === parts.isoDate && parts.isAfterRevealCutoff));

    if (shouldStampReveal) {
      const revealIso = new Date(
        Math.min(
          now.getTime(),
          stockholmLocalToEpochMs(found.mission_date, MISSION_REVEAL_HOUR, 0, 0),
        ),
      ).toISOString();
      const lockedIso = found.locked_at || revealIso;
      const { data: updated } = await db
        .from('daily_missions')
        .update({
          revealed_to_managers_at: revealIso,
          locked_at: lockedIso,
        })
        .eq('mission_date', found.mission_date)
        .eq('seller_username', sellerUsername)
        .select('*');
      const finalRow = ((updated || [])[0] as StoredMissionRow | undefined) || {
        ...found,
        revealed_to_managers_at: revealIso,
        locked_at: lockedIso,
      };
      return { row: finalRow, pace: paceBundle.pace };
    }
    return { row: found, pace: paceBundle.pace };
  }

  // Skapa nytt uppdrag och spara det permanent i databasen
  const built = buildRecommendedMission({
    missionDate: params.missionDate,
    sellerUsername,
    pace: paceBundle.pace,
    recentMissions: (recentRows || []) as Pick<StoredMissionRow, 'mission_date' | 'focus_key' | 'work_hours' | 'sales_target'>[],
    createdBy: params.actorUsername || 'system',
  });

  const shouldStampRevealOnCreate =
    built.mission_date < parts.isoDate ||
    (built.mission_date === parts.isoDate && parts.isAfterRevealCutoff);
  if (shouldStampRevealOnCreate) {
    const revealIso = new Date(
      Math.min(
        now.getTime(),
        stockholmLocalToEpochMs(built.mission_date, MISSION_REVEAL_HOUR, 0, 0),
      ),
    ).toISOString();
    built.revealed_to_managers_at = revealIso;
    built.locked_at = revealIso;
  }

  // Strippad till grundkolumner före upsert så äldre databaser utan opened_by_seller_at inte kraschar
  const { opened_by_seller_at: _omitOpened, ...builtRow } = built;

  const { data: inserted, error } = await db
    .from('daily_missions')
    .upsert(builtRow, { onConflict: 'mission_date,seller_username', ignoreDuplicates: true })
    .select('*');

  if (error) {
    throw new Error(`Kunde inte spara luckan för ${params.missionDate}: ${error.message}`);
  }

  let savedRow = (inserted || [])[0] as StoredMissionRow | undefined;
  if (!savedRow) {
    const { data: reread } = await db
      .from('daily_missions')
      .select('*')
      .eq('mission_date', params.missionDate)
      .eq('seller_username', sellerUsername)
      .limit(1);
    savedRow = (reread || [])[0] as StoredMissionRow | undefined;
  }

  if (savedRow) {
    await db.from('mission_audit_log').insert({
      mission_date: savedRow.mission_date,
      seller_username: savedRow.seller_username,
      action: 'create',
      actor_username: params.actorUsername || 'system',
      was_revealed: Boolean(savedRow.revealed_to_managers_at),
      reason: 'Automatiskt skapad lucka i Julkalendern baserat på aktuell månadstakt.',
      before_data: null,
      after_data: {
        work_hours: savedRow.work_hours,
        sales_target: savedRow.sales_target,
        focus_key: savedRow.focus_key,
      },
    });
  }

  return { row: savedRow || built, pace: paceBundle.pace };
}

/**
 * Markerar att säljaren har öppnat en tillgänglig lucka (enbart tidsstämpel; ändrar aldrig mål/tider).
 */
export async function markMissionOpenedBySeller(params: {
  missionDate: string;
  sellerUsername: string;
  now?: Date;
}): Promise<{ openedAt: string }> {
  const now = params.now || new Date();
  if (!isMondayToFriday(params.missionDate)) {
    throw new Error('Julkalendern gäller enbart vardagar måndag–fredag.');
  }
  const access = evaluateMissionAccess({
    missionDate: params.missionDate,
    role: 'seller',
    now,
  });
  if (!access.visibleInCalendar || !access.revealed) {
    throw new Error('Den här luckan är ännu inte öppen för dig.');
  }

  // Kvällsgate för framtida lucka: dagens siffror måste vara sparade OCH
  // klockan måste ha passerat 20:00 svensk tid. Verifieras alltid mot
  // serverns klocka och databasen — aldrig mot klientens.
  const todayIso = stockholmNowParts(now).isoDate;
  if (params.missionDate > todayIso) {
    const refDate = isWorkday(todayIso) ? todayIso : previousMondayToFriday(todayIso);
    const dbGate = admin();
    const { data: entryRows } = await dbGate
      .from('sales_entries')
      .select('id')
      .eq('seller_username', params.sellerUsername)
      .eq('entry_date', refDate)
      .limit(1);
    const gate = sellerNextDoorGate({ now, entryRegistered: (entryRows || []).length > 0 });
    if (params.missionDate !== gate.missionDate) {
      throw new Error('Du kan bara öppna nästa arbetsdags lucka — framtida luckor låses upp en i taget.');
    }
    if (!gate.entryRegistered) {
      throw new Error(`Registrera och spara dagens siffror (${refDate}) först — nästa lucka låses upp efter det, tidigast kl 20:00.`);
    }
    if (!gate.timeReached) {
      throw new Error('Dagens siffror är sparade — nästa lucka öppnas automatiskt kl 20:00 svensk tid.');
    }
  }

  const { row } = await ensureMissionForDate({
    missionDate: params.missionDate,
    sellerUsername: params.sellerUsername,
    now,
  });

  if (row.opened_by_seller_at) {
    return { openedAt: row.opened_by_seller_at };
  }

  const openedAt = now.toISOString();
  const db = admin();
  const { error } = await db
    .from('daily_missions')
    .update({ opened_by_seller_at: openedAt })
    .eq('mission_date', params.missionDate)
    .eq('seller_username', params.sellerUsername);

  // Om kolumnen opened_by_seller_at inte lagts till i Supabase än kraschar vi inte
  if (error && !/opened_by_seller_at|column/i.test(String(error.message || ''))) {
    throw new Error(`Kunde inte spara lucköppning: ${error.message}`);
  }

  return { openedAt };
}

/**
 * Säkerställer att de närmaste arbetsdagarna (och nuvarande månads arbetsdagar) är skapade.
 * Returnerar endast de vyer som betraktarens roll får se!
 */
export async function getMissionDashboardPayload(params: {
  role: Role;
  username: string;
  now?: Date;
}) {
  const now = params.now || new Date();
  const parts = stockholmNowParts(now);
  const todayIso = parts.isoDate;
  const sellerUsername = 'stille';

  // Se till att dagens (om vardag) och nästa arbetsdags uppdrag finns skapade & lagrade
  const ensureDates: string[] = [];
  if (parts.isWorkday) ensureDates.push(todayIso);
  else ensureDates.push(previousMondayToFriday(todayIso));
  ensureDates.push(nextMondayToFriday(todayIso));

  let latestPace: MonthlyPaceAnalysis | null = null;
  for (const d of Array.from(new Set(ensureDates))) {
    const res = await ensureMissionForDate({
      missionDate: d,
      sellerUsername,
      now,
    });
    latestPace = res.pace;
  }

  if (!latestPace) {
    const bundle = await loadPaceInputsForSeller(sellerUsername, todayIso);
    latestPace = bundle.pace;
  }

  const db = admin();
  const fromDate = addDays(todayIso, -35);
  const toDate = addDays(todayIso, 35);

  const [rowsRes, auditRes, emailLogsRes, usersRes] = await Promise.all([
    db
      .from('daily_missions')
      .select('*')
      .eq('seller_username', sellerUsername)
      .gte('mission_date', fromDate)
      .lte('mission_date', toDate)
      .order('mission_date', { ascending: false }),
    params.role === 'manager'
      ? db
          .from('mission_audit_log')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    params.role === 'manager'
      ? db
          .from('mission_email_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
    params.role === 'manager'
      ? db.from('app_users').select('username,display_name,role,email')
      : db.from('app_users').select('username,email').eq('username', params.username).limit(1),
  ]);

  const storedRows = (rowsRes.data || []) as StoredMissionRow[];

  // Säljarens kvällsgate (20:00 + registrerade siffror) för nästa arbetsdags lucka
  let nextDoor: SellerNextDoorState | null = null;
  if (params.role === 'seller') {
    const probe = sellerNextDoorGate({ now, entryRegistered: false });
    const { data: entryRows } = await db
      .from('sales_entries')
      .select('id')
      .eq('seller_username', sellerUsername)
      .eq('entry_date', probe.referenceDate)
      .limit(1);
    nextDoor = sellerNextDoorGate({ now, entryRegistered: (entryRows || []).length > 0 });
  }
  const sellerNextDoorLocked = params.role === 'seller' && nextDoor !== null && !nextDoor.unlocked;

  const visibleMissions = storedRows
    .map((r) => sanitizeMissionForViewer(r, params.role, now, { sellerNextDoorLocked }))
    .filter((m): m is PublicMissionView => m !== null);

  // Välj primärt huvuduppdrag beroende på roll
  const sellerTargetDate = nextMondayToFriday(todayIso);
  const managerTargetDate = parts.isWorkday ? todayIso : previousMondayToFriday(todayIso);

  const primaryDate = params.role === 'seller' ? sellerTargetDate : managerTargetDate;
  const primaryMission =
    visibleMissions.find((m) => m.missionDate === primaryDate) || null;
  const todayMission = parts.isWorkday
    ? visibleMissions.find((m) => m.missionDate === todayIso) || null
    : null;

  const unlockInfo = nextManagerUnlockInfo(now);

  const userRows = (usersRes.data || []) as { username: string; email?: string | null }[];
  const selfUser = userRows.find((u) => u.username === params.username);
  const viewerEmail =
    selfUser?.email ||
    (params.username === 'stille'
      ? process.env.STILLE_EMAIL || null
      : params.username === 'affe'
        ? process.env.ANDREEN_EMAIL || null
        : null);

  // Hitta mottagaradresser för admin-status (exponeras aldrig för säljare)
  const andreenUser = userRows.find((u) => u.username === 'affe');
  const stilleUser = userRows.find((u) => u.username === 'stille');
  const andreenEmail = andreenUser?.email || process.env.ANDREEN_EMAIL || null;
  const stilleEmail = stilleUser?.email || process.env.STILLE_EMAIL || null;
  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);

  return {
    viewerRole: params.role,
    viewerUsername: params.username,
    viewerEmail,
    emailConfigured,
    stockholmNow: parts,
    unlockInfo,
    primaryDate,
    primaryMission,
    todayMission,
    nextDoor,
    missions: visibleMissions,
    pace: latestPace,
    admin:
      params.role === 'manager'
        ? {
            andreenEmail,
            stilleEmail,
            emailConfigured,
            hasResendKey: Boolean(process.env.RESEND_API_KEY),
            hasFromEmail: Boolean(process.env.RESEND_FROM_EMAIL),
            hasCronSecret: Boolean(process.env.CRON_SECRET),
            auditLog: auditRes.data || [],
            emailLogs: emailLogsRes.data || [],
          }
        : null,
  };
}

/**
 * Tillåter admin/chef att manuellt korrigera eller sätta ett uppdrag.
 * - Validerar strikt mån–fre, 4–7 h, 2–5 avtal.
 * - Om uppdraget ännu inte avslöjats uppdateras det med 'update' i audit-loggen (utan att exponera systemförslaget innan dess).
 * - Om uppdraget redan avslöjats krävs motivering och loggas alltid som 'post_reveal_correction'.
 */
export async function updateMissionWithAudit(params: {
  missionDate: string;
  actorUsername: string;
  workHours: number;
  salesTarget: number;
  focusKey: FocusKey;
  challengeText?: string;
  reason?: string;
  now?: Date;
}): Promise<StoredMissionRow> {
  if (!isMondayToFriday(params.missionDate)) {
    throw new Error('Julkalendern gäller enbart vardagar måndag–fredag.');
  }
  const workHours = Number(params.workHours);
  const salesTarget = Number(params.salesTarget);
  if (!Number.isInteger(workHours) || workHours < MIN_MISSION_HOURS || workHours > MAX_MISSION_HOURS) {
    throw new Error(`Arbetstid måste vara mellan ${MIN_MISSION_HOURS} och ${MAX_MISSION_HOURS} timmar.`);
  }
  if (!Number.isInteger(salesTarget) || salesTarget < MIN_MISSION_SALES || salesTarget > MAX_MISSION_SALES) {
    throw new Error(`Dagsmål måste vara mellan ${MIN_MISSION_SALES} och ${MAX_MISSION_SALES} avtal.`);
  }

  const now = params.now || new Date();
  const { row: current } = await ensureMissionForDate({
    missionDate: params.missionDate,
    sellerUsername: 'stille',
    actorUsername: params.actorUsername,
    now,
  });

  const parts = stockholmNowParts(now);
  const isAlreadyRevealedToManagers =
    Boolean(current.revealed_to_managers_at) ||
    current.mission_date < parts.isoDate ||
    (current.mission_date === parts.isoDate && parts.isAfterRevealCutoff);

  if (isAlreadyRevealedToManagers && (!params.reason || params.reason.trim().length < 4)) {
    throw new Error('Uppdraget har redan avslöjats — ange en tydlig anledning i ändringsloggen (minst 4 tecken).');
  }

  const focus = getFocusBlueprint(params.focusKey);
  const endHour = MISSION_END_HOUR;
  const startHour = endHour - workHours;
  const nextChallenge = (params.challengeText || '').trim() || focus.challengeText;

  const db = admin();
  const { data: updatedRows, error } = await db
    .from('daily_missions')
    .update({
      start_hour: startHour,
      end_hour: endHour,
      work_hours: workHours,
      sales_target: salesTarget,
      focus_key: focus.key,
      focus_title: focus.title,
      focus_description: focus.shortDescription,
      concrete_action: focus.concreteAction,
      challenge_text: nextChallenge,
      motivation_line: focus.motivationLine,
      goal_explanation: focus.goalExplanation,
      updated_by: params.actorUsername,
    })
    .eq('mission_date', params.missionDate)
    .eq('seller_username', 'stille')
    .select('*');

  if (error) {
    throw new Error(`Kunde inte uppdatera uppdraget: ${error.message}`);
  }
  const saved = ((updatedRows || [])[0] as StoredMissionRow | undefined) || {
    ...current,
    start_hour: startHour,
    end_hour: endHour,
    work_hours: workHours,
    sales_target: salesTarget,
    focus_key: focus.key,
    focus_title: focus.title,
    challenge_text: nextChallenge,
    updated_by: params.actorUsername,
  };

  await db.from('mission_audit_log').insert({
    mission_date: params.missionDate,
    seller_username: 'stille',
    action: isAlreadyRevealedToManagers ? 'post_reveal_correction' : 'update',
    actor_username: params.actorUsername,
    was_revealed: isAlreadyRevealedToManagers,
    reason: (params.reason || '').trim() || 'Manuell anpassning inför avslöjande.',
    before_data: {
      work_hours: current.work_hours,
      sales_target: current.sales_target,
      focus_key: current.focus_key,
      challenge_text: current.challenge_text,
    },
    after_data: {
      work_hours: saved.work_hours,
      sales_target: saved.sales_target,
      focus_key: saved.focus_key,
      challenge_text: saved.challenge_text,
    },
  });

  return saved;
}
