'use client';

/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Min säljprofil (Sales DNA).
 * Användaren väljer och justerar allt själv. AI-förslag visas bara som förslag
 * och ändrar profilen först när användaren väljer "Använd".
 * ------------------------------------------------------------------ */

import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { PP_LIBRARY, PP_CATEGORIES, PP_TONES, toneLabel, type Phrase, type PhraseCategoryId, type PhraseTone } from '@/lib/power-phrases';
import type { PersonalPhraseData } from '@/lib/power-phrases-data';
import { fold } from '@/lib/power-phrases-search';
import {
  CLOSING_APPROACHES,
  COMM_STYLES,
  DNA_NOTES_MAX,
  DNA_LIST_MAX,
  DNA_READY_AT,
  HUMOR_LEVELS,
  OBJECTION_APPROACHES,
  OBJECTION_APPROACH_MAX,
  dnaSummary,
  patchDna,
  suggestionSummaryForAi,
  toggleDnaId,
  type ClosingApproachId,
  type CommStyleId,
  type DnaSuggestion,
  type HumorId,
  type ObjectionApproachId,
  type SalesDna,
  suggestionValueValid,
} from '@/lib/sales-dna';

const DNA_READY_AT_LABEL = DNA_READY_AT;

type Props = {
  all: Phrase[];
  byId: Map<string, Phrase>;
  data: PersonalPhraseData;
  update: (fn: (d: PersonalPhraseData) => PersonalPhraseData) => void;
  favCount: number;
  /** Visas utan att öppnas, t.ex. i testning. */
  startOpen?: boolean;
};

const LIST_KIND = [
  { key: 'openings', label: 'Öppningar' },
  { key: 'objections', label: 'Invändningar' },
  { key: 'closings', label: 'Avslut' },
] as const;

const FIELD_LABEL: Record<DnaSuggestion['field'], string> = {
  communication: 'Kommunikationsstil',
  humor: 'Humor',
  tone: 'Tonalitet',
  objectionApproach: 'Hantera invändningar',
  closingApproach: 'Avslut',
};

function valueLabel(field: DnaSuggestion['field'], value: string): string {
  if (field === 'communication') return COMM_STYLES.find((x) => x.id === value)?.label ?? value;
  if (field === 'humor') return HUMOR_LEVELS.find((x) => x.id === value)?.label ?? value;
  if (field === 'tone') return toneLabel(value as PhraseTone);
  if (field === 'objectionApproach') return OBJECTION_APPROACHES.find((x) => x.id === value)?.label ?? value;
  return CLOSING_APPROACHES.find((x) => x.id === value)?.label ?? value;
}

