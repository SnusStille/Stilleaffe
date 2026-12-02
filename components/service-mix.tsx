'use client';

import { useMemo } from 'react';
import { dateLabel, fmt, fmtMoney, productSplit } from '@/lib/calc';
import { computeServiceRecords } from '@/lib/records';
import { SERVICE_KEYS, SERVICE_LABEL, avgTbPerUnit, serviceTotals, type ServiceKey } from '@/lib/services';
import type { Entry } from '@/lib/types';

/** Platinum-palett för tjänsterna. Samma färger används i ProductMixPro. */
export const SERVICE_COLOR: Record<ServiceKey | 'unsplit', string> = {
  brandkollen: '#55DDE0',
  konsumentkollen: '#3b82f6',
  bolagskollen: '#C8D4DC',
  unsplit: '#64748b',
};

/**
 * Kompakt produktfördelning: en rad per tjänst med andel, antal och snitt-TB.
 * Visar endast registrerade siffror. Historik utan delning hamnar i "Ej uppdelat".
 */
export function ServiceMixStrip({ entries, title, caption }: { entries: Entry[]; title: string; caption?: string }) {
  const model = useMemo(() => {
    const totals = serviceTotals(entries);
    const split = productSplit(entries);
    const totalSales = entries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const rows = [
      ...SERVICE_KEYS.map((k) => ({
        key: k as ServiceKey | 'unsplit',
        label: SERVICE_LABEL[k],
        sales: totals[k].sales,
        avg: avgTbPerUnit(totals[k].sales, totals[k].tb),
      })),
      { key: 'unsplit' as const, label: 'Ej uppdelat', sales: split.unsplitSales, avg: null },
    ];
    return { rows, totalSales, hasUnsplit: split.unsplitSales > 0 };
  }, [entries]);

  return (
    <section className="card svc-mix" aria-label={title}>
      <div className="row-between" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker aqua">PRODUKTFÖRDELNING</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{title}</h2>
        </div>
        {caption && <span className="muted num" style={{ fontSize: 11.5 }}>{caption}</span>}
      </div>

      {model.totalSales === 0 ? (
        <p className="muted" style={{ fontSize: 13 }}>Ingen försäljning registrerad i perioden ännu.</p>
      ) : (
        <div className="svc-mix-rows">
          {model.rows
            .filter((r) => r.key !== 'unsplit' || r.sales > 0)
            .map((r) => {
              const share = model.totalSales > 0 ? Math.round((r.sales / model.totalSales) * 100) : 0;
              return (
                <div className="svc-mix-row" key={r.key}>
                  <div className="svc-mix-name">
                    <span className="svc-mix-dot" style={{ background: SERVICE_COLOR[r.key] }} aria-hidden="true" />
                    <span>{r.label}</span>
                  </div>
                  <div className="svc-mix-bar" aria-hidden="true">
                    <span style={{ width: `${share}%`, background: SERVICE_COLOR[r.key] }} />
                  </div>
                  <div className="svc-mix-figs num">
                    <b>{fmt(r.sales)}</b>
                    <span className="muted"> st · {share}%</span>
                    {r.avg != null && <span className="muted svc-mix-avg"> · {fmtMoney(r.avg)}/st</span>}
                  </div>
                </div>
              );
            })}
          {model.hasUnsplit && (
            <p className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
              Registreringar utan produktuppdelning visas som Ej uppdelat och tilldelas ingen tjänst i efterhand.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export type SellerRef = { username: string; display_name: string };

/**
 * Jämförelse per säljare och tjänst för perioden. Bästa värde per tjänst markeras.
 * Teamets totalsumma visas sist.
 */
export function ServiceBySellerTable({ sellers, entries }: { sellers: SellerRef[]; entries: Entry[] }) {
  const rows = useMemo(() => {
    const out = sellers.map((s) => {
      const mine = entries.filter((e) => e.seller_username === s.username);
      const totals = serviceTotals(mine);
      const split = productSplit(mine);
      const sales = mine.reduce((acc, e) => acc + Number(e.sales || 0), 0);
      return {
        username: s.username,
        name: s.display_name,
        sales,
        services: SERVICE_KEYS.map((k) => ({
          key: k,
          sales: totals[k].sales,
          avg: avgTbPerUnit(totals[k].sales, totals[k].tb),
        })),
        unsplit: split.unsplitSales,
      };
    });
    return out.sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name, 'sv'));
  }, [sellers, entries]);

  const team = useMemo(() => {
    const totals = serviceTotals(entries);
    const split = productSplit(entries);
    return {
      sales: entries.reduce((acc, e) => acc + Number(e.sales || 0), 0),
      services: SERVICE_KEYS.map((k) => ({ key: k, sales: totals[k].sales, avg: avgTbPerUnit(totals[k].sales, totals[k].tb) })),
      unsplit: split.unsplitSales,
    };
  }, [entries]);

  // Bästa säljare per tjänst (högst antal, endast om minst två säljare har sålt i tjänsten).
  const bestByService = SERVICE_KEYS.reduce<Record<ServiceKey, string | null>>((acc, k) => {
    const withSales = rows.map((r) => ({ u: r.username, v: r.services.find((s) => s.key === k)?.sales ?? 0 })).filter((x) => x.v > 0);
    const max = withSales.reduce((m, x) => Math.max(m, x.v), 0);
    const leaders = withSales.filter((x) => x.v === max);
    acc[k] = withSales.length >= 2 && leaders.length === 1 ? leaders[0].u : null;
    return acc;
  }, { brandkollen: null, konsumentkollen: null, bolagskollen: null });

  if (rows.length === 0) return null;

  return (
    <section className="card svc-table-card" aria-label="Säljare och tjänst">
      <div className="row-between" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker ice">PER SÄLJARE</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Säljare och tjänst</h2>
        </div>
        <span className="muted" style={{ fontSize: 11.5 }}>Sälj och snitt-TB per tjänst · bäst i respektive tjänst markeras</span>
      </div>
      <div className="svc-table-wrap">
        <table className="svc-table num">
          <thead>
            <tr>
              <th scope="col">Säljare</th>
              {SERVICE_KEYS.map((k) => (
                <th scope="col" key={k}>{SERVICE_LABEL[k]}</th>
              ))}
              <th scope="col">Ej uppdelat</th>
              <th scope="col">Totalt</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.username}>
                <th scope="row">{r.name}</th>
                {r.services.map((s) => (
                  <td key={s.key} className={bestByService[s.key] === r.username ? 'is-best' : ''}>
                    {s.sales > 0 ? (
                      <>
                        <b>{fmt(s.sales)}</b>
                        {s.avg != null && <span className="muted svc-table-avg"> · {fmtMoney(s.avg)}</span>}
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                ))}
                <td className="muted">{r.unsplit > 0 ? fmt(r.unsplit) : '—'}</td>
                <td><b>{fmt(r.sales)}</b></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Teamet</th>
              {team.services.map((s) => (
                <td key={s.key}>
                  {s.sales > 0 ? (
                    <>
                      <b>{fmt(s.sales)}</b>
                      {s.avg != null && <span className="muted svc-table-avg"> · {fmtMoney(s.avg)}</span>}
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              ))}
              <td className="muted">{team.unsplit > 0 ? fmt(team.unsplit) : '—'}</td>
              <td><b>{fmt(team.sales)}</b></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/**
 * Personliga rekord per tjänst: bästa dag i antal, högsta snitt-TB för en dag och totalt.
 * Tomma värden visas som "Ingen registrerad än", aldrig som 0.
 */
export function ServiceRecordsCard({ entries, title = 'Dina rekord per tjänst' }: { entries: Entry[]; title?: string }) {
  const records = useMemo(() => computeServiceRecords(entries), [entries]);
  const hasAny = records.some((r) => r.lifetimeUnits > 0);

  return (
    <section className="card svc-records" aria-label={title}>
      <div style={{ marginBottom: 12 }}>
        <span className="ll-kicker aqua">REKORD</span>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{title}</h2>
      </div>
      {!hasAny ? (
        <p className="muted" style={{ fontSize: 13 }}>Inga rekord ännu. De räknas från dina registrerade affärer.</p>
      ) : (
        <div className="svc-rec-list">
          {records.map((r) => (
            <div className="svc-rec-row" key={r.service}>
              <div className="svc-mix-name">
                <span className="svc-mix-dot" style={{ background: SERVICE_COLOR[r.service] }} aria-hidden="true" />
                <span>{r.label}</span>
              </div>
              {r.lifetimeUnits === 0 ? (
                <span className="muted" style={{ fontSize: 12.5 }}>Ingen registrerad än</span>
              ) : (
                <>
                  <div className="svc-rec-cell">
                    <span className="svc-rec-lbl">Bästa dag</span>
                    <b className="num">{r.bestDay ? `${fmt(r.bestDay.units)} st` : '—'}</b>
                    {r.bestDay && <span className="muted svc-rec-date">{dateLabel(r.bestDay.entry_date)}</span>}
                  </div>
                  <div className="svc-rec-cell">
                    <span className="svc-rec-lbl">Högst snitt-TB</span>
                    <b className="num">{r.bestAvgTb ? `${fmtMoney(r.bestAvgTb.avg)}/st` : '—'}</b>
                    {r.bestAvgTb ? (
                      <span className="muted svc-rec-date">{dateLabel(r.bestAvgTb.entry_date)}</span>
                    ) : (
                      <span className="muted svc-rec-date">Kräver {'>'}1 st samma dag</span>
                    )}
                  </div>
                  <div className="svc-rec-cell">
                    <span className="svc-rec-lbl">Totalt</span>
                    <b className="num">{fmt(r.lifetimeUnits)} st</b>
                    {r.lifetimeAvgTb != null && <span className="muted svc-rec-date">snitt {fmtMoney(r.lifetimeAvgTb)}/st</span>}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
