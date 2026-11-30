'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Badge, Modal, Skeleton } from '@/components/ui';
import { AdventSnow } from '@/components/advent-snow';
import { DailyMissionView, type MissionDashboardData } from '@/components/daily-mission-view';

type DoorState = {
  day: number;
  title: string;
  category: string;
  kind: string;
  points: number;
  unlocked: boolean;
  openedByMe: boolean;
  completedByMe: boolean;
  completedBy: string[];
  prompt: string;
  options?: string[];
  correctIndex?: number;
  answerText?: string;
  rewardText: string;
};

export default function DailyMissionAndAdventPage() {
  const { me, toast } = useApp();
  const [section, setSection] = useState<'mission' | 'december'>('mission');
  const [missionData, setMissionData] = useState<MissionDashboardData | null>(null);
  const [loadingMission, setLoadingMission] = useState(true);

  const [doors, setDoors] = useState<DoorState[]>([]);
  const [today, setToday] = useState('');
  const [teamPoints, setTeamPoints] = useState(0);
  const [selected, setSelected] = useState<DoorState | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [riddleInput, setRiddleInput] = useState('');
  const [scratched, setScratched] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/advent', { credentials: 'same-origin', cache: 'no-store' });
      const j = await res.json();
      if (Array.isArray(j?.doors)) {
        setDoors(j.doors);
        setToday(j.today || '');
        setTeamPoints(Number(j.totalTeamPoints || 0));
      }
      if (j?.missionData) {
        setMissionData(j.missionData);
      }
    } catch {
      // handled gracefully in UI
    } finally {
      setLoadingMission(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openDoor = async (d: DoorState) => {
    if (!d.unlocked) {
      toast(`Lucka ${d.day} öppnas ${d.day} december 2026.`, 'info');
      return;
    }
    setSelected(d);
    setQuizChoice(null);
    setRiddleInput('');
    setScratched(d.completedByMe);

    if (!d.openedByMe) {
      fetch('/api/advent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'open', day: d.day }),
      })
        .then(() => void load())
        .catch(() => {});
    }
  };

  const completeDoor = async (d: DoorState, answer?: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/advent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'complete', day: d.day, answer }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte slutföra lucka');
      toast(`Lucka ${d.day} klar! +${d.points}p till teamet`, 'ok');
      setSelected((prev) => (prev ? { ...prev, completedByMe: true } : null));
      await load();
    } catch (e: any) {
      toast(e?.message || 'Fel', 'err');
    } finally {
      setBusy(false);
    }
  };

  const completedCount = doors.filter((d) => d.completedByMe).length;
  const unlockedCount = doors.filter((d) => d.unlocked).length;
  const daysToStart = useMemo(() => {
    if (!today || today >= '2026-12-01') return 0;
    const ms = Date.parse('2026-12-01T12:00:00Z') - Date.parse(`${today}T12:00:00Z`);
    return Math.max(1, Math.round(ms / 86_400_000));
  }, [today]);

  return (
    <div className="ll-page">
      {section === 'december' && <AdventSnow />}

      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">
            {section === 'mission'
              ? 'ARBETE · EVERY DAY HAS A PURPOSE'
              : 'ARBETE · 1–24 DECEMBER 2026'}
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>
            {section === 'mission' ? 'Label Lab — The Daily Mission' : 'Label Lab Julkalender'}
          </h1>
          <p className="ll-subtitle">
            {section === 'mission'
              ? me.role === 'seller'
                ? 'Se nästa arbetsdags exakta arbetstid, mål och fokus — styrt av din verkliga månadstakt.'
                : 'Avslöjas automatiskt kl 10:00 svensk tid varje vardag måndag–fredag och skickas till Andreen.'
              : '24 luckor med säljuppdrag, quiz och gemensamma team-bonusar.'}
          </p>
        </div>

        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div className="segmented" role="tablist" aria-label="Välj läge">
            <button
              type="button"
              role="tab"
              aria-selected={section === 'mission'}
              className={section === 'mission' ? 'on' : ''}
              onClick={() => setSection('mission')}
            >
              The Daily Mission
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'december'}
              className={section === 'december' ? 'on' : ''}
              onClick={() => setSection('december')}
            >
              Decemberluckor (1–24)
            </button>
          </div>
        </div>
      </header>

      {section === 'mission' ? (
        loadingMission ? (
          <div className="stack" style={{ gap: 14 }}>
            <Skeleton height={220} />
            <Skeleton height={280} />
          </div>
        ) : missionData ? (
          <DailyMissionView data={missionData} onReload={load} toast={toast} />
        ) : (
          <div className="card">
            <h2 style={{ fontSize: 17, fontWeight: 650 }}>Kunde inte läsa The Daily Mission</h2>
            <p className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>
              Kontrollera databasanslutningen och kör migrationen för Daily Mission om den ännu inte körts i Supabase.
            </p>
          </div>
        )
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            {daysToStart > 0 ? (
              <Badge tone="ice">
                Öppnar om {daysToStart} {daysToStart === 1 ? 'dag' : 'dagar'} · 1 dec
              </Badge>
            ) : (
              <Badge tone="ice">{unlockedCount} / 24 öppna</Badge>
            )}
            <Badge tone="gold">{teamPoints} team-poäng</Badge>
            <Badge tone="mint">
              {completedCount} / 24 klara ({me.display_name})
            </Badge>
          </div>

          <div className="advent-grid">
            {doors.map((d) => {
              const isFinale = d.day === 24;
              const cls = [
                'advent-door',
                d.completedByMe ? 'done' : '',
                isFinale && d.unlocked ? 'finale' : '',
                !d.unlocked ? 'locked' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button key={d.day} type="button" onClick={() => openDoor(d)} className={cls}>
                  <div className="row-between" style={{ width: '100%' }}>
                    <span
                      style={{
                        fontSize: 22,
                        fontWeight: 750,
                        letterSpacing: '-0.03em',
                        color: isFinale ? 'var(--gold)' : 'var(--tx)',
                      }}
                    >
                      {d.day}
                    </span>
                    <Badge tone={d.completedByMe ? 'mint' : d.unlocked ? 'gold' : 'default'}>
                      {d.completedByMe ? 'Klar' : d.unlocked ? 'Öppen' : 'Låst'}
                    </Badge>
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--mu)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                      }}
                    >
                      {d.category}
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2, color: 'var(--tx)' }}>
                      {d.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selected && (
        <Modal open onClose={() => setSelected(null)} title={`Lucka ${selected.day} — ${selected.title}`}>
          <div className="stack" style={{ gap: 16 }}>
            <div className="row-between">
              <Badge>{selected.category}</Badge>
              <span style={{ fontSize: 13, color: 'var(--mint)', fontWeight: 650 }}>
                +{selected.points} poäng
              </span>
            </div>

            <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--tx-2)' }}>{selected.prompt}</p>

            {selected.kind === 'quiz' && selected.options && !selected.completedByMe && (
              <div className="stack" style={{ gap: 8 }}>
                {selected.options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    className="btn"
                    style={{
                      justifyContent: 'flex-start',
                      borderColor: quizChoice === idx ? 'var(--mint)' : undefined,
                      background: quizChoice === idx ? 'rgba(52, 211, 153, 0.1)' : undefined,
                    }}
                    onClick={() => setQuizChoice(idx)}
                  >
                    {opt}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={quizChoice === null || busy}
                  onClick={() => {
                    if (quizChoice === selected.correctIndex) completeDoor(selected, String(quizChoice));
                    else toast('Inte riktigt! Testa igen.', 'err');
                  }}
                >
                  Svara
                </button>
              </div>
            )}

            {selected.kind === 'scratch' && !scratched && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setScratched(true);
                  completeDoor(selected, 'scratched');
                }}
              >
                Skrapa fram överraskningen
              </button>
            )}

            {selected.kind === 'riddle' && !selected.completedByMe && (
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1 }}
                  value={riddleInput}
                  onChange={(e) => setRiddleInput(e.target.value)}
                  placeholder="Ditt svar…"
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!riddleInput.trim() || busy}
                  onClick={() => {
                    const norm = riddleInput.trim().toLowerCase();
                    if (selected.answerText && norm.includes(selected.answerText)) completeDoor(selected, norm);
                    else toast('Fel svar – tänk en gång till!', 'err');
                  }}
                >
                  Gissa
                </button>
              </div>
            )}

            {selected.kind === 'team_gate' && (
              <div className="card tight flat">
                <div className="ll-kicker" style={{ marginBottom: 4 }}>
                  Team Gate ({selected.completedBy.length} / 3 klara)
                </div>
                <div style={{ fontSize: 13, color: 'var(--tx-2)' }}>
                  Klara: {selected.completedBy.length ? selected.completedBy.join(', ') : 'Ingen ännu'}
                </div>
              </div>
            )}

            {['challenge', 'tip', 'team_gate', 'finale'].includes(selected.kind) && !selected.completedByMe && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => completeDoor(selected, 'done')}
              >
                {busy ? 'Sparar…' : 'Markera som klar'}
              </button>
            )}

            {(selected.completedByMe || scratched) && (
              <div
                className="card tight flat"
                style={{ borderColor: 'rgba(52, 211, 153, 0.3)', background: 'rgba(16, 185, 129, 0.08)' }}
              >
                <span className="ll-kicker mint">Belöning</span>
                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{selected.rewardText}</div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {today && section === 'december' && (
        <div style={{ fontSize: 12, color: 'var(--mu)', textAlign: 'center' }}>
          Kalenderdatum (Europe/Stockholm): {today}
        </div>
      )}
    </div>
  );
}
