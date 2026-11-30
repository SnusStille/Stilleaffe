'use client';

import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import { dateLabelShort } from '@/lib/calc';
import type { CommandCenterEvent } from '@/lib/evolution-engine';

export function CommandCenterFeed({
  events,
  sellers,
}: {
  events: CommandCenterEvent[];
  sellers: { username: string; display_name: string }[];
}) {
  const [filterScope, setFilterScope] = useState<string>('all');

  const filtered = useMemo(() => {
    if (filterScope === 'all') return events;
    return events.filter((e) => e.scope === filterScope);
  }, [events, filterScope]);

  return (
    <section className="card cmd-feed-card" aria-label="Command Center Event Feed">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="ll-kicker aqua">COMMAND CENTER · HÄNDELSEFLÖDE</span>
          <h2 style={{ fontSize: 17, fontWeight: 690, marginTop: 4 }}>Viktiga skiften, milstolpar &amp; rekord</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Filtrerad signal utan brus — visar enbart verkliga målträffar, personbästa, tempoförändringar och prognosskiften.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Filtrera händelseflöde">
          <button
            type="button"
            role="tab"
            aria-selected={filterScope === 'all'}
            className={filterScope === 'all' ? 'on' : ''}
            onClick={() => setFilterScope('all')}
          >
            Alla
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterScope === 'team'}
            className={filterScope === 'team' ? 'on' : ''}
            onClick={() => setFilterScope('team')}
          >
            Hela teamet
          </button>
          {sellers.map((s) => (
            <button
              key={s.username}
              type="button"
              role="tab"
              aria-selected={filterScope === s.username}
              className={filterScope === s.username ? 'on' : ''}
              onClick={() => setFilterScope(s.username)}
            >
              {s.display_name}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-inline">
          <Icon name="activity" size={16} />
          <span>Inga större mål- eller taktskiften har triggats för valt filter i denna månad ännu.</span>
        </div>
      ) : (
        <div className="cmd-feed-list">
          {filtered.map((evt) => (
            <div key={evt.id} className={`cmd-feed-row tone-${evt.tone}`}>
              <div className="cmd-feed-dot" aria-hidden="true" />
              <div className="cmd-feed-body">
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Badge tone={evt.tone}>{evt.categoryLabel}</Badge>
                  <strong style={{ fontSize: 13.5 }}>{evt.title}</strong>
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{evt.detail}</p>
              </div>
              <div className="cmd-feed-meta num">
                <strong style={{ color: 'var(--aqua-2)', fontSize: 13 }}>{evt.metricBadge}</strong>
                <span className="muted" style={{ fontSize: 11 }}>{dateLabelShort(evt.dateIso)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
