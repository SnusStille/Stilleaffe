'use client';

import { useMemo } from 'react';
import { SERVICE_COLOR } from '@/components/service-mix';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import { TEAM_MAP_MIN_DAYS, TEAM_MAP_STRONG, TEAM_MAP_WEAK, buildTeamMap, type TeamMapDim, type TeamMapTone } from '@/lib/team-map';
import type { Entry } from '@/lib/types';

const TONE_LABEL: Record<TeamMapTone, string> = {
  strong: 'Styrka',
  even: 'Teamsnitt',
  weak: 'Under teamsnitt',
  none: 'Ingen registrerad än',
  thin: 'För lite underlag',
};

const DIM_COLOR: Record<string, string> = {
  sales: '#55DDE0',
  tb: '#55DDE0',
  avgTb: '#C8D4DC',
  brandkollen: SERVICE_COLOR.brandkollen,
  konsumentkollen: SERVICE_COLOR.konsumentkollen,
  bolagskollen: SERVICE_COLOR.bolagskollen,
};

function rateText(d: TeamMapDim): string {
  if (d.tone === 'thin' || d.tone === 'none') return '—';
  if (d.rate == null) return 'Ingen registrerad än';
  if (d.key === 'tb') return `${fmtMoney(d.rate)}/dag`;
  if (d.key === 'avgTb') return `${fmtMoney(d.rate)}/st`;
  return `${f1(d.rate)} st/dag`;
}

/**
 * Teamkarta: styrkor per säljare i sälj, TB, snitt-TB och tjänster.
 * Index 100 = teamets snitt per registrerad säljardag. Ingen topplista.
 */
export function TeamMapCard({
  entries,
  previousEntries,
  sellers,
  periodLabel,
}: {
  entries: Entry[];
  previousEntries: Entry[];
  sellers: { username: string; display_name: string }[];
  periodLabel: string;
}) {
  const model = useMemo(
    () =>
      buildTeamMap({
        entries,
        previousEntries,
        sellers: sellers.map((s) => ({ username: s.username, displayName: s.display_name })),
      }),
    [entries, previousEntries, sellers],
  );

  return (
    <section className="card tm-card" aria-label="Teamkarta">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <span className="ll-kicker aqua">TEAMKARTA</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Styrkor per säljare</h2>
          <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {periodLabel} · index 100 = teamets snitt per registrerad säljardag
          </p>
        </div>
        <div className="tm-legend" aria-label="Förklaring">
          <span className="tm-key strong">Styrka ≥ {TEAM_MAP_STRONG}</span>
          <span className="tm-key even">Teamsnitt</span>
          <span className="tm-key weak">Under ≤ {TEAM_MAP_WEAK}</span>
        </div>
      </div>

      {model.sellers.length === 0 ? (
        <p className="muted" style={{ fontSize: 13 }}>Ingen registrering i perioden ännu.</p>
      ) : (
        <div className="tm-rows">
          {model.sellers.map((s) => (
            <article className="tm-row" key={s.username} aria-label={s.displayName}>
              <header className="tm-row-head">
                <span className="tm-name">{s.displayName}</span>
                <span className="muted tm-days">
                  {s.sufficient ? `${fmt(s.activeDays)} registrerade dagar` : `${s.activeDays} dag${s.activeDays === 1 ? '' : 'ar'} · under ${TEAM_MAP_MIN_DAYS}`}
                </span>
                {s.consistency && (
                  <span className={`tm-chip ${s.consistency === 'even' ? 'even' : 'varied'}`}>
                    {s.consistency === 'even' ? 'Jämn' : 'Varierande'}
                  </span>
                )}
                {s.trendPct != null && (
                  <span className={`tm-chip ${s.trendPct >= 0 ? 'up' : 'down'}`}>
                    {s.trendPct >= 0 ? '+' : '−'}
                    {Math.abs(Math.round(s.trendPct * 100))} % sälj/dag mot förra
                  </span>
                )}
              </header>
              <div className="tm-dims">
                {s.dims.map((d) => (
                  <div className={`tm-dim ${d.tone}`} key={d.key} title={`${d.label}: ${rateText(d)}`}>
                    <div className="tm-dim-head">
                      <span className="tm-dim-label">
                        <span className="svc-mix-dot" style={{ background: DIM_COLOR[d.key] }} aria-hidden="true" />
                        {d.label}
                      </span>
                      <span className="tm-dim-index num">{d.index != null ? d.index : '—'}</span>
                    </div>
                    <div className="tm-bar" aria-hidden="true">
                      <span className="tm-mid" />
                      {d.index != null && <span className="tm-fill" style={{ width: `${Math.min(200, d.index) / 2}%`, background: DIM_COLOR[d.key] }} />}
                    </div>
                    <div className="tm-dim-foot">
                      <span className="muted">{rateText(d)}</span>
                      <span className="tm-tone">{TONE_LABEL[d.tone]}</span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {model.sellers.length > 0 && model.notes.length > 0 && (
        <ul className="tm-notes">
          {model.notes.map((n) => (
            <li key={n} className="muted">{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
