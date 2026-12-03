'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
import { BlockView, Editor, ScriptView } from '@/components/script-view';
import { CompetitorBank } from '@/components/competitor-bank';
import { COMPETITORS } from '@/lib/competitors';
import { useFavorites } from '@/lib/favorites';
import {
  CONTENT_VIEWS,
  INVANDNINGAR_SCRIPT,
  LOOP_SCRIPT,
  LOOP_VIEW_SCRIPTS,
  SERVICE_CONTENT,
  SERVICE_KONK_CATEGORY,
  SERVICES,
  STORY_SCRIPT,
  searchStrategies,
  alternativesToMarkdown,
  clearScriptOverride,
  groupToPlainText,
  loadScriptOverride,
  markdownToAlternatives,
  saveScriptOverride,
  scriptToPlainText,
  type ContentViewId,
  type ObjectionGroup,
  type StrategyHit,
  type SalesScript,
  type ServiceId,
} from '@/lib/strategies';

const SERVICE_ICON: Record<ServiceId, 'shield' | 'flame' | 'building'> = {
  konsumentkollen: 'shield',
  brandkollen: 'flame',
  bolagskollen: 'building',
};

/* ------------------------------------------------------------------ *
 * NIVÅ 1 — tjänstekort. Exakt tre tjänster, tydlig aktiv markering.
 * ------------------------------------------------------------------ */
