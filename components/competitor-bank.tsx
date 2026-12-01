'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { useFavorites } from '@/lib/favorites';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import { ScriptView } from '@/components/script-view';
import {
  COMPETITORS,
  COMPETITOR_CATEGORIES,
  searchCompetitors,
  type Competitor,
  type CompetitorCategory,
} from '@/lib/competitors';
import { KONK_SCRIPT } from '@/lib/strategies';

const CATEGORY_ICON: Record<CompetitorCategory, 'shield' | 'flame' | 'building'> = {
  'id-skydd': 'shield',
  brand: 'flame',
  bolag: 'building',
};

function categoryLabel(id: CompetitorCategory): string {
  return COMPETITOR_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}


/** Kompakt jämförelse sida vid sida — visar bara det som går att
 * verifiera eller som är ärligt flaggat som osäkert. */
function CompareView({ a, b, onClose, onOpenB }: { a: Competitor; b: Competitor; onClose: () => void; onOpenB: () => void }) {
  const rows: { label: string; va: string; vb: string }[] = [
    { label: 'Pris', va: a.price, vb: b.price },
    { label: 'Bindning & uppsägning', va: a.binding, vb: b.binding },
    { label: 'Styrkor', va: a.strengths[0] ?? '—', vb: b.strengths[0] ?? '—' },
    { label: 'Begränsningar', va: a.limitations[0] ?? '—', vb: b.limitations[0] ?? '—' },
  ];
  return (
    <div className="konk-compare" aria-label={`Jämförelse ${a.name} mot ${b.name}`}>
      <div className="konk-compare-head">
        <span className="ll-kicker">JÄMFÖRELSE</span>
        <button type="button" className="konk-search-clear" onClick={onClose} aria-label="Stäng jämförelse">
          <Icon name="x" size={12} />
        </button>
      </div>
      <div className="konk-compare-grid">
        <span className="konk-compare-label" />
        <strong>{a.name}</strong>
        <button type="button" className="konk-compare-name" onClick={onOpenB}>{b.name}</button>
        {rows.map((r) => (
          <div key={r.label} className="konk-compare-row">
            <span className="konk-compare-label">{r.label}</span>
            <span>
              {r.va}
              {!a.priceVerified && r.label === 'Pris' && <em className="konk-price-flag"> (ej verifierat)</em>}
            </span>
            <span>
              {r.vb}
              {!b.priceVerified && r.label === 'Pris' && <em className="konk-price-flag"> (ej verifierat)</em>}
            </span>
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 11.5, margin: '8px 0 0' }}>
        Visar första punkten per område — öppna profilerna för fullständiga listor och källor.
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="konk-field">
      <h4>{label}</h4>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  if (!items.length) return <p className="muted">Inget verifierat underlag.</p>;
  return (
    <ul className="script-list">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

function CompetitorDetail({
  competitor,
  onBack,
  onOpen,
}: {
  competitor: Competitor;
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const { me } = useApp();
  const { toggle: toggleFav, has: hasFav } = useFavorites(me.username);
  const isFavorite = hasFav(`konk:${competitor.id}`);
  const [compareId, setCompareId] = useState<string | null>(null);
  const compareTarget = COMPETITORS.find((c) => c.id === compareId) ?? null;
  const sameCategory = COMPETITORS.filter((c) => c.category === competitor.category && c.id !== competitor.id);

  return (
    <article className="card script-card konk-detail" aria-label={competitor.name}>
      <button type="button" className="objection-back" onClick={onBack}>
        <Icon name="chevron-left" size={14} /> Tillbaka till listan
      </button>
      <div className="script-card-head">
        <div style={{ minWidth: 0 }}>
          <span className="ll-kicker ice">{categoryLabel(competitor.category).toUpperCase()}</span>
          <h2 className="script-title">{competitor.name}</h2>
        </div>
        <div className="row" style={{ gap: 8, flex: 'none', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm btn-ghost fav-btn${isFavorite ? ' on' : ''}`}
            onClick={() => toggleFav(`konk:${competitor.id}`)}
            aria-pressed={isFavorite}
            title={isFavorite ? 'Ta bort favoritmarkering' : 'Favoritmarkera konkurrenten'}
          >
            <Icon name="star" size={13} />
          </button>
          <select
            className="konk-compare-select"
            value={compareId ?? ''}
            onChange={(e) => setCompareId(e.target.value || null)}
            aria-label="Jämför med annan konkurrent"
          >
            <option value="">Jämför med…</option>
            {sameCategory.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <Badge tone={competitor.priceVerified ? 'aqua' : 'gold'}>
            {competitor.priceVerified ? 'Pris verifierat' : 'Pris ej verifierat'}
          </Badge>
        </div>
      </div>

      {compareTarget && (
        <CompareView
          a={competitor}
          b={compareTarget}
          onClose={() => setCompareId(null)}
          onOpenB={() => onOpen(compareTarget.id)}
        />
      )}

      <div className="konk-knowbefore">
        <span className="ll-kicker">ATT KÄNNA TILL INFÖR SAMTALET</span>
        <ul>
          {competitor.knowBefore.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </div>

      <div className="konk-grid">
        <Field label="Vad erbjuder de?">
          <p>{competitor.summary}</p>
        </Field>
        <Field label="Målgrupp">
          <p>{competitor.target}</p>
        </Field>
        <Field label="Vad ingår?">
          <List items={competitor.includes} />
        </Field>
        <Field label="Pris">
          <p>
            {competitor.price}
            {!competitor.priceVerified && <span className="konk-price-flag"> — riktpris / kontrollera</span>}
          </p>
        </Field>
        <Field label="Bindnings- & uppsägningstid">
          <p>{competitor.binding}</p>
        </Field>
        <Field label="Styrkor">
          <List items={competitor.strengths} />
        </Field>
        <Field label="Begränsningar & svagheter">
          <List items={competitor.limitations} />
        </Field>
        {competitor.unverified.length > 0 && (
          <Field label="Ej offentligt verifierat">
            <List items={competitor.unverified} />
          </Field>
        )}
        <Field label="Bra frågor att ställa kunden">
          <List items={competitor.questions} />
        </Field>
        <Field label="Skillnader att undersöka mot ViPo">
          <List items={competitor.compare} />
        </Field>
      </div>

      <div className="konk-sources">
        <span className="ll-kicker">KÄLLOR</span>
        <ul>
          {competitor.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.label}
              </a>
              <span className="muted"> ({s.kind === 'official' ? 'företagets egen sida' : 'extern källa'})</span>
            </li>
          ))}
        </ul>
        <p className="muted">Kontrollerad: {competitor.checked} · Priser och villkor ändras — dubbelkolla alltid mot företagets egen sida.</p>
      </div>
    </article>
  );
}

function CompetitorRow({
  competitor,
  showCategory,
  favorite,
  onToggleFavorite,
  onOpen,
}: {
  competitor: Competitor;
  showCategory: boolean;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="objection-item konk-row" role="button" tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
    >
      <span className="objection-item-ic">
        <Icon name={CATEGORY_ICON[competitor.category]} size={15} />
      </span>
      <span className="objection-item-copy">
        <strong>{competitor.name}</strong>
        <span>{competitor.summary.length > 110 ? `${competitor.summary.slice(0, 107)}…` : competitor.summary}</span>
      </span>
      {onToggleFavorite && (
        <button
          type="button"
          className={`fav-btn row-fav${favorite ? ' on' : ''}`}
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
          aria-pressed={favorite}
          aria-label={favorite ? `Ta bort ${competitor.name} från favoriter` : `Favoritmarkera ${competitor.name}`}
        >
          <Icon name="star" size={12} />
        </button>
      )}
      {showCategory && <span className="objection-item-meta">{categoryLabel(competitor.category)}</span>}
      <Icon name="chevron-right" size={15} />
    </div>
  );
}

/**
 * Konkurrentbanken — ett separat uppslagsverk (aldrig ett manus, matar
 * aldrig in text i något script).
 *
 * Flöde: startsida med tre kategorier (Konsumentkollen / Brandkollen /
 * Bolagskollen) + sökruta → kategori med kompakta rader → detaljvy med
 * tillbaka-knapp. Inget visar alla bolag öppet samtidigt.
 */
export function CompetitorBank({
  initialCategory = null,
  openId = null,
}: {
  initialCategory?: CompetitorCategory | null;
  /** {id, ts} — öppna en profil direkt (från globala sökningen) */
  openId?: { id: string; ts: number } | null;
}) {
  const { me } = useApp();
  const { favs, toggle: toggleFav, has: hasFav } = useFavorites(me.username);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CompetitorCategory | null>(initialCategory);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMysafetyScript, setShowMysafetyScript] = useState(false);

  // Extern öppning (globala sökningen)
  useEffect(() => {
    if (openId && COMPETITORS.some((c) => c.id === openId.id)) {
      setSelectedId(openId.id);
    }
  }, [openId]);

  const searching = query.trim().length > 0;
  // Sökning går ALLTID över hela banken — i ett samtal ska "verisure"
  // hittas direkt även om man står i Konsumentkollen-vyn.
  const results = useMemo(() => {
    const list = searchCompetitors(query, searching ? 'alla' : category ?? 'alla');
    // Favoriter först — det kunden ofta nämner ska ligga närmast
    return [...list].sort((a, b) => Number(hasFav(`konk:${b.id}`)) - Number(hasFav(`konk:${a.id}`)));
  }, [query, category, searching, hasFav]);

  const mysafetyScriptMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return 'mysafety byte jämförelse manus'.includes(q) || 'mysafety'.includes(q);
  }, [query]);

  const showScriptEntry =
    !showMysafetyScript && mysafetyScriptMatches && (category === null || category === 'id-skydd');

  if (showMysafetyScript) {
    return (
      <div>
        <button type="button" className="objection-back" onClick={() => setShowMysafetyScript(false)}>
          <Icon name="chevron-left" size={14} /> Till konkurrentbanken
        </button>
        <ScriptView base={KONK_SCRIPT} kicker="MANUS · BYTE" />
      </div>
    );
  }

  if (selectedId) {
    const competitor = COMPETITORS.find((c) => c.id === selectedId);
    if (competitor) return <CompetitorDetail competitor={competitor} onBack={() => setSelectedId(null)} onOpen={setSelectedId} />;
  }

  const searchBox = (
    <div className="konk-search">
      <Icon name="search" size={14} />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Sök bolag — t.ex. Mysafety, Riksskydd, Sinfrid, Keycode, Verisure…"
        aria-label="Sök i konkurrentbanken"
      />
      {query && (
        <button type="button" className="konk-search-clear" onClick={() => setQuery('')} aria-label="Rensa sökning">
          <Icon name="x" size={12} />
        </button>
      )}
    </div>
  );

  // ---- Sökresultat (över alla eller vald kategori) ------------------------
  if (searching) {
    return (
      <div className="konk-bank">
        <div className="objections-home-head">
          <div>
            <span className="ll-kicker ice">KONKURRENTBANK</span>
            <h2 className="script-title" style={{ marginTop: 5 }}>Slå upp bolaget kunden nämner</h2>
          </div>
        </div>
        {searchBox}
        {category !== null && (
          <button type="button" className="objection-back" onClick={() => setCategory(null)} style={{ marginBottom: 8 }}>
            <Icon name="chevron-left" size={14} /> Alla kategorier
          </button>
        )}
        <div className="konk-list">
          {showScriptEntry && (
            <button type="button" className="objection-item konk-script-entry" onClick={() => setShowMysafetyScript(true)}>
              <span className="objection-item-ic">
                <Icon name="edit" size={15} />
              </span>
              <span className="objection-item-copy">
                <strong>Manus: Byte från Mysafety</strong>
                <span>Det fastställda bytarmanuset — öppnar i manusvyn med redigering</span>
              </span>
              <span className="objection-item-meta">Manus</span>
            </button>
          )}
          {results.map((c) => (
            <CompetitorRow key={c.id} competitor={c} showCategory favorite={hasFav(`konk:${c.id}`)} onToggleFavorite={() => toggleFav(`konk:${c.id}`)} onOpen={() => setSelectedId(c.id)} />
          ))}
          {results.length === 0 && (
            <div className="konk-empty">
              <p>
                <strong>Ingen träff på ”{query}”.</strong> Banken byggs ut löpande — anteckna bolaget så
                läggs det till efter verifiering.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---- Kategorivy: kompakta rader inom vald kategori ----------------------
  if (category !== null) {
    const cat = COMPETITOR_CATEGORIES.find((c) => c.id === category)!;
    return (
      <div className="konk-bank">
        <button type="button" className="objection-back" onClick={() => setCategory(null)}>
          <Icon name="chevron-left" size={14} /> Alla kategorier
        </button>
        <div className="objections-home-head">
          <div>
            <span className="ll-kicker ice">{cat.sub.toUpperCase()}</span>
            <h2 className="script-title" style={{ marginTop: 5 }}>{cat.label}</h2>
            <p className="ll-subtitle" style={{ marginTop: 3 }}>
              {results.length} profiler — klicka för fullständig genomgång med källor.
            </p>
          </div>
        </div>
        {searchBox}
        <div className="konk-list">
          {showScriptEntry && (
            <button type="button" className="objection-item konk-script-entry" onClick={() => setShowMysafetyScript(true)}>
              <span className="objection-item-ic">
                <Icon name="edit" size={15} />
              </span>
              <span className="objection-item-copy">
                <strong>Manus: Byte från Mysafety</strong>
                <span>Det fastställda bytarmanuset — öppnar i manusvyn med redigering</span>
              </span>
              <span className="objection-item-meta">Manus</span>
            </button>
          )}
          {results.map((c) => (
            <CompetitorRow key={c.id} competitor={c} showCategory={false} favorite={hasFav(`konk:${c.id}`)} onToggleFavorite={() => toggleFav(`konk:${c.id}`)} onOpen={() => setSelectedId(c.id)} />
          ))}
        </div>
      </div>
    );
  }

  // ---- Startsida: tre kategorier, inga namn öppet -------------------------
  return (
    <div className="konk-bank">
      <div className="objections-home-head">
        <div>
          <span className="ll-kicker ice">KONKURRENTBANK</span>
          <h2 className="script-title" style={{ marginTop: 5 }}>Slå upp bolaget kunden nämner</h2>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            {COMPETITORS.length} verifierade profiler — sök direkt eller välj område.
          </p>
        </div>
      </div>

      {searchBox}

      <div className="konk-cat-grid">
        {COMPETITOR_CATEGORIES.map((cat) => {
          const count = COMPETITORS.filter((c) => c.category === cat.id).length;
          return (
            <button key={cat.id} type="button" className="konk-cat-card" onClick={() => setCategory(cat.id)}>
              <span className="konk-cat-ic" aria-hidden="true">
                <Icon name={CATEGORY_ICON[cat.id]} size={18} />
              </span>
              <span className="konk-cat-copy">
                <strong>{cat.label}</strong>
                <span className="muted">{cat.sub}</span>
              </span>
              <span className="konk-cat-meta">
                <span className="num">{count}</span> bolag
                <Icon name="chevron-right" size={15} />
              </span>
            </button>
          );
        })}
      </div>

      <p className="konk-note muted">
        Uppdaterad {COMPETITORS[0]?.checked} · Varje profil visar källor, kontrolldatum och vad som inte
        går att verifiera — priser är aldrig påhittade.
      </p>
    </div>
  );
}
