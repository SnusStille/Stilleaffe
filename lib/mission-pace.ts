import {
  addDays,
  isWorkday,
  monthBounds,
  monthOf,
  todayISO,
} from './calc';
import type { Entry } from './types';

export type PaceStatus =
  | 'AHEAD_OF_TARGET'
  | 'ON_TRACK'
  | 'NEEDS_MORE_PACE'
  | 'BEHIND_TARGET';

export type PaceChartPoint = {
  date: string;
  label: string;
  idealCumulative: number;
  actualCumulative: number | null;
  projectedCumulative: number | null;
};

export type MonthlyPaceAnalysis = {
  monthKey: string;
  referenceDate: string;
  targetSales: number;
  targetTb: number;
  actualSales: number;
  actualTb: number;
  totalWorkdays: number;
  elapsedWorkdays: number;
  remainingWorkdays: number;
  loggedDaysCount: number;
  actualHoursLogged: number;
  actualSalesPerHour: number | null;
  plannedFutureHours: number;
  currentPacePerDay: number | null;
  requiredSalesPerRemainingDay: number;
  expectedSalesAtCurrentPace: number | null;
  expectedCumulativeToday: number;
  paceDeltaSales: number;
  paceStatus: PaceStatus;
  paceLabel: string;
  paceHeadline: string;
  isReliableForecast: boolean;
  uncertaintyNote: string | null;
  unrealisticTarget: boolean;
  unrealisticNote: string | null;
  chartPoints: PaceChartPoint[];
};

export function isMondayToFriday(iso: string): boolean {
  // Arbetsdagar = måndag–fredag minus svenska helgdagar (julafton, juldagen,
  // nyårsafton m.fl.) så att kalender, pace och teammål alltid räknar på
  // samma verkliga arbetsdagar.
  return isWorkday(iso);
}

export function listMondayToFridayInMonth(monthKey: string): string[] {
  const { start, end } = monthBounds(monthKey);
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (isMondayToFriday(d)) out.push(d);
  }
  return out;
}

export function paceStatusMeta(status: PaceStatus): {
  badge: string;
  title: string;
  tone: 'mint' | 'aqua' | 'gold' | 'red';
} {
  switch (status) {
    case 'AHEAD_OF_TARGET':
      return { badge: 'AHEAD OF TARGET', title: 'Före planerad måltakt', tone: 'mint' };
    case 'ON_TRACK':
      return { badge: 'ON TRACK', title: 'I fas med månadsmålet', tone: 'aqua' };
    case 'NEEDS_MORE_PACE':
      return { badge: 'NEEDS MORE PACE', title: 'Något efter — öka tempot', tone: 'gold' };
    case 'BEHIND_TARGET':
      return { badge: 'BEHIND TARGET', title: 'Tydligt efter — offensiv plan krävs', tone: 'red' };
  }
}

/**
 * Rättvis och datadriven månadsanalys baserad uteslutande på verkliga
 * registreringar (måndag–fredag). Hittar aldrig på framtida försäljning.
 */
