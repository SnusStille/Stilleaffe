'use client';

/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Live Call Intelligence och Samtalskompass.
 *
 * Kompakt panel som ligger över manuset men inte skymmer det. Stängd som
 * standard. Läge: välj vad kunden gör och få tre formuleringar, en följdfråga
 * och en övergång. Kompass: följer manusets numrerade avsnitt. Användaren kan
 * markera var i samtalet hen är och hoppa till ett annat avsnitt. Ingenting
 * skrivs till manuset eller biblioteket.
 * ------------------------------------------------------------------ */

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { PowerPhrasesTools } from '@/components/power-phrases-tools';
import { copyText } from '@/lib/copy-text';
import { PP_LIBRARY } from '@/lib/power-phrases';
import { LIVE_MODES, liveCallFor, type LiveModeId } from '@/lib/live-call';
import { currentCompassItem, nextCompassItem, type CompassItem } from '@/lib/section-compass';
import { usePhraseData } from '@/lib/power-phrases-store';

type Tab = 'lage' | 'kompass' | 'verktyg';

type Props = {
  items: CompassItem[];
  /** Antal sektioner i manuset (också de utan rubrik). */
  activeIndex: number;
  marked: number | null;
  onMark: (index: number | null) => void;
  onJump: (index: number) => void;
};

