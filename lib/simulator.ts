export type SimulatorInput = {
  callsPerDay: number;
  contactRatePct: number; // % of calls that reach a decision maker
  conversionPct: number; // % of contacts that close into a sale
  avgTbPerSale: number;
  workdays: number;
  salesTarget: number;
  tbTarget: number;
};

export type SimulatorOutput = {
  contactsPerDay: number;
  salesPerDay: number;
  monthlySales: number;
  monthlyTb: number;
  salesGoalPct: number;
  tbGoalPct: number;
  salesDelta: number;
};

export function simulateMonth(input: SimulatorInput): SimulatorOutput {
  const calls = Math.max(0, Number(input.callsPerDay) || 0);
  const contactRate = Math.max(0, Math.min(100, Number(input.contactRatePct) || 0)) / 100;
  const conversion = Math.max(0, Math.min(100, Number(input.conversionPct) || 0)) / 100;
  const avgTb = Math.max(0, Number(input.avgTbPerSale) || 0);
  const workdays = Math.max(1, Math.round(Number(input.workdays) || 20));

  const contactsPerDay = calls * contactRate;
  const salesPerDay = contactsPerDay * conversion;
  const monthlySales = Math.round(salesPerDay * workdays);
  const monthlyTb = Math.round(monthlySales * avgTb);

  const salesGoalPct = input.salesTarget > 0 ? Math.round((monthlySales / input.salesTarget) * 100) : 0;
  const tbGoalPct = input.tbTarget > 0 ? Math.round((monthlyTb / input.tbTarget) * 100) : 0;

  return {
    contactsPerDay: Math.round(contactsPerDay * 10) / 10,
    salesPerDay: Math.round(salesPerDay * 10) / 10,
    monthlySales,
    monthlyTb,
    salesGoalPct,
    tbGoalPct,
    salesDelta: monthlySales - Math.round(input.salesTarget || 0),
  };
}

export function requiredDailyRate(params: {
  current: number;
  target: number;
  remainingWorkdays: number;
}): { done: boolean; remaining: number; perDay: number | null } {
  const current = Math.max(0, Number(params.current) || 0);
  const target = Math.max(0, Number(params.target) || 0);
  const remaining = Math.max(0, target - current);
  if (remaining === 0) return { done: true, remaining: 0, perDay: 0 };
  const days = Math.max(0, Math.round(params.remainingWorkdays || 0));
  if (days <= 0) return { done: false, remaining, perDay: null };
  return {
    done: false,
    remaining,
    perDay: Math.round((remaining / days) * 10) / 10,
  };
}

export type HoursSimulatorInput = {
  actualSales: number;
  actualTb: number;
  futureHours: number;
  dealsPerHour: number;
  avgTbPerSale: number;
  remainingWorkdays: number;
  salesTarget: number;
  tbTarget: number;
};

export type HoursSimulatorOutput = {
  projectedFutureSales: number;
  projectedFutureTb: number;
  finalSales: number;
  finalTb: number;
  salesGoalPct: number;
  tbGoalPct: number;
  salesDelta: number;
  tbDelta: number;
  impliedHoursPerDay: number | null;
  impliedSalesPerDay: number | null;
  outcomeLabel: string;
  outcomeTone: 'mint' | 'aqua' | 'gold' | 'red';
};

/**
 * Pure non-destructive What-If Engine combining verified current results with
 * simulated future worked hours, deals/hour, average TB, and remaining workdays.
 */
export function simulateHoursMonth(input: HoursSimulatorInput): HoursSimulatorOutput {
  const actualSales = Math.max(0, Math.round(Number(input.actualSales) || 0));
  const actualTb = Math.max(0, Number(input.actualTb) || 0);
  const futureHours = Math.max(0, Number(input.futureHours) || 0);
  const dealsPerHour = Math.max(0, Number(input.dealsPerHour) || 0);
  const avgTb = Math.max(0, Number(input.avgTbPerSale) || 0);
  const workdays = Math.max(0, Math.round(Number(input.remainingWorkdays) || 0));
  const salesTarget = Math.max(0, Math.round(Number(input.salesTarget) || 0));
  const tbTarget = Math.max(0, Number(input.tbTarget) || 0);

  const projectedFutureSales = Math.round(futureHours * dealsPerHour);
  const projectedFutureTb = Math.round(projectedFutureSales * avgTb);

  const finalSales = actualSales + projectedFutureSales;
  const finalTb = Math.round(actualTb + projectedFutureTb);

  const salesGoalPct = salesTarget > 0 ? Math.round((finalSales / salesTarget) * 100) : 0;
  const tbGoalPct = tbTarget > 0 ? Math.round((finalTb / tbTarget) * 100) : 0;
  const salesDelta = finalSales - salesTarget;
  const tbDelta = Math.round(finalTb - tbTarget);

  const impliedHoursPerDay = workdays > 0 ? Math.round((futureHours / workdays) * 10) / 10 : null;
  const impliedSalesPerDay = workdays > 0 ? Math.round((projectedFutureSales / workdays) * 10) / 10 : null;

  let outcomeLabel = 'Under målprognos';
  let outcomeTone: HoursSimulatorOutput['outcomeTone'] = 'red';
  if (salesGoalPct >= 110) {
    outcomeLabel = 'Överträffar målet med marginal';
    outcomeTone = 'mint';
  } else if (salesGoalPct >= 100) {
    outcomeLabel = 'Månadsmålet uppnås';
    outcomeTone = 'aqua';
  } else if (salesGoalPct >= 88) {
    outcomeLabel = 'Nära mål — liten ökning räcker';
    outcomeTone = 'gold';
  }

  return {
    projectedFutureSales,
    projectedFutureTb,
    finalSales,
    finalTb,
    salesGoalPct,
    tbGoalPct,
    salesDelta,
    tbDelta,
    impliedHoursPerDay,
    impliedSalesPerDay,
    outcomeLabel,
    outcomeTone,
  };
}
