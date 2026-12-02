'use client';

/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — verktyg: Situation Radar, Följdfrågor, Kombinationer,
 * Samlingar och Kvalitetskontroll. Allt läser biblioteket men skriver aldrig
 * över det. Personliga val lagras i användarens egen data.
 * ------------------------------------------------------------------ */

import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { PP_CATEGORIES, PP_TEXT_MAX, toneLabel, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import { fold } from '@/lib/power-phrases-search';
import { RADAR_SITUATIONS, radarFor, type RadarSituationId } from '@/lib/power-phrases-radar';
import { FOLLOWUP_TOPICS, followUpFor, followUpFromText, type FollowUpResult } from '@/lib/power-phrases-followup';
import { COMBO_FLOWS, COMBO_SLOTS, comboFlow, comboText, type ComboSlotId } from '@/lib/power-phrases-combos';
import {
  COLLECTION_TEMPLATES,
  COLLECTION_ITEMS_MAX,
  addToCollection,
  createCollection,
  deleteCollection,
  moveInCollection,
  removeFromCollection,
  renameCollection,
  type PhraseCollection,
} from '@/lib/power-phrases-collections';
import { VIPO_TERMS_VERIFIED, ruleCheck, type QualityFlag, type QualityResult } from '@/lib/power-phrases-quality';
import type { PersonalPhraseData } from '@/lib/power-phrases-data';
import { BRIDGE_TRANSITIONS } from '@/lib/power-phrases-bridges';

export type ToolId = 'radar' | 'folj' | 'kombo' | 'samling' | 'kvalitet';

const TOOLS: { id: ToolId; label: string; icon: 'bulb' | 'repeat' | 'swords' | 'save' | 'check' }[] = [
  { id: 'radar', label: 'Situation', icon: 'bulb' },
  { id: 'folj', label: 'Följdfråga', icon: 'repeat' },
  { id: 'kombo', label: 'Flöden', icon: 'swords' },
  { id: 'samling', label: 'Samlingar', icon: 'save' },
  { id: 'kvalitet', label: 'Kvalitet', icon: 'check' },
];

type Props = {
  all: Phrase[];
  byId: Map<string, Phrase>;
  data: PersonalPhraseData;
  update: (fn: (d: PersonalPhraseData) => PersonalPhraseData) => void;
  onCopy: (text: string) => Promise<boolean>;
  initial?: ToolId;
  /** Används av Live Call för att visa en enda panel utan flikrad. */
  compact?: boolean;
};

export function PowerPhrasesTools({ all, byId, data, update, onCopy, initial = 'radar', compact = false }: Props) {
  const [tool, setTool] = useState<ToolId>(initial);
  return (
    <section className={`pp-tools card${compact ? ' pp-tools-compact' : ''}`} aria-label="Verktyg för samtalet">
      {!compact && (
        <div className="pp-quick" role="tablist" aria-label="Välj verktyg">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tool === t.id}
              className={`pp-chip${tool === t.id ? ' on' : ''}`}
              onClick={() => setTool(t.id)}
            >
              <Icon name={t.icon} size={13} /> {t.label}
            </button>
          ))}
        </div>
      )}
      {tool === 'radar' && <RadarPanel onCopy={onCopy} />}
      {tool === 'folj' && <FollowUpPanel onCopy={onCopy} />}
      {tool === 'kombo' && <CombosPanel onCopy={onCopy} />}
      {tool === 'samling' && <CollectionsPanel all={all} byId={byId} data={data} update={update} onCopy={onCopy} />}
      {tool === 'kvalitet' && <QualityPanel all={all} onCopy={onCopy} />}
    </section>
  );
}

/* ---------- 01. Situation Radar ---------- */

