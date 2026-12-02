'use client';

/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Mina signaturfraser. En privat samling per användare.
 * Egna formuleringar redigeras och tas bort via huvudvyns befintliga flöden,
 * så att samma regler och bekräftelser gäller. Biblioteket ändras aldrig här.
 * ------------------------------------------------------------------ */

import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { PP_CATEGORIES, PP_LIBRARY, type OwnPhrase, type Phrase, type PhraseCategoryId } from '@/lib/power-phrases';
import type { PersonalPhraseData } from '@/lib/power-phrases-data';
import { fold } from '@/lib/power-phrases-search';
import { DNA_SIGNATURE_MAX, patchDna, toggleDnaId } from '@/lib/sales-dna';

type Scope = 'signatur' | 'egna' | 'favoriter';

type Props = {
  byId: Map<string, Phrase>;
  own: OwnPhrase[];
  data: PersonalPhraseData;
  update: (fn: (d: PersonalPhraseData) => PersonalPhraseData) => void;
  /** Favoritmarkerade id, med prefix pp: som i övriga vyn. */
  favIds: string[];
  onToggleFav: (p: Phrase) => void;
  onCopy: (text: string) => Promise<boolean>;
  onEditOwn: (p: OwnPhrase) => void;
  onDeleteOwn: (p: OwnPhrase) => void;
  onNewOwn: () => void;
};

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'signatur', label: 'Signatur' },
  { id: 'egna', label: 'Egna' },
  { id: 'favoriter', label: 'Favoriter' },
];

export function SignaturePhrases({ byId, own, data, update, favIds, onToggleFav, onCopy, onEditOwn, onDeleteOwn, onNewOwn }: Props) {
  const [scope, setScope] = useState<Scope>('signatur');
  const [cat, setCat] = useState<PhraseCategoryId | null>(null);
  const [search, setSearch] = useState('');
  const [addSearch, setAddSearch] = useState('');
  const sig = data.dna.signature;

  const base: Phrase[] = useMemo(() => {
    if (scope === 'signatur') return sig.map((id) => byId.get(id)).filter((p): p is Phrase => !!p);
    if (scope === 'egna') return own;
    const favSet = new Set(favIds.map((x) => x.replace(/^pp:/, '')));
    return [...PP_LIBRARY, ...own].filter((p) => favSet.has(p.id));
  }, [scope, sig, byId, own, favIds]);

  const shown = useMemo(() => {
    const q = fold(search.trim());
    return base.filter((p) => (!cat || p.category === cat) && (!q || fold(p.text).includes(q)));
  }, [base, cat, search]);

  const addHits = useMemo(() => {
    const q = fold(addSearch.trim());
    if (!q) return [] as Phrase[];
    return [...PP_LIBRARY, ...own].filter((p) => !sig.includes(p.id) && fold(p.text).includes(q)).slice(0, 6);
  }, [addSearch, own, sig]);

  function setSignature(id: string) {
    update((d) => {
      const list = toggleDnaId(d.dna.signature, id, DNA_SIGNATURE_MAX);
      return { ...d, dna: patchDna(d.dna, { signature: list }, new Date().toISOString()) };
    });
  }

  return (
    <section className="sig card" aria-label="Mina signaturfraser">
      <div className="dna-head">
        <div>
          <span className="ll-kicker">MINA SIGNATURFRASER</span>
          <p className="muted dna-sub">Din privata samling. Ingen annan ser den. Biblioteket ändras inte.</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onNewOwn}>
          <Icon name="plus" size={13} /> Ny egen
        </button>
      </div>

      <div className="pp-quick" role="tablist" aria-label="Välj samling">
        {SCOPES.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={scope === s.id} className={`pp-chip${scope === s.id ? ' on' : ''}`} onClick={() => setScope(s.id)}>
            {s.label}
            <span className="muted"> ({s.id === 'signatur' ? sig.length : s.id === 'egna' ? own.length : favIds.length})</span>
          </button>
        ))}
      </div>

      <div className="sig-filter">
        <label className="pp-label" htmlFor="sig-cat">Kategori</label>
        <select id="sig-cat" className="select" value={cat ?? ''} onChange={(e) => setCat((e.target.value || null) as PhraseCategoryId | null)}>
          <option value="">Alla kategorier</option>
          {PP_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <input className="input" aria-label="Sök i samlingen" placeholder="Sök i samlingen" value={search} onChange={(e) => setSearch(e.target.value)} />

      {scope === 'signatur' && (
        <div className="sig-add">
          <label className="pp-label" htmlFor="sig-add">Lägg till signaturfras ({sig.length}/{DNA_SIGNATURE_MAX})</label>
          <input id="sig-add" className="input" value={addSearch} placeholder="Sök i biblioteket eller dina egna" onChange={(e) => setAddSearch(e.target.value)} />
          {addHits.length > 0 && (
            <ul className="dna-hits">
              {addHits.map((p) => (
                <li key={p.id}>
                  <span className="dna-chip-text">{p.text.length > 80 ? `${p.text.slice(0, 78)}…` : p.text}</span>
                  <button type="button" className="btn btn-xs btn-ghost" disabled={sig.length >= DNA_SIGNATURE_MAX} onClick={() => setSignature(p.id)}>
                    <Icon name="plus" size={11} /> Lägg till
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {shown.length === 0 && (
        <p className="pp-hint" role="status">
          {base.length === 0
            ? scope === 'signatur'
              ? 'Inga signaturfraser ännu. Sök ovan och lägg till de formuleringar du vill ha nära till hands.'
              : scope === 'egna'
                ? 'Du har inga egna formuleringar ännu.'
                : 'Inga favoriter i den här kategorin ännu.'
            : 'Inget matchar just nu.'}
        </p>
      )}

      <ul className="sig-list">
        {shown.map((p) => {
          const isOwn = (p as OwnPhrase).own === true;
          const inSig = sig.includes(p.id);
          const fav = favIds.includes(`pp:${p.id}`);
          return (
            <li key={p.id} className="sig-item">
              <p className="pp-text">{p.text}</p>
              <div className="pp-actions">
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void onCopy(p.text)} aria-label="Kopiera">
                  <Icon name="copy" size={12} /> Kopiera
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSignature(p.id)} aria-pressed={inSig} disabled={!inSig && sig.length >= DNA_SIGNATURE_MAX}>
                  <Icon name="sparkles" size={12} /> {inSig ? 'I signatur' : 'Signatur'}
                </button>
                <button type="button" className={`btn btn-sm btn-ghost${fav ? ' on' : ''}`} onClick={() => onToggleFav(p)} aria-pressed={fav} aria-label={fav ? 'Ta bort favorit' : 'Favoritmarkera'}>
                  <Icon name="star" size={12} /> {fav ? 'Favorit' : 'Favoritmarkera'}
                </button>
                {isOwn && (
                  <>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onEditOwn(p as OwnPhrase)} aria-label="Redigera">
                      <Icon name="edit" size={12} /> Redigera
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onDeleteOwn(p as OwnPhrase)} aria-label="Ta bort">
                      <Icon name="trash" size={12} /> Ta bort
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
