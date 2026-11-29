'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui';
import { fmt } from '@/lib/calc';
import { buildDailySalesRhythm, type DailyRhythmSlot } from '@/lib/analytics';
import type { Entry } from '@/lib/types';

function stockholmHourNow(): number | null {
  try {
    const h = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Stockholm',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const n = Number(h);
    return Number.isFinite(n) ? (n === 24 ? 0 : n) : null;
  } catch {
    return null;
  }
}

export function DailySalesRhythmCard({
  todayEntries,
  periodEntries,
  teamTodayEntries,
  teamPeriodEntries,
  periodLabel,
  subjectLabel = 'Jag',
  isManager = false,
}: {
  todayEntries: Pick<Entry, 'entry_date' | 'sales' | 'hourly_sales'>[];
  periodEntries: Pick<Entry, 'entry_date' | 'sales' | 'hourly_sales'>[];
  teamTodayEntries?: Pick<Entry, 'entry_date' | 'sales' | 'hourly_sales'>[];
  teamPeriodEntries?: Pick<Entry, 'entry_date' | 'sales' | 'hourly_sales'>[];
  periodLabel: string;
  subjectLabel?: string;
  isManager?: boolean;
}) {
  const hasTeamOption = Boolean(teamPeriodEntries && teamPeriodEntries.length > 0);
  const [scope, setScope] = useState<'personal' | 'team'>(isManager ? 'team' : 'personal');

  const activeTodayEntries = scope === 'team' && teamTodayEntries ? teamTodayEntries : todayEntries;
  const activePeriodEntries = scope === 'team' && teamPeriodEntries ? teamPeriodEntries : periodEntries;

  const todayHasHourly = useMemo(
    () => buildDailySalesRhythm({ entries: activeTodayEntries }).hasHourlyData,
    [activeTodayEntries],
  );
  const periodHasHourly = useMemo(
    () => buildDailySalesRhythm({ entries: activePeriodEntries }).hasHourlyData,
    [activePeriodEntries],
  );

  const [windowMode, setWindowMode] = useState<'today' | 'period'>(() =>
    todayHasHourly ? 'today' : periodHasHourly ? 'period' : 'today',
  );
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const [nowHour, setNowHour] = useState<number | null>(null);

  useEffect(() => {
    setNowHour(stockholmHourNow());
  }, []);

  const rhythm = useMemo(
    () =>
      buildDailySalesRhythm({
        entries: windowMode === 'today' ? activeTodayEntries : activePeriodEntries,
      }),
    [windowMode, activeTodayEntries, activePeriodEntries],
  );

  const inspectedSlot: DailyRhythmSlot | null = useMemo(() => {
    if (hoverHour != null) return rhythm.slots.find((s) => s.hour === hoverHour) || null;
    return rhythm.peakSlot;
  }, [hoverHour, rhythm.slots, rhythm.peakSlot]);

  return (
    <section className="card ll-rhythm-card" aria-label="Daily Sales Rhythm">
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker ice">
            <span className="live-dot" style={{ background: 'var(--ice)', boxShadow: '0 0 10px rgba(56, 189, 248, 0.7)' }} />
            Daily Sales Rhythm
          </span>
          <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 4, letterSpacing: '-0.02em' }}>
            När sälj sker under arbetsdagen
          </h2>
        </div>

        <div className="row" style={{ gap: 8 }}>
          {hasTeamOption && (
            <div className="segmented" role="group" aria-label="Välj säljare eller lag">
              <button
                type="button"
                className={scope === 'personal' ? 'on' : ''}
                onClick={() => {
                  setScope('personal');
                  setHoverHour(null);
                }}
              >
                {subjectLabel}
              </button>
              <button
                type="button"
                className={scope === 'team' ? 'on' : ''}
                onClick={() => {
                  setScope('team');
                  setHoverHour(null);
                }}
              >
                Lag
              </button>
            </div>
          )}

          <div className="segmented" role="group" aria-label="Tidsfönster">
            <button
              type="button"
              className={windowMode === 'today' ? 'on' : ''}
              onClick={() => {
                setWindowMode('today');
                setHoverHour(null);
              }}
            >
              Idag
            </button>
            <button
              type="button"
              className={windowMode === 'period' ? 'on' : ''}
              onClick={() => {
                setWindowMode('period');
                setHoverHour(null);
              }}
            >
              {periodLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Chronum-inspired Clean Horizontal Workday Timeline */}
      <div className="ll-tl-stage">
        <div
          className="ll-tl-grid"
          style={{ gridTemplateColumns: `repeat(${rhythm.slots.length}, minmax(0, 1fr))` }}
          role="list"
          aria-label="Timvis försäljningstidslinje"
        >
          {rhythm.slots.map((slot) => {
            const active = hoverHour === slot.hour;
            const isNow = windowMode === 'today' && nowHour === slot.hour;
            const cls = [
              'll-tl-bar',
              slot.sales > 0 ? (slot.isPeak ? 'peak' : 'has-sales') : slot.observed && slot.calls > 0 ? 'calls-only' : 'empty',
              active ? 'active' : '',
            ].filter(Boolean).join(' ');
            const tip = slot.observed
              ? `kl ${slot.rangeLabel} · ${fmt(slot.sales)} sälj${slot.calls > 0 ? ` · ${fmt(slot.calls)} samtal` : ''}`
              : `kl ${slot.rangeLabel} · Ingen aktivitet loggad`;

            return (
              <button
                key={slot.hour}
                type="button"
                role="listitem"
                className={`ll-tl-col${active ? ' active' : ''}`}
                title={tip}
                aria-label={tip}
                onMouseEnter={() => setHoverHour(slot.hour)}
                onMouseLeave={() => setHoverHour(null)}
                onFocus={() => setHoverHour(slot.hour)}
                onBlur={() => setHoverHour(null)}
                onClick={() => setHoverHour((prev) => (prev === slot.hour ? null : slot.hour))}
              >
                <span className="ll-tl-plot">
                  {slot.sales > 0 && (
                    <span className={`ll-tl-val${slot.isPeak ? ' peak' : ''}`}>
                      {fmt(slot.sales)}
                    </span>
                  )}
                  <span
                    className={cls}
                    style={slot.heightPct > 0 ? { height: `${slot.heightPct}%` } : undefined}
                  />
                </span>
                <span className={`ll-tl-axis${isNow ? ' now' : ''}`} />
                <span className={`ll-tl-hr${slot.isPeak ? ' peak' : ''}${isNow ? ' now' : ''}`}>
                  {slot.hourLabel}
                  {isNow && <span className="ll-tl-now-dot" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quiet Inline Inspector Line */}
        <div className="ll-tl-inspector">
          {rhythm.hasHourlyData && inspectedSlot ? (
            <>
              <Badge tone={inspectedSlot.isPeak ? 'mint' : inspectedSlot.sales > 0 ? 'ice' : 'default'}>
                kl {inspectedSlot.rangeLabel}
              </Badge>
              <span className="ll-tl-ins-text">
                {inspectedSlot.sales > 0 ? (
                  <>
                    <b>{fmt(inspectedSlot.sales)} sälj</b> ({inspectedSlot.sharePct}% av tidslinjen)
                    {inspectedSlot.calls > 0
                      ? ` · ${fmt(inspectedSlot.calls)} samtal (${Math.round((inspectedSlot.sales / inspectedSlot.calls) * 100)}%)`
                      : ''}
                  </>
                ) : inspectedSlot.observed && inspectedSlot.calls > 0 ? (
                  <>{fmt(inspectedSlot.calls)} samtal · 0 avslut</>
                ) : (
                  'Ingen loggad aktivitet denna timme'
                )}
              </span>
            </>
          ) : (
            <span className="ll-tl-empty-note">
              Timstämplar loggas automatiskt när sälj registreras via <b>+1 sälj</b>, dagens logg eller HeroBase03.
            </span>
          )}
        </div>
      </div>

      {/* Minimal 3-metric footer */}
      <div className="ll-card-foot">
        <div>
          <div className="ll-card-foot-label">Topptimme</div>
          <div className="ll-card-foot-val" style={rhythm.peakSlot ? { color: 'var(--mint)' } : undefined}>
            {rhythm.peakSlot ? rhythm.peakSlot.rangeLabel : '—'}
          </div>
        </div>
        <div>
          <div className="ll-card-foot-label">Dagsrytm (FM / EM)</div>
          <div className="ll-card-foot-val">
            {rhythm.hasHourlyData
              ? `FM ${rhythm.morningPct}% · EM ${rhythm.afternoonPct}%`
              : '—'}
          </div>
          {rhythm.hasHourlyData && (
            <div className="ll-tl-split-rail" aria-hidden="true">
              <i className="fm" style={{ width: `${rhythm.morningPct}%` }} />
              <i className="em" style={{ width: `${rhythm.afternoonPct}%` }} />
            </div>
          )}
        </div>
        <div>
          <div className="ll-card-foot-label">Timstämplade sälj</div>
          <div className="ll-card-foot-val">
            {rhythm.hasHourlyData
              ? `${fmt(rhythm.totalSalesInTimeline)} / ${fmt(rhythm.totalLoggedSales)} st`
              : 'Väntar'}
          </div>
        </div>
      </div>
    </section>
  );
}
