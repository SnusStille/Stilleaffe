'use client';

import { Command as Cmdk } from 'cmdk';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { searchCommands, type Command } from '@/lib/command';
import { INSTANT_FILTERS, INSTANT_SIZES, type InstantFilter, type InstantSize } from '@/lib/instant-filters';

// Formulerings- och manusträffarna laddas först när paletten öppnas.
const PhraseResults = dynamic(() => import('./phrase-results').then((m) => m.PhraseResults), { ssr: false });

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

type PhraseInfo = { count: number; first: string | null };

export function CommandPalette({
  open,
  onClose,
  commands,
  onRun,
  username = '',
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  onRun: (c: Command) => void;
  /** Inloggad användare. Formuleringar och favoriter är personliga. */
  username?: string;
}) {
  // Hooks körs bara när paletten är öppen.
  if (!open) return null;
  return <PaletteBody onClose={onClose} commands={commands} onRun={onRun} username={username} />;
}

function PaletteBody({
  onClose,
  commands,
  onRun,
  username,
}: {
  onClose: () => void;
  commands: Command[];
  onRun: (c: Command) => void;
  username: string;
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<InstantFilter>('alla');
  const [size, setSize] = useState<InstantSize>('naturlig');
  const [selectedId, setSelectedId] = useState('');
  const [phraseInfo, setPhraseInfo] = useState<PhraseInfo>({ count: 0, first: null });
  const inputRef = useRef<HTMLInputElement>(null);
  const activateRef = useRef<((id: string, open: boolean) => void) | null>(null);

  const onHits = useCallback((info: PhraseInfo) => {
    setPhraseInfo((prev) => (prev.count === info.count && prev.first === info.first ? prev : info));
  }, []);

  // Kommandon visas bara under "Alla". Snabbfilter gäller formuleringarna.
  const results = useMemo(
    () => (filter === 'alla' ? searchCommands(q, commands, q.trim() ? 14 : 11) : []),
    [q, commands, filter],
  );

  useEffect(() => {
    setQ('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    setSelectedId(phraseInfo.first ?? results[0]?.id ?? '');
  }, [phraseInfo.first, results]);

  const run = (c: Command) => {
    onClose();
    onRun(c);
  };

  const groups: { name: string; items: Command[] }[] = [];
  results.forEach((c) => {
    const last = groups[groups.length - 1];
    if (last && last.name === c.group) last.items.push(c);
    else groups.push({ name: c.group, items: [c] });
  });

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Enter' && selectedId.startsWith('phrase:')) {
      e.preventDefault();
      activateRef.current?.(selectedId, e.shiftKey);
      return;
    }
    if (e.key === 'Enter' && results.length > 0) {
      // Ensure Enter reliably triggers the currently active item in both browser and JSDOM.
      const match = results.find((r) => r.id === selectedId) || results[0];
      if (match) {
        e.preventDefault();
        run(match);
      }
    }
  };

  const noPhrases = phraseInfo.count === 0;
  const emptyText =
    q.trim() || filter !== 'alla'
      ? q.trim()
        ? `Inget matchar “${q}”. Prova ett ord som “pris”, “kapning”, “avslut”, “loop” eller ett datum.`
        : 'Inga formuleringar i den här kategorin ännu.'
      : null;

  return createPortal(
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Kommandopalett">
        <Cmdk
          label="Globalt Kommandocenter"
          shouldFilter={false}
          value={selectedId}
          onValueChange={setSelectedId}
          loop
        >
          <div className="palette-input">
            <Icon name="search" size={18} />
            <Cmdk.Input
              ref={inputRef}
              value={q}
              onValueChange={setQ}
              onKeyDown={handleInputKeyDown}
              placeholder="Sök formuleringar, invändningar, loop eller kommandon…"
              aria-label="Sök kommandon"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="kbd">{isMac() ? 'esc' : 'Esc'}</kbd>
          </div>

          <div className="ls-bar">
            <div className="ls-filters" role="group" aria-label="Filter">
              {INSTANT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`ls-chip${filter === f.id ? ' on' : ''}`}
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="ls-size" role="group" aria-label="Textlängd">
              {INSTANT_SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`ls-chip${size === s.id ? ' on' : ''}`}
                  aria-pressed={size === s.id}
                  onClick={() => setSize(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <Cmdk.List className="palette-list" aria-label="Kommandon">
            <PhraseResults
              query={q}
              username={username}
              filter={filter}
              size={size}
              selectedId={selectedId}
              bindActivate={activateRef}
              onHits={onHits}
              onClose={onClose}
            />
            {results.length === 0 && noPhrases ? (
              <div className="palette-empty">{emptyText}</div>
            ) : (
              groups.map((g, gi) => (
                <Cmdk.Group key={`${g.name}-${gi}`} heading={g.name} className="palette-group">
                  {g.items.map((c) => (
                    <Cmdk.Item
                      key={c.id}
                      value={c.id}
                      onSelect={() => run(c)}
                      className={`palette-item ${selectedId === c.id ? 'on' : ''}`}
                    >
                      <span className="palette-ic"><Icon name={c.icon} size={16} /></span>
                      <span className="palette-label">{c.label}</span>
                      {c.meta && <span className="palette-meta">{c.meta}</span>}
                      {c.hint && <kbd className="kbd">{c.hint}</kbd>}
                    </Cmdk.Item>
                  ))}
                </Cmdk.Group>
              ))
            )}
          </Cmdk.List>
          <div className="palette-foot">
            <span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> bläddra</span>
            <span><kbd className="kbd">↵</kbd> kopiera / kör</span>
            {!noPhrases && <span><kbd className="kbd">⇧</kbd><kbd className="kbd">↵</kbd> öppna i sammanhang</span>}
            <span><kbd className="kbd">{isMac() ? '⌘' : 'Ctrl'}</kbd><kbd className="kbd">K</kbd> öppna</span>
            <span className="spacer" />
            <span className="dim">{phraseInfo.count > 0 ? `${phraseInfo.count} formuleringar` : `${results.length} träffar`}</span>
          </div>
        </Cmdk>
      </div>
    </div>,
    document.body,
  );
}
