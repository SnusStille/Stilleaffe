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