export function LiveCallAssist({ items, activeIndex, marked, onMark, onJump }: Props) {
  const { me, toast } = useApp();
  const { data, update } = usePhraseData(me.username);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('lage');
  const [mode, setMode] = useState<LiveModeId | null>(null);
  const [step, setStep] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const all = useMemo(() => [...PP_LIBRARY, ...data.own], [data.own]);
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p] as const)), [all]);
  const current = currentCompassItem(items, marked, activeIndex);
  const next = nextCompassItem(items, marked, activeIndex);

  const call = useMemo(
    () => (mode ? liveCallFor({ mode, all, dna: data.dna, step, note, nextHeading: next?.heading ?? null }) : null),
    [mode, all, data.dna, step, note, next?.heading],
  );

  async function copy(text: string) {
    const ok = await copyText(text);
    toast(ok ? 'Kopierat.' : 'Kunde inte kopiera. Markera texten och kopiera manuellt.', ok ? undefined : 'err');
    return ok;
  }

  function pickMode(id: LiveModeId) {
    setMode(id);
    setStep(0);
  }

  function markNext() {
    if (!next) return;
    onMark(next.index);
    onJump(next.index);
  }

  return (
    <div className={`lc-assist${open ? ' is-open' : ''}`}>
      {!open && (
        <button type="button" className="btn btn-sm lc-assist-toggle" aria-expanded={false} onClick={() => setOpen(true)}>
          <Icon name="sparkles" size={13} /> Samtalsstöd
        </button>
      )}
      {open && (
        <section className="lc-assist-panel card" aria-label="Samtalsstöd">
          <div className="lc-assist-head">
            <div>
              <span className="ll-kicker">SAMTALSSTÖD</span>
              <p className="muted lc-assist-sub">
                {current ? `Du är i: ${current.no}. ${current.title}` : 'Manuset har inga numrerade avsnitt. Välj ett läge ändå.'}
              </p>
            </div>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)} aria-label="Stäng samtalsstöd">
              <Icon name="chevron-right" size={13} /> Stäng
            </button>
          </div>

          <div className="pp-quick" role="tablist" aria-label="Välj samtalsstöd">
            {(
              [
                ['lage', 'Läge'],
                ['kompass', 'Kompass'],
                ['verktyg', 'Verktyg'],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={`pp-chip${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'lage' && (
            <div className="lc-mode" aria-label="Samtalets läge">
              <div className="lc-modes" role="group" aria-label="Välj läge">
                {LIVE_MODES.map((m) => (
                  <button key={m.id} type="button" className={`pp-chip${mode === m.id ? ' on' : ''}`} aria-pressed={mode === m.id} onClick={() => pickMode(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>

              {mode === 'annat' && (
                <input
                  className="input"
                  aria-label="Beskriv läget"
                  placeholder="Beskriv kort, till exempel: kunden verkar trött"
                  maxLength={120}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}

              {!call && <p className="pp-hint">Välj det som stämmer bäst just nu.</p>}

              {call && (
                <div className="lc-result" aria-live="polite">
                  {call.empty ? (
                    <p className="pp-hint" role="status">
                      {call.empty}
                    </p>
                  ) : (
                    <ul className="lc-phrases" aria-label="Formuleringar">
                      {call.phrases.map((p) => (
                        <li key={p.id} className="lc-phrase">
                          <p className="pp-text">{p.text}</p>
                          <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copy(p.text)}>
                            <Icon name="copy" size={11} /> Kopiera
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="lc-row">
                    <span className="pp-label">Följdfråga</span>
                    <p className="pp-text">{call.followUp}</p>
                    <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copy(call.followUp)}>
                      <Icon name="copy" size={11} /> Kopiera
                    </button>
                  </div>

                  {call.transition && (
                    <div className="lc-row">
                      <span className="pp-label">Övergång</span>
                      <p className="pp-text">{call.transition}</p>
                      <div className="pp-actions">
                        <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copy(call.transition!)}>
                          <Icon name="copy" size={11} /> Kopiera
                        </button>
                        {next && (
                          <button type="button" className="btn btn-xs btn-ghost" onClick={markNext}>
                            <Icon name="chevron-right" size={11} /> Nästa: {next.no}. {next.title}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pp-actions">
                    <button type="button" className="btn btn-xs btn-ghost" onClick={() => setStep((s) => s + 1)}>
                      <Icon name="refresh" size={11} /> Annat förslag
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'kompass' && (
            <nav className="lc-compass" aria-label="Samtalskompass">
              {items.length === 0 && <p className="pp-hint">Manuset har inga numrerade avsnitt att följa.</p>}
              <ol className="lc-compass-list">
                {items.map((it) => {
                  const isCurrent = current?.index === it.index;
                  const isMarked = marked === it.index;
                  return (
                    <li key={it.index}>
                      <button
                        type="button"
                        className={`lc-compass-item${isCurrent ? ' is-current' : ''}`}
                        aria-current={isCurrent ? 'step' : undefined}
                        onClick={() => {
                          onMark(it.index);
                          onJump(it.index);
                        }}
                      >
                        <span className="num">{it.no}</span>
                        <span className="lc-compass-title">{it.title}</span>
                        {isMarked && <span className="lc-compass-tag">Du är här</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="pp-actions">
                <button type="button" className="btn btn-xs btn-ghost" onClick={markNext} disabled={!next}>
                  <Icon name="chevron-right" size={11} /> Markera nästa avsnitt
                </button>
                {marked !== null && (
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => onMark(null)}>
                    Ta bort markering
                  </button>
                )}
              </div>
              <p className="pp-hint">Markeringen sparas bara på den här enheten.</p>
            </nav>
          )}

          {tab === 'verktyg' && <CompactTools />}
        </section>
      )}
    </div>
  );
}

/** Situation och Följdfråga, utan att lämna manuset. */
function CompactTools() {
  const { me, toast } = useApp();
  const { data, update } = usePhraseData(me.username);
  const all = useMemo(() => [...PP_LIBRARY, ...data.own], [data.own]);
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p] as const)), [all]);
  const [tool, setTool] = useState<'radar' | 'folj'>('radar');
  const copy = async (t: string) => {
    const ok = await copyText(t);
    toast(ok ? 'Kopierat.' : 'Kunde inte kopiera. Markera texten och kopiera manuellt.', ok ? undefined : 'err');
    return ok;
  };
  return (
    <div className="lc-tools">
      <div className="pp-quick" role="group" aria-label="Verktyg">
        <button type="button" className={`pp-chip${tool === 'radar' ? ' on' : ''}`} aria-pressed={tool === 'radar'} onClick={() => setTool('radar')}>
          Situation
        </button>
        <button type="button" className={`pp-chip${tool === 'folj' ? ' on' : ''}`} aria-pressed={tool === 'folj'} onClick={() => setTool('folj')}>
          Följdfråga
        </button>
      </div>
      <PowerPhrasesTools key={tool} all={all} byId={byId} data={data} update={update} onCopy={copy} initial={tool} compact />
    </div>
  );
}