export function SalesDnaPanel({ all, byId, data, update, favCount, startOpen = false }: Props) {
  const [open, setOpen] = useState(startOpen);
  const [suggestions, setSuggestions] = useState<DnaSuggestion[] | null>(null);
  const [suggestState, setSuggestState] = useState<'idle' | 'loading' | 'building' | 'error'>('idle');
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [listKind, setListKind] = useState<(typeof LIST_KIND)[number]['key']>('openings');
  const dna = data.dna;

  const summary = useMemo(
    () =>
      dnaSummary({
        dna,
        signals: data.signals,
        own: data.own,
        copies: data.copies,
        categoryOf: (id) => byId.get(id)?.category,
        favCount,
      }),
    [dna, data.signals, data.own, data.copies, byId, favCount],
  );

  const now = () => new Date().toISOString();
  const setDna = (patch: Partial<SalesDna>) => update((d) => ({ ...d, dna: patchDna(d.dna, patch, now()) }));

  const hits = useMemo(() => {
    const q = fold(search.trim());
    if (!q) return [] as Phrase[];
    const pool: Phrase[] = [...PP_LIBRARY, ...data.own];
    return pool.filter((p) => fold(p.text).includes(q)).slice(0, 6);
  }, [search, data.own]);

  function addToList(id: string) {
    const key = listKind;
    const list = dna[key];
    if (list.includes(id)) return;
    if (list.length >= DNA_LIST_MAX) return;
    setDna({ [key]: [...list, id] } as Partial<SalesDna>);
    setSearch('');
  }

  function removeFromList(key: (typeof LIST_KIND)[number]['key'], id: string) {
    setDna({ [key]: dna[key].filter((x) => x !== id) } as Partial<SalesDna>);
  }

  async function askSuggestions() {
    setSuggestState('loading');
    setSuggestError(null);
    try {
      const res = await fetch('/api/power-phrases/dna/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ summary: suggestionSummaryForAi(summary, dna) }),
      });
      const json = (await res.json().catch(() => ({}))) as { suggestions?: DnaSuggestion[]; building?: boolean; error?: string };
      if (!res.ok) {
        setSuggestState('error');
        setSuggestError(json.error || 'Förslagen gick inte att hämta just nu.');
        return;
      }
      if (json.building) {
        setSuggestState('building');
        setSuggestions([]);
        return;
      }
      setSuggestState('idle');
      setSuggestions(json.suggestions ?? []);
    } catch {
      setSuggestState('error');
      setSuggestError('Det gick inte att nå tjänsten. Kontrollera anslutningen och försök igen.');
    }
  }

  function applySuggestion(s: DnaSuggestion) {
    if (!suggestionValueValid(s.field, s.value)) return;
    if (s.field === 'objectionApproach') {
      if (!dna.objectionApproach.includes(s.value as ObjectionApproachId) && dna.objectionApproach.length < OBJECTION_APPROACH_MAX) {
        setDna({ objectionApproach: [...dna.objectionApproach, s.value as ObjectionApproachId] });
      }
    } else if (s.field === 'closingApproach') {
      setDna({ closingApproach: s.value as ClosingApproachId });
    } else {
      setDna({ [s.field]: s.value } as Partial<SalesDna>);
    }
    setSuggestions((list) => (list ?? []).filter((x) => x !== s));
  }

  const summaryLines = summary.ready
    ? [
        { k: 'Vanligaste ton', v: summary.topTone ? toneLabel(summary.topTone) : 'För lite underlag ännu' },
        {
          k: 'Mest sparade typer',
          v: summary.savedTypes.length ? summary.savedTypes.map((c) => catLabel(c.id)).join(', ') : 'Inga egna formuleringar ännu',
        },
        {
          k: 'Favoritkategorier',
          v: summary.topCategories.length ? summary.topCategories.map((c) => catLabel(c.id)).join(', ') : 'För lite underlag ännu',
        },
        {
          k: 'Signaturfraser',
          v: summary.signatureCount ? `${summary.signatureCount} st` : 'Inga ännu',
        },
      ]
    : [];

  return (
    <section className="dna card" aria-label="Min säljprofil">
      <div className="dna-head">
        <div>
          <span className="ll-kicker">MIN SÄLJPROFIL</span>
          <p className="muted dna-sub">
            {summary.ready
              ? 'Profilen följer med när formuleringar föreslås. Du väljer själv vad som gäller.'
              : `Profilen byggs upp. ${summary.total} av ${DNA_READY_AT_LABEL} signaler. Inga slutsatser visas än.`}
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} /> {open ? 'Dölj profil' : 'Visa profil'}
        </button>
      </div>

      {!open && summary.ready && (
        <dl className="dna-mini">
          {summaryLines.slice(0, 2).map((l) => (
            <div key={l.k}>
              <dt>{l.k}</dt>
              <dd>{l.v}</dd>
            </div>
          ))}
        </dl>
      )}

      {open && (
        <div className="dna-body">
          <div className="dna-progress" role="progressbar" aria-label="Underlag för profilen" aria-valuemin={0} aria-valuemax={DNA_READY_AT_LABEL} aria-valuenow={Math.min(summary.total, DNA_READY_AT_LABEL)}>
            <span style={{ width: `${Math.round(summary.progress * 100)}%` }} />
          </div>

          {summary.ready && (
            <dl className="dna-summary" aria-label="Mönster i dina val">
              {summaryLines.map((l) => (
                <div key={l.k}>
                  <dt>{l.k}</dt>
                  <dd>{l.v}</dd>
                </div>
              ))}
              {summary.feedbackLeader && (
                <div>
                  <dt>Mest uppskattad omskrivning</dt>
                  <dd>{REMIX_LABEL[summary.feedbackLeader] ?? summary.feedbackLeader}</dd>
                </div>
              )}
            </dl>
          )}

          <div className="dna-field">
            <span className="pp-label">Kommunikationsstil</span>
            <div className="pp-quick" role="group" aria-label="Kommunikationsstil">
              {COMM_STYLES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`pp-chip${dna.communication === c.id ? ' on' : ''}`}
                  aria-pressed={dna.communication === c.id}
                  onClick={() => setDna({ communication: dna.communication === c.id ? null : (c.id as CommStyleId) })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="dna-field">
            <span className="pp-label">Humor</span>
            <div className="pp-quick" role="group" aria-label="Humor">
              {HUMOR_LEVELS.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`pp-chip${dna.humor === h.id ? ' on' : ''}`}
                  aria-pressed={dna.humor === h.id}
                  onClick={() => setDna({ humor: dna.humor === h.id ? null : (h.id as HumorId) })}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div className="dna-field">
            <label className="pp-label" htmlFor="dna-tone">Föredragen tonalitet</label>
            <select
              id="dna-tone"
              className="select"
              value={dna.tone ?? ''}
              onChange={(e) => setDna({ tone: (e.target.value || null) as PhraseTone | null })}
            >
              <option value="">Ingen vald</option>
              {PP_TONES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="dna-field">
            <span className="pp-label">Sätt att hantera invändningar (högst {OBJECTION_APPROACH_MAX})</span>
            <div className="pp-quick" role="group" aria-label="Sätt att hantera invändningar">
              {OBJECTION_APPROACHES.map((a) => {
                const on = dna.objectionApproach.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`pp-chip${on ? ' on' : ''}`}
                    aria-pressed={on}
                    disabled={!on && dna.objectionApproach.length >= OBJECTION_APPROACH_MAX}
                    onClick={() =>
                      setDna({
                        objectionApproach: on
                          ? dna.objectionApproach.filter((x) => x !== a.id)
                          : toggleDnaId(dna.objectionApproach, a.id, OBJECTION_APPROACH_MAX) as ObjectionApproachId[],
                      })
                    }
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="dna-field">
            <span className="pp-label">Föredraget avslut</span>
            <div className="pp-quick" role="group" aria-label="Föredraget avslut">
              {CLOSING_APPROACHES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`pp-chip${dna.closingApproach === c.id ? ' on' : ''}`}
                  aria-pressed={dna.closingApproach === c.id}
                  onClick={() => setDna({ closingApproach: dna.closingApproach === c.id ? null : (c.id as ClosingApproachId) })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="dna-field">
            <span className="pp-label">Föredragna formuleringar</span>
            <div className="dna-lists">
              {LIST_KIND.map((k) => (
                <div key={k.key} className="dna-list">
                  <span className="dna-list-head">
                    {k.label} <span className="muted">({dna[k.key].length}/{DNA_LIST_MAX})</span>
                  </span>
                  {dna[k.key].length === 0 && <p className="pp-hint">Inga valda ännu.</p>}
                  <ul className="dna-chips">
                    {dna[k.key].map((id) => (
                      <li key={id}>
                        <span className="dna-chip-text">{trim(byId.get(id)?.text ?? 'Formuleringen finns inte längre')}</span>
                        <button type="button" className="btn btn-xs btn-ghost" onClick={() => removeFromList(k.key, id)} aria-label={`Ta bort ${k.label.toLowerCase()}`}>
                          <Icon name="trash" size={11} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="dna-add">
              <label className="pp-label" htmlFor="dna-add-kind">Lägg till som</label>
              <select id="dna-add-kind" className="select" value={listKind} onChange={(e) => setListKind(e.target.value as typeof listKind)}>
                {LIST_KIND.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                  </option>
                ))}
              </select>
              <input
                className="input"
                aria-label="Sök formulering att lägga till"
                placeholder="Sök i biblioteket eller dina egna"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {hits.length > 0 && (
                <ul className="dna-hits">
                  {hits.map((p) => (
                    <li key={p.id}>
                      <span className="dna-chip-text">{trim(p.text)}</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        disabled={dna[listKind].includes(p.id) || dna[listKind].length >= DNA_LIST_MAX}
                        onClick={() => addToList(p.id)}
                      >
                        <Icon name="plus" size={11} /> Lägg till
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="dna-field">
            <label className="pp-label" htmlFor="dna-notes">Personliga anteckningar</label>
            <textarea
              id="dna-notes"
              className="input dna-notes"
              rows={3}
              maxLength={DNA_NOTES_MAX}
              value={dna.notes}
              placeholder="Det du vill komma ihåg om ditt sätt att prata"
              onChange={(e) => setDna({ notes: e.target.value })}
            />
            <p className="pp-hint">
              {DNA_NOTES_MAX - dna.notes.length} tecken kvar. Anteckningar sparas bara för dig och skickas aldrig till AI.
            </p>
          </div>

          <div className="dna-ai">
            <div className="dna-ai-head">
              <span className="pp-label">Förslag från AI</span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => void askSuggestions()} disabled={suggestState === 'loading'}>
                <Icon name="sparkles" size={13} /> {suggestState === 'loading' ? 'Tar fram…' : 'Få förslag'}
              </button>
            </div>
            <p className="pp-hint">Förslagen bygger på mönster i dina val. De ändrar inget förrän du väljer Använd.</p>
            {suggestState === 'building' && <p className="pp-hint" role="status">För lite underlag ännu. Fortsätt använda Power Phrases så byggs profilen upp.</p>}
            {suggestState === 'error' && (
              <p className="pp-error" role="alert">
                {suggestError}
              </p>
            )}
            {suggestions && suggestions.length === 0 && suggestState === 'idle' && <p className="pp-hint">Inga förslag just nu.</p>}
            {suggestions && suggestions.length > 0 && (
              <ul className="dna-suggest">
                {suggestions.map((s, i) => (
                  <li key={`${s.field}-${s.value}-${i}`} className="dna-suggest-item">
                    <span className="pp-label">{FIELD_LABEL[s.field]}: {valueLabel(s.field, s.value)}</span>
                    <p className="pp-hint">{s.reason}</p>
                    <div className="pp-actions">
                      <button type="button" className="btn btn-sm" onClick={() => applySuggestion(s)}>
                        <Icon name="check" size={13} /> Använd
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSuggestions((list) => (list ?? []).filter((x) => x !== s))}>
                        Avvisa
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {dna.updatedAt && <p className="pp-hint dna-saved">Senast ändrad {new Date(dna.updatedAt).toLocaleDateString('sv-SE')}</p>}
        </div>
      )}
    </section>
  );
}

const REMIX_LABEL: Record<string, string> = {
  naturlig: 'Mer naturlig',
  avslappnad: 'Mer avslappnad',
  skamtsam: 'Mer humoristisk',
  professionell: 'Mer professionell',
  empatisk: 'Mer empatisk',
  sjalvsaker: 'Mer självsäker',
  direkt: 'Kortare och tydligare',
  personlig: 'Mer personlig',
  oliver: 'Mer Oliver/Stille',
};

function catLabel(id: PhraseCategoryId): string {
  return PP_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

function trim(text: string): string {
  return text.length > 80 ? `${text.slice(0, 78)}…` : text;
}

