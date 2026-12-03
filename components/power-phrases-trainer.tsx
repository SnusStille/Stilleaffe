'use client';

import { useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { CUSTOMER_TYPES, type CustomerTypeId } from '@/lib/power-phrases-customers';
import { copyText } from '@/lib/copy-text';
import {
  TRAINER_DIFFICULTIES,
  TRAINER_LIMITS,
  TRAINER_OBJECTIONS,
  TRAINER_SITUATIONS,
  type TrainerConfig,
  type TrainerFeedback,
  type TrainerMessage,
} from '@/lib/power-phrases-trainer';

const DEFAULT_CONFIG: TrainerConfig = {
  customer: 'skeptisk',
  difficulty: 'medel',
  situation: 'kall',
  objection: 'pris',
};

type Props = { onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void };

/** Sales Scenario Trainer: AI spelar kunden. Samtalet finns bara i den här vyn. */
export function PowerPhrasesTrainer({ onToast }: Props) {
  const [config, setConfig] = useState<TrainerConfig>(DEFAULT_CONFIG);
  const [started, setStarted] = useState(false);
  const [transcript, setTranscript] = useState<TrainerMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<null | 'turn' | 'feedback'>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<TrainerFeedback | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const full = transcript.length >= TRAINER_LIMITS.maxMessages - 1;

  function start() {
    setTranscript([]);
    setFeedback(null);
    setError(null);
    setDraft('');
    setStarted(true);
  }

  async function call(action: 'turn' | 'feedback', messages: TrainerMessage[]) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch('/api/power-phrases/trainer', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, config, messages }),
      });
      const json = (await res.json().catch(() => ({}))) as { reply?: string; feedback?: TrainerFeedback; error?: string };
      if (!res.ok) {
        setError(json.error || 'Träningen kunde inte nå AI just nu.');
        return null;
      }
      return json;
    } catch {
      setError('Det gick inte att nå tjänsten. Kontrollera anslutningen och försök igen.');
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function sendTurn(history: TrainerMessage[]) {
    const json = await call('turn', history);
    if (json?.reply) {
      setTranscript([...history, { role: 'customer', content: json.reply }]);
      window.setTimeout(() => endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 50);
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text || busy || full) return;
    const next: TrainerMessage[] = [...transcript, { role: 'user', content: text }];
    setTranscript(next);
    setDraft('');
    await sendTurn(next);
  }

  /** Försök igen efter ett fel: samtalet slutar med säljarens replik, så kunden svarar nu. */
  async function retry() {
    if (busy) return;
    await sendTurn(transcript);
  }

  async function getFeedback() {
    if (busy || transcript.length === 0) return;
    const json = await call('feedback', transcript);
    if (json?.feedback) setFeedback(json.feedback);
  }

  async function copyAlt(text: string, idx: number) {
    const ok = await copyText(text);
    if (ok) {
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
      onToast('Förslaget är kopierat.');
    } else {
      onToast('Kunde inte kopiera. Markera texten och kopiera manuellt.', 'err');
    }
  }

  const lastIsUser = transcript.length > 0 && transcript[transcript.length - 1].role === 'user';
  const customer = CUSTOMER_TYPES.find((c) => c.id === config.customer);

  if (!started) {
    return (
      <div className="pp-trainer">
        <TrainerSetup config={config} onChange={setConfig} />
        <p className="muted pp-trainer-note">
          Simulerad kund i en övning. Samtalet sparas inte och ingen riktig kunddata används.
        </p>
        <div className="pp-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={start}>
            <Icon name="play" size={13} /> Starta träning
          </button>
        </div>
      </div>
    );
  }

  if (feedback) {
    return (
      <div className="pp-trainer">
        <TrainerFeedbackView feedback={feedback} copiedIdx={copiedIdx} onCopy={copyAlt} />
        <div className="pp-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setFeedback(null)}>
            <Icon name="chevron-left" size={13} /> Tillbaka till samtalet
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={start}>
            <Icon name="refresh" size={13} /> Starta om
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pp-trainer">
      <div className="pp-trainer-head">
        <span className="muted">
          {customer?.label ?? 'Kund'} · {TRAINER_DIFFICULTIES.find((d) => d.id === config.difficulty)?.label} ·{' '}
          {TRAINER_OBJECTIONS.find((o) => o.id === config.objection)?.label}
        </span>
        <button type="button" className="btn btn-sm btn-ghost" onClick={start} disabled={!!busy}>
          <Icon name="refresh" size={13} /> Starta om
        </button>
      </div>

      <div className="pp-chat" role="log" aria-live="polite" aria-label="Träningssamtal">
        {transcript.length === 0 && (
          <p className="muted pp-chat-empty">Börja med hur du skulle öppna samtalet. Kunden svarar efter dig.</p>
        )}
        {transcript.map((m, i) => (
          <div key={i} className={`pp-bubble ${m.role === 'user' ? 'me' : 'them'}`}>
            <span className="pp-bubble-who">{m.role === 'user' ? 'Du' : 'Kunden'}</span>
            <p>{m.content}</p>
          </div>
        ))}
        {busy === 'turn' && (
          <div className="pp-bubble them pp-typing" role="status">
            <span className="pp-bubble-who">Kunden</span>
            <p className="muted">skriver…</p>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="pp-error-row" role="alert">
          <span className="pp-error">{error}</span>
          {lastIsUser && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => void retry()} disabled={!!busy}>
              Försök igen
            </button>
          )}
        </div>
      )}

      {full ? (
        <p className="muted">Träningspasset är långt nog. Be om feedback nu.</p>
      ) : (
        <form
          className="pp-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            className="textarea pp-textarea"
            rows={2}
            value={draft}
            maxLength={TRAINER_LIMITS.maxMessageChars}
            placeholder="Skriv vad du säger till kunden…"
            aria-label="Ditt svar"
            disabled={!!busy || lastIsUser}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button type="submit" className="btn btn-sm btn-primary" disabled={!!busy || !draft.trim() || lastIsUser}>
            <Icon name="send" size={13} /> Skicka
          </button>
        </form>
      )}

      <div className="pp-actions">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void getFeedback()} disabled={!!busy || transcript.length < 2}>
          <Icon name="bulb" size={13} /> {busy === 'feedback' ? 'Läser samtalet…' : 'Få feedback'}
        </button>
      </div>
    </div>
  );
}

