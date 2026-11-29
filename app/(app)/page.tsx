'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { EfficiencyChartPro, ProductMixPro, SalesTrendPro } from '@/components/charts-pro';
import { WeeklyRecap } from '@/components/weekly-recap';
import { TeamPulse } from '@/components/team-pulse';
import { WeekStrip } from '@/components/week-strip';
import { OpenDays } from '@/components/open-days';
import {
  DEFAULT_GOALS,
  downloadText,
  fmt,
  fmtMoney,
  todayISO,
} from '@/lib/calc';
import {
  buildPeriodAnalysis,
  buildPeriodSeries,
  comparePeriod,
  defaultPeriodSelection,
  stepPeriod,
  type PeriodMode,
  type PeriodSelection,
} from '@/lib/period';
import { smartGoalEngine } from '@/lib/missions';
import type { Entry } from '@/lib/types';

const PERIOD_TABS: { mode: PeriodMode; label: string }[] = [
  { mode: 'day', label: 'Dag' },
  { mode: 'week', label: 'Vecka' },
  { mode: 'month', label: 'Månad' },
  { mode: 'quarter', label: 'Kvartal' },
  { mode: 'year', label: 'År' },
  { mode: 'custom', label: 'Anpassad' },
];

function DeltaBadge({ val }: { val: number | null }) {
  if (val == null) return <span className="cc-delta flat">Ingen jämf.</span>;
  if (val === 0) return <span className="cc-delta flat">0%</span>;
  return (
    <span className={`cc-delta ${val > 0 ? 'up' : 'down'}`}>
      {val > 0 ? `+${val}%` : `${val}%`}
    </span>
  );
}

