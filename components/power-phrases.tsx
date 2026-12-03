'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import { todayISO } from '@/lib/calc';
import { copyText } from '@/lib/copy-text';
import { useFavorites } from '@/lib/favorites';
import {
  DEFAULT_SITUATION_BY_CATEGORY,
  PP_CATEGORIES,
  PP_HINT_MAX,
  PP_LIBRARY,
  PP_SITUATIONS,
  PP_TEXT_MAX,
  PP_TONES,
  categoryOf,
  countByCategory,
  filterPhrases,
  newOwnId,
  removeOwnPhrase,
  situationLabel,
  toneLabel,
  upsertOwnPhrase,
  validatePhraseDraft,
  type OwnPhrase,
  type LibraryScope,
  type Phrase,
  type PhraseCategoryId,
  type PhraseDraft,
  type PhraseSituation,
  type PhraseTone,
} from '@/lib/power-phrases';
import {
  REMIX_STYLES,
  pickDailyPhrase,
  toneForStyle,
  type RemixStyleId,
} from '@/lib/power-phrases-search';
import {
  bumpCopy,
  bumpHistory,
  bumpRecent,
  shownWith,
  toggleInList,
  weeklyOverview,
} from '@/lib/power-phrases-data';
import { usePhraseData } from '@/lib/power-phrases-store';
import type { PersonalPhraseData } from '@/lib/power-phrases-data';
import {
  dnaHint,
  signalCategory,
  signalEdit,
  signalFav,
  signalFeedback,
  signalStyle,
  signalTone,
} from '@/lib/sales-dna';
import { CUSTOMER_DISCLAIMER, CUSTOMER_TYPES, customerFitScore, customerType, rankForCustomer, type CustomerTypeId } from '@/lib/power-phrases-customers';
import { BRIDGE_TRANSITIONS, bridgesFor, type BridgeTransitionId } from '@/lib/power-phrases-bridges';
import { situationSearch } from '@/lib/power-phrases-intelligence';
import { PowerPhrasesTrainer } from '@/components/power-phrases-trainer';
import { PowerPhrasesTools } from '@/components/power-phrases-tools';
import { SalesDnaPanel } from '@/components/sales-dna-panel';
import { SignaturePhrases } from '@/components/signature-phrases';
import { StyleConverter } from '@/components/style-converter';

const FAV_PREFIX = 'pp:';
const favId = (id: string) => `${FAV_PREFIX}${id}`;

/* ------------------------------------------------------------------ *
 * Formuleringskort
 * ------------------------------------------------------------------ */
function PhraseCardView({
  phrase,
  isFav,
  copies,
  onCopy,
  onToggleFav,
  onEdit,
  onDelete,
  onRemix,
  remixOpen,
  showGroup = false,
  remixPanel,
  worked,
  practice,
  onWorked,
  onPractice,
}: {
  phrase: Phrase;
  isFav: boolean;
  copies: number;
  onCopy: (p: Phrase) => Promise<boolean>;
  onToggleFav: (p: Phrase) => void;
  onEdit?: (p: OwnPhrase) => void;
  onDelete?: (p: OwnPhrase) => void;
  onRemix: (p: Phrase) => void;
  remixOpen: boolean;
  showGroup?: boolean;
  remixPanel?: React.ReactNode;
  worked: boolean;
  practice: boolean;
  onWorked: (p: Phrase) => void;
  onPractice: (p: Phrase) => void;
}) {
  const [copied, setCopied] = useState(false);
  const own = 'own' in phrase && phrase.own === true;

  async function handleCopy() {
    const ok = await onCopy(phrase);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <article className={`pp-card${own ? ' pp-card-own' : ''}`} aria-label={`Formulering: ${phrase.text.slice(0, 60)}`}>
      <div className="pp-card-meta">
        <Badge tone="aqua">{toneLabel(phrase.tone)}</Badge>
        <span className="pp-sit">{situationLabel(phrase.situation)}</span>
        {phrase.vipo && (
          <span className="pp-vipo" title="Beskriver ViPos erbjudande. Stäm av mot aktuella villkor">
            ViPo
          </span>
        )}
        {own && <Badge tone="gold">Egen</Badge>}
        {showGroup && phrase.group && <span className="pp-group">{phrase.group}</span>}
      </div>
      <p className="pp-text">{phrase.text}</p>
      {phrase.hint && <p className="pp-hint">När: {phrase.hint}</p>}
      <div className="pp-actions">
        <button
          type="button"
          className={`btn btn-sm btn-ghost pp-fav${isFav ? ' on' : ''}`}
          onClick={() => onToggleFav(phrase)}
          aria-pressed={isFav}
          aria-label={isFav ? 'Ta bort från favoriter' : 'Lägg till i favoriter'}
          title={isFav ? 'Favorit' : 'Lägg till i favoriter'}
        >
          <Icon name="star" size={13} /> Favorit
        </button>
        <button
          type="button"
          className={`btn btn-sm btn-ghost pp-worked${worked ? ' on' : ''}`}
          onClick={() => onWorked(phrase)}
          aria-pressed={worked}
          title="Markera som något som har fungerat bra för dig"
        >
          <Icon name="check" size={13} /> Fungerade bra
        </button>
        <button
          type="button"
          className={`btn btn-sm btn-ghost pp-practice${practice ? ' on' : ''}`}
          onClick={() => onPractice(phrase)}
          aria-pressed={practice}
          title="Lägg i listan över formuleringar att öva mer på"
        >
          <Icon name="repeat" size={13} /> Öva mer
        </button>
        <button
          type="button"
          className={`btn btn-sm btn-ghost pp-remix${remixOpen ? ' on' : ''}`}
          onClick={() => onRemix(phrase)}
          aria-expanded={remixOpen}
          title="Skapa alternativa formuleringar i en annan ton"
        >
          <Icon name="sparkles" size={13} /> Gör om
        </button>
        {own && onEdit && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onEdit(phrase as OwnPhrase)}>
            <Icon name="edit" size={13} /> Redigera
          </button>
        )}
        {own && onDelete && (
          <button type="button" className="btn btn-sm btn-ghost pp-danger" onClick={() => onDelete(phrase as OwnPhrase)}>
            <Icon name="trash" size={13} /> Ta bort
          </button>
        )}
        <button type="button" className={`btn btn-sm pp-copy${copied ? ' done' : ''}`} onClick={() => void handleCopy()}>
          <Icon name={copied ? 'check' : 'copy'} size={13} /> {copied ? 'Kopierad' : 'Kopiera'}
        </button>
      </div>
      {copies > 0 && <span className="pp-copies muted">Kopierad {copies} {copies === 1 ? 'gång' : 'gånger'}</span>}
      {remixPanel}
    </article>
  );
}

