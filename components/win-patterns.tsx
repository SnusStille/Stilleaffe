'use client';

import { Badge } from '@/components/ui';
import { dateLabel, f1, fmt, fmtMoney, MOOD_EMOJI } from '@/lib/calc';
import type { WinPatternsSummary } from '@/lib/patterns';

export function WinPatternsCard({
  patterns,
  onSelectNoteDate,
}: {
  patterns: WinPatternsSummary;
  onSelectNoteDate?: (iso: string) => void;
}) {
  if (!patterns.hasPatternData) {
    return (
      <section className="card" aria-label="Vinnarmönster och skift-DNA">
        <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker gold">Vinnarmönster &amp; Skift-DNA</span>
            <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>Vad som faktiskt driver dina bästa dagar</h2>
            <p style={{ fontSize: 12.5, color: 'var(--mu)', marginTop: 4 }}>
              Lägg till taggar (t.ex. <em>ny kund</em>, <em>tidig start</em>), humör eller produktuppdelning när du loggar en dag för att se korrelationer och TB per affär här.
            </p>
          </div>
          <Badge tone="gold">Låses upp automatiskt</Badge>
        </div>
      </section>
    );
  }

  const { tagImpacts, moodImpacts, ratingComparison, productUnitEconomics, recentNotes, baselineAvgSales } = patterns;

  return (
    <section className="card" aria-label="Vinnarmönster och skift-DNA">
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker gold">Vinnarmönster &amp; Skift-DNA</span>
          <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
            Mönster från taggar, energi &amp; produkt-TB
          </h2>
        </div>
        <Badge>Snittbas: {f1(baselineAvgSales)} sälj/dag ({patterns.totalDays} dgr)</Badge>
      </div>

      <div className="ll-patterns-grid">
        {/* Column 1: Tag lift & Mood energy */}
        <div className="ll-pattern-col">
          <div className="ll-kicker" style={{ marginBottom: 8 }}>Taggar &amp; Energi</div>

          {tagImpacts.length > 0 ? (
            <div className="ll-kv-list" style={{ marginBottom: moodImpacts.length || ratingComparison ? 14 : 0 }}>
              {tagImpacts.slice(0, 4).map((t) => (
                <div key={t.tag} className="ll-kv">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="ll-tag-chip">#{t.tag}</span>
                    <small style={{ color: 'var(--mu)' }}>{t.count} dgr</small>
                  </span>
                  <b style={{ color: t.liftPct >= 10 ? 'var(--mint)' : t.liftPct <= -10 ? 'var(--amber)' : 'var(--tx)' }}>
                    {f1(t.avgSales)} st ({t.liftPct >= 0 ? `+${t.liftPct}%` : `${t.liftPct}%`})
                  </b>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--mu)', marginBottom: 12 }}>
              Taggar visas så snart samma tagg loggats minst 2 dagar.
            </p>
          )}

          {moodImpacts.length > 0 && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              {moodImpacts.slice(0, 4).map((m) => (
                <span key={m.mood} className="ll-badge-pill" title={`${m.count} dagar · snitt ${fmtMoney(m.avgTb)} TB`}>
                  <span>{m.emoji}</span>
                  <span>{m.label}:</span>
                  <strong style={{ color: 'var(--tx)' }}>{f1(m.avgSales)} st</strong>
                </span>
              ))}
            </div>
          )}

          {ratingComparison && (
            <div style={{ fontSize: 12, color: 'var(--tx-2)', marginTop: 10 }}>
              Dagar med betyg 4–5 ger i snitt{' '}
              <b style={{ color: ratingComparison.diffPct >= 0 ? 'var(--mint)' : 'var(--amber)' }}>
                {f1(ratingComparison.highAvgSales)} sälj
              </b>{' '}
              mot {f1(ratingComparison.lowAvgSales)} på övriga (
              {ratingComparison.diffPct >= 0 ? `+${ratingComparison.diffPct}%` : `${ratingComparison.diffPct}%`}).
            </div>
          )}
        </div>

        {/* Column 2: Product unit TB & Recent shift notes */}
        <div className="ll-pattern-col ll-pattern-divider">
          {(productUnitEconomics.brandAvgTb != null || productUnitEconomics.konsAvgTb != null) && (
            <div style={{ marginBottom: recentNotes.length ? 16 : 0 }}>
              <div className="ll-kicker ice" style={{ marginBottom: 8 }}>Snitt-TB per affär</div>
              <div className="ll-kv-list">
                <div className="ll-kv">
                  <span>Brandkollen ({fmt(productUnitEconomics.brandDeals)} st)</span>
                  <b style={{ color: 'var(--mint)' }}>
                    {productUnitEconomics.brandAvgTb != null ? `${fmtMoney(productUnitEconomics.brandAvgTb)} / affär` : '—'}
                  </b>
                </div>
                <div className="ll-kv">
                  <span>Konsumentkollen ({fmt(productUnitEconomics.konsDeals)} st)</span>
                  <b style={{ color: 'var(--ice)' }}>
                    {productUnitEconomics.konsAvgTb != null ? `${fmtMoney(productUnitEconomics.konsAvgTb)} / affär` : '—'}
                  </b>
                </div>
              </div>
            </div>
          )}

          {recentNotes.length > 0 && (
            <div>
              <div className="ll-kicker" style={{ marginBottom: 8 }}>Senaste skiftnoteringar</div>
              <div className="ll-notes-list">
                {recentNotes.slice(0, 3).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    disabled={!onSelectNoteDate}
                    onClick={() => onSelectNoteDate?.(n.entry_date)}
                    className={`ll-note-row${onSelectNoteDate ? ' clickable' : ''}`}
                  >
                    <div className="row-between" style={{ gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 650, color: 'var(--tx)' }}>
                        {n.mood ? `${MOOD_EMOJI[n.mood] || ''} ` : ''}
                        {dateLabel(n.entry_date)}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 650, color: 'var(--mint)' }}>
                        {fmt(n.sales)} st · {fmtMoney(n.tb_sek)}
                      </span>
                    </div>
                    {n.note && (
                      <p style={{ fontSize: 12, color: 'var(--tx-2)', margin: '4px 0 0', textAlign: 'left', lineHeight: 1.4 }}>
                        {n.note}
                      </p>
                    )}
                    {n.tags.length > 0 && (
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                        {n.tags.slice(0, 3).map((t) => (
                          <span key={t} className="ll-tag-chip">#{t}</span>
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
