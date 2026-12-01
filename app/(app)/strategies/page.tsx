'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
import {
  INVANDNINGAR_SCRIPT,
  KONK_SCRIPT,
  LOOP_SCRIPT,
  MANUS_SCRIPT,
  STORY_SCRIPT,
  STRATEGY_TABS,
  alternativesToMarkdown,
  clearScriptOverride,
  groupToPlainText,
  loadScriptOverride,
  markdownToAlternatives,
  markdownToSections,
  resolveScript,
  saveScriptOverride,
  scriptToPlainText,
  sectionsToMarkdown,
  type ObjectionGroup,
  type SalesScript,
  type ScriptBlock,
  type ScriptSegment,
  type StrategyTabId,
} from '@/lib/strategies';

/** Fetmarkerade segment som slutar med frågetecken = nyckelfrågor kunden ska reagera på. */
function Segments({ segments }: { segments: ScriptSegment[] }) {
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

function BlockView({ block }: { block: ScriptBlock }) {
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
function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  ariaLabel,
}: {
  draft: string;
  setDraft: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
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
        <div className="row" style={{ gap: 8 }}>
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
    setDraft(sectionsToMarkdown(script.sections));
    setEditing(true);
  }

  function saveEdit() {
    const sections = markdownToSections(draft);
    if (!sections.some((s) => s.blocks.length > 0)) {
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
        <Editor draft={draft} setDraft={setDraft} onSave={saveEdit} onCancel={() => { setEditing(false); setDraft(''); }} ariaLabel={`Redigera ${script.title}`} />
      ) : (
        <div className="script-body">
          {script.sections.map((sec, i) => (
            <section key={i} className="script-section">
              {sec.heading && <h3 className="script-section-heading">{sec.heading}</h3>}
              {sec.blocks.map((b, j) => (
                <BlockView key={j} block={b} />
              ))}
            </section>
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

/* ------------------------------------------------------------------ *
 * INVÄNDNINGAR — interaktivt uppslagsverk:
 * kompakt meny → detaljvy per invändning med redigering & kopiering.
 * ------------------------------------------------------------------ */
const OBJECTION_META: { icon: 'building' | 'clock' | 'wallet' | 'lock'; desc: string }[] = [
  { icon: 'building', desc: 'Skillnaden mellan försäkring och proaktiv bevakning' },
  { icon: 'clock', desc: '14 dagars ångerrätt och preliminär bevakning' },
  { icon: 'wallet', desc: 'Banken skyddar kontot — inte personnumret' },
  { icon: 'lock', desc: 'Alla sidor kräver inte BankID' },
];

function ObjectionDetail({
  scriptId,
  group,
  groupIndex,
  onBack,
}: {
  scriptId: string;
  group: ObjectionGroup;
  groupIndex: number;
  onBack: () => void;
}) {
  const { toast } = useApp();
  const overrideKey = `${scriptId}:g${groupIndex}`;
  const [override, setOverride] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOverride(loadScriptOverride(overrideKey));
  }, [overrideKey]);

  const alternatives = useMemo(() => {
    if (!override) return group.alternatives;
    const parsed = markdownToAlternatives(override);
    return parsed.length ? parsed : group.alternatives;
  }, [override, group]);
  const isCustomized = override != null;

  function saveEdit() {
    const parsed = markdownToAlternatives(draft);
    if (!parsed.length || !parsed.some((a) => a.blocks.length > 0)) {
      toast('Svaret kan inte vara tomt.', 'err');
      return;
    }
    const markdown = alternativesToMarkdown(parsed);
    if (markdown === alternativesToMarkdown(group.alternatives)) {
      clearScriptOverride(overrideKey);
      setOverride(null);
    } else {
      saveScriptOverride(overrideKey, markdown);
      setOverride(markdown);
    }
    setEditing(false);
    setDraft('');
    toast('Invändningen sparad.');
  }

  async function copyGroup() {
    try {
      await navigator.clipboard.writeText(groupToPlainText({ ...group, alternatives }));
      setCopied(true);
      toast('Invändningen är kopierad till urklipp.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  return (
    <article className="card script-card" aria-label={group.title}>
      <button type="button" className="objection-back" onClick={onBack}>
        <Icon name="chevron-left" size={14} /> Till alla invändningar
      </button>
      <div className="script-card-head">
        <div style={{ minWidth: 0 }}>
          <span className="ll-kicker ice">INVÄNDNING</span>
          <h2 className="script-title">
            {group.title.replace(/^\d+\.\s*/, '')}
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
                onClick={() => {
                  clearScriptOverride(overrideKey);
                  setOverride(null);
                  toast('Invändningen återställd till original.');
                }}
              >
                <Icon name="reset" size={12} /> Återställ
              </button>
            )}
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copyGroup()}>
              <Icon name={copied ? 'check' : 'copy'} size={13} />
              {copied ? 'Kopierat' : 'Kopiera'}
            </button>
            <button
              type="button"
              className="btn btn-xs btn-primary"
              onClick={() => {
                setDraft(alternativesToMarkdown(alternatives));
                setEditing(true);
              }}
            >
              <Icon name="edit" size={13} /> Redigera
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <Editor
          draft={draft}
          setDraft={setDraft}
          onSave={saveEdit}
          onCancel={() => {
            setEditing(false);
            setDraft('');
          }}
          ariaLabel={`Redigera ${group.title}`}
        />
      ) : (
        <div className="script-groups">
          {alternatives.map((a) => (
            <div key={a.label} className="script-alt">
              <p className="script-alt-label">{a.label}</p>
              <div className="script-body script-alt-body">
                {a.blocks.map((b, j) => (
                  <BlockView key={j} block={b} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function ObjectionsExplorer({ base }: { base: SalesScript }) {
  const { toast } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const groups = base.groups || [];

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(scriptToPlainText(base));
      setCopied(true);
      toast('Alla invändningar kopierade till urklipp.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  if (openIdx != null && groups[openIdx]) {
    return <ObjectionDetail scriptId={base.id} group={groups[openIdx]} groupIndex={openIdx} onBack={() => setOpenIdx(null)} />;
  }

  return (
    <div className="objections-home">
      <div className="objections-home-head">
        <div>
          <span className="ll-kicker ice">INVÄNDNINGAR</span>
          <h2 className="script-title" style={{ marginTop: 5 }}>Välj kundens invändning</h2>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            Fyra färdiga svarsspår — klicka dig direkt till rätt formulering.
          </p>
        </div>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => void copyAll()} title="Kopiera alla invändningar">
          <Icon name={copied ? 'check' : 'copy'} size={13} />
          {copied ? 'Kopierat' : 'Kopiera alla'}
        </button>
      </div>
      <div className="objection-menu">
        {groups.map((g, i) => {
          const meta = OBJECTION_META[i];
          return (
            <button key={g.title} type="button" className="objection-item" onClick={() => setOpenIdx(i)}>
              <span className="objection-item-ic" aria-hidden="true">
                <Icon name={meta?.icon || 'shield'} size={16} />
              </span>
              <span className="objection-item-copy">
                <strong>{g.title.replace(/^\d+\.\s*/, '')}</strong>
                {meta?.desc && <span className="muted">{meta.desc}</span>}
              </span>
              <span className="objection-item-meta num">{g.alternatives.length} svar</span>
              <Icon name="chevron-right" size={15} />
            </button>
          );
        })}
      </div>
    </div>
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
    if (q === 'manus' || q === 'loop' || q === 'storytelling' || q === 'konk' || q === 'invandningar') setTab(q);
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
      {tab === 'invandningar' && <ObjectionsExplorer base={INVANDNINGAR_SCRIPT} />}
    </div>
  );
}
