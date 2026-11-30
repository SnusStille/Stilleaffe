'use client';

import { Badge } from '@/components/ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { AdaptiveFunnel } from '@/lib/analytics';

export function ConversionFunnelCard({ funnel }: { funnel: AdaptiveFunnel }) {
  const modeLabel =
    funnel.mode === 'full'
      ? funnel.usesAnsweredCallsFallback
        ? 'Samtal → Besvarade → Avslut'
        : 'Samtal → Kontakter → Avslut'
      : funnel.mode === 'calls_to_sales'
        ? 'Samtal → Avslut'
        : funnel.mode === 'contacts_to_sales'
          ? 'Kontakter → Avslut'
          : 'Endast avslut loggade';

  return (
    <section className="card" aria-label="Konverteringstratt">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker aqua">Konverteringstratt · {modeLabel}</span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4 }}>
            Från aktivitet till affär
          </h2>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {funnel.overallCloseRatePct != null && funnel.hasReliableSample ? (
            <Badge tone="aqua">Avslut: {f1(funnel.overallCloseRatePct)}%</Badge>
          ) : funnel.stages.length > 0 ? (
            <Badge tone="gold">Litet samtalsunderlag (&lt;5 samtal)</Badge>
          ) : null}
          <Badge tone="ice">
            {fmt(funnel.totalSales)} sälj · {fmtMoney(funnel.totalTb)}
          </Badge>
        </div>
      </div>

      {funnel.stages.length > 0 && funnel.isPartialTelemetry && (
        <div style={{ fontSize: 12, color: 'var(--mu)', marginBottom: 12 }}>
          Baserad på <b style={{ color: 'var(--tx-2)' }}>{funnel.telemetryDays} av {funnel.totalEntriesCount}</b> registrerade dagar med samtals-/kontaktdata ({fmt(funnel.matchedSales)} matchade avslut).
        </div>
      )}

      {funnel.stages.length === 0 ? (
        <div className="ll-honest-empty">
          <div style={{ fontWeight: 650, color: 'var(--tx)', fontSize: 13.5 }}>
            {fmt(funnel.totalSales)} affärer · {fmtMoney(funnel.totalTb)}
            {funnel.avgTbPerSale != null ? ` (snitt ${fmtMoney(funnel.avgTbPerSale)}/affär)` : ''}
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 4, lineHeight: 1.5 }}>
            {funnel.missingTelemetryReason}
          </p>
        </div>
      ) : (
        <div className="ll-funnel-flow">
          {funnel.stages.map((stage) => (
            <div key={stage.id} className="ll-funnel-row">
              <div className="ll-funnel-meta">
                <span className="ll-funnel-name">{stage.label}</span>
                <span className="ll-funnel-sub">{stage.subLabel}</span>
              </div>

              <div className="ll-funnel-track" aria-hidden="true">
                <div
                  className={`ll-funnel-bar tone-${stage.tone}`}
                  style={{ width: `${stage.widthPct}%` }}
                />
              </div>

              <div className="ll-funnel-nums">
                <b>{fmt(stage.value)}</b>
                {stage.stepConversionPct != null ? (
                  <span style={{ color: stage.tone === 'mint' ? 'var(--mint)' : 'var(--ice)' }}>
                    {f1(stage.stepConversionPct)}% vidare
                  </span>
                ) : (
                  <span style={{ color: 'var(--mu)' }}>Baslinje</span>
                )}
              </div>
            </div>
          ))}

          <div className="ll-funnel-foot">
            <span>
              Total TB: <b style={{ color: 'var(--tx)' }}>{fmtMoney(funnel.totalTb)}</b>
            </span>
            {funnel.avgTbPerSale != null && (
              <span>
                Snitt / affär: <b style={{ color: 'var(--mint)' }}>{fmtMoney(funnel.avgTbPerSale)}</b>
              </span>
            )}
            {funnel.tbPerCall != null && (
              <span>
                TB / samtal: <b style={{ color: 'var(--tx-2)' }}>{fmtMoney(funnel.tbPerCall)}</b>
              </span>
            )}
            {funnel.tbPerContact != null && (
              <span>
                {funnel.usesAnsweredCallsFallback ? 'TB / svar:' : 'TB / kontakt:'}{' '}
                <b style={{ color: 'var(--ice)' }}>{fmtMoney(funnel.tbPerContact)}</b>
              </span>
            )}
            {funnel.contactCloseRatePct != null && (
              <span>
                {funnel.usesAnsweredCallsFallback ? 'Avslut / svar:' : 'Avslut / kontakt:'}{' '}
                <b style={{ color: 'var(--mint)' }}>{f1(funnel.contactCloseRatePct)}%</b>
              </span>
            )}
            {funnel.overallCloseRatePct != null && funnel.mode === 'full' && (
              <span>
                Total close: <b style={{ color: 'var(--tx-2)' }}>{f1(funnel.overallCloseRatePct)}%</b>
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