export function computeMonthlyPaceAnalysis(params: {
  monthKey?: string;
  referenceDate?: string;
  entries: Pick<Entry, 'entry_date' | 'sales' | 'tb_sek' | 'hours'>[];
  targetSales: number;
  targetTb: number;
  plannedMissions?: { mission_date: string; work_hours: number }[];
}): MonthlyPaceAnalysis {
  const referenceDate = params.referenceDate || todayISO();
  const monthKey = params.monthKey || monthOf(referenceDate);
  const { start, end } = monthBounds(monthKey);
  const workdays = listMondayToFridayInMonth(monthKey);
  const totalWorkdays = Math.max(1, workdays.length);

  // Använd enbart registreringar i månaden t.o.m. referensdatum (aldrig framtida datum)
  const capDate = referenceDate < end ? referenceDate : end;
  const monthEntries = params.entries.filter(
    (e) => e.entry_date >= start && e.entry_date <= capDate,
  );

  const salesByDate = new Map<string, number>();
  for (const e of monthEntries) {
    salesByDate.set(e.entry_date, (salesByDate.get(e.entry_date) || 0) + Number(e.sales || 0));
  }

  const actualSales = monthEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
  const actualTb = monthEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const loggedDaysCount = salesByDate.size;

  const hourRows = monthEntries.filter((e) => e.hours != null && Number(e.hours) > 0);
  const actualHoursLogged = Math.round(hourRows.reduce((s, e) => s + Number(e.hours || 0), 0) * 10) / 10;
  const salesInHourRows = hourRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const actualSalesPerHour =
    actualHoursLogged > 0 ? Math.round((salesInHourRows / actualHoursLogged) * 100) / 100 : null;

  const elapsedWorkdays = workdays.filter((d) => d <= capDate).length;
  const hasLoggedToday = salesByDate.has(referenceDate);
  const remainingWorkdays = workdays.filter((d) =>
    d > capDate || (d === referenceDate && !hasLoggedToday && isWorkday(referenceDate)),
  ).length;

  const targetSales = Math.max(0, Math.round(params.targetSales));
  const targetTb = Math.max(0, Math.round(params.targetTb));

  // Planerade arbetstimmar för kommande dagar skiljs strikt från faktiskt arbetade timmar
  const plannedFutureHours = (params.plannedMissions || [])
    .filter((m) => m.mission_date > referenceDate && m.mission_date <= end)
    .reduce((s, m) => s + Number(m.work_hours || 0), 0);

  const effectiveDaysForPace = Math.max(loggedDaysCount, elapsedWorkdays);
  const currentPacePerDay =
    loggedDaysCount > 0 && effectiveDaysForPace > 0
      ? Math.round((actualSales / effectiveDaysForPace) * 100) / 100
      : null;

  const isReliableForecast = loggedDaysCount >= 2;
  const expectedSalesAtCurrentPace =
    isReliableForecast && currentPacePerDay != null
      ? Math.round(currentPacePerDay * totalWorkdays)
      : null;

  const remainingSalesNeeded = Math.max(0, targetSales - actualSales);
  const requiredSalesPerRemainingDay =
    remainingSalesNeeded <= 0
      ? 0
      : remainingWorkdays > 0
        ? Math.round((remainingSalesNeeded / remainingWorkdays) * 10) / 10
        : remainingSalesNeeded;

  const expectedCumulativeToday =
    Math.round((targetSales * (elapsedWorkdays / totalWorkdays)) * 10) / 10;
  const paceDeltaSales = Math.round((actualSales - expectedCumulativeToday) * 10) / 10;

  let paceStatus: PaceStatus = 'ON_TRACK';
  if (targetSales > 0 && actualSales >= targetSales) {
    paceStatus = 'AHEAD_OF_TARGET';
  } else if (elapsedWorkdays === 0 && loggedDaysCount === 0) {
    paceStatus = 'ON_TRACK';
  } else if (
    paceDeltaSales >= 1.5 ||
    (expectedCumulativeToday >= 4 && actualSales >= expectedCumulativeToday * 1.08)
  ) {
    paceStatus = 'AHEAD_OF_TARGET';
  } else if (
    paceDeltaSales >= -1.5 ||
    (expectedCumulativeToday > 0 && actualSales >= expectedCumulativeToday * 0.92)
  ) {
    paceStatus = 'ON_TRACK';
  } else if (
    paceDeltaSales >= -4.5 ||
    (expectedCumulativeToday > 0 && actualSales >= expectedCumulativeToday * 0.74)
  ) {
    paceStatus = 'NEEDS_MORE_PACE';
  } else {
    paceStatus = 'BEHIND_TARGET';
  }

  const meta = paceStatusMeta(paceStatus);

  const unrealisticTarget =
    remainingSalesNeeded > 0 &&
    (remainingWorkdays === 0 || requiredSalesPerRemainingDay > 5);
  const unrealisticNote = unrealisticTarget
    ? remainingWorkdays === 0
      ? `Det återstår inga fler arbetsdagar i månaden och ${remainingSalesNeeded} avtal saknas till månadsmålet. Dagsmålet stannar ändå vid max 5 avtal för att hålla kvaliteten.`
      : `För att nå månadsmålet helt krävs ${requiredSalesPerRemainingDay} avtal per återstående arbetsdag, vilket överstiger maxgränsen på 5 avtal/dag. Systemet håller därför dagsmålet realistiskt inom 2–5 avtal.`
    : null;

  const uncertaintyNote = isReliableForecast
    ? null
    : 'Prognosen är osäker tills minst 2 arbetsdagar har loggats i månaden.';

  let paceHeadline = 'Du ligger exakt i fas med månadsmålet.';
  if (actualSales >= targetSales && targetSales > 0) {
    paceHeadline = `Månadsmålet är redan nått (${actualSales}/${targetSales} avtal).`;
  } else if (paceDeltaSales >= 1) {
    paceHeadline = `Du ligger ${Math.round(paceDeltaSales)} avtal före planerad takt.`;
  } else if (paceDeltaSales <= -1) {
    paceHeadline = `Du ligger för närvarande ${Math.abs(Math.round(paceDeltaSales))} avtal efter planerad takt.`;
  }

  // Bygg prognosgraf (måndag–fredag i månaden)
  let runningActual = 0;
  const chartPoints: PaceChartPoint[] = workdays.map((d, idx) => {
    const idealCumulative = Math.round(((targetSales * (idx + 1)) / totalWorkdays) * 10) / 10;
    const isPastOrToday = d <= capDate;
    if (isPastOrToday) {
      runningActual += salesByDate.get(d) || 0;
    }
    let projectedCumulative: number | null = null;
    if (isReliableForecast && currentPacePerDay != null) {
      if (d === capDate || (idx === elapsedWorkdays - 1 && isPastOrToday)) {
        projectedCumulative = runningActual;
      } else if (!isPastOrToday) {
        const stepsAhead = idx + 1 - elapsedWorkdays;
        projectedCumulative = Math.round(runningActual + currentPacePerDay * Math.max(0, stepsAhead));
      }
    }
    const dayNum = Number(d.slice(8, 10));
    return {
      date: d,
      label: String(dayNum),
      idealCumulative,
      actualCumulative: isPastOrToday ? runningActual : null,
      projectedCumulative,
    };
  });

  return {
    monthKey,
    referenceDate,
    targetSales,
    targetTb,
    actualSales,
    actualTb,
    totalWorkdays,
    elapsedWorkdays,
    remainingWorkdays,
    loggedDaysCount,
    actualHoursLogged,
    actualSalesPerHour,
    plannedFutureHours,
    currentPacePerDay,
    requiredSalesPerRemainingDay,
    expectedSalesAtCurrentPace,
    expectedCumulativeToday,
    paceDeltaSales,
    paceStatus,
    paceLabel: meta.badge,
    paceHeadline,
    isReliableForecast,
    uncertaintyNote,
    unrealisticTarget,
    unrealisticNote,
    chartPoints,
  };
}
