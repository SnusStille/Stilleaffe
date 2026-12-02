'use client';

import { useMemo, useState } from 'react';
import { SERVICE_COLOR } from '@/components/service-mix';
import { fmt, fmtMoney, monthLabel, previousMonthKey } from '@/lib/calc';
import { buildServiceIntelligence, type ServiceObservation } from '@/lib/service-intelligence';
import type { Entry } from '@/lib/types';

const TONE_LABEL: Record<ServiceObservation['tone'], string> = {
  good: 'Styrka',
  info: 'Mönster',
  warn: 'Att se över',
};

const pctOf = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)} %`);

/**
 * Chefens tjänsteintelligens: Brandkollen, Konsumentkollen och Bolagskollen
 * jämförda för vald månad mot föregående månad, med filter per säljare.
 * Visas endast för chefer. All data kommer från registrerade sales_entries.
 */
export function ServiceIntelligenceCard({
  entries,
  sellers,
  monthKey,
}: {
  entries: Entry[];
  sellers: { username: string; display_name: string }[];
  monthKey: string;
}) {
  const [seller, setSeller] = useState<string>('team');
  const prevKey = previousMonthKey(monthKey);

  const model = useMemo(() => {
    const scoped = seller === 'team' ? entries : entries.filter((e) => e.seller_username === seller);
    return buildServiceIntelligence({
      current: scoped.filter((e) => e.entry_date.startsWith(monthKey)),
      previous: scoped.filter((e) => e.entry_date.startsWith(prevKey)),
    });
  }, [entries, seller, monthKey, prevKey]);

  const scopeLabel = seller === 'team' ? 'Teamet' : sellers.find((s) => s.username === seller)?.display_name || seller;
  const monthName = monthLabel(monthKey, 'short');

  return (
    <section className="card svi-card" aria-label="Tjänsteintelligens">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="ll-kicker aqua">TJÄNSTEINTELLIGENS</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Tre produkter, en jämförelse</h2>
          <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {scopeLabel} · {monthName} mot {monthLabel(prevKey, 'short')}
          </p>
        </div>
        <div className="svi-filter" role="group" aria-label="Filtrera på säljare">
          <button type="button" className={`chip-btn ${seller === 'team' ? 'on' : ''}`} aria-pressed={seller === 'team'} onClick={() => setSeller('team')}>
            Team
          </button>
          {sellers.map((s) => (
            <button
              key={s.username}
              type="button"
              className={`chip-btn ${seller === s.username ? 'on' : ''}`}
              aria-pressed={seller === s.username}
              onClick={() => setSeller(s.username)}
            >
              {s.display_name}
            </button>
          ))}
        </div>
      </div>

      {model.totals.sales === 0 ? (
        <p className="muted" style={{ fontSize: 13 }}>
          Ingen försäljning registrerad i {monthLabel(monthKey)} ännu.
        </p>
      ) : (
        <>
          <div className="svi-tiles">
            {model.rows.map((r) => {
              const share = r.shareOfSales ?? 0;
              const trend =
                r.salesDeltaPct != null
                  ? `${r.salesDeltaPct >= 0 ? '+' : '−'}${Math.abs(Math.round(r.salesDeltaPct * 100))} % mot ${monthLabel(prevKey, 'short')}`
                  : r.sales === 0 && r.prevSales === 0
                    ? 'Ingen försäljning i tjänsten än'
                    : 'För lite underlag för trend';
              const trendTone = r.salesDeltaPct == null ? '' : r.salesDeltaPct >= 0 ? 'up' : 'down';
              return (
                <article key={r.key} className="svi-tile" aria-label={r.label}>
                  <div className="svi-tile-head">
                    <span className="svc-mix-dot" style={{ background: SERVICE_COLOR[r.key] }} aria-hidden="true" />
                    <span className="svi-tile-name">{r.label}</span>
                  </div>
                  <div className="svi-tile-sales num">
                    <b>{fmt(r.sales)}</b> <span className="muted">st</span>
                    <span className="muted svi-tile-share"> · {pctOf(r.shareOfSales)} av sälj</span>
                  </div>
                  <div className="svc-mix-bar svi-bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(share * 100)}%`, background: SERVICE_COLOR[r.key] }} />
                  </div>
                  <div className="svi-tile-tb">
                    <span className="muted">TB</span>{' '}
                    <b className="num">{r.tbKnownSales > 0 ? fmtMoney(r.tb) : 'Ingen registrerad än'}</b>
                  </div>
                  <div className="svi-tile-tb">
                    <span className="muted">Snitt-TB</span>{' '}
                    <b className="num">{r.avgTb != null ? `${fmtMoney(r.avgTb)}/st` : 'Ingen registrerad än'}</b>
                  </div>
                  <div className={`svi-trend ${trendTone}`}>{trend}</div>
                </article>
              );
            })}
          </div>

          {model.observations.length > 0 && (
            <ul className="svi-obs" aria-label="Observationer">
              {model.observations.map((o) => (
                <li key={o.id} className={`svi-obs-item ${o.tone}`}>
                  <div className="svi-obs-head">
                    <span className={`svi-obs-tag ${o.tone}`}>{TONE_LABEL[o.tone]}</span>
                    <b>{o.title}</b>
                  </div>
                  <p className="svi-obs-line">
                    <span className="muted">Underlag:</span> {o.evidence}
                  </p>
                  <p className="svi-obs-line">
                    <span className="muted">Varför:</span> {o.why}
                  </p>
                  <p className="svi-obs-line">
                    <span className="muted">Åtgärd:</span> {o.action}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <p className="muted svi-foot">
            Totalt {fmt(model.totals.sales)} sälj{model.totals.unsplitSales > 0 ? `, varav ${fmt(model.totals.unsplitSales)} ej uppdelade` : ''}.
            Snitt-TB räknas bara på sålda enheter där TB är registrerad.
          </p>
        </>
      )}
    </section>
  );
}
