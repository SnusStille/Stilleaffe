'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Skeleton } from '@/components/ui';
import {
  LOOP_SCRIPT,
  STRATEGY_TABS,
  clearScriptOverride,
  loadScriptOverride,
  markdownToParagraphs,
  paragraphsToMarkdown,
  resolveScript,
  saveScriptOverride,
  scriptToPlainText,
  type SalesScript,
  type StrategyTabId,
} from '@/lib/strategies';

function ScriptBody({ script, className = 'script-body' }: { script: SalesScript; className?: string }) {
  return (
    <div className={className}>
      {script.paragraphs.map((p, i) => (
        <p key={i}>
          {p.map((s, j) => (s.b ? <strong key={j}>{s.t}</strong> : <span key={j}>{s.t}</span>))}
        </p>
      ))}
    </div>
  );
}

export default function StrategiesPage() {
  const { loading, toast, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const [tab, setTab] = useState<StrategyTabId>('manus');

  // Anpassat manus (lokalt lager ovanpå standardtexten) + redigeringsläge
  const [override, setOverride] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOverride(loadScriptOverride(LOOP_SCRIPT.id));
  }, []);

  const script = useMemo(() => resolveScript(LOOP_SCRIPT, override), [override]);
  const plainText = useMemo(() => scriptToPlainText(script), [script]);
  const isCustomized = override != null;

  // Deep links: /strategies?tab=loop
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = (new URLSearchParams(window.location.search).get('tab') || '').toLowerCase();
    if (q === 'manus' || q === 'loop' || q === 'storytelling' || q === 'konk') setTab(q);
  }, []);

  function selectTab(id: StrategyTabId) {
    setTab(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', id);
      window.history.replaceState(null, '', url.toString());
    }
  }

  function startEdit() {
    setDraft(paragraphsToMarkdown(script.paragraphs));
    setEditing(true);
    setTab('manus');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'manus');
      window.history.replaceState(null, '', url.toString());
    }
  }

  function cancelEdit() {
    setEditing(false);
    setDraft('');
  }

  function saveEdit() {
    const paragraphs = markdownToParagraphs(draft);
    if (!paragraphs.length) {
      toast('Manuset kan inte vara tomt.', 'err');
      return;
    }
    const markdown = paragraphsToMarkdown(paragraphs);
    const isSameAsOriginal = markdown === paragraphsToMarkdown(LOOP_SCRIPT.paragraphs);
    if (isSameAsOriginal) {
      clearScriptOverride(LOOP_SCRIPT.id);
      setOverride(null);
    } else {
      saveScriptOverride(LOOP_SCRIPT.id, markdown);
      setOverride(markdown);
    }
    setEditing(false);
    setDraft('');
    toast('Manuset sparat.');
  }

  function resetToOriginal() {
    clearScriptOverride(LOOP_SCRIPT.id);
    setOverride(null);
    setEditing(false);
    setDraft('');
    toast('Manuset återställt till original.');
  }

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast('Manuset är kopierat till urklipp.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={40} />
        <Skeleton height={320} />
      </div>
    );
  }

  const charCount = script.paragraphs.reduce((n, p) => n + p.reduce((m, s) => m + s.t.length, 0), 0);

  return (
    <div className="ll-page strategies-page">
      <header className="strategies-head">
        <div>
          <span className="ll-kicker aqua">SÄLJSTRATEGIER</span>
          <h1 className="ll-title" style={{ marginTop: 4 }}>Manus &amp; samtalsstrategier</h1>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            Teamets fastställda manus — läsbart direkt i samtalet.
          </p>
        </div>
      </header>

      <nav className="ll-radar-tabs" aria-label="Välj strategi">
        {STRATEGY_TABS.map((t) => {
          const isOn = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => selectTab(t.id)}
              aria-current={isOn ? 'page' : undefined}
              title={t.sub}
            >
              {isOn && !quiet && (
                <motion.span
                  layoutId="strategies-tab-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <span>{t.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* ---- MANUS — brett arbetsdokument med direkt redigering ---- */}
      {tab === 'manus' && (
        <div className="manus-grid">
          <article className="card script-card manus-doc" aria-label={script.title}>
            <div className="script-card-head">
              <div style={{ minWidth: 0 }}>
                <span className="ll-kicker ice">MANUS</span>
                <h2 className="script-title">{script.title}</h2>
              </div>
              {!editing && (
                <div className="row" style={{ gap: 8, flex: 'none' }}>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost script-copy-btn"
                    onClick={() => void copyScript()}
                    title="Kopiera hela manuset som text"
                  >
                    <Icon name={copied ? 'check' : 'copy'} size={13} />
                    {copied ? 'Kopierat' : 'Kopiera'}
                  </button>
                  <button type="button" className="btn btn-xs btn-primary" onClick={startEdit}>
                    <Icon name="edit" size={13} /> Redigera
                  </button>
                </div>
              )}
            </div>

            {editing ? (
              <div className="manus-editor">
                <textarea
                  className="manus-textarea"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label="Redigera manus"
                  spellCheck={false}
                  autoFocus
                />
                <div className="manus-editor-foot">
                  <span className="muted" style={{ fontSize: 11.5 }}>
                    **dubbel asterisk** = fetmarkering · blankrad = nytt stycke
                  </span>
                  <div className="row" style={{ gap: 8 }}>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={cancelEdit}>
                      Avbryt
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={saveEdit}>
                      <Icon name="save" size={13} /> Spara
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <ScriptBody script={script} />
            )}
          </article>

          <aside className="manus-side" aria-label="Manusstatus">
            <div className="card manus-side-card">
              <span className="ll-kicker">DOKUMENT</span>
              <div className="manus-side-status">
                <span className={`manus-status-dot${isCustomized ? ' is-custom' : ''}`} aria-hidden="true" />
                <div>
                  <strong>{isCustomized ? 'Anpassat manus' : 'Standardmanus'}</strong>
                  <span className="muted">
                    {isCustomized ? 'Dina ändringar används överallt på sidan.' : 'Teamets fastställda originaltext.'}
                  </span>
                </div>
              </div>
              <dl className="manus-side-meta num">
                <div>
                  <dt>Stycken</dt>
                  <dd>{script.paragraphs.length}</dd>
                </div>
                <div>
                  <dt>Tecken</dt>
                  <dd>{charCount}</dd>
                </div>
                <div>
                  <dt>Nyckelfraser</dt>
                  <dd>{script.paragraphs.reduce((n, p) => n + p.filter((s) => s.b).length, 0)}</dd>
                </div>
              </dl>
              {isCustomized && !editing && (
                <button type="button" className="btn btn-xs btn-ghost" onClick={resetToOriginal}>
                  <Icon name="reset" size={12} /> Återställ till original
                </button>
              )}
            </div>
            <div className="card manus-side-card manus-side-tip">
              <span className="ll-kicker">ANVÄNDNING</span>
              <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.6, margin: 0 }}>
                Redigera manuset här — fetmarkeringar och stycken bevaras. Fliken <strong>Loop</strong> visar alltid
                den senast sparade versionen i ett rent läsläge för pågående samtal.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* ---- LOOP — rent läsläge för pågående samtal ---- */}
      {tab === 'loop' && (
        <article className="card script-card" aria-label={script.title}>
          <div className="script-card-head">
            <div style={{ minWidth: 0 }}>
              <span className="ll-kicker ice">LOOP</span>
              <h2 className="script-title">{script.title}</h2>
            </div>
            <div className="row" style={{ gap: 8, flex: 'none' }}>
              <button
                type="button"
                className="btn btn-xs btn-ghost script-copy-btn"
                onClick={() => void copyScript()}
                title="Kopiera hela manuset som text"
              >
                <Icon name={copied ? 'check' : 'copy'} size={13} />
                {copied ? 'Kopierat' : 'Kopiera manus'}
              </button>
              <button type="button" className="btn btn-xs btn-ghost" onClick={startEdit} title="Redigera i Manus-fliken">
                <Icon name="edit" size={13} /> Redigera
              </button>
            </div>
          </div>
          <ScriptBody script={script} />
        </article>
      )}

      {tab === 'storytelling' && (
        <section className="card strategies-empty" aria-label="Story telling">
          <div className="strategies-empty-ic" aria-hidden="true">
            <Icon name="bulb" size={20} />
          </div>
          <h2>Story telling</h2>
          <p className="muted">
            Här samlar vi berättelser och kundcase som bygger förtroende i samtalet.
            Strukturen är klar — innehåll läggs in snart.
          </p>
        </section>
      )}

      {tab === 'konk' && (
        <section className="card strategies-empty" aria-label="Konk">
          <div className="strategies-empty-ic" aria-hidden="true">
            <Icon name="layers" size={20} />
          </div>
          <h2>Konk</h2>
          <p className="muted">
            Här samlar vi manus för konkurrenthantering och svar på invändningar.
            Strukturen är klar — innehåll läggs in snart.
          </p>
        </section>
      )}
    </div>
  );
}
