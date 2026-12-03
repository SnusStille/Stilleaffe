'use client';

/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — AI Style Converter. Klistra in eller välj en formulering
 * och få tre omskrivningar i vald stil. Stilen följer säljprofilen som
 * standard, men användaren kan alltid välja en annan. Inget sparas automatiskt.
 * ------------------------------------------------------------------ */

import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { PP_CATEGORIES, PP_LIBRARY, PP_TEXT_MAX, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import { fold, REMIX_STYLES, type RemixStyleId } from '@/lib/power-phrases-search';
import { defaultRemixStyle, dnaHint, type SalesDna } from '@/lib/sales-dna';

type Props = {
  all: Phrase[];
  dna: SalesDna;
  onCopy: (text: string) => Promise<boolean>;
  /** Sparar en variant som egen formulering. Biblioteket ändras inte. */
  onSave: (text: string, style: RemixStyleId, category: PhraseCategoryId, favorite: boolean) => void;
  onStyle: (style: RemixStyleId) => void;
  onFeedback: (style: RemixStyleId, up: boolean) => void;
};

export function StyleConverter({ all, dna, onCopy, onSave, onStyle, onFeedback }: Props) {
  const [text, setText] = useState('');
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [category, setCategory] = useState<PhraseCategoryId>('oppningar');
  const [picked, setPicked] = useState<RemixStyleId | null>(null);
  const [search, setSearch] = useState('');
  const [variants, setVariants] = useState<string[]>([]);
  const [usedStyle, setUsedStyle] = useState<RemixStyleId | null>(null);
  const [rejected, setRejected] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<Record<string, 'saved' | 'fav'>>({});
  const [votes, setVotes] = useState<Record<string, 'up' | 'down'>>({});

  const defaultStyle = defaultRemixStyle(dna);
  const style: RemixStyleId = picked ?? defaultStyle;
  const styleLabel = REMIX_STYLES.find((s) => s.id === style)?.label ?? style;

  const hits = useMemo(() => {
    const q = fold(search.trim());
    if (!q) return [] as Phrase[];
    return PP_LIBRARY.filter((p) => fold(p.text).includes(q)).slice(0, 6);
  }, [search]);

  function fromLibrary(p: Phrase) {
    setSourceId(p.id);
    setText(p.text);
    setCategory(p.category);
    setSearch('');
    setVariants([]);
  }

  async function convert() {
    const t = text.trim();
    if (t.length < 5) {
      setError('Skriv eller klistra in minst fem tecken.');
      return;
    }
    setLoading(true);
    setError(null);
    setVariants([]);
    setSaved({});
    setVotes({});
    try {
      // Biblioteksformuleringar skickas som id, så att servern använder den riktiga texten.
      const libraryId = sourceId && PP_LIBRARY.some((p) => p.id === sourceId) ? sourceId : null;
      const body: Record<string, unknown> = {
        phraseId: libraryId ?? (sourceId?.startsWith('egen-') ? sourceId : 'fri'),
        style,
        profile: dnaHint(dna),
      };
      if (!libraryId) {
        body.text = t;
        body.category = category;
      }
      const res = await fetch('/api/power-phrases/remix', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { variants?: string[]; rejected?: number; error?: string };
      if (!res.ok || !json.variants) {
        setError(json.error || 'Det gick inte att skriva om just nu.');
        return;
      }
      setVariants(json.variants);
      setUsedStyle(style);
      setRejected(json.rejected ?? 0);
      onStyle(style);
    } catch {
      setError('Det gick inte att nå tjänsten. Kontrollera anslutningen och försök igen.');
    } finally {
      setLoading(false);
    }
  }

  const sourcePhrase = sourceId ? all.find((p) => p.id === sourceId) : null;

  return (
    <section className="conv card" aria-label="Omskrivning">
      <div className="dna-head">
        <div>
          <span className="ll-kicker">OMSKRIVNING</span>
          <p className="muted dna-sub">Klistra in en formulering eller välj från biblioteket. Sakinnebörden ska vara densamma.</p>
        </div>
      </div>

      <label className="pp-label" htmlFor="conv-text">Klistra in eller skriv en text</label>
      <textarea
        id="conv-text"
        className="input conv-input"
        rows={3}
        maxLength={PP_TEXT_MAX}
        value={text}
        placeholder="Klistra in en formulering"
        onChange={(e) => {
          // Ändrad text behandlas som fri text. Biblioteket ändras aldrig.
          setText(e.target.value);
          setSourceId(null);
        }}
      />
      {sourcePhrase && <p className="pp-hint">Hämtad från biblioteket. Ändrar du texten behandlas den som fri text.</p>}

      <div className="conv-row">
        <input className="input" aria-label="Sök i biblioteket" placeholder="Eller sök i biblioteket" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="select" aria-label="Kategori för fri text" value={category} onChange={(e) => setCategory(e.target.value as PhraseCategoryId)} disabled={!!sourcePhrase}>
          {PP_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {hits.length > 0 && (
        <ul className="dna-hits">
          {hits.map((p) => (
            <li key={p.id}>
              <span className="dna-chip-text">{p.text.length > 80 ? `${p.text.slice(0, 78)}…` : p.text}</span>
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => fromLibrary(p)}>
                Använd
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="conv-styles" role="group" aria-label="Välj stil">
        {REMIX_STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`pp-chip${style === s.id ? ' on' : ''}`}
            aria-pressed={style === s.id}
            title={s.hint}
            onClick={() => setPicked(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className="pp-hint">
        {picked === null ? `Standard från din säljprofil: ${styleLabel}.` : `Vald stil: ${styleLabel}.`}
        {picked !== null && picked !== defaultStyle && (
          <>
            {' '}
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => setPicked(null)}>
              Använd profilens stil
            </button>
          </>
        )}
      </p>

      <div className="pp-actions">
        <button type="button" className="btn btn-sm" onClick={() => void convert()} disabled={loading || text.trim().length < 5}>
          <Icon name="sparkles" size={13} /> {loading ? 'Skriver om…' : 'Skriv om'}
        </button>
      </div>

      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}

      {variants.length > 0 && (
        <div className="conv-out" aria-live="polite">
          <span className="pp-label">Tre alternativ · {REMIX_STYLES.find((s) => s.id === usedStyle)?.label}</span>
          <ul className="pp-variants">
            {variants.map((v, i) => {
              const key = `${i}-${v.slice(0, 16)}`;
              const st = saved[key];
              const vote = votes[key];
              return (
                <li key={key} className="pp-variant">
                  <p className="pp-text">{v}</p>
                  <div className="pp-actions">
                    <button type="button" className="btn btn-sm" onClick={() => void onCopy(v)}>
                      <Icon name="copy" size={13} /> Kopiera
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={!!st}
                      onClick={() => {
                        onSave(v, usedStyle ?? style, category, false);
                        setSaved((s) => ({ ...s, [key]: 'saved' }));
                      }}
                    >
                      <Icon name="save" size={13} /> {st ? 'Sparad som egen' : 'Spara som egen'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={st === 'fav'}
                      onClick={() => {
                        onSave(v, usedStyle ?? style, category, true);
                        setSaved((s) => ({ ...s, [key]: 'fav' }));
                      }}
                    >
                      <Icon name="star" size={13} /> {st === 'fav' ? 'Favorit' : 'Favoritmarkera'}
                    </button>
                  </div>
                  <div className="pp-actions conv-vote" role="group" aria-label="Feedback på förslaget">
                    <button
                      type="button"
                      className={`btn btn-xs btn-ghost${vote === 'up' ? ' on' : ''}`}
                      aria-pressed={vote === 'up'}
                      disabled={!!vote}
                      onClick={() => {
                        setVotes((x) => ({ ...x, [key]: 'up' }));
                        onFeedback(usedStyle ?? style, true);
                      }}
                    >
                      Bra förslag
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs btn-ghost${vote === 'down' ? ' on' : ''}`}
                      aria-pressed={vote === 'down'}
                      disabled={!!vote}
                      onClick={() => {
                        setVotes((x) => ({ ...x, [key]: 'down' }));
                        onFeedback(usedStyle ?? style, false);
                      }}
                    >
                      Inte rätt
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {rejected > 0 && (
            <p className="pp-hint">{rejected} förslag togs bort av säkerhetskontrollen (siffror, statistik eller påståenden som inte är verifierade).</p>
          )}
          <p className="pp-hint">Biblioteket ändras inte. Sparas något, sparas det som din egen formulering.</p>
        </div>
      )}
    </section>
  );
}
