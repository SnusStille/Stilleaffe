'use client';

import { useMemo, useState } from 'react';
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

function CompetitorDetail({ competitor, onBack }: { competitor: Competitor; onBack: () => void }) {
  return (
    <article className="card script-card konk-detail" aria-label={competitor.name}>
      <button type="button" className="objection-back" onClick={onBack}>
        <Icon name="chevron-left" size={14} /> Till konkurrentbanken
      </button>
      <div className="script-card-head">
        <div style={{ minWidth: 0 }}>
          <span className="ll-kicker ice">{categoryLabel(competitor.category).toUpperCase()}</span>
          <h2 className="script-title">{competitor.name}</h2>
        </div>
        <Badge tone={competitor.priceVerified ? 'aqua' : 'gold'}>
          {competitor.priceVerified ? 'Pris verifierat' : 'Pris ej verifierat'}
        </Badge>
      </div>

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
        <Field label="Vad brukar tjänsten innehålla?">
          <List items={competitor.includes} />
        </Field>
        <Field label="Pris">
          <p>
            {competitor.price}
            {!competitor.priceVerified && <span className="konk-price-flag"> — riktpris / kontrollera</span>}
          </p>
        </Field>
        <Field label="Bindningstid & villkor">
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
        <Field label="Frågor att ställa till kunden">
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

/** Konkurrentbanken — separat uppslagsverk. Matar aldrig in text i något manus. */
export function CompetitorBank() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CompetitorCategory | 'alla'>('alla');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMysafetyScript, setShowMysafetyScript] = useState(false);

  const results = useMemo(() => searchCompetitors(query, category), [query, category]);

  const mysafetyScriptMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return 'mysafety byte jämförelse manus'.includes(q) || 'mysafety'.includes(q);
  }, [query]);

  const showScriptEntry =
    !showMysafetyScript && mysafetyScriptMatches && (category === 'alla' || category === 'id-skydd');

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
    if (competitor) return <CompetitorDetail competitor={competitor} onBack={() => setSelectedId(null)} />;
  }

  return (
    <div className="konk-bank">
      <div className="objections-home-head">
        <div>
          <span className="ll-kicker ice">KONKURRENTBANK</span>
          <h2 className="script-title" style={{ marginTop: 5 }}>Slå upp bolaget kunden nämner</h2>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            {COMPETITORS.length} profiler med pris, styrkor, begränsningar och källor — uppdaterade {COMPETITORS[0]?.checked}.
          </p>
        </div>
      </div>

      <div className="konk-toolbar">
        <div className="konk-search">
          <Icon name="search" size={14} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sök — t.ex. Mysafety, Verisure, UC, brandlarm, bolagskapning…"
            aria-label="Sök i konkurrentbanken"
          />
          {query && (
            <button type="button" className="konk-search-clear" onClick={() => setQuery('')} aria-label="Rensa sökning">
              <Icon name="x" size={12} />
            </button>
          )}
        </div>
        <div className="konk-cats" role="group" aria-label="Filtrera kategori">
          <button
            type="button"
            className={`konk-cat${category === 'alla' ? ' on' : ''}`}
            onClick={() => setCategory('alla')}
          >
            Alla
          </button>
          {COMPETITOR_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`konk-cat${category === c.id ? ' on' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              <Icon name={CATEGORY_ICON[c.id]} size={12} />
              {c.label}
            </button>
          ))}
        </div>
      </div>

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
          <button key={c.id} type="button" className="objection-item" onClick={() => setSelectedId(c.id)}>
            <span className="objection-item-ic">
              <Icon name={CATEGORY_ICON[c.category]} size={15} />
            </span>
            <span className="objection-item-copy">
              <strong>{c.name}</strong>
              <span>{c.summary.length > 110 ? `${c.summary.slice(0, 107)}…` : c.summary}</span>
            </span>
            <span className="objection-item-meta">{categoryLabel(c.category).split(' ')[0]}</span>
          </button>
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

      <p className="konk-note muted">
        Konsumentkollen: produktunderlag saknas i projektet, så någon konkurrentkartläggning för den
        tjänsten visas inte — den läggs till när underlaget är fastställt.
      </p>
    </div>
  );
}
