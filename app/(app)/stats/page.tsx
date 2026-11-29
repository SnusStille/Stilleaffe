'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Skeleton } from '@/components/ui';
import { EfficiencyChartPro, SalesTrendPro } from '@/components/charts-pro';
import {
  currentMonthKey,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';
import { buildPeriodSeries, computeKpis, resolvePeriodWindow, defaultPeriodSelection } from '@/lib/period';
import type { Entry } from '@/lib/types';

export default function StatsPage() {
  const { data, loading, me } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const [who, setWho] = useState<string>('stille');
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const subject = useMemo(() => {
    if (!isManager) return data?.team.find((m) => m.username === me.username);
    return sellers.find((m) => m.username === who) || sellers[0];
  }, [isManager, data?.team, me.username, sellers, who]);

  const allEntries = useMemo<Entry[]>(() => {
    if (!subject) return [];
    return (isManager ? subject.entries : data?.myEntries || []) as Entry[];
  }, [subject, isManager, data?.myEntries]);

  const months = useMemo(
    () => monthOptions(allEntries.map((e) => ({ entry_date: e.entry_date }))).slice().reverse(),
    [allEntries],
  );

  const filteredEntries = useMemo(() => {
    if (periodFilter === 'all') return allEntries;
    const { start, end } = monthBounds(selectedMonth);
    return allEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  }, [allEntries, periodFilter, selectedMonth]);

  const metrics = useMemo(() => {
    const kpis = computeKpis(filteredEntries);
    const totalSales = filteredEntries.reduce((s, e) => s + Number(e.sales || 0), 0);
    const totalTb = filteredEntries.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
    const totalHours = filteredEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
    const answeredCalls = filteredEntries.reduce((s, e) => s + Number(e.answered_calls || 0), 0);
    const unansweredCalls = filteredEntries.reduce((s, e) => s + Number(e.unanswered_calls || 0), 0);
    const hasHeroCalls = filteredEntries.some((e) => e.answered_calls != null);
    const readyMinutes = filteredEntries.reduce((s, e) => s + Number(e.logged_in_minutes || 0), 0);
    const hasReady = filteredEntries.some((e) => e.logged_in_minutes != null);
    const pauseMinutes = filteredEntries.reduce((s, e) => s + Number(e.pause_minutes || 0), 0);
    const hasPause = filteredEntries.some((e) => e.pause_minutes != null);

    const salesPerHour = totalHours > 0 ? totalSales / totalHours : null;
    const tbPerHour = totalHours > 0 ? totalTb / totalHours : null;
    const callsPerHour = totalHours > 0 && kpis.calls != null ? kpis.calls / totalHours : null;
    const contactsPerHour = totalHours > 0 && kpis.contacts != null ? kpis.contacts / totalHours : null;
    const answerRate =
      hasHeroCalls && answeredCalls + unansweredCalls > 0
        ? (answeredCalls / (answeredCalls + unansweredCalls)) * 100
        : kpis.calls != null && kpis.calls > 0 && kpis.contacts != null
          ? (kpis.contacts / kpis.calls) * 100
          : null;

    return {
      kpis,
      totalSales,
      totalTb,
      totalHours,
      salesPerHour,
      tbPerHour,
      callsPerHour,
      contactsPerHour,
      answeredCalls,
      unansweredCalls,
      hasHeroCalls,
      answerRate,
      readyHours: hasReady ? readyMinutes / 60 : null,
      pauseMinutes: hasPause ? pauseMinutes : null,
    };
  }, [filteredEntries]);

  const series = useMemo(() => {
    if (!subject) return [];
    const today = data?.now?.slice(0, 10) || todayISO();
    const sel = { ...defaultPeriodSelection(today), mode: 'month' as const, month: selectedMonth };
    const win = resolvePeriodWindow(sel, subject.goals, today);
    return buildPeriodSeries(allEntries, win, subject.goals, today);
  }, [subject, data?.now, selectedMonth, allEntries]);

  if (loading) {
    return (
      <div className="sa-page">
        <Skeleton height={68} />
        <div className="grid g-2">
          <Skeleton height={200} />
          <Skeleton height={200} />
        </div>
        <Skeleton height={280} />
      </div>
    );
  }

  if (!data || !subject) {
    return (
      <div className="card">
        <h3>Ingen statistik tillgänglig</h3>
      </div>
    );
  }

  const workdays = Math.max(1, workdaysInMonth(selectedMonth));

  return (
    <div className="sa-page">
      <div className="sa-hero" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>
            STATISTIK · {subject.display_name.toUpperCase()}
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            Statistik &amp; Effektivitet
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
            Ärliga nyckeltal per arbetad timme, samtalsdata och konvertering. Fält utan loggad data visas som &ldquo;—&rdquo;.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {isManager && sellers.length > 1 && (
            <select
              className="select"
              value={subject.username}
              onChange={(e) => setWho(e.target.value)}
              aria-label="Välj säljare"
            >
              {sellers.map((m) => (
                <option key={m.username} value={m.username}>{m.display_name}</option>
              ))}
            </select>
          )}

          <div className="sa-segmented">
            <button
              type="button"
              data-active={periodFilter === 'month'}
              onClick={() => setPeriodFilter('month')}
            >
              Månad
            </button>
            <button
              type="button"
              data-active={periodFilter === 'all'}
              onClick={() => setPeriodFilter('all')}
            >
              Totalt
            </button>
          </div>

          {periodFilter === 'month' && (
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad"
            >
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Section 1 & 2 side by side */}
      <div className="grid g-2">
        <section className="sa-card" aria-label="Effektivitet och resultat">
          <div className="sa-label" style={{ marginBottom: 14 }}>EFFEKTIVITET &amp; RESULTAT</div>
          <div className="grid g-2" style={{ gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Försäljning / arbetad timme</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 2 }}>
                {metrics.salesPerHour != null ? f1(metrics.salesPerHour) : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>TB / arbetad timme</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 2 }}>
                {metrics.tbPerHour != null ? fmtMoney(metrics.tbPerHour) : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Snitt-TB / affär</div>
              <div style={{ fontSize: 20, fontWeight: 650, marginTop: 2 }}>
                {metrics.kpis.avgTbPerSale != null ? fmtMoney(metrics.kpis.avgTbPerSale) : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Konverteringsgrad</div>
              <div style={{ fontSize: 20, fontWeight: 650, marginTop: 2 }}>
                {metrics.kpis.conversionPct != null ? `${f1(metrics.kpis.conversionPct)}%` : '—'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--sa-muted)' }}>Sälj av kontakter</div>
            </div>
          </div>
        </section>

        <section className="sa-card" aria-label="Samtalsdata och tid">
          <div className="sa-label" style={{ marginBottom: 14 }}>SAMTAL &amp; ARBETSTID</div>
          <div className="grid g-2" style={{ gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Totala samtal</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 2 }}>
                {metrics.kpis.calls != null ? fmt(metrics.kpis.calls) : '—'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>
                {metrics.hasHeroCalls
                  ? `${fmt(metrics.answeredCalls)} besv. / ${fmt(metrics.unansweredCalls)} obesv.`
                  : metrics.kpis.contacts != null
                    ? `${fmt(metrics.kpis.contacts)} kontakter`
                    : 'Ej synkat eller loggat'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Samtal / timme · Kontakter / h</div>
              <div style={{ fontSize: 20, fontWeight: 650, marginTop: 2 }}>
                {metrics.callsPerHour != null ? f1(metrics.callsPerHour) : '—'}
                {' · '}
                {metrics.contactsPerHour != null ? f1(metrics.contactsPerHour) : '—'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>
                {metrics.answerRate != null ? `Svarsfrekvens ${f1(metrics.answerRate)}%` : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Snitt samtalstid</div>
              <div style={{ fontSize: 20, fontWeight: 650, marginTop: 2 }}>
                {metrics.kpis.avgCallMinutes != null ? `${f1(metrics.kpis.avgCallMinutes)} min` : '—'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Arbetad tid · Ready · Paus</div>
              <div style={{ fontSize: 16, fontWeight: 650, marginTop: 4 }}>
                {metrics.totalHours > 0 ? `${f1(metrics.totalHours)} h` : '—'}
                {metrics.readyHours != null && ` · Ready ${f1(metrics.readyHours)} h`}
                {metrics.pauseMinutes != null && ` · Paus ${fmt(metrics.pauseMinutes)} m`}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Two clean visualizations */}
      <div className="grid g-2">
        <SalesTrendPro
          series={series}
          dailyGoalSales={subject.goals.monthly_sales / workdays}
          dailyGoalTb={subject.goals.monthly_tb / workdays}
          windowLabel={monthLabel(selectedMonth)}
        />
        <EfficiencyChartPro series={series} />
      </div>
    </div>
  );
}
