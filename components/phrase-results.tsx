'use client';

/* ------------------------------------------------------------------ *
 * Label Lab 7.0 — formulerings- och manusträffar i Cmd/Ctrl+K.
 * Laddas först när paletten öppnas (next/dynamic), så att sidladdningen
 * inte blir tyngre. Användardata läses bara här.
 * ------------------------------------------------------------------ */

import { Command as Cmdk } from 'cmdk';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { copyText } from '@/lib/copy-text';
import { usePhraseData } from '@/lib/power-phrases-store';
import { bumpCopy, bumpRecent } from '@/lib/power-phrases-data';
import { useFavorites } from '@/lib/favorites';
import { loadScriptOverride, SCRIPTS_CHANGED_EVENT } from '@/lib/strategies';
import { dnaHint } from '@/lib/sales-dna';
import { REMIX_STYLES, type RemixStyleId } from '@/lib/power-phrases-search';
import {
  buildInstantIndex,
  highlightParts,
  instantFavId,
  openTarget,
  rewriteProblem,
  searchInstant,
  shortText,
  type InstantFilter,
  type InstantItem,
} from '@/lib/instant-search';
import type { InstantSize } from '@/lib/instant-filters';

const MAX_ROWS = 12;

export function PhraseResults({
  query,
  username,
  filter,
  size,
  selectedId,
  bindActivate,
  onHits,
  onClose,
}: {
  query: string;
  username: string;
  filter: InstantFilter;
  size: InstantSize;
  selectedId: string;
  /** Palettens Enter-tangent anropar detta för den markerade träffen. */
  bindActivate: { current: ((id: string, open: boolean) => void) | null };
  onHits: (info: { count: number; first: string | null }) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const phrases = usePhraseData(username);
  const { favs, toggle } = useFavorites(username);
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState('');
  const [aiKey, setAiKey] = useState<string | null>(null);
  const [aiStyle, setAiStyle] = useState<RemixStyleId>('naturlig');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiVariants, setAiVariants] = useState<string[]>([]);

  // Index uppdateras när manus sparas eller återställs.
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(SCRIPTS_CHANGED_EVENT, bump);
    return () => window.removeEventListener(SCRIPTS_CHANGED_EVENT, bump);
  }, []);

  const own = phrases.data.own;
  const index = useMemo(
    () =>
      buildInstantIndex({
        own,
        overrideFor: (script) => loadScriptOverride(script.id) ?? (username ? loadScriptOverride(script.id, username) : null),
      }),
    // version är med för att ett sparat manus ska ge ett nytt index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [own, version, username],
  );

  const deferred = useDeferredValue(query.trim());
  const hits: InstantItem[] = useMemo(() => {
    if (deferred) {
      const all = searchInstant(deferred, index, { filter });
      if (filter !== 'alla') return all.slice(0, MAX_ROWS);
      // Loop-texterna är långa och rankas lägre än korta formuleringar. Två platser
      // reserveras för de bästa loop-träffarna, så att loop 1–3 alltid syns.
      const top = all.slice(0, MAX_ROWS - 2);
      const loops = all.filter((h) => h.kind === 'loop' && !top.includes(h)).slice(0, 2);
      return [...top, ...loops];
    }
    if (filter !== 'alla') return index.filter((i) => i.group === filter).slice(0, MAX_ROWS);
    return [];
  }, [deferred, index, filter]);

  const hitsById = useRef(new Map<string, InstantItem>());
  useEffect(() => {
    hitsById.current = new Map(hits.map((h) => [`phrase:${h.key}`, h]));
    onHits({ count: hits.length, first: hits[0] ? `phrase:${hits[0].key}` : null });
    // onHits är stabil (useCallback i paletten), så effekten körs bara när träffarna ändras.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hits]);

  const copy = async (item: InstantItem) => {
    const ok = await copyText(item.text);
    if (!ok) {
      setStatus('Kunde inte kopiera. Markera texten och kopiera manuellt.');
      return;
    }
    if (item.phrase) {
      const id = item.phrase.id;
      phrases.update((d) => ({ ...d, copies: bumpCopy(d.copies, id), recent: bumpRecent(d.recent, id) }));
    }
    onClose();
  };

  const favorite = (item: InstantItem) => {
    const id = instantFavId(item);
    const on = favs.includes(id);
    toggle(id);
    setStatus(on ? 'Borttagen från favoriter' : 'Sparad som favorit');
  };

  const open = (item: InstantItem) => {
    const url = openTarget(item);
    if (typeof window !== 'undefined' && window.location.pathname === '/strategies' && url.startsWith('/strategies?')) {
      // Redan på strategisidan: uppdatera adressen och be sidan visa träffen.
      window.history.replaceState(window.history.state, '', url);
      window.dispatchEvent(new CustomEvent('ll-strategy-open', { detail: url }));
    } else {
      router.push(url);
    }
    onClose();
  };

  const rewrite = async (item: InstantItem, style: RemixStyleId) => {
    const text = item.text;
    setAiKey(item.key);
    setAiStyle(style);
    setAiVariants([]);
    setAiError(null);
    const problem = rewriteProblem(text);
    if (problem) {
      setAiError(problem);
      return;
    }
    const profile = dnaHint(phrases.data.dna);
    const body: Record<string, unknown> = { style, profile };
    if (item.phrase && item.kind !== 'egen') {
      body.phraseId = item.phrase.id;
    } else if (item.phrase) {
      body.phraseId = item.phrase.id;
      body.text = text;
      body.category = item.phrase.category;
    } else {
      body.phraseId = 'fri';
      body.text = text;
      body.category = 'oppningar';
    }
    setAiBusy(true);
    try {
      const res = await fetch('/api/power-phrases/remix', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { variants?: string[]; error?: string };
      if (!res.ok || !json.variants) setAiError(json.error || 'Det gick inte att skapa förslag just nu.');
      else setAiVariants(json.variants);
    } catch {
      setAiError('Det gick inte att nå tjänsten. Kontrollera anslutningen och försök igen.');
    } finally {
      setAiBusy(false);
    }
  };

  const activeItem = aiKey ? hits.find((h) => h.key === aiKey) ?? null : null;

  // Enter (och Shift+Enter) från palettens input.
  useEffect(() => {
    bindActivate.current = (id, shift) => {
      const item = hitsById.current.get(id);
      if (!item) return;
      if (shift) open(item);
      else void copy(item);
    };
  });

  if (hits.length === 0) return null;

  return (
    <>
      <Cmdk.Group heading="Formuleringar och manus" className="palette-group ls-group">
        {hits.map((h) => {
          const value = `phrase:${h.key}`;
          const fav = favs.includes(instantFavId(h));
          const shown = size === 'kort' ? shortText(h.text) : h.text;
          const parts = highlightParts(shown, deferred);
          return (
            <Cmdk.Item
              key={value}
              value={value}
              onSelect={() => void copy(h)}
              className={`palette-item ls-item${selectedId === value ? ' on' : ''}`}
            >
              <div className="ls-main">
                <div className="ls-source">{h.source}</div>
                <div className={`ls-text ls-${size}`}>
                  {parts.map((p, i) => (p.hit ? <mark key={i} className="ls-hit">{p.t}</mark> : <span key={i}>{p.t}</span>))}
                </div>
                {size === 'utforlig' && h.phrase?.hint && <div className="ls-hint">{h.phrase.hint}</div>}
              </div>
              <div className="ls-actions" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="ls-act" onClick={(e) => { e.stopPropagation(); void copy(h); }} aria-label={`Kopiera: ${h.text.slice(0, 40)}`}>
                  Kopiera
                </button>
                <button
                  type="button"
                  className={`ls-act${fav ? ' on' : ''}`}
                  aria-pressed={fav}
                  onClick={(e) => { e.stopPropagation(); favorite(h); }}
                  aria-label={fav ? `Ta bort favorit: ${h.text.slice(0, 40)}` : `Favorit: ${h.text.slice(0, 40)}`}
                >
                  {fav ? 'Favorit ✓' : 'Favorit'}
                </button>
                <button type="button" className="ls-act" onClick={(e) => { e.stopPropagation(); open(h); }} aria-label={`Öppna i sammanhang: ${h.text.slice(0, 40)}`}>
                  Öppna
                </button>
                <button
                  type="button"
                  className={`ls-act${aiKey === h.key ? ' on' : ''}`}
                  onClick={(e) => { e.stopPropagation(); void rewrite(h, aiStyle); }}
                  aria-label={`AI-omskrivning: ${h.text.slice(0, 40)}`}
                >
                  AI
                </button>
              </div>
            </Cmdk.Item>
          );
        })}
      </Cmdk.Group>

      {activeItem && (
        <div className="ls-ai" role="region" aria-label="AI-omskrivning">
          <div className="ls-ai-head">
            <label className="ls-ai-label">
              Stil
              <select
                value={aiStyle}
                onChange={(e) => void rewrite(activeItem, e.target.value as RemixStyleId)}
                disabled={aiBusy}
              >
                {REMIX_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            {aiBusy && <span className="ls-dim">Skriver förslag…</span>}
          </div>
          {aiError && <div className="ls-err" role="alert">{aiError}</div>}
          {aiVariants.map((v, i) => (
            <button key={i} type="button" className="ls-variant" onClick={() => void copyText(v).then((ok) => ok ? onClose() : setStatus('Kunde inte kopiera.'))}>
              {v}
            </button>
          ))}
        </div>
      )}

      <div className="ls-status" aria-live="polite">{status}</div>
    </>
  );
}

