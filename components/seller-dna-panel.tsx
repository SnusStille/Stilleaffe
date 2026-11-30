'use client';

import { Avatar, Badge, Progress } from '@/components/ui';
import { Icon } from '@/components/icons';
import { dateLabel, f1, fmt, fmtMoney, monthLabel } from '@/lib/calc';
import type { SellerDnaProfile } from '@/lib/evolution-engine';

export function SellerDnaPanel({
  profile,
  sellerChoices,
  onSelectSeller,
}: {
  profile: SellerDnaProfile;
  sellerChoices?: { username: string; display_name: string }[];
  onSelectSeller?: (username: string) => void;
}) {
  const maxHistSales = Math.max(
    1,
    ...profile.monthlyHistory.map((m) => Math.max(m.sales, m.targetSales)),
  );

  return (
    <section className="card seller-dna-card" aria-label="Seller DNA">
      <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="row" style={{ gap: 12, alignItems: 'center' }}>
          <Avatar name={profile.displayName} role="seller" size="md" />
          <div>
            <span className="ll-kicker aqua">SELLER DNA · INDIVIDUELL PRESTATIONSPROFIL</span>
            <div className="row" style={{ gap: 8, marginTop: 3, alignItems: 'center', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 18, fontWeight: 710 }}>{profile.displayName}</h2>
              <Badge tone={profile.smartGoal.status === 'behind' ? 'gold' : 'mint'}>
                {profile.smartGoal.salesPct}% av {monthLabel(profile.monthKey, 'short')}
              </Badge>
              {profile.momSalesPct != null && (
                <Badge tone={profile.momSalesPct >= 0 ? 'aqua' : 'gold'}>
                  {profile.momSalesPct >= 0 ? `+${profile.momSalesPct}%` : `${profile.momSalesPct}%`} vs f.m.
                  {profile.momSamePeriod ? ' (samma period)' : ''}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {sellerChoices && sellerChoices.length > 1 && onSelectSeller && (
          <select
            className="select"
            value={profile.username}
            onChange={(e) => onSelectSeller(e.target.value)}
            aria-label="Välj säljare för Seller DNA"
          >
            {sellerChoices.map((s) => (
              <option key={s.username} value={s.username}>
                {s.display_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Key DNA KPI Strip */}
      <div className="seller-dna-kpis">
        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Sälj / timme (historik)</span>
          <strong className="num">
            {profile.lifetimeSalesPerHour != null ? `${f1(profile.lifetimeSalesPerHour)} sälj/h` : 'Saknar tid'}
          </strong>
          <span className="smart-goal-sub">{profile.hoursLedgerLifetime.sourceLabel}</span>
        </div>

        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Snitt-TB / avtal</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>
            {profile.lifetimeAvgTbPerSale != null ? fmtMoney(profile.lifetimeAvgTbPerSale) : '—'}
          </strong>
          <span className="smart-goal-sub num">{fmtMoney(profile.lifetimeTb)} totalt</span>
        </div>

        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Målhistorik</span>
          <strong className="num">
            {profile.hitGoalMonthsCount} / {profile.goalMonthsCount} mån
          </strong>
          <span className="smart-goal-sub num">{fmt(profile.lifetimeSales)} sälj · {fmt(profile.lifetimeDays)} dgr</span>
        </div>

        <div className="seller-dna-kpi">
          <span className="smart-goal-lbl">Bästa toppnotering</span>
          <strong className="num">
            {profile.bestDay ? `${fmt(profile.bestDay.sales)} sälj/dag` : '—'}
          </strong>
          <span className="smart-goal-sub">
            {profile.bestDay ? dateLabel(profile.bestDay.date) : 'Ingen historik ännu'}
          </span>
        </div>
      </div>

      {/* Historical monthly trend + Records */}
      <div className="seller-dna-grid" style={{ marginTop: 14 }}>
        <div className="seller-dna-subcard">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <span className="ll-kicker">Historisk månadsutveckling</span>
            {profile.strongestWeekday && (
              <span className="muted" style={{ fontSize: 11.5 }}>Starkast: {profile.strongestWeekday}</span>
            )}
          </div>

          {profile.monthlyHistory.length === 0 ? (
            <p className="muted" style={{ fontSize: 12.5 }}>Inga registrerade månader i historiken ännu.</p>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {profile.monthlyHistory.map((m) => (
                <div key={m.monthKey} className="seller-dna-month-row">
                  <div className="row-between num" style={{ fontSize: 12, marginBottom: 3 }}>
                    <span>{m.label}</span>
                    <span>
                      <b>{fmt(m.sales)}</b> / {fmt(m.targetSales)} sälj ({m.goalPct}%) · {fmtMoney(m.tb)}
                    </span>
                  </div>
                  <Progress value={Math.min(100, Math.round((m.sales / maxHistSales) * 100))} tone={m.goalPct >= 100 ? 'ice' : 'aqua'} />
                </div>
              ))}
            </div>
          )}

          {(profile.bestWeek || profile.bestMonth) && (
            <div className="row-between num" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 11.5, color: 'var(--mu)', flexWrap: 'wrap', gap: 8 }}>
              {profile.bestWeek && (
                <span>Bästa vecka: <b style={{ color: 'var(--tx)' }}>{profile.bestWeek.key} ({fmt(profile.bestWeek.sales)} st)</b></span>
              )}
              {profile.bestMonth && (
                <span>Bästa månad: <b style={{ color: 'var(--tx)' }}>{monthLabel(profile.bestMonth.monthKey, 'short')} ({fmt(profile.bestMonth.sales)} st)</b></span>
              )}
            </div>
          )}
        </div>

        {/* Strengths & Improvement Areas */}
        <div className="seller-dna-subcard">
          <div className="stack" style={{ gap: 14 }}>
            <div>
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                <Icon name="check-circle" size={14} style={{ color: 'var(--mint)' }} />
                <span className="ll-kicker">Styrkor (verifierat mönster)</span>
              </div>
              <ul className="seller-dna-list">
                {profile.strengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                <Icon name="trend" size={14} style={{ color: 'var(--aqua)' }} />
                <span className="ll-kicker">Förbättringsområden</span>
              </div>
              <ul className="seller-dna-list improve">
                {profile.improvementAreas.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
