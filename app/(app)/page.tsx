'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { TrendChart, dailyPoints } from '@/components/charts';
import { WeeklyRecap } from '@/components/weekly-recap';
import { TeamPulse } from '@/components/team-pulse';
import {
  buildMonthStats,
  DEFAULT_GOALS,
  fmt,
  fmtMoney,
  monthOf,
  todayISO,
  weekdayShort,
} from '@/lib/calc';
import { coachHeadline } from '@/lib/coach';
import {
  DEFAULT_MISSIONS,
  evaluateAllMissions,
  smartGoalEngine,
} from '@/lib/missions';
import type { Entry } from '@/lib/types';

type Period = 'today' | 'week' | 'month';

export default function CommandCenterPage() {
  const { me, data, openRegister } = useApp();
  const [period, setPeriod] = useState<Period>('month');
  const today = todayISO();
  const currentYm = monthOf(today);
  const [selectedYm, setSelectedYm] = useState(currentYm);
  const ym = selectedYm;
  const prevYm = useMemo(() => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  }, [ym]);
  const weekStart = useMemo(() => {
    const d = new Date(today + 'T00:00:00Z');
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - (day - 1));
    return d.toISOString().slice(0, 10);
  }, [today]);

  const isManager = me.role === 'manager';
  const sellerMember = data?.team.find((t) => t.role === 'seller') || data?.team[0];
  const goals = sellerMember?.goals || DEFAULT_GOALS;

  // All team entries (for team total) vs seller entries
  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const activeEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return isManager ? allEntries : data.myEntries;
  }, [data, isManager, allEntries]);

  const periodEntries = useMemo(() => {
    if (period === 'today') return activeEntries.filter((e) => e.entry_date === today);
    if (period === 'week') return activeEntries.filter((e) => e.entry_date >= weekStart && e.entry_date <= today);
    return activeEntries.filter((e) => e.entry_date.startsWith(ym));
  }, [activeEntries, period, today, weekStart, ym]);

  const salesCount = periodEntries.reduce((s, e) => s + e.sales, 0);
  const totalTb = periodEntries.reduce((s, e) => s + e.tb_sek, 0);
  const avgTb = salesCount > 0 ? Math.round(totalTb / salesCount) : 0;

  const targetTbForPeriod =
    period === 'today' ? goals.daily_tb : period === 'week' ? goals.weekly_tb : goals.monthly_tb || 100000;
  const targetPct = targetTbForPeriod > 0 ? Math.min(100, Math.round((totalTb / targetTbForPeriod) * 100)) : 0;

  const prevMonthEntries = useMemo(
    () => activeEntries.filter((e) => e.entry_date.startsWith(prevYm)),
    [activeEntries, prevYm],
  );
  const prevMonthTb = prevMonthEntries.reduce((s, e) => s + e.tb_sek, 0);
  const tbDiffPct = prevMonthTb > 0 ? Math.round(((totalTb - prevMonthTb) / prevMonthTb) * 100) : null;

  // Road to 100K (always team monthly TB)
  const engine = useMemo(() => smartGoalEngine(allEntries, 100000, today), [allEntries, today]);
  const missions = useMemo(() => evaluateAllMissions(DEFAULT_MISSIONS, allEntries), [allEntries]);
  const activeMission = missions.find((m) => m.status === 'active') || missions[0];

  const mStats = useMemo(
    () => buildMonthStats(me.username, me.display_name, activeEntries, goals, ym, today),
    [me.username, me.display_name, activeEntries, goals, ym, today],
  );
  const todayRow = activeEntries.find((e) => e.entry_date === today);
  const headline = useMemo(() => coachHeadline(mStats, todayRow, goals), [mStats, todayRow, goals]);

  const hour = new Date().getHours();
  const greeting = hour < 10 ? 'God morgon' : hour < 17 ? 'God dag' : 'God kväll';

  return (
    <div className="sa-page">
      {/* Header & Daily Briefing */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Label Lab Command Center · {ym}</div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 30px)', fontWeight: 600, letterSpacing: '-0.025em' }}>
            {greeting}, {me.display_name}.
          </h1>
          <p style={{ color: 'var(--sa-text-2)', fontSize: 14, marginTop: 4 }}>
            {todayRow
              ? `Idag: ${todayRow.sales} affärer (${fmtMoney(todayRow.tb_sek)} TB) registrerat.`
              : 'Dagens resultat är inte registrerat än. Fokus: håll tempot uppe.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="month"
            value={selectedYm}
            onChange={(e) => {
              if (e.target.value) setSelectedYm(e.target.value);
            }}
            aria-label="Välj månad och år"
            style={{
              padding: '6px 10px',
              borderRadius: 9,
              background: 'var(--sa-surface)',
              border: '1px solid var(--sa-border)',
              color: 'var(--sa-text)',
              fontSize: 13,
            }}
          />
          <div className="sa-segmented" role="tablist" aria-label="Tidsperiod">
            <button type="button" data-active={period === 'today'} onClick={() => setPeriod('today')}>Idag</button>
            <button type="button" data-active={period === 'week'} onClick={() => setPeriod('week')}>Denna vecka</button>
            <button type="button" data-active={period === 'month'} onClick={() => setPeriod('month')}>Denna månad</button>
          </div>
          {!isManager && (
            <button type="button" className="sa-btn sa-btn-primary" onClick={() => openRegister()}>
              + Registrera
            </button>
          )}
          <button type="button" className="sa-btn" onClick={() => window.print()} title="Skriv ut eller spara som PDF">
            Exportera PDF
          </button>
        </div>
      </div>

      {/* Milestone Celebration (subtle, only when >= 60K) */}
      {engine.currentTb >= 60000 && (
        <div
          className="sa-card"
          style={{
            background: 'var(--sa-accent-soft)',
            borderColor: 'rgba(16, 185, 129, 0.3)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="sa-label" style={{ color: 'var(--sa-accent)' }}>Milestone Unlocked</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>
              {engine.currentTb >= 100000
                ? 'BEAST MODE — 100 000 kr TB passerat!'
                : engine.currentTb >= 80000
                  ? 'MAIN TARGET — 80 000 kr TB passerat!'
                  : 'MINIMUM TARGET — 60 000 kr TB passerat!'}
            </div>
          </div>
          <Link href="/december" className="sa-btn">Se December Takeover →</Link>
        </div>
      )}

      {/* Hero: ROAD TO 100K */}
      <section className="sa-hero">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 18 }}>
          <div>
            <div className="sa-pill sa-pill-accent" style={{ marginBottom: 10 }}>ROAD TO 100K · GEMENSAMT MÅL</div>
            <div className="sa-value-xl">{fmtMoney(engine.currentTb)}</div>
            <div style={{ color: 'var(--sa-text-2)', fontSize: 13.5, marginTop: 4 }}>
              av {fmtMoney(engine.targetTb)} TB · {fmtMoney(engine.remainingTb)} kvar
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="sa-label">Måltakt</div>
            <div style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>{engine.pct}%</div>
            <div style={{ color: 'var(--sa-text-2)', fontSize: 13, marginTop: 2 }}>
              {engine.remainingDays} arbetsdagar kvar · {fmtMoney(engine.requiredDailyTb)}/dag krävs
            </div>
          </div>
        </div>
        <div className="sa-progress-track">
          <div className="sa-progress-fill" style={{ width: `${engine.pct}%` }} />
        </div>
      </section>

      {/* 4 Compact KPIs in a single unified surface (Less is More) */}
      <section className="sa-card" style={{ padding: '18px 22px' }}>
        <div className="sa-grid-4" style={{ gap: 20 }}>
          <div>
            <div className="sa-label">Försäljning</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmt(salesCount)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>
              {period === 'today' ? `Mål ${goals.daily_sales}` : period === 'week' ? `Mål ${goals.weekly_sales}` : `Mål ${goals.monthly_sales}`}
            </div>
          </div>
          <div>
            <div className="sa-label">Totalt TB</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmtMoney(totalTb)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>
              Mål {fmtMoney(targetTbForPeriod)}
              {period === 'month' && tbDiffPct != null && (
                <span style={{ marginLeft: 6, color: tbDiffPct >= 0 ? 'var(--sa-accent)' : 'var(--sa-amber)' }}>
                  ({tbDiffPct >= 0 ? `+${tbDiffPct}%` : `${tbDiffPct}%`} vs {prevYm})
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="sa-label">Snitt-TB</div>
            <div className="sa-value-lg" style={{ marginTop: 6 }}>{fmtMoney(avgTb)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>Per affär</div>
          </div>
          <div>
            <div className="sa-label">Måluppfyllelse</div>
            <div className="sa-value-lg" style={{ marginTop: 6, color: targetPct >= 100 ? 'var(--sa-accent)' : 'var(--sa-text)' }}>
              {targetPct}%
            </div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>
              {engine.momentum === 'accelerating' ? 'Accelererar' : engine.momentum === 'on-track' ? 'I fas' : 'Behöver tempo'}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Focused Row: Active Mission | Team Momentum | AI Insight */}
      <section className="sa-grid-3">
        <Link href="/missions" className="sa-card sa-card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="sa-label">Active Mission</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>{activeMission?.title}</div>
            <p style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>{activeMission?.description}</p>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
              <span style={{ color: 'var(--sa-text-2)' }}>{activeMission?.pct}% klart</span>
              <span style={{ color: 'var(--sa-accent)' }}>{activeMission?.reward}</span>
            </div>
            <div className="sa-progress-track">
              <div className="sa-progress-fill" style={{ width: `${activeMission?.pct || 0}%` }} />
            </div>
          </div>
        </Link>

        <Link href="/december" className="sa-card sa-card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="sa-label">Team Momentum</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>
              {engine.momentum === 'accelerating' ? 'Stark acceleration' : engine.momentum === 'on-track' ? 'Stabil takt' : 'Öka takten'}
            </div>
            <p style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>
              Prognos för månaden: {fmtMoney(engine.projectedTb)} TB med nuvarande snitt ({fmtMoney(engine.avgDailyTb)}/dag).
            </p>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--sa-accent)' }}>Öppna December Takeover →</div>
        </Link>

        <Link href="/ai" className="sa-card sa-card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="sa-label">AI Insight</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>{headline.title}</div>
            <p style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>{headline.copy}</p>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--sa-accent)' }}>Fråga AI Sales Coach →</div>
        </Link>
      </section>

      {/* Weekly Recap & Team Pulse */}
      <WeeklyRecap entries={activeEntries} />
      <TeamPulse />

      {/* Sales Chart & Compact Activity */}
      <section className="sa-grid-2">
        <div className="sa-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div className="sa-label">Försäljningsgraf</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Daglig utveckling ({ym})</div>
            </div>
          </div>
          <TrendChart points={dailyPoints(activeEntries, 14, weekdayShort, today)} goal={goals.daily_sales} />
        </div>

        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: 12 }}>Senaste aktivitet</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(data?.activity || []).slice(0, 5).map((a) => (
              <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid var(--sa-border)' }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{a.actor_name}</div>
                  <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>{a.event}</div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>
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