function fmtDec(val: number | null, suffix = '', digits = 1): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits).replace('.', ',')}${suffix}`;
}

export default function CommandCenterPage() {
  const { me, data, openRegister, toast } = useApp();
  const today = data?.now || todayISO();
  const [period, setPeriod] = useState<PeriodSelection>(() => defaultPeriodSelection(today));

  useEffect(() => {
    const qMonth = new URLSearchParams(window.location.search).get('month');
    if (qMonth && /^\d{4}-\d{2}$/.test(qMonth)) {
      setPeriod((p) => ({ ...p, mode: 'month', month: qMonth }));
    }
  }, []);

  const isManager = me.role === 'manager';
  const sellerMember = data?.team.find((t) => t.role === 'seller') || data?.team[0];
  const goals = sellerMember?.goals || DEFAULT_GOALS;

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const activeEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return isManager ? allEntries : data.myEntries;
  }, [data, isManager, allEntries]);

  const comp = useMemo(() => comparePeriod(activeEntries, period, goals, today), [activeEntries, period, goals, today]);
  const series = useMemo(
    () => buildPeriodSeries(activeEntries, comp.window, goals, today),
    [activeEntries, comp.window, goals, today],
  );
  const insights = useMemo(() => buildPeriodAnalysis(comp), [comp]);
  const engine = useMemo(() => smartGoalEngine(allEntries, 100000, today), [allEntries, today]);

  const todayRow = useMemo(
    () => (isManager ? undefined : data?.myEntries.find((e) => e.entry_date === today)),
    [isManager, data, today],
  );

  function setMode(mode: PeriodMode) {
    setPeriod((prev) => ({ ...prev, mode }));
  }

  function exportPeriodCsv() {
    const rows = activeEntries
      .filter((e) => e.entry_date >= comp.window.start && e.entry_date <= comp.window.end)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    if (!rows.length) {
      toast('Inga registreringar att exportera i denna period.', 'info');
      return;
    }
    const headers = ['datum', 'säljare', 'sälj', 'tb_sek', 'samtal', 'kontakter', 'snitt_samtal_min', 'timmar', 'brandkollen_sälj', 'konsumentkollen_sälj'];
    const lines = [
      headers.join(';'),
      ...rows.map((r) =>
        [
          r.entry_date,
          r.seller_username,
          r.sales,
          r.tb_sek,
          r.calls ?? '',
          r.contacts ?? '',
          r.avg_call_minutes ?? '',
          r.hours ?? '',
          r.brandkollen_sales ?? '',
          r.konsumentkollen_sales ?? '',
        ].join(';'),
      ),
    ];
    downloadText(`label-lab-${comp.window.start}-to-${comp.window.end}.csv`, `\uFEFF${lines.join('\n')}`);
    toast('CSV exporterad för vald period.');
  }

  const hour = new Date().getHours();
  const greeting = hour < 10 ? 'God morgon' : hour < 17 ? 'God dag' : 'God kväll';
  const { current: cur, deltas, todayPerformance: td, window: win } = comp;
  const periodGoalTbPct = win.targetTb > 0 ? Math.min(100, Math.round((cur.tb / win.targetTb) * 100)) : 0;

  return (
    <div className="cc-page">
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>
            Label Lab · Sales Command Center
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 31px)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            {greeting}, {me.display_name}.
          </h1>
          <p style={{ color: 'var(--sa-text-2)', fontSize: 13.5, marginTop: 4 }}>
            {isManager
              ? `Teamöversikt (${win.label}) · Jämfört mot ${win.prevLabel.toLowerCase()}`
              : td.registered
                ? `Idag registrerat: ${fmt(td.sales)} affärer · ${fmtMoney(td.tb)} TB (${td.salesGoalPct}% av dagsmål).`
                : 'Dagens siffror är inte registrerade ännu — missade dagar räknas aldrig som noll.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {!isManager && (
            <button
              type="button"
              className="sa-btn sa-btn-primary"
              onClick={() => openRegister({ date: today, entry: todayRow || null })}
            >
              <Icon name="plus" size={15} /> {todayRow ? 'Redigera idag' : 'Registrera dag'}
            </button>
          )}
          <button type="button" className="sa-btn" onClick={exportPeriodCsv} title="Exportera perioden som CSV">
            <Icon name="download" size={15} /> CSV
          </button>
          <button type="button" className="sa-btn" onClick={() => window.print()} title="Skriv ut / Spara PDF">
            <Icon name="share" size={15} /> PDF
          </button>
        </div>
      </div>

      {/* Period Navigation Bar */}
      <section className="cc-period-bar" aria-label="Tidsperiod">
        <div className="sa-segmented" role="tablist" aria-label="Välj periodtyp" style={{ flexWrap: 'wrap' }}>
          {PERIOD_TABS.map((t) => (
            <button
              key={t.mode}
              type="button"
              role="tab"
              aria-selected={period.mode === t.mode}
              data-active={period.mode === t.mode}
              onClick={() => setMode(t.mode)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {period.mode === 'custom' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="date"
                className="cc-date-input"
                value={period.customStart}
                max={today}
                aria-label="Från datum"
                onChange={(e) => e.target.value && setPeriod((p) => ({ ...p, customStart: e.target.value }))}
              />
              <span style={{ color: 'var(--sa-muted)', fontSize: 12 }}>→</span>
              <input
                type="date"
                className="cc-date-input"
                value={period.customEnd}
                max={today}
                aria-label="Till datum"
                onChange={(e) => e.target.value && setPeriod((p) => ({ ...p, customEnd: e.target.value }))}
              />
            </div>
          ) : (
            <div className="cc-period-nav">
              <button
                type="button"
                className="cc-icon-sq"
                aria-label="Föregående period"
                onClick={() => setPeriod((p) => stepPeriod(p, -1, today))}
              >
                <Icon name="chevron-left" size={15} />
              </button>
              <span className="cc-period-pill">{win.label}</span>
              <button
                type="button"
                className="cc-icon-sq"
                aria-label="Nästa period"
                onClick={() => setPeriod((p) => stepPeriod(p, 1, today))}
              >
                <Icon name="chevron-right" size={15} />
              </button>
              {!win.isCurrent && (
                <button
                  type="button"
                  className="sa-btn"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => setPeriod((p) => ({ ...defaultPeriodSelection(today), mode: p.mode }))}
                >
                  Idag
                </button>
              )}
            </div>
          )}
          <span className="sa-pill" style={{ fontSize: 11.5 }}>
            Jämförs mot {win.prevLabel}
          </span>
        </div>
      </section>

      {/* Missing workdays nudge for sellers */}
      {!isManager && data && (
        <OpenDays
          entries={data.myEntries}
          today={today}
          lookback={7}
          onPick={(d) => openRegister({ date: d, entry: data.myEntries.find((e) => e.entry_date === d) || null })}
        />
      )}

      {/* Hero Split: Today's Performance + Road to 100K */}
      <section className="sa-grid-2">
        <div className="sa-hero" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div className="sa-pill sa-pill-accent" style={{ marginBottom: 8 }}>
                DAGENS PRESTATION · {today}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <span className="sa-value-xl">{td.registered ? fmtMoney(td.tb) : 'Ej loggat'}</span>
                {td.registered && (
                  <span style={{ fontSize: 15, fontWeight: 600, color: '#34d399' }}>
                    {fmt(td.sales)} affärer
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
                Dagsmål: {fmt(goals.daily_sales)} sälj · {fmtMoney(goals.daily_tb)} TB
                {td.calls != null && ` · ${fmt(td.calls)} samtal`}
                {td.contacts != null && ` (${fmt(td.contacts)} kont.)`}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="sa-label">Måluppfyllelse</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: td.salesGoalPct >= 100 ? '#34d399' : '#fafafa', marginTop: 2 }}>
                {td.registered ? `${td.salesGoalPct}%` : '—'}
              </div>
            </div>
          </div>
          <div className="sa-progress-track">
            <div className="sa-progress-fill" style={{ width: `${Math.min(100, td.salesGoalPct)}%` }} />
          </div>
        </div>

        <div className="sa-card" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div className="sa-pill" style={{ marginBottom: 8 }}>
                ROAD TO 100K · MÅNADSTAKT
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span className="sa-value-xl">{fmtMoney(engine.currentTb)}</span>
                <span style={{ fontSize: 13, color: 'var(--sa-text-2)' }}>av {fmtMoney(engine.targetTb)}</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
                {engine.remainingTb > 0
                  ? `${fmtMoney(engine.remainingTb)} kvar · ${fmtMoney(engine.requiredDailyTb)}/dag över ${engine.remainingDays} arbetsdagar`
                  : '100K-målet är passerat denna månad!'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="sa-label">Periodmål ({win.label})</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: periodGoalTbPct >= 100 ? '#34d399' : '#fafafa', marginTop: 2 }}>
                {periodGoalTbPct}%
              </div>
              <Link href="/december" style={{ fontSize: 11.5, color: '#34d399' }}>
                Takeover →
              </Link>
            </div>
          </div>
          <div className="sa-progress-track">
            <div
              className="sa-progress-fill"
              style={{ width: `${engine.pct}%`, background: engine.pct >= 100 ? '#f5c26b' : '#38bdf8' }}
            />
          </div>
        </div>
      </section>

      {/* 10-Metric Bento KPI Grid */}
      <section aria-label="Nyckeltal för vald period">
        <div className="cc-kpi-grid">
          <div className="cc-kpi-card highlight">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">TB (Täckningsbidrag)</span>
              <Icon name="wallet" size={14} style={{ color: '#34d399' }} />
            </div>
            <div className="cc-kpi-val">{fmtMoney(cur.tb)}</div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.tb} />
              <span>Mål {fmtMoney(win.targetTb)}</span>
            </div>
          </div>

          <div className="cc-kpi-card highlight">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Försäljningar</span>
              <Icon name="award" size={14} style={{ color: '#34d399' }} />
            </div>
            <div className="cc-kpi-val">{fmt(cur.sales)}</div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.sales} />
              <span>{cur.entriesCount} reg. dagar</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Totala samtal</span>
              <Icon name="phone" size={14} style={{ color: '#8c98a8' }} />
            </div>
            <div className={`cc-kpi-val ${cur.calls == null ? 'empty' : ''}`}>
              {cur.calls == null ? '—' : fmt(cur.calls)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.calls} />
              <span>{cur.calls == null ? 'Ej loggat ännu' : `${cur.callsDays} dagar`}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Kontakter</span>
              <Icon name="user" size={14} style={{ color: '#8c98a8' }} />
            </div>
            <div className={`cc-kpi-val ${cur.contacts == null ? 'empty' : ''}`}>
              {cur.contacts == null ? '—' : fmt(cur.contacts)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.contacts} />
              <span>{cur.contacts == null ? 'Ej loggat ännu' : `${cur.contactsDays} dagar`}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Konverteringsgrad</span>
              <Icon name="target" size={14} style={{ color: '#38bdf8' }} />
            </div>
            <div className={`cc-kpi-val ${cur.conversionPct == null ? 'empty' : ''}`}>
              {fmtDec(cur.conversionPct, '%', 1)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.conversionPct} />
              <span>
                {cur.conversionBasis === 'contacts'
                  ? 'Sälj / kontakter'
                  : cur.conversionBasis === 'calls'
                    ? 'Sälj / samtal'
                    : 'Kräver samtal/kont.'}
              </span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Snitt samtalstid</span>
              <Icon name="clock" size={14} style={{ color: '#8c98a8' }} />
            </div>
            <div className={`cc-kpi-val ${cur.avgCallMinutes == null ? 'empty' : ''}`}>
              {fmtDec(cur.avgCallMinutes, ' min', 1)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.avgCallMinutes} />
              <span>{cur.avgCallMinutes == null ? 'Ej loggat ännu' : `${cur.avgCallDays} dagar`}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Aktiv arbetstid</span>
              <Icon name="activity" size={14} style={{ color: '#8c98a8' }} />
            </div>
            <div className={`cc-kpi-val ${cur.hours == null ? 'empty' : ''}`}>
              {fmtDec(cur.hours, ' h', 1)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.hours} />
              <span>{cur.hours == null ? 'Ej loggat ännu' : `${cur.hoursDays} dagar`}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Försäljningar / h</span>
              <Icon name="zap" size={14} style={{ color: '#f5c26b' }} />
            </div>
            <div className={`cc-kpi-val ${cur.salesPerHour == null ? 'empty' : ''}`}>
              {fmtDec(cur.salesPerHour, '', 2)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.salesPerHour} />
              <span>{cur.salesPerHour == null ? 'Logga timmar' : 'Effektivitet'}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">TB / arbetstimme</span>
              <Icon name="trend" size={14} style={{ color: '#34d399' }} />
            </div>
            <div className={`cc-kpi-val ${cur.tbPerHour == null ? 'empty' : ''}`}>
              {cur.tbPerHour == null ? '—' : fmtMoney(cur.tbPerHour)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.tbPerHour} />
              <span>{cur.tbPerHour == null ? 'Logga timmar' : 'Värde per timme'}</span>
            </div>
          </div>

          <div className="cc-kpi-card">
            <div className="cc-kpi-top">
              <span className="cc-kpi-label">Snitt-TB / affär</span>
              <Icon name="sparkles" size={14} style={{ color: '#a78bfa' }} />
            </div>
            <div className={`cc-kpi-val ${cur.avgTbPerSale == null ? 'empty' : ''}`}>
              {cur.avgTbPerSale == null ? '—' : fmtMoney(cur.avgTbPerSale)}
            </div>
            <div className="cc-kpi-foot">
              <DeltaBadge val={deltas.avgTbPerSale} />
              <span>{cur.bestDay ? `Bäst: ${cur.bestDay.sales} st` : 'Affärskvalitet'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Visualization Row */}
      <section className="cc-chart-grid">
        <SalesTrendPro
          series={series}
          dailyGoalSales={goals.daily_sales}
          dailyGoalTb={goals.daily_tb}
          windowLabel={win.label}
        />
        <ProductMixPro
          brandSales={cur.brandSales}
          konsSales={cur.konsSales}
          unsplitSales={cur.unsplitSales}
          brandTb={cur.brandTb}
          konsTb={cur.konsTb}
        />
      </section>

      {/* Efficiency Funnel + Smart Period Analysis */}
      <section className="sa-grid-2">
        <EfficiencyChartPro
          series={series}
          onOpenRegister={!isManager ? () => openRegister({ date: today, entry: todayRow || null }) : undefined}
        />

        <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div className="sa-label">Smart Analys</div>
              <div style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>Insikter för {win.label.toLowerCase()}</div>
            </div>
            <Link href="/ai" className="sa-btn" style={{ padding: '6px 12px', fontSize: 12 }}>
              <Icon name="ai" size={14} /> Fråga AI Coach
            </Link>
          </div>
          <div className="cc-insights-grid">
            {insights.map((item) => (
              <div key={item.id} className={`cc-insight-item ${item.tone}`}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--sa-text)' }}>{item.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--sa-text-2)', lineHeight: 1.45 }}>{item.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Week Strip for sellers + Team Pulse / Weekly Recap */}
      {!isManager && data && (
        <section className="sa-card">
          <div style={{ marginBottom: 10 }}>
            <div className="sa-label">Aktuell vecka</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Klicka på en dag för att logga eller redigera</div>
          </div>
          <WeekStrip
            entries={data.myEntries}
            goals={goals}
            today={today}
            onPick={(d, e) => openRegister({ date: d, entry: e })}
          />
        </section>
      )}

      <WeeklyRecap entries={activeEntries} />

      <section className="sa-grid-2">
        <TeamPulse />
        <div className="sa-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div className="sa-label">Händelselogg</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Senaste aktivitet i teamet</div>
            </div>
            <Link href="/history" style={{ fontSize: 12.5, color: '#34d399' }}>
              Visa historik →
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(data?.activity || []).slice(0, 6).map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingBottom: 8,
                  borderBottom: '1px solid var(--sa-border)',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{a.actor_name}</div>
                  <div style={{ fontSize: 12, color: 'var(--sa-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {a.event}
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--sa-muted)', whiteSpace: 'nowrap' }}>
                  {new Date(a.created_at).toLocaleDateString('sv-SE')}
                </div>
              </div>
            ))}
            {(!data?.activity || data.activity.length === 0) && (
              <div style={{ fontSize: 13, color: 'var(--sa-muted)' }}>Ingen aktivitet registrerad ännu.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