export function RadarPanel({ onCopy, situation: fixed }: { onCopy: (t: string) => Promise<boolean>; situation?: RadarSituationId }) {
  const [sit, setSit] = useState<RadarSituationId>(fixed ?? 'skeptisk');
  const [step, setStep] = useState(0);
  const r = useMemo(() => radarFor(sit, step), [sit, step]);
  const bridgeLabel = BRIDGE_TRANSITIONS.find((b) => b.id === r.bridge?.transition)?.label;

  return (
    <div className="pp-radar" aria-label="Situation Radar">
      {!fixed && (
        <div className="pp-radar-sits" role="group" aria-label="Välj situation">
          {RADAR_SITUATIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`pp-chip${sit === s.id ? ' on' : ''}`}
              aria-pressed={sit === s.id}
              onClick={() => {
                setSit(s.id);
                setStep(0);
              }}
            >
              {s.label.replace(/^Kunden /, '')}
            </button>
          ))}
        </div>
      )}
      <ul className="pp-radar-list">
        {r.phrases.map((p) => (
          <li key={p.id} className="pp-radar-item">
            <p className="pp-text">{p.text}</p>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => onCopy(p.text)} aria-label="Kopiera formulering">
              <Icon name="copy" size={13} /> Kopiera
            </button>
          </li>
        ))}
      </ul>
      <div className="pp-radar-extra">
        <div>
          <span className="pp-label">Följdfråga</span>
          <p className="pp-text">{r.followUp}</p>
        </div>
        {r.bridge && (
          <div>
            <span className="pp-label">Övergång{bridgeLabel ? `: ${bridgeLabel}` : ''}</span>
            <p className="pp-text">{r.bridge.text}</p>
          </div>
        )}
        <div>
          <span className="pp-label">Tonläge: {toneLabel(r.tone.id)}</span>
          <p className="pp-hint">{r.tone.why}</p>
        </div>
      </div>
      <div className="pp-actions">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setStep((s) => s + 1)}>
          <Icon name="refresh" size={13} /> Nästa förslag
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onCopy(r.followUp)}>
          <Icon name="copy" size={13} /> Kopiera följdfråga
        </button>
      </div>
    </div>
  );
}

/* ---------- 03. Follow-up Generator ---------- */

