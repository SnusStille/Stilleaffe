'use client';

import { Command as Cmdk } from 'cmdk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { searchCommands, type Command } from '@/lib/command';

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

export function CommandPalette({
  open,
  onClose,
  commands,
  onRun,
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  onRun: (c: Command) => void;
}) {
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchCommands(q, commands, q.trim() ? 14 : 11), [q, commands]);

  useEffect(() => {
    if (!open) return;
    setQ('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    setSelectedId(results[0]?.id ?? '');
  }, [results]);

  if (!open) return null;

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
    if (e.key === 'Enter' && results.length > 0) {
      // Ensure Enter reliably triggers the currently active item in both browser and JSDOM.
      const match = results.find((r) => r.id === selectedId) || results[0];
      if (match) {
        e.preventDefault();
        run(match);
      }
    }
  };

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
              placeholder="Sök säljare, sidor, perioder, funktioner eller datum…"
              aria-label="Sök kommandon"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="kbd">{isMac() ? 'esc' : 'Esc'}</kbd>
          </div>
          <Cmdk.List className="palette-list" aria-label="Kommandon">
            {results.length === 0 ? (
              <div className="palette-empty">
                Inget matchar “{q}”. Prova “månad”, “statistik”, “julkalendern” eller ett datum.
              </div>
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
            <span><kbd className="kbd">↵</kbd> kör</span>
            <span><kbd className="kbd">{isMac() ? '⌘' : 'Ctrl'}</kbd><kbd className="kbd">K</kbd> öppna</span>
            <span className="spacer" />
            <span className="dim">{results.length} träffar</span>
          </div>
        </Cmdk>
      </div>
    </div>,
    document.body,
  );
}
