'use client';

import { useMemo, useState } from 'react';
import { computeDayPlan } from '@/lib/ascension';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { SpotlightSurface } from './experience-primitives';
import { Icon } from './icons';
import { Badge } from './ui';

export function SmartDayPlannerCard({
  dailySalesGoal,
  dailyTbGoal,
  todaySales,
  todayTb,
  historicalSalesPerHour,
  historicalCallsPerSale,
  historicalAvgTb,
  compact = false,
}: {
  dailySalesGoal: number;
  dailyTbGoal: number;
  todaySales: number;
  todayTb: number;
  historicalSalesPerHour: number | null;
  historicalCallsPerSale: number | null;
  historicalAvgTb: number | null;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(!compact);
  const [remainingHours, setRemainingHours] = useState<number>(4);

  const plan = useMemo(
    () =>
      computeDayPlan({
        dailySalesGoal,
        dailyTbGoal,
        todaySales,
        todayTb,
        remainingHoursToday: remainingHours,
        historicalSalesPerHour,
        historicalCallsPerSale,
        historicalAvgTb,
      }),
    [
      dailySalesGoal,
      dailyTbGoal,
      todaySales,
      todayTb,
      remainingHours,
      historicalSalesPerHour,
      historicalCallsPerSale,
      historicalAvgTb,
    ],
  );

  return (
    <SpotlightSurface className="card ll-planner-card" ariaLabel="Smart Day Planner">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Icon name="clock" size={14} />
            <span className="ll-kicker aqua" style={{ margin: 0 }}>SMART DAY PLANNER</span>
            <Badge tone={plan.guidanceTone}>
              {plan.remainingSales === 0 ? 'Dagsmål klart' : `${fmt(plan.remainingSales)} avtal kvar`}
            </Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 680, marginTop: 4 }}>{plan.guidanceHeadline}</div>
        </div>
        {compact && (
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            {open ? 'Fäll ihop' : 'Justera pass'}
          </button>
        )}
      </div>

      {open && (
        <div className="ll-planner-body">
          <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.5, margin: '6px 0 10px' }}>
            {plan.guidanceDetail}
          </p>

          <div className="ll-planner-slider-row">
            <label htmlFor="day-planner-hours" className="row-between" style={{ fontSize: 12.5 }}>
              <span className="muted">Återstående arbetstid idag</span>
              <b className="num">{f1(remainingHours)} h</b>
            </label>
            <input
              id="day-planner-hours"
              type="range"
              min={0.5}
              max={9}
              step={0.5}
              value={remainingHours}
              onChange={(e) => setRemainingHours(Number(e.target.value))}
              className="ll-range"
              aria-label="Återstående arbetstid idag"
            />
          </div>

          <div className="ll-planner-stats num">
            <div>
              <span>Krävd takt</span>
              <b>{plan.neededSalesPerHour != null ? `${f1(plan.neededSalesPerHour)}/h` : '—'}</b>
            </div>
            <div>
              <span>Riktmärke samtal</span>
              <b>{plan.suggestedCallTarget != null ? `${fmt(plan.suggestedCallTarget)} st` : '0 st'}</b>
            </div>
            <div>
              <span>Snittutfall vid nu-takt</span>
              <b>{fmt(plan.expectedEndOfDaySales)} avtal</b>
            </div>
            <div>
              <span>Beräknad dags-TB</span>
              <b>{fmtMoney(plan.expectedEndOfDayTb)}</b>
            </div>
          </div>
        </div>
      )}
    </SpotlightSurface>
  );
}