function TrainerSetup({ config, onChange }: { config: TrainerConfig; onChange: (c: TrainerConfig) => void }) {
  const set = <K extends keyof TrainerConfig>(k: K, v: TrainerConfig[K]) => onChange({ ...config, [k]: v });
  return (
    <div className="pp-trainer-setup">
      <div className="field">
        <label htmlFor="ppt-customer">Kundtyp</label>
        <select id="ppt-customer" className="select" value={config.customer} onChange={(e) => set('customer', e.target.value as CustomerTypeId)}>
          {CUSTOMER_TYPES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ppt-difficulty">Svårighetsgrad</label>
        <select id="ppt-difficulty" className="select" value={config.difficulty} onChange={(e) => set('difficulty', e.target.value as TrainerConfig['difficulty'])}>
          {TRAINER_DIFFICULTIES.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}: {d.hint}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ppt-situation">Samtalssituation</label>
        <select id="ppt-situation" className="select" value={config.situation} onChange={(e) => set('situation', e.target.value as TrainerConfig['situation'])}>
          {TRAINER_SITUATIONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ppt-objection">Invändning att träna</label>
        <select id="ppt-objection" className="select" value={config.objection} onChange={(e) => set('objection', e.target.value as TrainerConfig['objection'])}>
          {TRAINER_OBJECTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Dots({ value }: { value: number }) {
  return (
    <span className="pp-dots" aria-label={`${value} av 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= value ? 'on' : ''} />
      ))}
    </span>
  );
}

function TrainerFeedbackView({
  feedback,
  copiedIdx,
  onCopy,
}: {
  feedback: TrainerFeedback;
  copiedIdx: number | null;
  onCopy: (text: string, idx: number) => void;
}) {
  return (
    <div className="pp-feedback">
      <p className="pp-feedback-summary">{feedback.sammanfattning}</p>
      <dl className="pp-feedback-list">
        <div>
          <dt>Hur naturligt det lät <Dots value={feedback.naturlighet.betyg} /></dt>
          <dd>{feedback.naturlighet.kommentar}</dd>
        </div>
        <div>
          <dt>
            Invändningen bemöttes{' '}
            <span className={`pp-yesno ${feedback.invandning.bemotades ? 'yes' : 'no'}`}>{feedback.invandning.bemotades ? 'Ja' : 'Inte helt'}</span>
          </dt>
          <dd>{feedback.invandning.kommentar}</dd>
        </div>
        <div>
          <dt>Relevanta frågor</dt>
          <dd>{feedback.fragor.kommentar}</dd>
        </div>
        <div>
          <dt>Tydlig förklaring</dt>
          <dd>{feedback.forklaring.kommentar}</dd>
        </div>
        <div>
          <dt>Förtroende</dt>
          <dd>{feedback.fortroende.kommentar}</dd>
        </div>
      </dl>
      {feedback.alternativ.length > 0 && (
        <div className="pp-alts">
          <span className="ll-kicker">PRÖVA I STÄLLET</span>
          <ul>
            {feedback.alternativ.map((a, i) => (
              <li key={i} className="pp-alt">
                <span className="muted">Istället för: {a.istallet}</span>
                <p className="pp-text">{a.forslag}</p>
                <button type="button" className={`btn btn-sm pp-copy${copiedIdx === i ? ' done' : ''}`} onClick={() => onCopy(a.forslag, i)}>
                  <Icon name={copiedIdx === i ? 'check' : 'copy'} size={13} /> {copiedIdx === i ? 'Kopierad' : 'Kopiera'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