function ServiceCards({
  active,
  onSelect,
}: {
  active: ServiceId;
  onSelect: (id: ServiceId) => void;
}) {
  return (
    <nav className="svc-cards" aria-label="Välj tjänst">
      {SERVICES.map((s) => {
        const isOn = s.id === active;
        const material = SERVICE_CONTENT[s.id].length;
        return (
          <button
            key={s.id}
            type="button"
            className={`svc-card${isOn ? ' on' : ''}`}
            onClick={() => onSelect(s.id)}
            aria-current={isOn ? 'page' : undefined}
            aria-label={s.label}
          >
            <span className="svc-card-ic" aria-hidden="true">
              <Icon name={SERVICE_ICON[s.id]} size={17} />
            </span>
            <span className="svc-card-copy">
              <strong>{s.label}</strong>
              <span className="muted">{s.sub}</span>
            </span>
            <span className="svc-card-meta num">{material}</span>
          </button>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ *
 * NIVÅ 2 — innehållsnavigering för vald tjänst. Samma pill-stil som
 * manusväljaren (en enda nav-princip i hela sektionen).
 * ------------------------------------------------------------------ */
function ContentNav({
  views,
  active,
  onSelect,
}: {
  views: ContentViewId[];
  active: ContentViewId;
  onSelect: (id: ContentViewId) => void;
}) {
  return (
    <nav className="content-nav" aria-label="Välj innehåll">
      {views.map((id) => {
        const def = CONTENT_VIEWS.find((v) => v.id === id)!;
        return (
          <button
            key={id}
            type="button"
            className={`content-pill${active === id ? ' on' : ''}`}
            onClick={() => onSelect(id)}
            aria-current={active === id ? 'page' : undefined}
            title={def.sub}
          >
            {def.label}
          </button>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ *
 * MANUS — manusväljare + arbetsyta. Varje manus har egen lagring via
 * ScriptView (ll_strategy_scripts_v2:<id>) — ändringar kan aldrig
 * skriva över ett annat manus.
 * ------------------------------------------------------------------ */
const LAST_SCRIPT_KEY = 'll_last_script_v2';

function ManusView({
  serviceId,
  focusScript,
}: {
  serviceId: ServiceId;
  /** {scriptId, sectionIndex, ts} — öppna manus + avsnitt direkt (global sök) */
  focusScript?: { scriptId: string; sectionIndex: number; ts: number } | null;
}) {
  const { me } = useApp();
  const { has: hasFav } = useFavorites(me.username);
  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];

  // Förvalt manus: senast använda, annars första med innehåll
  const defaultScriptId = useMemo(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(LAST_SCRIPT_KEY) || '{}') as Record<string, string>;
      const last = stored[service.id];
      if (last && service.scripts.some((sc) => sc.id === last)) return last;
    } catch {}
    const withContent = service.scripts.find((sc) => sc.sections.some((x) => x.blocks.length > 0));
    return (withContent ?? service.scripts[0])?.id ?? null;
  }, [service]);

  const [scriptIdByService, setScriptIdByService] = useState<Partial<Record<ServiceId, string>>>({});
  const activeScriptId = scriptIdByService[service.id] ?? defaultScriptId;
  const activeScript = service.scripts.find((sc) => sc.id === activeScriptId) ?? null;

  // Global sök: öppna rätt manus direkt
  useEffect(() => {
    if (!focusScript) return;
    if (service.scripts.some((sc) => sc.id === focusScript.scriptId)) {
      setScriptIdByService((prev) => ({ ...prev, [service.id]: focusScript.scriptId }));
    }
  }, [focusScript, service]);

  // Spara senast använda manus per tjänst
  useEffect(() => {
    if (!activeScriptId) return;
    try {
      const stored = JSON.parse(window.localStorage.getItem(LAST_SCRIPT_KEY) || '{}') as Record<string, string>;
      stored[service.id] = activeScriptId;
      window.localStorage.setItem(LAST_SCRIPT_KEY, JSON.stringify(stored));
    } catch {}
  }, [activeScriptId, service.id]);

  // Favoritmarkerade manus först i väljaren
  const orderedScripts = useMemo(
    () => [...service.scripts].sort((a, b) => Number(hasFav(`script:${b.id}`)) - Number(hasFav(`script:${a.id}`))),
    [service.scripts, hasFav],
  );

  return (
    <div className="manus-hub">
      {service.scripts.length > 1 && (
        <nav className="content-nav script-picker" aria-label="Välj manus">
          {orderedScripts.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`content-pill${activeScript?.id === sc.id ? ' on' : ''}`}
              onClick={() => setScriptIdByService((prev) => ({ ...prev, [service.id]: sc.id }))}
              aria-current={activeScript?.id === sc.id ? 'page' : undefined}
            >
              {hasFav(`script:${sc.id}`) && <Icon name="star" size={10} className="pill-star" />}
              {sc.title}
            </button>
          ))}
        </nav>
      )}

      {activeScript ? (
        <ScriptView
          key={activeScript.id}
          base={activeScript}
          kicker={`MANUS · ${service.label.toUpperCase()}`}
          scrollToSection={
            focusScript && focusScript.scriptId === activeScript.id
              ? { index: focusScript.sectionIndex, ts: focusScript.ts }
              : null
          }
        />
      ) : (
        <article className="card script-card">
          <div className="script-card-head">
            <div style={{ minWidth: 0 }}>
              <span className="ll-kicker ice">MANUS · {service.label.toUpperCase()}</span>
              <h2 className="script-title">{service.label}</h2>
            </div>
          </div>
          <div className="script-empty">
            <Icon name="plus" size={18} />
            <p>
              <strong>Inga manus tillagda ännu.</strong> Strukturen är klar — när manuset är
              fastställt läggs det till här med samma redigering, sparning och kopiering som för
              Konsumentkollen.
            </p>
          </div>
        </article>
      )}
    </div>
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
  const [initialDraft, setInitialDraft] = useState('');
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
  const dirty = editing && draft !== initialDraft;

  function cancelEdit() {
    if (dirty && !window.confirm('Du har osparade ändringar — kassera dem?')) return;
    setEditing(false);
    setDraft('');
  }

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
              className="btn btn-sm btn-primary"
              onClick={() => {
                const md = alternativesToMarkdown(alternatives);
                setDraft(md);
                setInitialDraft(md);
                setEditing(true);
              }}
            >
              <Icon name="edit" size={13} /> Redigera
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <Editor draft={draft} setDraft={setDraft} onSave={saveEdit} onCancel={cancelEdit} dirty={dirty} ariaLabel={`Redigera ${group.title}`} />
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

function ObjectionsExplorer({ base, initialOpen = null }: { base: SalesScript; initialOpen?: number | null }) {
  const { toast, me } = useApp();
  const { toggle: toggleFav, has: hasFav } = useFavorites(me.username);
  const [openIdx, setOpenIdx] = useState<number | null>(initialOpen);
  const [copied, setCopied] = useState(false);
  const groups = base.groups || [];

  // Global sök: öppna rätt invändning direkt
  useEffect(() => {
    if (initialOpen != null && groups[initialOpen]) setOpenIdx(initialOpen);
  }, [initialOpen, groups]);

  // Favoriter först i menyn
  const ordered = groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => Number(hasFav(`inv:${b.i}`)) - Number(hasFav(`inv:${a.i}`)));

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
        {ordered.map(({ g, i }) => {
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
              <span
                role="button"
                tabIndex={0}
                className={`fav-btn row-fav${hasFav(`inv:${i}`) ? ' on' : ''}`}
                onClick={(e) => { e.stopPropagation(); toggleFav(`inv:${i}`); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); toggleFav(`inv:${i}`); } }}
                aria-label={hasFav(`inv:${i}`) ? 'Ta bort favoritmarkering' : 'Favoritmarkera invändningen'}
              >
                <Icon name="star" size={12} />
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


/* ------------------------------------------------------------------ *
 * GLOBAL SÖKNING — träffar i manus, invändningar och konkurrentbanken.
 * Visar var träffen finns (tjänst → innehåll) och navigerar direkt dit.
 * ------------------------------------------------------------------ */
const HIT_KIND_LABEL: Record<StrategyHit['kind'], string> = {
  manus: 'Manus',
  invandning: 'Invändning',
  konkurrent: 'Konkurrent',
};

function StrategySearch({ onNavigate }: { onNavigate: (hit: StrategyHit) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => searchStrategies(query, COMPETITORS), [query]);

  return (
    <div className="strategy-search">
      <div className="konk-search">
        <Icon name="search" size={14} />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('');
              setOpen(false);
            }
          }}
          placeholder="Sök i allt — manus, invändningar, konkurrenter…"
          aria-label="Sök i Säljstrategier"
        />
        {query && (
          <button
            type="button"
            className="konk-search-clear"
            onClick={() => {
              setQuery('');
              setOpen(false);
            }}
            aria-label="Rensa sökning"
          >
            <Icon name="x" size={12} />
          </button>
        )}
      </div>
      {open && query.trim().length >= 2 && (
        <div className="strategy-search-results" role="listbox" aria-label="Sökträffar">
          {hits.length === 0 && <p className="strategy-search-empty">Inga träffar på ”{query}”.</p>}
          {hits.map((h, i) => (
            <button
              key={`${h.kind}-${h.scriptId ?? h.competitorId ?? h.groupIndex}-${h.sectionIndex ?? 0}-${i}`}
              type="button"
              role="option"
              aria-selected="false"
              className="strategy-search-hit"
              onMouseDown={(e) => {
                e.preventDefault(); // före blur
                onNavigate(h);
                setQuery('');
                setOpen(false);
              }}
            >
              <span className={`hit-kind hit-${h.kind}`}>{HIT_KIND_LABEL[h.kind]}</span>
              <span className="hit-main">
                <strong>{h.label}</strong>
                <span className="muted">{h.context}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * SIDAN — Välj tjänst → välj innehåll → arbeta med innehållet.
 * Deep links: ?service=bolagskollen&view=konk (gamla ?tab= stöds).
 * ------------------------------------------------------------------ */
const LEGACY_TAB_VIEW: Record<string, ContentViewId> = {
  manus: 'manus',
  loop: 'loop',
  storytelling: 'storytelling',
  konk: 'konk',
  invandningar: 'invandningar',
};

export default function StrategiesPage() {
  const { loading } = useApp();
  const [serviceId, setServiceId] = useState<ServiceId>('konsumentkollen');
  const [viewByService, setViewByService] = useState<Partial<Record<ServiceId, ContentViewId>>>({});
  // Navigationsmål från globala sökningen (ts gör att samma mål kan triggas om)
  const [focus, setFocus] = useState<{
    view: ContentViewId;
    scriptId?: string;
    sectionIndex?: number;
    groupIndex?: number;
    competitorId?: string;
    ts: number;
  } | null>(null);
  // Vilken loopdel (Loop 1, 2 eller 3) som visas i loop-vyn
  const [loopId, setLoopId] = useState<string>(LOOP_SCRIPT.id);

  function navigateToHit(hit: StrategyHit) {
    setServiceId(hit.serviceId);
    setViewByService((prev) => ({ ...prev, [hit.serviceId]: hit.viewId }));
    if (hit.scriptId && LOOP_VIEW_SCRIPTS.some((l) => l.script.id === hit.scriptId)) setLoopId(hit.scriptId);
    setFocus({
      view: hit.viewId,
      scriptId: hit.scriptId,
      sectionIndex: hit.sectionIndex,
      groupIndex: hit.groupIndex,
      competitorId: hit.competitorId,
      ts: Date.now(),
    });
    const url = new URL(window.location.href);
    url.searchParams.set('service', hit.serviceId);
    url.searchParams.set('view', hit.viewId);
    url.searchParams.delete('tab');
    window.history.replaceState(null, '', url.toString());
  }

  const views = SERVICE_CONTENT[serviceId];
  const view: ContentViewId = views.includes(viewByService[serviceId] as ContentViewId)
    ? (viewByService[serviceId] as ContentViewId)
    : 'manus';

  // Deep links: ?service= & ?view= (samt gamla ?tab= och ?service=id-skydd).
  // Samma logik körs vid första laddning och när Cmd/Ctrl+K öppnar en träff medan sidan är öppen.
  const applyDeepLink = (params: URLSearchParams) => {
    let sid = params.get('service') || '';
    if (sid === 'id-skydd') sid = 'konsumentkollen'; // Konsumentkollen ÄR ID-skyddet
    const service = SERVICES.some((s) => s.id === sid) ? (sid as ServiceId) : 'konsumentkollen';
    const legacy = LEGACY_TAB_VIEW[(params.get('tab') || '').toLowerCase()];
    const requested = (params.get('view') || '') as ContentViewId;
    const wanted = CONTENT_VIEWS.some((v) => v.id === requested) ? requested : legacy;
    // Öppnas från Power Phrases: ?script=<manus-id>&section=<index> visar rätt loop och sektion
    const scriptParam = params.get('script') || '';
    const sectionParam = Number(params.get('section') || '0');
    if (scriptParam) {
      const isLoop = LOOP_VIEW_SCRIPTS.some((l) => l.script.id === scriptParam);
      if (isLoop) setLoopId(scriptParam);
      setFocus({
        view: wanted || (isLoop ? 'loop' : 'manus'),
        scriptId: scriptParam,
        sectionIndex: Number.isFinite(sectionParam) ? sectionParam : 0,
        ts: Date.now(),
      });
    }
    setServiceId(service);
    if (wanted && SERVICE_CONTENT[service].includes(wanted)) {
      setViewByService({ [service]: wanted });
    } else if (legacy) {
      // T.ex. ?tab=storytelling utan service → Konsumentkollen (där materialet bor)
      const home: ServiceId = SERVICE_CONTENT.konsumentkollen.includes(legacy) ? 'konsumentkollen' : service;
      setServiceId(home);
      setViewByService({ [home]: legacy });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyDeepLink(new URLSearchParams(window.location.search));
    const onOpen = (e: Event) => {
      const url = (e as CustomEvent<string>).detail;
      applyDeepLink(new URLSearchParams(url.split('?')[1] ?? ''));
    };
    window.addEventListener('ll-strategy-open', onOpen);
    return () => window.removeEventListener('ll-strategy-open', onOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function syncUrl(sid: ServiceId, v: ContentViewId) {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('service', sid);
    url.searchParams.set('view', v);
    url.searchParams.delete('tab');
    window.history.replaceState(null, '', url.toString());
  }

  function selectService(id: ServiceId) {
    setServiceId(id);
    const v = SERVICE_CONTENT[id].includes(viewByService[id] as ContentViewId)
      ? (viewByService[id] as ContentViewId)
      : 'manus';
    syncUrl(id, v);
  }

  function selectView(id: ContentViewId) {
    setViewByService((prev) => ({ ...prev, [serviceId]: id }));
    syncUrl(serviceId, id);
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
            Välj tjänst, välj innehåll — och arbeta direkt i samtalet.
          </p>
        </div>
        <StrategySearch onNavigate={navigateToHit} />
      </header>

      <ServiceCards active={serviceId} onSelect={selectService} />
      <ContentNav views={views} active={view} onSelect={selectView} />

      {view === 'manus' && (
        <ManusView
          key={`manus-${serviceId}`}
          serviceId={serviceId}
          focusScript={
            focus && focus.view === 'manus' && focus.scriptId
              ? { scriptId: focus.scriptId, sectionIndex: focus.sectionIndex ?? 0, ts: focus.ts }
              : null
          }
        />
      )}
      {view === 'loop' && (() => {
        const active = LOOP_VIEW_SCRIPTS.find((l) => l.script.id === loopId) ?? LOOP_VIEW_SCRIPTS[0];
        return (
          <div className="manus-hub">
            {/* Samma väljare som manusalternativen (Grunden, Stille …), så att knapparna ser likadana ut */}
            <nav className="content-nav script-picker" aria-label="Välj loop">
              {LOOP_VIEW_SCRIPTS.map((l) => (
                <button
                  key={l.script.id}
                  type="button"
                  className={`content-pill${active.script.id === l.script.id ? ' on' : ''}`}
                  aria-current={active.script.id === l.script.id ? 'page' : undefined}
                  onClick={() => setLoopId(l.script.id)}
                >
                  {l.label}
                </button>
              ))}
            </nav>
            <ScriptView
              key={active.script.id}
              base={active.script}
              kicker="LOOP"
              scrollToSection={focus?.scriptId === active.script.id ? { index: focus.sectionIndex ?? 0, ts: focus.ts } : null}
            />
          </div>
        );
      })()}
      {view === 'storytelling' && (
        <ScriptView
          base={STORY_SCRIPT}
          kicker="STORY TELLING"
          scrollToSection={focus?.scriptId === STORY_SCRIPT.id ? { index: focus.sectionIndex ?? 0, ts: focus.ts } : null}
        />
      )}
      {view === 'konk' && (
        <CompetitorBank
          key={`konk-${serviceId}`}
          initialCategory={SERVICE_KONK_CATEGORY[serviceId]}
          openId={focus && focus.view === 'konk' && focus.competitorId ? { id: focus.competitorId, ts: focus.ts } : null}
        />
      )}
      {view === 'invandningar' && (
        <ObjectionsExplorer
          base={INVANDNINGAR_SCRIPT}
          initialOpen={focus && focus.view === 'invandningar' ? focus.groupIndex ?? null : null}
        />
      )}
    </div>
  );
}
