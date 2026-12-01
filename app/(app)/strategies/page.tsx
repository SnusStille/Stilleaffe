'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
import {
  KONK_SCRIPT,
  LOOP_SCRIPT,
  MANUS_SCRIPT,
  STORY_SCRIPT,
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

function ScriptParagraphs({ script }: { script: SalesScript }) {
  return (
    <div className="script-body">
      {script.paragraphs.map((p, i) => (
        <p key={i}>
          {p.map((s, j) => (s.b ? <strong key={j}>{s.t}</strong> : <span key={j}>{s.t}</span>))}
        </p>
      ))}
    </div>
  );
}

/** En komplett manuspanel: läsläge, redigeringsläge, kopiera, återställ. */
function ScriptView({ base, kicker }: { base: SalesScript; kicker: string }) {
  const { toast } = useApp();
  const [override, setOverride] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOverride(loadScriptOverride(base.id));
  }, [base.id]);

  const script = useMemo(() => resolveScript(base, override), [base, override]);
  const plainText = useMemo(() => scriptToPlainText(script), [script]);
  const isCustomized = override != null;

  function startEdit() {
    setDraft(paragraphsToMarkdown(script.paragraphs));
    setEditing(true);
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
    if (markdown === paragraphsToMarkdown(base.paragraphs)) {
      clearScriptOverride(base.id);
      setOverride(null);
    } else {
      saveScriptOverride(base.id, markdown);
      setOverride(markdown);
    }
    setEditing(false);
    setDraft('');
    toast('Manuset sparat.');
  }

  function resetToOriginal() {
    clearScriptOverride(base.id);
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

  return (
    <article className="card script-card" aria-label={script.title}>
      <div className="script-card-head">
        <div style={{ minWidth: 0 }}>
          <span className="ll-kicker ice">{kicker}</span>
          <h2 className="script-title">
            {script.title}
            {isCustomized && (
              <Badge tone="gold" className="script-custom-badge">
                Anpassat
              </Badge>
            )}
          </h2>
        </div>
        {!editing && (
          <div className="row" style={{ gap: 8, flex: 'none' }}>
            {isCustomized && (
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={resetToOriginal}
                title="Återställ till teamets originaltext"
              >
                <Icon name="reset" size={12} /> Återställ
              </button>
            )}
            <button
              type="button"
              className="btn btn-xs btn-ghost script-copy-btn"
              onClick={() => void copyScript()}
              title="Kopiera hela manuset som text"
            >
              <Icon name={copied ? 'check' : 'copy'} size={13} />
              {copied ? 'Kopierat' : 'Kopiera manus'}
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
            aria-label={`Redigera ${script.title}`}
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
        <ScriptParagraphs script={script} />
      )}

      {!editing && script.objections && script.objections.length > 0 && (
        <div className="script-objections">
          <span className="ll-kicker ice">VANLIGA INVÄNDNINGAR</span>
          {script.objections.map((o) => (
            <div key={o.q} className="script-objection">
              <p className="script-objection-q">Kunden: ”{o.q}”</p>
              <div className="script-body script-objection-a">
                {o.a.map((p, i) => (
                  <p key={i}>
                    {p.map((s, j) => (s.b ? <strong key={j}>{s.t}</strong> : <span key={j}>{s.t}</span>))}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!editing && script.notes && script.notes.length > 0 && (
        <div className="script-notes" aria-label="Att tänka på">
          <span className="ll-kicker">ATT TÄNKA PÅ</span>
          <ul>
            {script.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

export default function StrategiesPage() {
  const { loading, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const [tab, setTab] = useState<StrategyTabId>('manus');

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

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={40} />
        <Skeleton height={320} />
      </div>
    );
  }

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

      {tab === 'manus' && <ScriptView base={MANUS_SCRIPT} kicker="MANUS" />}
      {tab === 'loop' && <ScriptView base={LOOP_SCRIPT} kicker="LOOP" />}
      {tab === 'storytelling' && <ScriptView base={STORY_SCRIPT} kicker="STORY TELLING" />}
      {tab === 'konk' && <ScriptView base={KONK_SCRIPT} kicker="KONK" />}
    </div>
  );
}
