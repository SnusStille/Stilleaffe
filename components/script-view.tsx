'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import { useFavorites } from '@/lib/favorites';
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


/** Diskret innehållsnavigation för manus med flera avsnitt.
 * Klick scrollar till sektionen; aktiv sektion markeras vid scroll. */
function SectionNav({
  sections,
  active,
  onJump,
}: {
  sections: { heading?: string }[];
  active: number;
  onJump: (index: number) => void;
}) {
  const items = sections
    .map((sec, i) => ({ i, heading: sec.heading }))
    .filter((x): x is { i: number; heading: string } => Boolean(x.heading));
  if (items.length < 3) return null;
  return (
    <nav className="script-toc" aria-label="Hoppa till avsnitt">
      {items.map(({ i, heading }) => (
        <button
          key={i}
          type="button"
          className={`script-toc-item${active === i ? ' on' : ''}`}
          aria-current={active === i ? 'location' : undefined}
          onClick={() => onJump(i)}
        >
          {heading.replace(/\.\s*/, '. ')}
        </button>
      ))}
    </nav>
  );
}

const CALLMODE_KEY = 'll_callmode_v1';

/** En komplett manuspanel: läsläge, samtalsläge, redigeringsläge, kopiera, återställ. */
export function ScriptView({
  base,
  kicker,
  scrollToSection,
}: {
  base: SalesScript;
  kicker: string;
  /** {index, ts} — scrolla till sektion (från globala sökningen) */
  scrollToSection?: { index: number; ts: number } | null;
}) {
  const { toast, me } = useApp();
  const { toggle: toggleFav, has: hasFav } = useFavorites(me.username);
  const isFavorite = hasFav(`script:${base.id}`);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeSection, setActiveSection] = useState(0);
  const [override, setOverride] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [initialDraft, setInitialDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [callMode, setCallMode] = useState(false);

  // Samtalsläget är globalt för alla manus — man sitter i samma samtal
  useEffect(() => {
    setCallMode(typeof window !== 'undefined' && window.localStorage.getItem(CALLMODE_KEY) === '1');
  }, []);

  function toggleCallMode() {
    setCallMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CALLMODE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  }

  useEffect(() => {
    setOverride(loadScriptOverride(base.id));
  }, [base.id]);

  const script = useMemo(() => resolveScript(base, override), [base, override]);
  const plainText = useMemo(() => scriptToPlainText(script), [script]);
  const isCustomized = override != null;
  const isEmpty = !script.sections.some((s) => s.blocks.length > 0);
  const dirty = editing && draft !== initialDraft;

  // Scroll-spårning: markera den sektion som är överst i vyn
  useEffect(() => {
    if (editing || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = Number((e.target as HTMLElement).dataset.secIdx ?? 0);
            setActiveSection(idx);
          }
        }
      },
      { rootMargin: '-15% 0px -70% 0px' },
    );
    sectionRefs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [editing, script.id, script.sections.length]);

  // Extern navigering (global sök): scrolla direkt till sektionen
  useEffect(() => {
    if (!scrollToSection) return;
    const el = sectionRefs.current[scrollToSection.index];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(scrollToSection.index);
    }
  }, [scrollToSection]);

  function jumpToSection(index: number) {
    sectionRefs.current[index]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveSection(index);
  }

  async function copySection(index: number, heading: string) {
    const sec = script.sections[index];
    const text = [heading, sec.blocks.map((b) => (b.kind === 'list' ? b.items.map((i) => i.map((x) => x.t).join('')).join('\n') : b.segments.map((x) => x.t).join(''))).join('\n\n')].join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast('Avsnittet är kopierat.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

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
    <article className={`card script-card${callMode ? ' call-mode' : ''}`} aria-label={script.title}>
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
            <button
              type="button"
              className={`btn btn-sm btn-ghost fav-btn${isFavorite ? ' on' : ''}`}
              onClick={() => toggleFav(`script:${base.id}`)}
              aria-pressed={isFavorite}
              title={isFavorite ? 'Ta bort favoritmarkering' : 'Favoritmarkera manuset'}
            >
              <Icon name="star" size={13} />
            </button>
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
            <button
              type="button"
              className={`btn btn-sm btn-ghost call-mode-btn${callMode ? ' on' : ''}`}
              onClick={toggleCallMode}
              aria-pressed={callMode}
              title="Större text och mer luft — för läsning under pågående samtal"
            >
              <Icon name="phone" size={13} /> Samtalsläge
            </button>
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
          <SectionNav sections={script.sections} active={activeSection} onJump={jumpToSection} />
          {script.sections.map((sec, i) => (
            <section
              key={i}
              className="script-section"
              data-sec-idx={i}
              ref={(el) => {
                sectionRefs.current[i] = el;
              }}
            >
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
                  <button
                    type="button"
                    className="sec-copy"
                    onClick={() => void copySection(i, sec.heading!)}
                    title={`Kopiera avsnittet "${sec.heading}"`}
                    aria-label={`Kopiera avsnittet ${sec.heading}`}
                  >
                    <Icon name="copy" size={11} />
                  </button>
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
