'use client';

import { Badge } from '@/components/ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { TeamVsMeSummary } from '@/lib/analytics';

function signedPct(val: number | null): string {
  if (val == null) return '—';
  return val > 0 ? `+${val}%` : `${val}%`;
}

export function TeamVsMeCard({
  summary,
  monthLabelText,
  targetSales,
}: {
  summary: TeamVsMeSummary;
  monthLabelText: string;
  targetSales?: number;
}) {
  const maxSalesScale = Math.max(1, summary.me.sales, summary.teamAvg.sales, targetSales || 0);
  const myBarPct = Math.min(100, Math.round((summary.me.sales / maxSalesScale) * 100));
  const avgBarPct = Math.min(100, Math.round((summary.teamAvg.sales / maxSalesScale) * 100));

  return (
    <section className="card" aria-label="Team mot Min prestation">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker ice">Team vs Jag · {monthLabelText}</span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>
            {summary.multiSeller
              ? `${summary.me.displayName} mot lagets snitt (${summary.activeSellersCount} aktiva säljare)`
              : `${summary.me.displayName} · Lagets prestation`}
          </h2>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {summary.multiSeller && summary.salesDeltaPct != null ? (
            <Badge tone={summary.salesDeltaPct >= 0 ? 'mint' : 'gold'}>
              {signedPct(summary.salesDeltaPct)} mot teamsnitt
            </Badge>
          ) : (
            <Badge tone="ice">1 aktiv säljare med data</Badge>
          )}
          {summary.myRank != null && (
            <Badge tone="mint">Placering #{summary.myRank} av {summary.activeSellersCount}</Badge>
          )}
        </div>
      </div>

      {/* Dual Metric Side-by-Side (MIT pattern from dashboardcn/dual-metric-card) */}
      <div className="ll-dual-grid">
        <div className="ll-dual-col">
          <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
            <span className="ll-dual-big">{fmt(summary.me.sales)}</span>
            <span style={{ fontSize: 13, color: 'var(--mu)' }}>sälj</span>
            {summary.shareOfTeamSalesPct != null && (
              <Badge tone="mint">{summary.shareOfTeamSalesPct}% av teamet</Badge>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--tx-2)', marginTop: 2 }}>
            {summary.me.displayName} · {fmtMoney(summary.me.tb)}
          </div>
          <div className="ll-dual-meter" aria-hidden="true">
            <div className="ll-dual-fill mint" style={{ width: `${myBarPct}%` }} />
          </div>
          <div className="ll-dual-detail">
            <span>Sälj / timme</span>
            <b>{summary.me.salesPerHour != null ? f1(summary.me.salesPerHour) : '—'}</b>
            <span>·</span>
            <span>Snitt-TB</span>
            <b>{summary.me.avgTbPerSale != null ? fmtMoney(summary.me.avgTbPerSale) : '—'}</b>
          </div>
        </div>

        <div className="ll-dual-col ll-dual-divider">
          <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
            <span className="ll-dual-big">
              {summary.multiSeller ? f1(summary.teamAvg.sales) : fmt(summary.teamTotals.sales)}
            </span>
            <span style={{ fontSize: 13, color: 'var(--mu)' }}>
              {summary.multiSeller ? 'sälj (teamsnitt / säljare)' : 'sälj (totalt i laget)'}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--tx-2)', marginTop: 2 }}>
            {summary.multiSeller
              ? `Snitt-TB: ${fmtMoney(summary.teamAvg.tb)} · Totalt ${fmt(summary.teamTotals.sales)} st`
              : `Total TB: ${fmtMoney(summary.teamTotals.tb)}${targetSales ? ` · Mål ${fmt(targetSales)} st` : ''}`}
          </div>
          <div className="ll-dual-meter" aria-hidden="true">
            <div className="ll-dual-fill ice" style={{ width: `${avgBarPct}%` }} />
          </div>
          <div className="ll-dual-detail">
            <span>{summary.multiSeller ? 'Teamsnitt / h' : 'Teamets sälj / h'}</span>
            <b>{summary.teamAvg.salesPerHour != null ? f1(summary.teamAvg.salesPerHour) : '—'}</b>
            <span>·</span>
            <span>Snitt-TB</span>
            <b>{summary.teamAvg.avgTbPerSale != null ? fmtMoney(summary.teamAvg.avgTbPerSale) : '—'}</b>
          </div>
        </div>
      </div>

      {!summary.multiSeller && (
        <p style={{ fontSize: 12, color: 'var(--mu)', marginTop: 12 }}>
          Endast en aktiv säljare har loggade siffror i perioden — din prestation utgör 100% av laget. När fler säljare loggar visas automatiskt snitt och placering här.
        </p>
      )}
    </section>
  );
}
