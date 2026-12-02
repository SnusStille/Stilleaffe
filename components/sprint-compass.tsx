'use client';

import { Badge, Progress } from '@/components/ui';
import { SERVICE_LABEL } from '@/lib/services';
import { Icon } from '@/components/icons';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { ShiftCompass, WeeklySprint } from '@/lib/compass';

export function SprintCompassCard({
  sprint,
  compass,
  canEdit,
  onSelectDay,
  onCopyStandup,
}: {
  sprint: WeeklySprint;
  compass: ShiftCompass;
  canEdit: boolean;
  onSelectDay: (iso: string) => void;
  onCopyStandup: () => void;
}) {
  const focusCell = (() => {
    if (compass.strongerProduct && compass.productDeltaKr != null && compass.productDeltaKr >= 25) {
      const name = compass.strongerProduct ? SERVICE_LABEL[compass.strongerProduct] : 'Tjänst';
      return {
        label: 'Produkt-TB',
        value: `${name} +${fmtMoney(compass.productDeltaKr)}`,
        sub: 'Mer TB per affär i snitt',
      };
    }
    if (compass.weekdayDeltaPct != null && compass.weekdayAvgSales != null) {
      return {
        label: `Snitt ${compass.weekdayLabel}`,
        value: `${f1(compass.weekdayAvgSales)} sälj`,
        sub:
          compass.weekdayDeltaPct > 0
            ? `+${compass.weekdayDeltaPct}% mot övriga dagar`
            : compass.weekdayDeltaPct < 0
              ? `${compass.weekdayDeltaPct}% mot övriga dagar`
              : 'På linje med ditt snitt',
      };
    }
    return {
      label: 'Veckotempo',
      value:
        sprint.neededPerDay === 0
          ? 'Mål nått'
          : sprint.neededPerDay != null
            ? `${f1(sprint.neededPerDay)} / dag`
            : `${fmt(Math.max(0, sprint.target - sprint.weekSales))} kvar`,
      sub: `${sprint.hitDays} av 5 dagar på mål`,
    };
  })();

  return (
    <section className="card ll-compass-card" aria-label="Veckosprint och Dagens säljkompass">
      <div className="ll-compass-split">
        {/* Left: Mon-Fri Weekly Sprint */}
        <div className="ll-sprint-col">
          <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div>
              <span className="ll-kicker ice">Veckosprint · Mån–Fre</span>
              <div style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
                {fmt(sprint.weekSales)}{' '}
                <span style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>
                  / {fmt(sprint.target)} sälj
                </span>
              </div>
            </div>
            <Badge tone={sprint.pct >= 100 ? 'mint' : 'ice'}>{sprint.pct}%</Badge>
          </div>

          <div style={{ marginTop: 10 }}>
            <Progress value={sprint.pct} tone="ice" />
          </div>

          <div className="ll-sprint-days" role="group" aria-label="Veckans arbetsdagar">
            {sprint.days.map((d) => {
              const title =
                d.sales != null
                  ? `${d.label} (${d.iso}): ${fmt(d.sales)} sälj · ${fmtMoney(d.tb)}`
                  : d.status === 'holiday'
                    ? `${d.label} (${d.iso}): Helgdag`
                    : `${d.label} (${d.iso}): Ej registrerat`;
              const clickable = canEdit && d.isWorkday && !d.isFuture;
              return (
                <button
                  key={d.iso}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onSelectDay(d.iso)}
                  title={title}
                  className={`ll-sprint-day status-${d.status}${clickable ? ' clickable' : ''}`}
                >
                  <span className="sd-lbl">{d.label}</span>
                  <span className="sd-val">{d.sales != null ? fmt(d.sales) : d.status === 'holiday' ? '—' : '·'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Actionable Shift Compass */}
        <div className="ll-compass-col">
          <div className="row-between" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="ll-kicker aqua">Dagens Säljkompass</span>
              <div style={{ fontSize: 15, fontWeight: 650, marginTop: 2 }}>
                {compass.neededSalesToday === 0
                  ? 'Månadsmålet är redan nått'
                  : `Riktpunkt: ${fmt(compass.neededSalesToday || 0)} sälj idag`}
              </div>
            </div>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onCopyStandup}>
              <Icon name="copy" size={13} /> Avstämning
            </button>
          </div>

          <div className="ll-compass-metrics">
            <div className="ll-compass-cell">
              <span className="ll-strip-label">Samtalsbudget</span>
              <span className="ll-compass-val">
                {compass.estimatedCallsToday != null ? `~${fmt(compass.estimatedCallsToday)} samtal` : '—'}
              </span>
              <span className="ll-strip-sub">
                {compass.historicalAnswerRatePct != null && compass.historicalCloseRatePct != null
                  ? `${compass.historicalAnswerRatePct}% svar · ${compass.historicalCloseRatePct}% avslut`
                  : compass.callsSampleDays > 0
                    ? `Bygger underlag (${compass.callsSampleDays}/3 dgr)`
                    : 'Logga samtal för kalkyl'}
              </span>
            </div>

            <div className="ll-compass-cell">
              <span className="ll-strip-label">Dagens TB-takt</span>
              <span className="ll-compass-val">
                {compass.neededTbToday != null && compass.neededTbToday > 0
                  ? fmtMoney(compass.neededTbToday)
                  : 'Uppnått'}
              </span>
              <span className="ll-strip-sub">
                {compass.estimatedContactsToday != null && compass.estimatedContactsToday > 0
                  ? `≈ ${fmt(compass.estimatedContactsToday)} kontakter behövs`
                  : `Dagsmål ${fmt(sprint.dailyTarget)} st/dag`}
              </span>
            </div>

            <div className="ll-compass-cell">
              <span className="ll-strip-label">{focusCell.label}</span>
              <span className="ll-compass-val">{focusCell.value}</span>
              <span className="ll-strip-sub">{focusCell.sub}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