export function FollowUpPanel({ onCopy }: { onCopy: (t: string) => Promise<boolean> }) {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<FollowUpResult | null>(null);
  const [step, setStep] = useState(0);

  function run(text: string) {
    setResult(followUpFromText(text, 0));
    setStep(0);
  }

  function topic(id: string) {
    setInput('');
    setResult(followUpFor(id, 0));
    setStep(0);
  }

  function next() {
    if (!result) return;
    const s = step + 1;
    setStep(s);
    setResult(followUpFor(result.caseId, s));
  }

  const rows: { key: 'confirm' | 'deepen' | 'follow'; label: string }[] = [
    { key: 'confirm', label: 'Bekräftelse' },
    { key: 'deepen', label: 'Fördjupande fråga' },
    { key: 'follow', label: 'Följdfråga' },
  ];

  return (
    <div className="pp-folj" aria-label="Följdfrågor">
      <form
        className="pp-folj-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim()) run(input);
        }}
      >
        <label className="pp-label" htmlFor="pp-folj-input">Kundens replik</label>
        <div className="pp-searchrow">
          <input
            id="pp-folj-input"
            className="input"
            value={input}
            maxLength={300}
            placeholder="Till exempel: Jag har redan hemförsäkring."
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn btn-sm" disabled={!input.trim()}>
            <Icon name="sparkles" size={13} /> Ta fram
          </button>
        </div>
      </form>
      <div className="pp-quick" role="group" aria-label="Vanliga invändningar">
        {FOLLOWUP_TOPICS.map((t) => (
          <button key={t.id} type="button" className={`pp-chip${result?.caseId === t.id ? ' on' : ''}`} onClick={() => topic(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {result && (
        <div className="pp-folj-result" aria-live="polite">
          <span className="pp-label">Ämne: {result.label}</span>
          {rows.map((row) => (
            <div key={row.key} className="pp-folj-row">
              <span className="pp-label">{row.label}</span>
              <p className="pp-text">{result[row.key]}</p>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => onCopy(result[row.key])}>
                <Icon name="copy" size={13} /> Kopiera
              </button>
            </div>
          ))}
          <div className="pp-folj-row">
            <span className="pp-label">Övergång</span>
            <p className="pp-hint">{BRIDGE_TRANSITIONS.find((b) => b.id === result.bridge)?.label ?? result.bridge}</p>
          </div>
          <div className="pp-actions">
            <button type="button" className="btn btn-sm btn-ghost" onClick={next}>
              <Icon name="refresh" size={13} /> Annan formulering
            </button>
          </div>
          {!input.trim() && <p className="pp-hint">Förslagen är utgångspunkter. Välj det som passar din egen ton.</p>}
        </div>
      )}
      {!result && input.trim() && <p className="pp-hint">Tryck på "Ta fram" för att få förslag.</p>}
    </div>
  );
}

/* ---------- 04. Phrase Combos ---------- */

export function CombosPanel({ onCopy }: { onCopy: (t: string) => Promise<boolean> }) {
  const [flowId, setFlowId] = useState<string>(COMBO_FLOWS[0].id);
  const flow = comboFlow(flowId) ?? COMBO_FLOWS[0];
  const [picks, setPicks] = useState<Partial<Record<ComboSlotId, number>>>({});
  const [off, setOff] = useState<Partial<Record<ComboSlotId, boolean>>>({});

  const chosen = (slot: ComboSlotId) => {
    const list = flow.slots[slot];
    return list[(picks[slot] ?? 0) % list.length];
  };
  const parts: Partial<Record<ComboSlotId, string>> = {};
  for (const s of COMBO_SLOTS) if (!off[s.id]) parts[s.id] = chosen(s.id);
  const text = comboText(parts);

  return (
    <div className="pp-combo" aria-label="Samtalsflöden">
      <div className="pp-quick" role="group" aria-label="Välj flöde">
        {COMBO_FLOWS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`pp-chip${f.id === flow.id ? ' on' : ''}`}
            aria-pressed={f.id === flow.id}
            onClick={() => {
              setFlowId(f.id);
              setPicks({});
              setOff({});
            }}
          >
            {f.title}
          </button>
        ))}
      </div>
      <p className="pp-hint">{flow.scenario} Förslag: välj de delar som passar dig. Du kan hoppa över en del.</p>
      <ul className="pp-combo-slots">
        {COMBO_SLOTS.map((s) => {
          const list = flow.slots[s.id];
          const idx = (picks[s.id] ?? 0) % list.length;
          return (
            <li key={s.id} className={`pp-combo-slot${off[s.id] ? ' is-off' : ''}`}>
              <div className="pp-combo-head">
                <label className="pp-combo-toggle">
                  <input
                    type="checkbox"
                    checked={!off[s.id]}
                    onChange={(e) => setOff((o) => ({ ...o, [s.id]: !e.target.checked }))}
                  />
                  <span className="pp-label">{s.label}</span>
                </label>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={list.length < 2 || !!off[s.id]}
                  onClick={() => setPicks((p) => ({ ...p, [s.id]: idx + 1 }))}
                >
                  <Icon name="refresh" size={12} /> Byt
                </button>
              </div>
              <p className="pp-text">{off[s.id] ? 'Hoppas över' : chosen(s.id)}</p>
            </li>
          );
        })}
      </ul>
      <div className="pp-combo-out">
        <span className="pp-label">Ihopsatt</span>
        <p className="pp-text">{text || 'Välj minst en del.'}</p>
        <div className="pp-actions">
          <button type="button" className="btn btn-sm" disabled={!text} onClick={() => onCopy(text)}>
            <Icon name="copy" size={13} /> Kopiera flödet
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 05. Phrase Collections ---------- */

export function CollectionsPanel({
  all,
  byId,
  data,
  update,
  onCopy,
}: {
  all: Phrase[];
  byId: Map<string, Phrase>;
  data: PersonalPhraseData;
  update: (fn: (d: PersonalPhraseData) => PersonalPhraseData) => void;
  onCopy: (t: string) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState<string | null>(data.collections[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const cols = data.collections;
  const open = cols.find((c) => c.id === openId) ?? null;

  const hits = useMemo(() => {
    const q = fold(search.trim());
    if (!q || !open) return [];
    return all.filter((p) => !open.items.includes(p.id) && fold(p.text).includes(q)).slice(0, 8);
  }, [search, all, open]);

  function save(next: PhraseCollection[]) {
    update((d) => ({ ...d, collections: next }));
  }

  function create(n: string) {
    const now = new Date().toISOString();
    const id = `col-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const res = createCollection(cols, n, now, id);
    if (res.ok === false) return setError(res.error);
    setError(null);
    setName('');
    save(res.list);
    setOpenId(id);
  }

  function rename(id: string, n: string) {
    const res = renameCollection(cols, id, n, new Date().toISOString());
    if (res.ok === false) return setError(res.error);
    setError(null);
    save(res.list);
  }

  function add(phraseId: string) {
    if (!open) return;
    const res = addToCollection(cols, open.id, phraseId, new Date().toISOString());
    if (res.ok === false) return setError(res.error);
    setError(null);
    save(res.list);
  }

  return (
    <div className="pp-cols" aria-label="Mina samlingar">
      <form
        className="pp-searchrow"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create(name);
        }}
      >
        <input
          className="input"
          aria-label="Namn på ny samling"
          value={name}
          maxLength={60}
          placeholder="Ny samling"
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-sm" disabled={!name.trim()}>
          <Icon name="plus" size={13} /> Skapa
        </button>
      </form>
      {cols.length === 0 && (
        <div className="pp-quick" role="group" aria-label="Förslag på samlingar">
          {COLLECTION_TEMPLATES.map((t) => (
            <button key={t} type="button" className="pp-chip" onClick={() => create(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}
      {cols.length > 0 && (
        <div className="pp-quick" role="tablist" aria-label="Samlingar">
          {cols.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === openId}
              className={`pp-chip${c.id === openId ? ' on' : ''}`}
              onClick={() => setOpenId(c.id)}
            >
              {c.name} <span className="muted">({c.items.length})</span>
            </button>
          ))}
        </div>
      )}
      {open && (
        <div className="pp-col-open">
          <div className="pp-col-head">
            <input
              className="input"
              aria-label="Samlingens namn"
              defaultValue={open.name}
              key={open.id + open.name}
              maxLength={60}
              onBlur={(e) => {
                if (e.target.value.trim() && e.target.value.trim() !== open.name) rename(open.id, e.target.value);
              }}
            />
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                save(deleteCollection(cols, open.id));
                setOpenId(cols.find((c) => c.id !== open.id)?.id ?? null);
              }}
            >
              <Icon name="trash" size={13} /> Ta bort samling
            </button>
          </div>
          {open.items.length === 0 && <p className="pp-hint">Tom än. Sök och lägg till formuleringar nedan.</p>}
          <ul className="pp-col-items">
            {open.items.map((id, i) => {
              const p = byId.get(id);
              return (
                <li key={id} className="pp-col-item">
                  <p className="pp-text">{p ? p.text : 'Formuleringen finns inte längre.'}</p>
                  <div className="pp-actions">
                    {p && (
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => onCopy(p.text)} aria-label="Kopiera">
                        <Icon name="copy" size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={i === 0}
                      onClick={() => save(moveInCollection(cols, open.id, id, -1, new Date().toISOString()))}
                      aria-label="Flytta upp"
                    >
                      <Icon name="chevron-up" size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={i === open.items.length - 1}
                      onClick={() => save(moveInCollection(cols, open.id, id, 1, new Date().toISOString()))}
                      aria-label="Flytta ner"
                    >
                      <Icon name="chevron-down" size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => save(removeFromCollection(cols, open.id, id, new Date().toISOString()))}
                      aria-label="Ta bort ur samlingen"
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="pp-col-add">
            <label className="pp-label" htmlFor="pp-col-search">
              Lägg till ({open.items.length}/{COLLECTION_ITEMS_MAX})
            </label>
            <div className="pp-searchrow">
              <input
                id="pp-col-search"
                className="input"
                value={search}
                placeholder="Sök i biblioteket"
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <ul className="pp-col-hits">
              {hits.map((p) => (
                <li key={p.id} className="pp-col-item">
                  <p className="pp-text">{p.text}</p>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => add(p.id)}>
                    <Icon name="plus" size={12} /> Lägg till
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 06. Quality Check ---------- */

const FLAG_CLASS: Record<QualityFlag['severity'], string> = { info: 'pp-flag', varning: 'pp-flag pp-flag-warn' };

export function QualityPanel({ all, onCopy }: { all: Phrase[]; onCopy: (t: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState<PhraseCategoryId | ''>('');
  const [flags, setFlags] = useState<QualityFlag[] | null>(null);
  const [ai, setAi] = useState<QualityResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function check() {
    const t = text.trim();
    if (!t) return;
    setFlags(ruleCheck(t, { others: all, category: category || null }));
    setAi(null);
    setAiError(null);
  }

  async function askAi() {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/power-phrases/quality', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: t, category: category || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { result?: QualityResult; error?: string };
      if (!res.ok || !json.result) setAiError(json.error || 'Kontrollen gick inte att göra just nu.');
      else setAi(json.result);
    } catch {
      setAiError('Kontrollen gick inte att göra just nu. Kontrollera anslutningen.');
    } finally {
      setBusy(false);
    }
  }

  const left = PP_TEXT_MAX - text.length;

  return (
    <div className="pp-quality" aria-label="Kvalitetskontroll">
      <label className="pp-label" htmlFor="pp-quality-text">Formulering att granska</label>
      <textarea
        id="pp-quality-text"
        className="input pp-quality-input"
        rows={3}
        maxLength={PP_TEXT_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Klistra in en formulering du vill kontrollera"
      />
      <div className="pp-searchrow">
        <select className="input" aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as PhraseCategoryId | '')}>
          <option value="">Ingen kategori</option>
          {PP_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <span className="pp-hint">{left} tecken kvar</span>
      </div>
      <div className="pp-actions">
        <button type="button" className="btn btn-sm" disabled={!text.trim()} onClick={check}>
          <Icon name="check" size={13} /> Snabbkontroll
        </button>
        <button type="button" className="btn btn-sm btn-ghost" disabled={!text.trim() || busy} onClick={askAi}>
          <Icon name="sparkles" size={13} /> {busy ? 'Granskar…' : 'AI-granskning'}
        </button>
      </div>
      {!VIPO_TERMS_VERIFIED && (
        <p className="pp-hint" role="note">
          Verifierade ViPo-villkor saknas i systemet. Produktpåståenden markeras därför som obekräftade och bedöms inte.
        </p>
      )}
      {flags && (
        <ul className="pp-flags" aria-label="Regelkontroll">
          {flags.length === 0 && <li className="pp-flag">Inga regelvarningar.</li>}
          {flags.map((f) => (
            <li key={f.id} className={FLAG_CLASS[f.severity]}>
              {f.label}
            </li>
          ))}
        </ul>
      )}
      {aiError && (
        <p className="pp-error" role="alert">
          {aiError}
        </p>
      )}
      {ai && (
        <div className="pp-quality-ai" aria-live="polite">
          <dl className="pp-quality-scores">
            <div><dt>Tydlighet</dt><dd>{ai.clarity.score || 'saknas'}/5</dd><dd className="pp-hint">{ai.clarity.comment}</dd></div>
            <div><dt>Naturligt språk</dt><dd>{ai.natural.score || 'saknas'}/5</dd><dd className="pp-hint">{ai.natural.comment}</dd></div>
            <div><dt>Relevans</dt><dd>{ai.relevance.score || 'saknas'}/5</dd><dd className="pp-hint">{ai.relevance.comment}</dd></div>
          </dl>
          {ai.repetition && <p className="pp-hint">Upprepningar: {ai.repetition}</p>}
          {ai.pressure && <p className="pp-hint">Pressande språk: {ai.pressure}</p>}
          {ai.claims.length > 0 && (
            <ul className="pp-flags">
              {ai.claims.map((c, i) => (
                <li key={i} className="pp-flag pp-flag-warn">
                  Produktpåstående: "{c.text}". Status: obekräftat.
                </li>
              ))}
            </ul>
          )}
          <span className="pp-label">Förbättrat alternativ</span>
          <p className="pp-text">{ai.improved}</p>
          {ai.why && <p className="pp-hint">{ai.why}</p>}
          <div className="pp-actions">
            <button type="button" className="btn btn-sm" onClick={() => onCopy(ai.improved)}>
              <Icon name="copy" size={13} /> Kopiera förbättringen
            </button>
          </div>
          <p className="pp-hint">Biblioteket ändras inte. Kopiera och spara själv om du vill ha den som egen formulering.</p>
        </div>
      )}
    </div>
  );
}