/* ------------------------------------------------------------------ *
 * Gör om — tre alternativ i vald ton
 * ------------------------------------------------------------------ */
function RemixPanel({
  phrase,
  onCopy,
  onSave,
  onFavorite,
  profile,
  onStyle,
  onFeedback,
}: {
  phrase: Phrase;
  onCopy: (text: string) => Promise<boolean>;
  onSave: (text: string, style: RemixStyleId) => void;
  /** Sparar varianten som egen formulering och favoritmarkerar den. Biblioteket ändras inte. */
  onFavorite?: (text: string, style: RemixStyleId) => void;
  /** Enum-värden från säljprofilen. Inga texter. */
  profile?: { communication?: string; humor?: string; tone?: string };
  onStyle?: (style: RemixStyleId) => void;
  onFeedback?: (style: RemixStyleId, up: boolean) => void;
}) {
  const [votes, setVotes] = useState<Record<string, 'up' | 'down'>>({});
  const [style, setStyle] = useState<RemixStyleId | null>(null);
  const [loading, setLoading] = useState(false);
  const [variants, setVariants] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rejected, setRejected] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const [favored, setFavored] = useState<string | null>(null);

  async function choose(next: RemixStyleId) {
    setStyle(next);
    setLoading(true);
    setError(null);
    setVariants([]);
    setSaved(null);
    setVotes({});
    try {
      const body: Record<string, unknown> = { phraseId: phrase.id, style: next, profile: profile ?? {} };
      onStyle?.(next);
      if (phrase.id.startsWith('egen-')) {
        body.text = phrase.text;
        body.category = phrase.category;
      }
      const res = await fetch('/api/power-phrases/remix', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { variants?: string[]; rejected?: number; error?: string };
      if (!res.ok || !json.variants) {
        setError(json.error || 'Det gick inte att skapa förslag just nu.');
      } else {
        setVariants(json.variants);
        setRejected(json.rejected ?? 0);
      }
    } catch {
      setError('Det gick inte att nå tjänsten. Kontrollera anslutningen och försök igen.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pp-remix-panel" aria-label={`Gör om: ${phrase.text.slice(0, 40)}`}>
      <div className="pp-remix-styles" role="group" aria-label="Välj stil">
        {REMIX_STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`pp-chip${style === s.id ? ' on' : ''}`}
            aria-pressed={style === s.id}
            title={s.hint}
            onClick={() => void choose(s.id)}
            disabled={loading}
          >
            {s.label}
          </button>
        ))}
      </div>
      {loading && (
        <p className="muted pp-remix-status" role="status">
          Skriver tre alternativ…
        </p>
      )}
      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}
      {!loading && variants.length > 0 && (
        <ul className="pp-variants">
          {variants.map((v, i) => (
            <li key={`${i}-${v.slice(0, 16)}`} className="pp-variant">
              <p className="pp-text">{v}</p>
              <div className="pp-actions">
                <button
                  type="button"
                  className="btn btn-sm pp-copy"
                  onClick={() => void onCopy(v)}
                >
                  <Icon name="copy" size={13} /> Kopiera
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={saved === v}
                  onClick={() => {
                    onSave(v, style!);
                    setSaved(v);
                  }}
                >
                  <Icon name="save" size={13} /> {saved === v ? 'Sparad som egen' : 'Spara som egen'}
                </button>
                {onFavorite && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={favored === v}
                    title="Sparas också som egen formulering och favoritmarkeras"
                    onClick={() => {
                      onFavorite(v, style!);
                      setSaved(v);
                      setFavored(v);
                    }}
                  >
                    <Icon name="star" size={13} /> {favored === v ? 'Favorit' : 'Favoritmarkera'}
                  </button>
                )}
              </div>
              {onFeedback && (
                <div className="pp-actions conv-vote" role="group" aria-label="Feedback på förslaget">
                  <button
                    type="button"
                    className={`btn btn-xs btn-ghost${votes[v] === 'up' ? ' on' : ''}`}
                    aria-pressed={votes[v] === 'up'}
                    disabled={!!votes[v]}
                    onClick={() => {
                      setVotes((x) => ({ ...x, [v]: 'up' }));
                      onFeedback(style!, true);
                    }}
                  >
                    Bra förslag
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs btn-ghost${votes[v] === 'down' ? ' on' : ''}`}
                    aria-pressed={votes[v] === 'down'}
                    disabled={!!votes[v]}
                    onClick={() => {
                      setVotes((x) => ({ ...x, [v]: 'down' }));
                      onFeedback(style!, false);
                    }}
                  >
                    Inte rätt
                  </button>
                </div>
              )}
            </li>
          ))}
          {rejected > 0 && (
            <li className="muted pp-remix-note">
              {rejected} förslag togs bort av säkerhetskontrollen (siffror, statistik eller påståenden som inte är verifierade).
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Redigeringsformulär för egna formuleringar
 * ------------------------------------------------------------------ */
function PhraseEditor({
  initial,
  defaultCategory,
  onSave,
  onCancel,
}: {
  initial: OwnPhrase | null;
  defaultCategory: PhraseCategoryId;
  onSave: (draft: PhraseDraft) => string | null;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial?.text ?? '');
  const [category, setCategory] = useState<PhraseCategoryId>(initial?.category ?? defaultCategory);
  const [situation, setSituation] = useState<PhraseSituation>(initial?.situation ?? DEFAULT_SITUATION_BY_CATEGORY[defaultCategory]);
  const [tone, setTone] = useState<PhraseTone>(initial?.tone ?? 'tydlig');
  const [hint, setHint] = useState(initial?.hint ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = validatePhraseDraft({ text, category, situation, tone, hint });
    if (v.ok === false) {
      setError(v.error);
      return;
    }
    const err = onSave(v.value);
    if (err) setError(err);
  }

  return (
    <form className="pp-editor card" onSubmit={submit} aria-label={initial ? 'Redigera formulering' : 'Ny formulering'}>
      <div className="pp-editor-head">
        <strong>{initial ? 'Redigera formulering' : 'Ny egen formulering'}</strong>
        <span className="muted" style={{ fontSize: 11.5 }}>Sparas bara för dig.</span>
      </div>
      <div className="field">
        <label htmlFor="pp-text">Formulering</label>
        <textarea id="pp-text" className="textarea pp-textarea" value={text} maxLength={PP_TEXT_MAX + 50} onChange={(e) => setText(e.target.value)} rows={3} spellCheck />
        <span className="muted pp-count">
          {text.trim().length}/{PP_TEXT_MAX} tecken
        </span>
      </div>
      <div className="pp-editor-grid">
        <div className="field">
          <label htmlFor="pp-cat">Kategori</label>
          <select
            id="pp-cat"
            className="select"
            value={category}
            onChange={(e) => {
              const next = e.target.value as PhraseCategoryId;
              setCategory(next);
              setSituation(DEFAULT_SITUATION_BY_CATEGORY[next]);
            }}
          >
            {PP_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.no}. {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pp-sit">Situation</label>
          <select id="pp-sit" className="select" value={situation} onChange={(e) => setSituation(e.target.value as PhraseSituation)}>
            {PP_SITUATIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="label" id="pp-tone-label">Tonläge</span>
          <div className="segmented pp-tone-seg" role="group" aria-labelledby="pp-tone-label">
            {PP_TONES.map((t) => (
              <button key={t.id} type="button" className={tone === t.id ? 'on' : ''} aria-pressed={tone === t.id} onClick={() => setTone(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="field">
        <label htmlFor="pp-hint">När passar den? (valfritt)</label>
        <input id="pp-hint" className="input" value={hint} maxLength={PP_HINT_MAX} onChange={(e) => setHint(e.target.value)} />
      </div>
      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}
      <div className="pp-editor-foot">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>
          Avbryt
        </button>
        <button type="submit" className="btn btn-sm btn-primary">
          <Icon name="save" size={13} /> Spara
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ *
 * Huvudvy
 * ------------------------------------------------------------------ */
/** Antal formuleringskort som renderas åt gången. Resten visas med "Visa fler". */
const PHRASE_PAGE = 30;

/** Memoiserat kort. Fungerar bara om callbacks är stabila, se useStableCallback. */
const PhraseCard = memo(PhraseCardView);

/** Stabil callback: samma referens mellan renderingar, men alltid den senaste logiken. */
function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}

export function PowerPhrasesView() {
  const { me, toast } = useApp();
  const username = me.username;
  const { favs, toggle: toggleFav } = useFavorites(username);
  const { data, loaded, saveError, loadError, update } = usePhraseData(username);
  const own = data.own;
  const recent = data.recent;
  const copies = data.copies;
  const dna = data.dna;
  const favIds = favs.filter((f) => f.startsWith(FAV_PREFIX));

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PhraseCategoryId | null>(null);
  const [tone, setTone] = useState<PhraseTone | null>(null);
  const [situation, setSituation] = useState<PhraseSituation | null>(null);
  const [scope, setScope] = useState<LibraryScope>('alla');
  const [sortOwn, setSortOwn] = useState<'nyast' | 'alfa' | 'kopierad'>('nyast');
  const [editor, setEditor] = useState<{ mode: 'new' } | { mode: 'edit'; phrase: OwnPhrase } | null>(null);
  const [remixId, setRemixId] = useState<string | null>(null);
  const [dailyCopied, setDailyCopied] = useState(false);
  const [dailyRemix, setDailyRemix] = useState(false);
  const [customerId, setCustomerId] = useState<CustomerTypeId | null>(null);
  const [bridgeKey, setBridgeKey] = useState<BridgeTransitionId>('oppning-behov');
  const [showTrainer, setShowTrainer] = useState(false);
  const [shown, setShown] = useState(PHRASE_PAGE);
  const customer = customerType(customerId);

  // Djuplänk: /phrases?kategori=invandningar&situation=skeptisk&q=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    const cat = p.get('kategori') as PhraseCategoryId | null;
    if (cat && PP_CATEGORIES.some((c) => c.id === cat)) setCategory(cat);
    const sit = p.get('situation') as PhraseSituation | null;
    if (sit && PP_SITUATIONS.some((s) => s.id === sit)) setSituation(sit);
    const q = p.get('q');
    if (q) setQuery(q);
  }, []);

  const all: Phrase[] = useMemo(() => [...PP_LIBRARY, ...own], [own]);
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p] as const)), [all]);
  const libraryCounts = useMemo(() => countByCategory(PP_LIBRARY), []);
  const activeCategory = category ? categoryOf(category) : null;
  const isBrowsing = category !== null || scope !== 'alla' || query.trim() !== '' || tone !== null || situation !== null;

  // Samma filter som tidigare, utan sökordet. Sökningen går över detta urval.
  const base = useMemo(
    () => filterPhrases(all, { category, tone, situation, scope, favIds: favs.filter((f) => f.startsWith(FAV_PREFIX)), recentIds: recent }),
    [all, category, tone, situation, scope, favs, recent],
  );

  const results: Phrase[] = useMemo(() => {
    if (query.trim()) {
      return situationSearch(query, base, {
        limit: 12,
        perCategory: 3,
        bonus: (p) => (customer ? customerFitScore(p, customer) / 2 : 0),
      }).map((h) => h.phrase);
    }
    if (scope === 'alla') return rankForCustomer(base, customer);
    if (scope === 'egna') {
      const list = [...base];
      if (sortOwn === 'alfa') list.sort((a, b) => a.text.localeCompare(b.text, 'sv'));
      if (sortOwn === 'kopierad') list.sort((a, b) => (copies[b.id] ?? 0) - (copies[a.id] ?? 0));
      if (sortOwn === 'nyast') list.sort((a, b) => ((b as OwnPhrase).updatedAt ?? '').localeCompare((a as OwnPhrase).updatedAt ?? ''));
      return list;
    }
    return base;
  }, [query, base, scope, sortOwn, copies, customer]);

  // Dagens formulering: stabilt för dagen, byts manuellt, undviker nyligen visade.
  const today = todayISO();
  const dailyStored = data.daily && data.daily.date === today ? data.daily : null;
  const daily: Phrase = useMemo(() => {
    if (dailyStored) {
      const p = byId.get(dailyStored.id);
      if (p) return p;
    }
    return pickDailyPhrase({ dateKey: today, shownIds: data.daily?.shown ?? [] });
    // data.daily?.shown ändras bara tillsammans med datumet/ID:t i praktiken
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byId, dailyStored?.id, today]);

  useEffect(() => {
    if (!loaded) return;
    if (dailyStored?.id === daily.id && byId.get(daily.id)) return;
    update((d) => {
      if (d.daily && d.daily.date === today && byId.has(d.daily.id)) return d;
      const pick = pickDailyPhrase({ dateKey: today, shownIds: d.daily?.shown ?? [] });
      return { ...d, daily: shownWith(d.daily, today, pick.id) };
    });
  }, [loaded, today, dailyStored?.id, daily.id, byId, update]);

  function newDaily() {
    update((d) => {
      const current = d.daily && d.daily.date === today ? d.daily.id : null;
      const pick = pickDailyPhrase({
        dateKey: today,
        shownIds: d.daily?.shown ?? [],
        avoidId: current,
        salt: String(Date.now()),
      });
      return { ...d, daily: shownWith(d.daily, today, pick.id) };
    });
  }

  /** Phrase DNA: räknar användarens val. Bara räknare, aldrig texter. */
  function signal(fn: (s: PersonalPhraseData['signals']) => PersonalPhraseData['signals']) {
    update((d) => ({ ...d, signals: fn(d.signals) }));
  }

  function pickTone(t: PhraseTone) {
    setTone(t);
    signal((s) => signalTone(s, t));
  }

  function toggleFavorite(p: Phrase) {
    const adding = !favs.includes(favId(p.id));
    toggleFav(favId(p.id));
    if (adding) signal((s) => signalFav(s, p.category));
  }

  function markCopied(p: Phrase) {
    update((d) => ({
      ...d,
      copies: bumpCopy(d.copies, p.id),
      recent: bumpRecent(d.recent, p.id),
      history: bumpHistory(d.history, today, 'c'),
      signals: signalTone(signalCategory(d.signals, p.category), p.tone),
    }));
  }

  function toggleWorked(p: Phrase) {
    update((d) => ({ ...d, worked: toggleInList(d.worked, p.id) }));
  }

  function togglePractice(p: Phrase) {
    update((d) => ({ ...d, practice: toggleInList(d.practice, p.id) }));
  }

  const handleCopy = async (p: Phrase) => {
    const ok = await copyText(p.text);
    if (ok) {
      markCopied(p);
      toast('Formuleringen är kopierad.');
    } else {
      toast('Kunde inte kopiera. Markera texten och kopiera manuellt.', 'err');
    }
    return ok;
  };

  const handleCopyText = async (text: string) => {
    const ok = await copyText(text);
    toast(ok ? 'Varianten är kopierad.' : 'Kunde inte kopiera. Markera texten och kopiera manuellt.', ok ? undefined : 'err');
    return ok;
  };

  function resetBrowse() {
    setCategory(null);
    setScope('alla');
    setTone(null);
    setSituation(null);
    setQuery('');
    setEditor(null);
    setRemixId(null);
  }

  function openScope(next: LibraryScope) {
    setCategory(null);
    setTone(null);
    setSituation(null);
    setQuery('');
    setScope(next);
  }

  function saveDraft(draft: PhraseDraft): string | null {
    const now = new Date().toISOString();
    if (editor?.mode === 'edit') {
      const id = editor.phrase.id;
      update((d) => ({ ...d, own: upsertOwnPhrase(d.own, id, draft, now), signals: signalEdit(d.signals) }));
      toast('Formuleringen är uppdaterad.');
    } else {
      update((d) => ({ ...d, own: upsertOwnPhrase(d.own, null, draft, now), history: bumpHistory(d.history, today, 'n') }));
      toast('Formuleringen är sparad.');
    }
    setEditor(null);
    return null;
  }

  function saveRemixAsOwn(text: string, style: RemixStyleId, source: Phrase, favorite = false) {
    const draft = { text, category: source.category, situation: source.situation, tone: toneForStyle(style), hint: undefined };
    const v = validatePhraseDraft(draft);
    if (v.ok === false) {
      toast(v.error, 'err');
      return;
    }
    const now = new Date().toISOString();
    const id = newOwnId();
    update((d) => ({
      ...d,
      own: [{ id, ...v.value, own: true, updatedAt: now }, ...d.own],
      history: bumpHistory(d.history, today, 'n'),
      signals: favorite ? signalFav(d.signals, source.category) : d.signals,
    }));
    if (favorite) {
      if (!favs.includes(favId(id))) toggleFav(favId(id));
      toast('Sparad som egen formulering och favoritmarkerad.');
    } else {
      toast('Sparad som egen formulering.');
    }
  }

  function scrollToEditor() {
    requestAnimationFrame(() => document.querySelector('.pp-editor')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  function openEdit(p: OwnPhrase) {
    setEditor({ mode: 'edit', phrase: p });
    scrollToEditor();
  }

  function openNew() {
    setEditor({ mode: 'new' });
    scrollToEditor();
  }

  /** Omskrivningens "Spara som egen". Samma regler som övriga egna formuleringar. */
  function saveConverted(text: string, style: RemixStyleId, category: PhraseCategoryId, favorite: boolean) {
    saveRemixAsOwn(text, style, { id: '', text, category, situation: DEFAULT_SITUATION_BY_CATEGORY[category], tone: 'avslappnad' }, favorite);
  }

  function deleteOwn(p: OwnPhrase) {
    if (!window.confirm('Ta bort den här formuleringen? Det går inte att ångra.')) return;
    update((d) => ({
      ...d,
      own: removeOwnPhrase(d.own, p.id),
      recent: d.recent.filter((x) => x !== p.id),
      worked: d.worked.filter((x) => x !== p.id),
      practice: d.practice.filter((x) => x !== p.id),
    }));
    if (favs.includes(favId(p.id))) toggleFav(favId(p.id));
    toast('Formuleringen är borttagen.');
  }

  const heading = activeCategory
    ? activeCategory.label
    : scope === 'favoriter'
      ? 'Favoriter'
      : scope === 'senast'
        ? 'Senast använda'
        : scope === 'egna'
          ? 'Egna formuleringar'
          : query.trim()
            ? 'Sökresultat'
            : 'Power Phrases';

  // Mest använda: små listor, inga stora statistikpaneler.
  const topCopied = useMemo(
    () =>
      Object.entries(copies)
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => byId.get(id))
        .filter((p): p is Phrase => !!p)
        .slice(0, 3),
    [copies, byId],
  );
  const favPhrases = useMemo(
    () => favs.filter((f) => f.startsWith(FAV_PREFIX)).map((f) => byId.get(f.slice(FAV_PREFIX.length))).filter((p): p is Phrase => !!p),
    [favs, byId],
  );
  const topFavs = useMemo(
    () => [...favPhrases].sort((a, b) => (copies[b.id] ?? 0) - (copies[a.id] ?? 0)).slice(0, 3),
    [favPhrases, copies],
  );

  // Stabila callbacks, så att memoiserade kort inte renderas om vid varje förändring.
  const onCopyCard = useStableCallback((p: Phrase) => handleCopy(p));
  const onToggleFavCard = useStableCallback((p: Phrase) => toggleFavorite(p));
  const onEditCard = useStableCallback((p: OwnPhrase) => setEditor({ mode: 'edit', phrase: p }));
  const onDeleteCard = useStableCallback((p: OwnPhrase) => deleteOwn(p));
  const onRemixCard = useStableCallback((p: Phrase) => setRemixId((cur) => (cur === p.id ? null : p.id)));
  const onWorkedCard = useStableCallback((p: Phrase) => toggleWorked(p));
  const onPracticeCard = useStableCallback((p: Phrase) => togglePractice(p));

  // Visa om filtren ändras, inte om användaren kopierar (då ska listan stå kvar).
  useEffect(() => {
    setShown(PHRASE_PAGE);
  }, [query, category, tone, situation, scope, customerId, sortOwn]);
  const visible = useMemo(() => results.slice(0, shown), [results, shown]);

  const renderCard = (p: Phrase, groupMode: boolean) => (
    <PhraseCard
      key={p.id}
      phrase={p}
      isFav={favs.includes(favId(p.id))}
      copies={copies[p.id] ?? 0}
      onCopy={onCopyCard}
      onToggleFav={onToggleFavCard}
      onEdit={onEditCard}
      onDelete={onDeleteCard}
      onRemix={onRemixCard}
      remixOpen={remixId === p.id}
      showGroup={!groupMode}
      worked={data.worked.includes(p.id)}
      practice={data.practice.includes(p.id)}
      onWorked={onWorkedCard}
      onPractice={onPracticeCard}
      remixPanel={
        remixId === p.id ? (
          <RemixPanel
            phrase={p}
            onCopy={handleCopyText}
            onSave={(text, style) => saveRemixAsOwn(text, style, p)}
            onFavorite={(text, style) => saveRemixAsOwn(text, style, p, true)}
            profile={dnaHint(dna)}
            onStyle={(st) => signal((s) => signalStyle(s, st))}
            onFeedback={(st, up) => signal((s) => signalFeedback(s, st, up))}
          />
        ) : undefined
      }
    />
  );

  const groupByGroup =
    !query.trim() && (category === 'invandningar' || category === 'behovsfragor' || category === 'forklaringar' || category === 'avslut');

  return (
    <div className="pp-root">
      {loadError && (
        <p className="pp-sync-warning" role="alert">
          Dina formuleringar kunde inte läsas från servern. Visar det som finns i den här webbläsaren. Nya ändringar sparas först när anslutningen fungerar. Ladda om sidan för att försöka igen.
        </p>
      )}
      {saveError && !loadError && (
        <p className="pp-sync-warning" role="status">
          Ändringar kunde inte sparas på servern just nu. De finns kvar i den här webbläsaren och sparas igen nästa gång.
        </p>
      )}

      {/* 1. Dagens formulering */}
      {!isBrowsing && (
        <section className="pp-daily card" aria-label="Dagens Power Phrase">
          <div className="pp-daily-head">
            <span className="ll-kicker aqua">DAGENS POWER PHRASE</span>
            <span className="pp-sit">
              {categoryOf(daily.category).label} · {situationLabel(daily.situation)}
            </span>
          </div>
          <p className="pp-daily-text">{daily.text}</p>
          <div className="pp-actions">
            <button
              type="button"
              className="btn btn-sm pp-copy"
              onClick={async () => {
                const ok = await handleCopy(daily);
                if (ok) {
                  setDailyCopied(true);
                  window.setTimeout(() => setDailyCopied(false), 1600);
                }
              }}
            >
              <Icon name={dailyCopied ? 'check' : 'copy'} size={13} /> {dailyCopied ? 'Kopierad' : 'Kopiera'}
            </button>
            <button
              type="button"
              className={`btn btn-sm btn-ghost pp-fav${favs.includes(favId(daily.id)) ? ' on' : ''}`}
              aria-pressed={favs.includes(favId(daily.id))}
              onClick={() => toggleFavorite(daily)}
            >
              <Icon name="star" size={13} /> Favorit
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setScope('alla');
                setTone(null);
                setSituation(null);
                setQuery('');
                setCategory(daily.category);
              }}
            >
              <Icon name="chevron-right" size={13} /> Öppna i {categoryOf(daily.category).label.toLowerCase()}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDailyRemix((v) => !v)} aria-expanded={dailyRemix}>
              <Icon name="sparkles" size={13} /> Gör om
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={newDaily}>
              <Icon name="refresh" size={13} /> Visa en ny
            </button>
          </div>
          {dailyRemix && (
            <RemixPanel
              phrase={daily}
              onCopy={handleCopyText}
              onSave={(text, style) => saveRemixAsOwn(text, style, daily)}
              onFavorite={(text, style) => saveRemixAsOwn(text, style, daily, true)}
              profile={dnaHint(dna)}
              onStyle={(st) => signal((s) => signalStyle(s, st))}
              onFeedback={(st, up) => signal((s) => signalFeedback(s, st, up))}
            />
          )}
        </section>
      )}

      {/* 2. Smart Phrase Finder */}
      <div className="pp-searchrow">
        <div className="konk-search pp-search">
          <Icon name="search" size={14} />
          <input
            type="search"
            value={query}
            placeholder="Beskriv läget, t.ex. ”kunden tycker det är dyrt”"
            aria-label="Sök bland formuleringar"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditor({ mode: 'new' })}>
          <Icon name="plus" size={13} /> Ny formulering
        </button>
      </div>

      {editor?.mode === 'new' && (
        <PhraseEditor key="new" initial={null} defaultCategory={category ?? 'oppningar'} onSave={saveDraft} onCancel={() => setEditor(null)} />
      )}

      {!isBrowsing && (
        <>
          {/* Samtalsläge: kundtyp som stöd för tonläget */}
          <section className="pp-mode card" aria-label="Samtalsläge">
            <div className="pp-mode-head">
              <span className="ll-kicker">SAMTALSLÄGE</span>
              {customer && (
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setCustomerId(null)}>
                  Rensa
                </button>
              )}
            </div>
            <div className="pp-quick" role="group" aria-label="Välj samtalsläge">
              {CUSTOMER_TYPES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`pp-chip${customerId === c.id ? ' on' : ''}`}
                  aria-pressed={customerId === c.id}
                  onClick={() => setCustomerId(customerId === c.id ? null : c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {customer ? (
              <div className="pp-mode-guide" aria-live="polite">
                <p>{customer.guidance}</p>
                <p className="muted pp-mode-tones">
                  Tonlägen som ofta passar: {customer.tones.map((t) => toneLabel(t)).join(', ')}. Formuleringarna nedan är sorterade efter det.
                </p>
                <p className="muted pp-disclaimer">{CUSTOMER_DISCLAIMER}</p>
              </div>
            ) : (
              <p className="muted pp-mode-hint">Välj ett samtalsläge om du vill att biblioteket prioriterar det som passar. Ingenting sparas om kunden.</p>
            )}
          </section>

          {/* Conversation Bridges */}
          <section className="pp-bridges card" aria-label="Övergångar i samtalet">
            <div className="pp-mode-head">
              <span className="ll-kicker">ÖVERGÅNGAR</span>
            </div>
            <label className="sr-only" htmlFor="pp-bridge-select">Välj övergång</label>
            <select id="pp-bridge-select" className="select" value={bridgeKey} onChange={(e) => setBridgeKey(e.target.value as BridgeTransitionId)}>
              {BRIDGE_TRANSITIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <ul className="pp-bridge-list">
              {bridgesFor(bridgeKey).map((b) => (
                <li key={b.id} className="pp-bridge">
                  <p className="pp-text">{b.text}</p>
                  <button
                    type="button"
                    className="btn btn-xs pp-copy"
                    onClick={async () => {
                      const ok = await copyText(b.text);
                      if (ok) {
                        update((d) => ({ ...d, copies: bumpCopy(d.copies, b.id), history: bumpHistory(d.history, today, 'c') }));
                        toast('Övergången är kopierad.');
                      } else toast('Kunde inte kopiera. Markera texten och kopiera manuellt.', 'err');
                    }}
                  >
                    <Icon name="copy" size={12} /> Kopiera
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* 3. Kategorikort */}
          <nav className="pp-cats" aria-label="Kategorier">
            {PP_CATEGORIES.map((c) => (
              <button key={c.id} type="button" className="pp-cat" onClick={() => setCategory(c.id)}>
                <span className="pp-cat-ic" aria-hidden="true">
                  <Icon name={c.icon} size={17} />
                </span>
                <span className="pp-cat-copy">
                  <span className="pp-cat-no num">{c.no}</span>
                  <strong>{c.label}</strong>
                  <span className="muted">{c.desc}</span>
                </span>
                <span className="pp-cat-meta">
                  <span className="num">{libraryCounts[c.id]}</span>
                  <span className="muted">formuleringar</span>
                  <Icon name="chevron-right" size={14} />
                </span>
              </button>
            ))}
          </nav>

          {/* 4. Mina favoriter och egna formuleringar */}
          <div className="pp-quick" role="group" aria-label="Mina formuleringar">
            <button type="button" className="pp-chip" onClick={() => openScope('favoriter')}>
              <Icon name="star" size={13} /> Favoriter <span className="num">{favPhrases.length}</span>
            </button>
            <button type="button" className="pp-chip" onClick={() => openScope('senast')}>
              <Icon name="clock" size={13} /> Senast använda <span className="num">{recent.length}</span>
            </button>
            <button type="button" className="pp-chip" onClick={() => openScope('egna')}>
              <Icon name="user" size={13} /> Egna <span className="num">{own.length}</span>
            </button>
          </div>

          {/* Min utveckling: bara för användaren, ingen jämförelse med andra */}
          <DevelopmentCard data={data} byId={byId} today={today} onOpen={(p) => handleCopy(p)} />

          {/* Träning */}
          <section className="pp-trainer-card card" aria-label="Träna samtalet">
            <div className="pp-mode-head">
              <div>
                <span className="ll-kicker">TRÄNA SAMTALET</span>
                <p className="muted pp-mode-hint">Öva med en simulerad kund och få feedback på ditt sätt att svara.</p>
              </div>
              <button type="button" className="btn btn-sm btn-ghost" aria-expanded={showTrainer} onClick={() => setShowTrainer((v) => !v)}>
                <Icon name="play" size={13} /> {showTrainer ? 'Stäng' : 'Öppna träning'}
              </button>
            </div>
            {showTrainer && <PowerPhrasesTrainer onToast={(m, k) => toast(m, k)} />}
          </section>

          {/* Verktyg 5.0: situation, följdfrågor, flöden, samlingar, kvalitet */}
          <div className="pp-tools-head">
            <span className="ll-kicker">VERKTYG</span>
            <p className="muted pp-mode-hint">Situation, följdfrågor, färdiga flöden, egna samlingar och kvalitetskontroll. Biblioteket ändras inte.</p>
          </div>
          <PowerPhrasesTools all={all} byId={byId} data={data} update={update} onCopy={handleCopyText} />

          {/* Power Phrases 6.0: omskrivning, säljprofil och signaturfraser. Biblioteket ändras aldrig här. */}
          <StyleConverter
            all={all}
            dna={dna}
            onCopy={handleCopyText}
            onSave={saveConverted}
            onStyle={(st) => signal((s) => signalStyle(s, st))}
            onFeedback={(st, up) => signal((s) => signalFeedback(s, st, up))}
          />
          <SalesDnaPanel all={all} byId={byId} data={data} update={update} favCount={favIds.length} />
          <SignaturePhrases
            byId={byId}
            own={own}
            data={data}
            update={update}
            favIds={favIds}
            onToggleFav={toggleFavorite}
            onCopy={handleCopyText}
            onEditOwn={openEdit}
            onDeleteOwn={deleteOwn}
            onNewOwn={openNew}
          />

          {(topCopied.length > 0 || topFavs.length > 0) && (
            <section className="pp-usage card" aria-label="Mina mest använda">
              {topCopied.length > 0 && (
                <div className="pp-usage-col">
                  <span className="ll-kicker">MEST KOPIERAT</span>
                  <ol>
                    {topCopied.map((p) => (
                      <li key={p.id}>
                        <span className="pp-usage-text">{p.text}</span>
                        <button type="button" className="btn btn-xs btn-ghost" onClick={() => void handleCopy(p)} aria-label="Kopiera">
                          <Icon name="copy" size={12} />
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {topFavs.length > 0 && (
                <div className="pp-usage-col">
                  <span className="ll-kicker">FAVORITER SOM ANVÄNDS</span>
                  <ol>
                    {topFavs.map((p) => (
                      <li key={p.id}>
                        <span className="pp-usage-text">{p.text}</span>
                        <span className="muted num">{copies[p.id] ?? 0}×</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {isBrowsing && (
        <>
          <div className="pp-browse-head">
            <button type="button" className="btn btn-sm btn-ghost" onClick={resetBrowse}>
              <Icon name="chevron-left" size={14} /> Alla kategorier
            </button>
            <div className="pp-browse-title">
              <strong>{heading}</strong>
              {activeCategory && <span className="muted">{activeCategory.desc}</span>}
            </div>
          </div>

          <div className="segmented pp-scope" role="group" aria-label="Visa">
            {(
              [
                ['alla', 'Alla'],
                ['favoriter', 'Favoriter'],
                ['senast', 'Senast använda'],
                ['egna', 'Egna'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className={scope === id ? 'on' : ''} aria-pressed={scope === id} onClick={() => setScope(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="pp-filters">
            {!activeCategory && (
              <select className="select pp-cat-select" aria-label="Kategori" value={category ?? ''} onChange={(e) => setCategory((e.target.value || null) as PhraseCategoryId | null)}>
                <option value="">Alla kategorier</option>
                {PP_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.no}. {c.label}
                  </option>
                ))}
              </select>
            )}
            <select className="select" aria-label="Situation" value={situation ?? ''} onChange={(e) => setSituation((e.target.value || null) as PhraseSituation | null)}>
              <option value="">Alla situationer</option>
              {PP_SITUATIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            {scope === 'egna' && (
              <select className="select pp-sort" aria-label="Sortera egna" value={sortOwn} onChange={(e) => setSortOwn(e.target.value as typeof sortOwn)}>
                <option value="nyast">Senast ändrad</option>
                <option value="alfa">A–Ö</option>
                <option value="kopierad">Mest kopierad</option>
              </select>
            )}
          </div>
          <div className="segmented pp-tones" role="group" aria-label="Tonläge">
            <button type="button" className={tone === null ? 'on' : ''} aria-pressed={tone === null} onClick={() => setTone(null)}>
              Alla tonlägen
            </button>
            {PP_TONES.map((t) => (
              <button key={t.id} type="button" className={tone === t.id ? 'on' : ''} aria-pressed={tone === t.id} onClick={() => pickTone(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          <p className="muted pp-count-line" aria-live="polite">
            {results.length} {results.length === 1 ? 'formulering' : 'formuleringar'}
            {query.trim() && <span> · sorterade efter bäst träff</span>}
            {results.some((p) => p.vipo) && <span> · ViPo = beskriver vårt erbjudande, stäm av mot villkoren</span>}
          </p>

          {editor?.mode === 'edit' && (
            <PhraseEditor key={`edit-${editor.phrase.id}`} initial={editor.phrase} defaultCategory={editor.phrase.category} onSave={saveDraft} onCancel={() => setEditor(null)} />
          )}

          {results.length === 0 ? (
            <div className="pp-empty card">
              <p>
                {query.trim()
                  ? 'Inget matchar just nu. Prova ett annat ord, till exempel ”pris”, ”skydd” eller ”avsluta”.'
                  : 'Inga formuleringar matchar. Ändra filtret eller skapa en egen formulering.'}
              </p>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditor({ mode: 'new' })}>
                <Icon name="plus" size={13} /> Ny formulering
              </button>
            </div>
          ) : groupByGroup ? (
            <div className="pp-groups">
              {groupsOf(visible).map((g) => (
                <section key={g.name} className="pp-group-block" aria-label={g.name}>
                  <header className="pp-group-head">
                    <h3>{g.name}</h3>
                  </header>
                  <div className="pp-list">{g.items.map((p) => renderCard(p, true))}</div>
                </section>
              ))}
            </div>
          ) : (
            <div className="pp-list">{visible.map((p) => renderCard(p, false))}</div>
          )}
          {results.length > visible.length && (
            <div className="pp-more">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShown((n) => n + PHRASE_PAGE)}>
                Visa fler ({results.length - visible.length} kvar)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DevelopmentCard({
  data,
  byId,
  today,
  onOpen,
}: {
  data: { worked: string[]; practice: string[]; history: Record<string, { c: number; n: number }> };
  byId: Map<string, Phrase>;
  today: string;
  onOpen: (p: Phrase) => void;
}) {
  const wk = weeklyOverview(data.history, today);
  const worked = data.worked.map((id) => byId.get(id)).filter((p): p is Phrase => !!p).slice(0, 5);
  const practice = data.practice.map((id) => byId.get(id)).filter((p): p is Phrase => !!p).slice(0, 5);
  const hasAny = wk.thisWeek + wk.prevWeek + wk.newOwn + worked.length + practice.length > 0;
  return (
    <section className="pp-dev card" aria-label="Min utveckling">
      <div className="pp-mode-head">
        <span className="ll-kicker">MIN UTVECKLING</span>
        <span className="muted pp-disclaimer">Bara för dig.</span>
      </div>
      {!hasAny ? (
        <p className="muted pp-mode-hint">Här syns hur din vecka ser ut när du använt formuleringarna. Markera gärna det som fungerat bra och det du vill öva mer på.</p>
      ) : (
        <>
          <p className="pp-dev-summary">
            Den här veckan har du kopierat <strong className="num">{wk.thisWeek}</strong> formuleringar
            {wk.newOwn > 0 && (
              <>
                {' '}och skrivit <strong className="num">{wk.newOwn}</strong> egna
              </>
            )}
            . Förra veckan: <span className="num">{wk.prevWeek}</span> kopieringar.
          </p>
          <div className="pp-dev-cols">
            <div>
              <span className="ll-kicker">FUNGERAT BRA</span>
              {worked.length === 0 ? (
                <p className="muted pp-mode-hint">Inget markerat ännu.</p>
              ) : (
                <ul>
                  {worked.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="pp-dev-item" onClick={() => onOpen(p)} title="Kopiera">
                        {p.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <span className="ll-kicker">ATT ÖVA MER PÅ</span>
              {practice.length === 0 ? (
                <p className="muted pp-mode-hint">Inget att öva på just nu.</p>
              ) : (
                <ul>
                  {practice.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="pp-dev-item" onClick={() => onOpen(p)} title="Kopiera">
                        {p.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function groupsOf(items: Phrase[]): { name: string; items: Phrase[] }[] {
  const groups: { name: string; items: Phrase[] }[] = [];
  for (const p of items) {
    const name = p.group ?? 'Övrigt';
    let g = groups.find((x) => x.name === name);
    if (!g) {
      g = { name, items: [] };
      groups.push(g);
    }
    g.items.push(p);
  }
  return groups;
}
