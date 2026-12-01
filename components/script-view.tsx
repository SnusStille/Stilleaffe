'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import {
  clearScriptOverride,
  loadScriptOverride,
  markdownToSections,
  resolveScript,
  saveScriptOverride,
  scriptToPlainText,
  sectionsToMarkdown,
  type SalesScript,
  type ScriptBlock,
  type ScriptSegment,
} from '@/lib/strategies';

/** Fetmarkerade segment som slutar med frågetecken = nyckelfrågor kunden ska reagera på. */
export function Segments({ segments }: { segments: ScriptSegment[] }) {
  return (
    <>
      {segments.map((s, j) =>
        s.b ? (
          <strong key={j} className={/\?\s*$/.test(s.t) ? 'q' : undefined}>
            {s.t}
          </strong>
        ) : (
          <span key={j}>{s.t}</span>
        ),
      )}
    </>
  );
}

export function BlockView({ block }: { block: ScriptBlock }) {
  if (block.kind === 'list') {
    return (
      <ul className="script-list">
        {block.items.map((item, i) => (
          <li key={i}>
            <Segments segments={item} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p>
      <Segments segments={block.segments} />
    </p>
  );
}

/** Redigeringsytan — delad av manus och invändningar. */
export function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  dirty = false,
  ariaLabel,
}: {
  draft: string;
  setDraft: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  /** true = utkastet skiljer sig från originalet (visas + skyddar mot mistag) */
  dirty?: boolean;
  ariaLabel: string;
}) {
  return (
    <div className="manus-editor">
      <textarea
        className="manus-textarea"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label={ariaLabel}
        spellCheck={false}
        autoFocus
      />
      <div className="manus-editor-foot">
        <span className="muted" style={{ fontSize: 11.5 }}>
          ## rubrik = ny sektion · ### underrubrik = alternativ · **dubbel asterisk** = fet · blankrad = nytt stycke
        </span>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          {dirty && (
            <span className="manus-dirty" role="status">
              <span className="live-dot gold" aria-hidden="true" /> Osparade ändringar
            </span>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>
            Avbryt
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onSave}>
            <Icon name="save" size={13} /> Spara
          </button>
        </div>
      </div>
    </div>
  );
}

/** En komplett manuspanel: läsläge, redigeringsläge, kopiera, återställ. */
export function ScriptView({ base, kicker }: { base: SalesScript; kicker: string }) {
  const { toast } = useApp();
  const [override, setOverride] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [initialDraft, setInitialDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOverride(loadScriptOverride(base.id));
  }, [base.id]);

  const script = useMemo(() => resolveScript(base, override), [base, override]);
  const plainText = useMemo(() => scriptToPlainText(script), [script]);
  const isCustomized = override != null;
  const isEmpty = !script.sections.some((s) => s.blocks.length > 0);
  const dirty = editing && draft !== initialDraft;

  // Skydda osparade ändringar om sidan laddas om/stängs mitt i redigering
  useEffect(() => {
    if (!dirty || typeof window === 'undefined') return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  function startEdit() {
    const md = sectionsToMarkdown(script.sections);
    setDraft(md);
    setInitialDraft(md);
    setEditing(true);
  }

  function cancelEdit() {
    if (dirty && !window.confirm('Du har osparade ändringar — kassera dem?')) return;
    setEditing(false);
    setDraft('');
  }

  function saveEdit() {
    const sections = markdownToSections(draft);
    const baseIsEmpty = !base.sections.some((s) => s.blocks.length > 0);
    if (!sections.some((s) => s.blocks.length > 0) && !baseIsEmpty) {
      toast('Manuset kan inte vara tomt.', 'err');
      return;
    }
    const markdown = sectionsToMarkdown(sections);
    if (markdown === sectionsToMarkdown(base.sections)) {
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
            {!isEmpty && (
              <button
                type="button"
                className="btn btn-xs btn-ghost script-copy-btn"
                onClick={() => void copyScript()}
                title="Kopiera hela manuset som text"
              >
                <Icon name={copied ? 'check' : 'copy'} size={13} />
                {copied ? 'Kopierat' : 'Kopiera manus'}
              </button>
            )}
            <button type="button" className="btn btn-sm btn-primary" onClick={startEdit}>
              <Icon name="edit" size={13} /> Redigera
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <Editor draft={draft} setDraft={setDraft} onSave={saveEdit} onCancel={cancelEdit} dirty={dirty} ariaLabel={`Redigera ${script.title}`} />
      ) : isEmpty ? (
        <div className="script-empty">
          <Icon name="edit" size={18} />
          <p>
            <strong>Inget innehåll ännu.</strong> Klicka på Redigera och klistra in det fastställda
            manuset — rubriker med <code>## 01. Rubrik</code>, fetstil med <code>**text**</code> och
            blankrad mellan stycken.
          </p>
        </div>
      ) : (
        <div className="script-body">
          {script.sections.map((sec, i) => (
            <section key={i} className="script-section">
              {sec.heading && (
                <h3 className="script-section-heading">
                  {/^\d+\.\s/.test(sec.heading) ? (
                    <>
                      <span className="sec-num">{sec.heading.match(/^(\d+\.)/)![1]}</span>{' '}
                      <span>{sec.heading.replace(/^\d+\.\s*/, '')}</span>
                    </>
                  ) : (
                    sec.heading
                  )}
                </h3>
              )}
              {sec.blocks.map((b, j) => (
                <BlockView key={j} block={b} />
              ))}
            </section>
          ))}
        </div>
      )}

      {!editing && !isEmpty && script.notes && script.notes.length > 0 && (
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
