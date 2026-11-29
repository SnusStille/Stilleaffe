'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { fmt, fmtMoney, personalRecord } from '@/lib/calc';
import {
  computeAchievements,
  computeStreak,
  DEFAULT_MISSIONS,
  evaluateAllMissions,
  type MissionDef,
} from '@/lib/missions';
import type { Entry } from '@/lib/types';

type Tab = 'missions' | 'arena' | 'records';

export default function MissionsAndArenaPage() {
  const { data } = useApp();
  const [tab, setTab] = useState<Tab>('missions');
  const [missionDefs, setMissionDefs] = useState<MissionDef[]>(DEFAULT_MISSIONS);

  useEffect(() => {
    fetch('/api/missions', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j?.missions) && j.missions.length) {
          setMissionDefs(j.missions);
        }
      })
      .catch(() => {});
  }, []);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const missions = useMemo(() => evaluateAllMissions(missionDefs, allEntries), [missionDefs, allEntries]);
  const achievements = useMemo(() => computeAchievements(data?.team || [], allEntries), [data?.team, allEntries]);
  const bestDay = useMemo(() => personalRecord(allEntries), [allEntries]);
  const bestTbDay = useMemo(
    () => (allEntries.length ? allEntries.reduce((a, b) => (b.tb_sek > a.tb_sek ? b : a)) : null),
    [allEntries],
  );
  const bestCallsDay = useMemo(() => {
    const withCalls = allEntries.filter((e) => e.calls != null);
    return withCalls.length ? withCalls.reduce((a, b) => ((b.calls ?? 0) > (a.calls ?? 0) ? b : a)) : null;
  }, [allEntries]);
  const longestStreak = useMemo(() => computeStreak(allEntries), [allEntries]);

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Gemensam måljakt</div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em' }}>Missions &amp; Sales Arena</h1>
        </div>
        <div className="sa-segmented">
          <button type="button" data-active={tab === 'missions'} onClick={() => setTab('missions')}>Missions</button>
          <button type="button" data-active={tab === 'arena'} onClick={() => setTab('arena')}>Sales Arena</button>
          <button type="button" data-active={tab === 'records'} onClick={() => setTab('records')}>Record Wall</button>
        </div>
      </div>

      {tab === 'missions' && (
        <div className="sa-grid-2">
          {missions.map((m) => (
            <div key={m.slug} className="sa-card" style={{ opacity: m.status === 'locked' ? 0.6 : 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className={`sa-pill ${m.status === 'completed' ? 'sa-pill-accent' : m.status === 'locked' ? '' : 'sa-pill-amber'}`}>
                  {m.status === 'completed' ? 'Avklarad' : m.status === 'locked' ? 'Låst' : 'Aktiv'}
                </span>
                <span style={{ fontSize: 12, color: 'var(--sa-muted)' }}>{m.start_date} → {m.end_date}</span>
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>{m.title}</h2>
              <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginBottom: 14 }}>{m.description}</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span>
                  {m.metric === 'tb' ? fmtMoney(m.current_value) : fmt(m.current_value)} /{' '}
                  {m.metric === 'tb' ? fmtMoney(m.target_value) : fmt(m.target_value)}
                </span>
                <strong>{m.pct}%</strong>
              </div>
              <div className="sa-progress-track">
                <div className="sa-progress-fill" style={{ width: `${m.pct}%` }} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--sa-accent)', marginTop: 10 }}>Belöning: {m.reward}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'arena' && (
        <>
          <div className="sa-grid-3">
            {(data?.team || []).map((member) => {
              const entries = member.entries as Entry[];
              const totalSales = entries.reduce((s, e) => s + e.sales, 0);
              const totalTb = entries.reduce((s, e) => s + e.tb_sek, 0);
              const streak = computeStreak(entries);
              return (
                <div key={member.username} className="sa-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ fontSize: 17, fontWeight: 600 }}>{member.display_name}</div>
                    <span className="sa-pill">{member.role === 'manager' ? 'Chef' : 'Säljare'}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--sa-text-2)' }}>Totalt sälj</span>
                      <strong>{fmt(totalSales)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--sa-text-2)' }}>Totalt TB</span>
                      <strong>{fmtMoney(totalTb)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--sa-text-2)' }}>Längsta streak</span>
                      <strong>{streak} dagar</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 14 }}>Achievements</div>
            <div className="sa-grid-3">
              {achievements.map((a) => (
                <div key={a.id} className="sa-card" style={{ background: a.earned ? 'var(--sa-accent-soft)' : 'rgba(255,255,255,0.02)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 14.5 }}>{a.title}</strong>
                    <span className={`sa-pill ${a.earned ? 'sa-pill-accent' : ''}`}>{a.earned ? 'Upplåst' : 'Låst'}</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--sa-text-2)', marginBottom: 8 }}>{a.description}</p>
                  <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>{a.progressText}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'records' && (
        <div className="sa-grid-2">
          <div className="sa-card">
            <div className="sa-label">Bästa enskilda dag (Sälj)</div>
            <div className="sa-value-xl" style={{ marginTop: 8 }}>{bestDay ? `${bestDay.sales} affärer` : '—'}</div>
            <div style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>
              {bestDay ? `${bestDay.entry_date} · ${fmtMoney(bestDay.tb_sek)} TB` : 'Inga registreringar ännu'}
            </div>
          </div>
          <div className="sa-card">
            <div className="sa-label">Högsta TB på en dag</div>
            <div className="sa-value-xl" style={{ marginTop: 8, color: '#34d399' }}>
              {bestTbDay ? fmtMoney(bestTbDay.tb_sek) : '—'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>
              {bestTbDay ? `${bestTbDay.entry_date} · ${bestTbDay.sales} affärer` : 'Inga registreringar ännu'}
            </div>
          </div>
          <div className="sa-card">
            <div className="sa-label">Flest samtal på en dag</div>
            <div className="sa-value-xl" style={{ marginTop: 8, color: '#38bdf8' }}>
              {bestCallsDay ? `${fmt(bestCallsDay.calls ?? 0)} samtal` : '—'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>
              {bestCallsDay
                ? `${bestCallsDay.entry_date}${bestCallsDay.contacts != null ? ` · ${fmt(bestCallsDay.contacts)} kontakter` : ''}`
                : 'Logga samtalsantal för att sätta rekord'}
            </div>
          </div>
          <div className="sa-card">
            <div className="sa-label">Totalt upparbetat TB · Streak</div>
            <div className="sa-value-xl" style={{ marginTop: 8 }}>
              {fmtMoney(allEntries.reduce((s, e) => s + e.tb_sek, 0))}
            </div>
            <div style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 4 }}>
              Fördelat på {allEntries.length} registrerade dagar · Längsta svit: {longestStreak} dagar
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
