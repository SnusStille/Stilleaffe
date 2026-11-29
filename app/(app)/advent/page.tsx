'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Modal } from '@/components/ui';
import { AdventSnow } from '@/components/advent-snow';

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

export default function AdventCalendarPage() {
  const { me, toast } = useApp();
  const [doors, setDoors] = useState<DoorState[]>([]);
  const [today, setToday] = useState('');
  const [teamPoints, setTeamPoints] = useState(0);
  const [selected, setSelected] = useState<DoorState | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [riddleInput, setRiddleInput] = useState('');
  const [scratched, setScratched] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => {
    fetch('/api/advent', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j?.doors)) {
          setDoors(j.doors);
          setToday(j.today || '');
          setTeamPoints(Number(j.totalTeamPoints || 0));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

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
      }).then(() => load()).catch(() => {});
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
      load();
    } catch (e: any) {
      toast(e?.message || 'Fel', 'err');
    } finally {
      setBusy(false);
    }
  };

  const completedCount = doors.filter((d) => d.completedByMe).length;

  return (
    <div className="sa-page">
      <AdventSnow />
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-pill sa-pill-amber" style={{ marginBottom: 10 }}>DECEMBER 1–24, 2026 · SVENSK TID</div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 600, letterSpacing: '-0.03em' }}>
            StilleAffe Julkalender
          </h1>
          <p style={{ color: 'var(--sa-text-2)', fontSize: 14, marginTop: 4 }}>
            24 luckor av säljutmaningar, quiz, skraplotter och gemensamma team-bonusar.
          </p>
        </div>
        <div className="sa-card" style={{ padding: '12px 18px', textAlign: 'right' }}>
          <div className="sa-label">Teamets Julpoäng</div>
          <div style={{ fontSize: 22, fontWeight: 600, marginTop: 2, color: 'var(--sa-accent)' }}>{teamPoints} p</div>
          <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>{completedCount} / 24 klara av dig ({me.display_name})</div>
        </div>
      </div>

      {/* 24 Doors Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))',
          gap: 12,
        }}
      >
        {doors.map((d) => {
          const isFinale = d.day === 24;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => openDoor(d)}
              className="sa-card sa-card-hover"
              style={{
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: 124,
                opacity: d.unlocked ? 1 : 0.45,
                borderColor: d.completedByMe
                  ? 'rgba(16, 185, 129, 0.35)'
                  : isFinale && d.unlocked
                    ? 'rgba(245, 158, 11, 0.4)'
                    : 'var(--sa-border)',
                background: d.completedByMe ? 'var(--sa-accent-soft)' : 'var(--sa-surface)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em' }}>{d.day}</span>
                <span className={`sa-pill ${d.completedByMe ? 'sa-pill-accent' : d.unlocked ? 'sa-pill-amber' : ''}`}>
                  {d.completedByMe ? 'Klar' : d.unlocked ? 'Öppen' : 'Låst'}
                </span>
              </div>
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--sa-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {d.category}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{d.title}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Door Modal */}
      {selected && (
        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={`Lucka ${selected.day} — ${selected.title}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="sa-pill">{selected.category}</span>
              <span style={{ fontSize: 13, color: 'var(--sa-accent)', fontWeight: 600 }}>+{selected.points} poäng</span>
            </div>

            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--sa-text)' }}>{selected.prompt}</p>

            {/* Quiz */}
            {selected.kind === 'quiz' && selected.options && !selected.completedByMe && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selected.options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    className="sa-btn"
                    style={{
                      justifyContent: 'flex-start',
                      borderColor: quizChoice === idx ? 'var(--sa-accent)' : 'var(--sa-border)',
                    }}
                    onClick={() => setQuizChoice(idx)}
                  >
                    {opt}
                  </button>
                ))}
                <button
                  type="button"
                  className="sa-btn sa-btn-primary"
                  disabled={quizChoice === null || busy}
                  onClick={() => {
                    if (quizChoice === selected.correctIndex) {
                      completeDoor(selected, String(quizChoice));
                    } else {
                      toast('Inte riktigt! Testa igen.', 'err');
                    }
                  }}
                >
                  Svara
                </button>
              </div>
            )}

            {/* Scratch */}
            {selected.kind === 'scratch' && !scratched && (
              <button
                type="button"
                className="sa-btn sa-btn-primary"
                onClick={() => {
                  setScratched(true);
                  completeDoor(selected, 'scratched');
                }}
              >
                Skrapa fram överraskningen
              </button>
            )}

            {/* Riddle */}
            {selected.kind === 'riddle' && !selected.completedByMe && (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  value={riddleInput}
                  onChange={(e) => setRiddleInput(e.target.value)}
                  placeholder="Ditt svar..."
                  style={{ flex: 1, padding: '9px 12px', borderRadius: 9, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
                />
                <button
                  type="button"
                  className="sa-btn sa-btn-primary"
                  disabled={!riddleInput.trim() || busy}
                  onClick={() => {
                    const norm = riddleInput.trim().toLowerCase();
                    if (selected.answerText && norm.includes(selected.answerText)) {
                      completeDoor(selected, norm);
                    } else {
                      toast('Fel svar – tänk en gång till!', 'err');
                    }
                  }}
                >
                  Gissa
                </button>
              </div>
            )}

            {/* Team Gate */}
            {selected.kind === 'team_gate' && (
              <div className="sa-card" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <div className="sa-label" style={{ marginBottom: 6 }}>Team Gate ({selected.completedBy.length} / 3 klara)</div>
                <div style={{ fontSize: 13, color: 'var(--sa-text-2)' }}>
                  Klara: {selected.completedBy.length ? selected.completedBy.join(', ') : 'Ingen ännu'}
                </div>
              </div>
            )}

            {/* Standard complete button for challenge, tip, team_gate, finale */}
            {['challenge', 'tip', 'team_gate', 'finale'].includes(selected.kind) && !selected.completedByMe && (
              <button
                type="button"
                className="sa-btn sa-btn-primary"
                disabled={busy}
                onClick={() => completeDoor(selected, 'done')}
              >
                {busy ? 'Sparar...' : 'Markera som klar'}
              </button>
            )}

            {(selected.completedByMe || scratched) && (
              <div className="sa-card" style={{ background: 'var(--sa-accent-soft)', borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                <div className="sa-label" style={{ color: 'var(--sa-accent)' }}>Belöning</div>
                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{selected.rewardText}</div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {today && (
        <div style={{ fontSize: 12, color: 'var(--sa-muted)', textAlign: 'center' }}>
          Kalenderdatum (Europe/Stockholm): {today}
        </div>
      )}
    </div>
  );
}
