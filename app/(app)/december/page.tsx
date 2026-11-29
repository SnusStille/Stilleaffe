'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { fmtMoney, todayISO } from '@/lib/calc';
import {
  DEFAULT_DECEMBER_CONFIG,
  DEFAULT_MISSIONS,
  evaluateAllMissions,
  smartGoalEngine,
  type DecemberConfig,
} from '@/lib/missions';
import type { Entry } from '@/lib/types';

export default function DecemberTakeoverPage() {
  const { data } = useApp();
  const [config, setConfig] = useState<DecemberConfig>(DEFAULT_DECEMBER_CONFIG);
  const today = todayISO();

  useEffect(() => {
    fetch('/api/december', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (j?.config) setConfig(j.config);
      })
      .catch(() => {});
  }, []);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const decEntries = useMemo(
    () => allEntries.filter((e) => e.entry_date >= '2026-12-01' && e.entry_date <= '2026-12-31'),
    [allEntries],
  );

  const inDecember = today >= '2026-12-01' && today <= '2026-12-31';
  const currentYm = today.slice(0, 7);
  const currentMonthEntries = useMemo(
    () => allEntries.filter((e) => e.entry_date.startsWith(currentYm)),
    [allEntries, currentYm],
  );

  const activeEntries = inDecember || decEntries.length > 0 ? decEntries : currentMonthEntries;
  const paceRefDate = inDecember || decEntries.length > 0 ? today : '2026-12-01';
  const engine = useMemo(
    () => smartGoalEngine(decEntries.length > 0 || inDecember ? decEntries : [], config.beast_target_tb, paceRefDate),
    [decEntries, inDecember, config.beast_target_tb, paceRefDate],
  );
  const tempoEngine = useMemo(
    () => smartGoalEngine(currentMonthEntries, config.beast_target_tb, today),
    [currentMonthEntries, config.beast_target_tb, today],
  );
  const missions = useMemo(() => evaluateAllMissions(DEFAULT_MISSIONS, activeEntries), [activeEntries]);

  const daysLeft = inDecember
    ? Math.max(0, Math.ceil((new Date('2026-12-31T23:59:59Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000))
    : 31;

  const tiers = [
    { label: 'Minimum Target', target: config.min_target_tb },
    { label: 'Main Target', target: config.main_target_tb },
    { label: 'Beast Mode', target: config.beast_target_tb },
  ];

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-pill sa-pill-amber" style={{ marginBottom: 10 }}>DECEMBER 2026 · THE TAKEOVER</div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 600, letterSpacing: '-0.03em' }}>
            One Team. One Target.
          </h1>
          <p style={{ color: 'var(--sa-text-2)', fontSize: 14, marginTop: 4 }}>
            {config.daily_focus}
          </p>
        </div>
        <div className="sa-card" style={{ padding: '12px 18px', textAlign: 'right' }}>
          <div className="sa-label">Nedräkning</div>
          <div style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>{daysLeft} dagar kvar</div>
        </div>
      </div>

      {/* 3-Tier Milestone Progression */}
      <section className="sa-hero">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="sa-label">Total TB-progression</div>
            <div className="sa-value-xl" style={{ marginTop: 6 }}>{fmtMoney(engine.currentTb)}</div>
          </div>
          <div style={{ color: 'var(--sa-text-2)', fontSize: 14 }}>
            Krävs per dag till 100K: <strong style={{ color: 'var(--sa-text)' }}>{fmtMoney(engine.requiredDailyTb)}</strong>
          </div>
        </div>

        <div className="sa-grid-3" style={{ marginTop: 18 }}>
          {tiers.map((tier) => {
            const pct = Math.min(100, Math.round((engine.currentTb / tier.target) * 100));
            const reached = engine.currentTb >= tier.target;
            return (
              <div key={tier.label} className="sa-card" style={{ background: reached ? 'var(--sa-accent-soft)' : 'rgba(255,255,255,0.02)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="sa-label" style={{ color: reached ? 'var(--sa-accent)' : 'var(--sa-muted)' }}>{tier.label}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>{pct}%</span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 10 }}>{fmtMoney(tier.target)}</div>
                <div className="sa-progress-track">
                  <div className="sa-progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Briefing */}
      <section className="sa-grid-2">
        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: 10 }}>
            Daily Briefing · {inDecember || decEntries.length > 0 ? 'December live' : `Referenstempo (${currentYm})`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--sa-text-2)' }}>Nuvarande dagssnitt</span>
              <strong>{fmtMoney(tempoEngine.avgDailyTb)} / dag</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--sa-text-2)' }}>Prognos vid nuvarande tempo</span>
              <strong>{fmtMoney(tempoEngine.projectedTb)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--sa-text-2)' }}>Återstående arbetsdagar i dec</span>
              <strong>{engine.remainingDays} dagar</strong>
            </div>
          </div>
        </div>

        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: 10 }}>Aktiva December-missions</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {missions.slice(0, 3).map((m) => (
              <div key={m.slug} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{m.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>{m.reward}</div>
                </div>
                <span className={`sa-pill ${m.status === 'completed' ? 'sa-pill-accent' : ''}`}>
                  {m.status === 'completed' ? 'Klar' : m.status === 'locked' ? 'Låst' : `${m.pct}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
