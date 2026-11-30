'use client';

import { Avatar, Badge, Progress } from '@/components/ui';
import { Icon } from '@/components/icons';
import { dateLabelShort, f1, fmt, fmtMoney, monthLabel } from '@/lib/calc';
import type { ManagerLensSellerRow, SmartGoalSnapshot } from '@/lib/evolution-engine';

function flagBadgeTone(flag: ManagerLensSellerRow['focusFlag']): 'mint' | 'aqua' | 'gold' {
  if (flag === 'achieved') return 'mint';
  if (flag === 'support') return 'gold';
  return 'aqua';
}

export function ManagerLensPanel({
  managerName,
  teamSmartGoal,
  rows,
  monthKey,
  selectedUsername,
  onInspectSeller,
}: {
  managerName: string;
  teamSmartGoal: SmartGoalSnapshot;
  rows: ManagerLensSellerRow[];
  monthKey: string;
  selectedUsername?: string;
  onInspectSeller?: (username: string) => void;
}) {
  const supportCount = rows.filter((r) => r.focusFlag === 'support').length;
  const aheadCount = rows.filter((r) => r.focusFlag === 'opportunity' || r.focusFlag === 'achieved').length;

  return (
    <section className="card manager-lens-card" aria-label="Manager Lens — Ledningsvy">
      <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <span className="ll-kicker aqua">MANAGER LENS · LEDNINGSVY FÖR {managerName.toUpperCase()}</span>
          <h2 style={{ fontSize: 18, fontWeight: 710, marginTop: 4 }}>
            Exekutiv översikt · {monthLabel(monthKey)}
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Samlad operativ kontroll över resultat, timkapacitet, prognos och var stöd eller medvind finns — utan privata anteckningar.
          </p>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={teamSmartGoal.status === 'behind' ? 'gold' : 'mint'}>
            Team {teamSmartGoal.salesPct}% ({fmt(teamSmartGoal.currentSales)}/{fmt(teamSmartGoal.targetSales)})
          </Badge>
          {supportCount > 0 && <Badge tone="gold">{supportCount} behöver stöd</Badge>}
          {aheadCount > 0 && <Badge tone="aqua">{aheadCount} i medvind / klara</Badge>}
        </div>
      </div>

      {/* Executive Summary Row */}
      <div className="seller-dna-kpis" style={{ marginBottom: 14 }}>
        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Teamets takt &amp; TB</span>
          <strong className="num">{fmtMoney(teamSmartGoal.currentTb)}</strong>
          <span className="smart-goal-sub num">
            {teamSmartGoal.tbPct}% av {fmtMoney(teamSmartGoal.targetTb)}
          </span>
        </div>
        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Teamprognos månad</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>
            {teamSmartGoal.forecastSalesByDays != null ? `~${fmt(teamSmartGoal.forecastSalesByDays)} sälj` : 'För tidigt'}
          </strong>
          <span className="smart-goal-sub num">
            {teamSmartGoal.forecastTb != null ? `~${fmtMoney(teamSmartGoal.forecastTb)} TB` : `${teamSmartGoal.remainingWorkdays} dgr kvar`}
          </span>
        </div>
        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Arbetad tid (team)</span>
          <strong className="num">
            {teamSmartGoal.workedHours > 0 ? `${f1(teamSmartGoal.workedHours)}h` : '—'}
          </strong>
          <span className="smart-goal-sub num">
            {teamSmartGoal.currentSalesPerHour != null ? `${f1(teamSmartGoal.currentSalesPerHour)} sälj/h` : teamSmartGoal.hoursLedger.sourceLabel}
          </span>
        </div>
        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Krävd teamtakt</span>
          <strong className="num">
            {teamSmartGoal.requiredSalesPerDay != null ? `${f1(teamSmartGoal.requiredSalesPerDay)} sälj/dag` : 'Klart'}
          </strong>
          <span className="smart-goal-sub num">
            {teamSmartGoal.remainingSales > 0 ? `${fmt(teamSmartGoal.remainingSales)} avtal kvar` : 'Teammålet nått'}
          </span>
        </div>
      </div>

      {/* Responsive Executive Seller Table */}
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Säljare</th>
              <th className="r">Resultat / Mål</th>
              <th className="r">TB</th>
              <th className="r">Tid (Arb / Plan)</th>
              <th className="r">Takt</th>
              <th className="r">Prognos</th>
              <th className="r">vs F.m.</th>
              <th>Status &amp; Fokus</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const g = r.smartGoal;
              const forecast = g.forecastSalesByHours ?? g.forecastSalesByDays;
              const isSelected = selectedUsername === r.username;
              return (
                <tr key={r.username} className={isSelected ? 'manager-row-selected' : ''}>
                  <td>
                    <div className="row" style={{ gap: 9, alignItems: 'center' }}>
                      <Avatar name={r.displayName} role="seller" size="sm" />
                      <div>
                        <strong style={{ display: 'block', fontSize: 13 }}>{r.displayName}</strong>
                        <span className="muted" style={{ fontSize: 11 }}>
                          {r.lastLoggedDate ? `Senast ${dateLabelShort(r.lastLoggedDate)}` : 'Ej loggad'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="r num">
                    <div><b>{fmt(g.currentSales)}</b> / {fmt(g.targetSales)}</div>
                    <div style={{ width: 88, marginLeft: 'auto', marginTop: 4 }}>
                      <Progress value={g.salesPct} tone="aqua" />
                    </div>
                  </td>
                  <td className="r num" style={{ color: 'var(--aqua-2)' }}>
                    <b>{fmtMoney(g.currentTb)}</b>
                    <div className="muted" style={{ fontSize: 11 }}>{g.tbPct}%</div>
                  </td>
                  <td className="r num">
                    <div>{g.workedHours > 0 ? `${f1(g.workedHours)}h` : '—'} / {g.plannedHours != null ? `${f1(g.plannedHours)}h` : '—'}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {g.hoursUtilizationPct != null ? `${g.hoursUtilizationPct}% tid` : g.hoursLedger.sourceLabel}
                    </div>
                  </td>
                  <td className="r num">
                    <div>
                      {g.currentSalesPerHour != null
                        ? `${f1(g.currentSalesPerHour)}/h`
                        : g.currentSalesPerDay != null
                          ? `${f1(g.currentSalesPerDay)}/d`
                          : '—'}
                    </div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {g.requiredSalesPerHour != null
                        ? `Krav ${f1(g.requiredSalesPerHour)}/h`
                        : g.requiredSalesPerDay != null
                          ? `Krav ${f1(g.requiredSalesPerDay)}/d`
                          : ''}
                    </div>
                  </td>
                  <td className="r num">
                    {forecast != null ? `~${fmt(forecast)} st` : '—'}
                  </td>
                  <td className="r num">
                    {r.momDeltaPct != null ? (
                      <span style={{ color: r.momDeltaPct >= 0 ? 'var(--mint)' : 'var(--gold)' }}>
                        {r.momDeltaPct >= 0 ? `+${r.momDeltaPct}%` : `${r.momDeltaPct}%`}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <div className="stack" style={{ gap: 4 }}>
                      <div className="row" style={{ gap: 6, justifyContent: 'space-between' }}>
                        <Badge tone={flagBadgeTone(r.focusFlag)}>{r.focusFlagLabel}</Badge>
                        {onInspectSeller && (
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost"
                            onClick={() => onInspectSeller(r.username)}
                            title={`Öppna Sales Radar & Seller DNA för ${r.displayName}`}
                          >
                            Inspektera <Icon name="arrow-right" size={11} />
                          </button>
                        )}
                      </div>
                      <span className="muted" style={{ fontSize: 11.5 }}>{r.actionHint}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
