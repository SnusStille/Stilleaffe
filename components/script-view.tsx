'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import dynamic from 'next/dynamic';
import { compassItems, compassKey, parseMarked } from '@/lib/section-compass';
import { useFavorites } from '@/lib/favorites';
import {
  clearScriptOverride,
  introOverrideId,
  loadIntroVariantId,
  loadScriptOverride,
  markdownToSections,
  resolveScript,
  saveIntroVariantId,
  saveScriptOverride,
  scriptToPlainText,
  sectionsToMarkdown,
  splitVariantDraft,
  type IntroVariant,
  type SalesScript,
  type ScriptBlock,
  type ScriptSegment,
} from '@/lib/strategies';

/* Samtalsstödet laddas först när Samtalsläget slås på. Det ligger utanför manusets första laddning. */
const LiveCallAssist = dynamic(() => import('@/components/live-call-assist').then((m) => m.LiveCallAssist), { ssr: false });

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

/** Väljare för inledningsvarianter i avsnitt 01 — samma segmented-komponent som övriga vyer. */
function IntroPicker({
  variants,
  value,
  onChange,
}: {
  variants: IntroVariant[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="intro-picker">
      <span className="intro-picker-label">Inledning</span>
      <div className="segmented intro-segmented" role="group" aria-label="Välj inledning">
        {variants.map((v) => (
          <button
            key={v.id}
            type="button"
            className={v.id === value ? 'on' : ''}
            aria-pressed={v.id === value}
            onClick={() => onChange(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
    </div>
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
  // Samtalskompassen: var i samtalet användaren är. Sparas per användare och manus, på enheten.
  const [marked, setMarked] = useState<number | null>(null);
  // Personliga manus lagras per användare; övriga delas av teamet (som tidigare)
  const owner = base.personal ? me.username : undefined;
  const [introId, setIntroId] = useState<string | null>(null);
  const [introOverrides, setIntroOverrides] = useState<Record<string, string | null>>({});

  // Samtalsläget är globalt för alla manus — man sitter i samma samtal
  useEffect(() => {
    setCallMode(typeof window !== 'undefined' && window.localStorage.getItem(CALLMODE_KEY) === '1');
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setMarked(parseMarked(window.localStorage.getItem(compassKey(me.username, base.id))));
  }, [me.username, base.id]);

  function setCompassMark(index: number | null) {
    setMarked(index);
    try {
      if (index == null) window.localStorage.removeItem(compassKey(me.username, base.id));
      else window.localStorage.setItem(compassKey(me.username, base.id), String(index));
    } catch {}
  }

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
    setOverride(loadScriptOverride(base.id, owner));
  }, [base.id, owner]);

  // Inledningsvarianter (endast manus med introVariants): vald variant + egna ändringar per variant
  const variants = base.introVariants;
  useEffect(() => {
    if (!variants) return;
    setIntroId(loadIntroVariantId(me.username, base.id));
    const loaded: Record<string, string | null> = {};
    for (const v of variants) loaded[v.id] = loadScriptOverride(introOverrideId(base.id, v.id), owner);
    setIntroOverrides(loaded);
  }, [base.id, variants, owner, me.username]);
  const activeVariantId = variants ? (variants.find((v) => v.id === introId)?.id ?? variants[0].id) : null;
  const activeIntro = activeVariantId ? (introOverrides[activeVariantId] ?? null) : null;

  const script = useMemo(
    () =>
      resolveScript(
        base,
        override,
        activeVariantId ? { variantId: activeVariantId, introOverride: activeIntro } : undefined,
      ),
    [base, override, activeVariantId, activeIntro],
  );
  const plainText = useMemo(() => scriptToPlainText(script), [script]);
  const isCustomized = override != null || Object.values(introOverrides).some((v) => v != null);
  const isEmpty = !script.sections.some((s) => s.blocks.length > 0);
  // Tomt manus utan rubriker visas som tom-ruta; med rubriker visas strukturen
  const showEmptyBox = isEmpty && !script.sections.some((s) => s.heading);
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

  function selectIntro(variantId: string) {
    setIntroId(variantId);
    saveIntroVariantId(me.username, base.id, variantId);
  }

  function saveEdit() {
    if (variants && activeVariantId) {
      const variant = variants.find((v) => v.id === activeVariantId)!;
      const baseBody = base.sections.slice(1);
      const parsed = splitVariantDraft(draft, {
        heading: base.sections[0]?.heading,
        intro: variant.blocks,
        body: baseBody,
      });
      if (parsed.ok === false) {
        toast(parsed.error, 'err');
        return;
      }
      // Inledningen sparas för den valda varianten — övriga varianter och brödtexten rörs inte
      const introMd = sectionsToMarkdown([{ blocks: parsed.intro }]);
      const introChanged = introMd !== sectionsToMarkdown([{ blocks: variant.blocks }]);
      const introKey = introOverrideId(base.id, variant.id);
      if (introChanged) saveScriptOverride(introKey, introMd, owner);
      else clearScriptOverride(introKey, owner);
      setIntroOverrides((prev) => ({ ...prev, [variant.id]: introChanged ? introMd : null }));

      const bodyMd = sectionsToMarkdown(parsed.body);
      const bodyChanged = bodyMd !== sectionsToMarkdown(baseBody);
      if (bodyChanged) saveScriptOverride(base.id, bodyMd, owner);
      else clearScriptOverride(base.id, owner);
      setOverride(bodyChanged ? bodyMd : null);
      setEditing(false);
      setDraft('');
      toast('Manuset sparat.');
      return;
    }
    const sections = markdownToSections(draft);
    const baseIsEmpty = !base.sections.some((s) => s.blocks.length > 0);
    if (!sections.some((s) => s.blocks.length > 0) && !baseIsEmpty) {
      toast('Manuset kan inte vara tomt.', 'err');
      return;
    }
    const markdown = sectionsToMarkdown(sections);
    if (markdown === sectionsToMarkdown(base.sections)) {
      clearScriptOverride(base.id, owner);
      setOverride(null);
    } else {
      saveScriptOverride(base.id, markdown, owner);
      setOverride(markdown);
    }
    setEditing(false);
    setDraft('');
    toast('Manuset sparat.');
  }

  function resetToOriginal() {
    clearScriptOverride(base.id, owner);
    setOverride(null);
    if (variants) {
      for (const v of variants) clearScriptOverride(introOverrideId(base.id, v.id), owner);
      setIntroOverrides({});
    }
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
            {base.draft && (
              <Badge tone="ice" className="script-custom-badge">
                Under utveckling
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
      ) : showEmptyBox ? (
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
              {i === 0 && variants && activeVariantId && (
                <IntroPicker variants={variants} value={activeVariantId} onChange={selectIntro} />
              )}
              {sec.blocks.length === 0 && (
                <p className="script-section-pending">
                  {i === 0 && variants
                    ? `Ingen fastställd text för Stille – ${variants.find((v) => v.id === activeVariantId)?.label ?? ''} ännu. Klicka på Redigera och klistra in den.`
                    : 'Tillkommer.'}
                </p>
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

      {/* Power Phrases 5.0: diskret samtalsstöd, bara i Samtalsläget och aldrig under redigering */}
      {callMode && !editing && !isEmpty && (
        <LiveCallAssist
          items={compassItems(script.sections)}
          activeIndex={activeSection}
          marked={marked}
          onMark={setCompassMark}
          onJump={jumpToSection}
        />
      )}
    </article>
  );
}
