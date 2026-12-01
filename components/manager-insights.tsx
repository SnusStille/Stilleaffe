'use client';

import { Icon, type IconName } from '@/components/icons';
import type { ManagerFeedItem } from '@/lib/manager-insights';

/**
 * Manager Intelligence-panel — renderar den prioriterade insiktsfeeden.
 * Ren presentationskomponent; all beräkning sker i lib/manager-insights.ts
 * (befintliga testade motorer). Endast för manager-rollen.
 */

const TONE_ICON: Record<ManagerFeedItem['tone'], IconName> = {
  good: 'trend',
  warn: 'alert-circle',
  info: 'info',
};

export function ManagerInsightsPanel({
  items,
  title = 'Chefsinsikter',
  subtitle,
}: {
  items: ManagerFeedItem[];
  title?: string;
  subtitle?: string;
}) {
  if (!items.length) {
    return (
      <section className="card mgr-insights" aria-label={title}>
        <div className="mgr-insights-head">
          <span className="ll-kicker ice">{title.toUpperCase()}</span>
        </div>
        <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
          Inga avvikelser eller mönster att rapportera just nu — teamet utvecklas inom normala ramar enligt registrerad data.
        </p>
      </section>
    );
  }

  return (
    <section className="card mgr-insights" aria-label={title}>
      <div className="mgr-insights-head">
        <span className="ll-kicker ice">{title.toUpperCase()}</span>
        {subtitle ? <span className="muted num" style={{ fontSize: 11.5 }}>{subtitle}</span> : null}
      </div>
      <ul className="mgr-insights-list">
        {items.map((item) => (
          <li key={item.id} className={`mgr-insight tone-${item.tone}`}>
            <span className="mgr-insight-ic" aria-hidden="true">
              <Icon name={TONE_ICON[item.tone]} size={13} />
            </span>
            <div className="mgr-insight-body">
              <div className="mgr-insight-top">
                <strong>{item.title}</strong>
                <span className={`mgr-insight-label tone-${item.tone}`}>{item.label}</span>
              </div>
              <p>{item.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
