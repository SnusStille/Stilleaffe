'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';

type PlaybookItem = {
  id: number;
  category: string;
  title: string;
  content: string;
  tags: string[];
  author_username?: string;
};

const CATEGORIES = [
  { id: 'all', label: 'Alla' },
  { id: 'brandkollen', label: 'Brandkollen' },
  { id: 'konsumentkollen', label: 'Konsumentkollen' },
  { id: 'objections', label: 'Invändningar' },
  { id: 'closing', label: 'Avslut & Loop' },
  { id: 'strategy', label: 'Strategi' },
];

export default function PlaybookPage() {
  const { me, toast } = useApp();
  const isManager = me.role === 'manager';
  const [entries, setEntries] = useState<PlaybookItem[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [newCat, setNewCat] = useState('brandkollen');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const copyScript = async (item: PlaybookItem) => {
    try {
      await navigator.clipboard.writeText(`${item.title}\n\n${item.content}`);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1500);
      toast('Manus kopierat till urklipp', 'ok');
    } catch {
      toast('Kunde inte kopiera', 'err');
    }
  };

  const load = () => {
    fetch('/api/playbook', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j?.entries)) setEntries(j.entries);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.content.toLowerCase().includes(q) ||
        (e.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [entries, query, category]);

  const handleCreate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/playbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ title, content, category: newCat }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara');
      toast('Tillagt i Vipo Playbook', 'ok');
      setTitle('');
      setContent('');
      setAdding(false);
      load();
    } catch (e: any) {
      toast(e?.message || 'Fel vid sparning', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Kunskapsbibliotek</div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em' }}>Vipo Playbook</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link href="/guide" className="sa-btn">
            Spelguide &amp; Manus →
          </Link>
          {isManager && (
            <button type="button" className="sa-btn sa-btn-primary" onClick={() => setAdding((v) => !v)}>
              {adding ? 'Avbryt' : '+ Nytt material'}
            </button>
          )}
        </div>
      </div>

      {adding && isManager && (
        <form onSubmit={handleCreate} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sa-label">Lägg till i Playbook</div>
          <div className="sa-grid-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rubrik (t.ex. Invändning: För dyrt)"
              style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
              required
            />
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            >
              {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Manus, svar eller strategi..."
            rows={4}
            style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="sa-btn sa-btn-primary" disabled={saving}>
              {saving ? 'Sparar...' : 'Spara i Playbook'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="sa-segmented" style={{ flexWrap: 'wrap' }}>
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" data-active={category === c.id} onClick={() => setCategory(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Sök manus, invändning..."
          style={{
            padding: '8px 14px',
            borderRadius: 10,
            background: 'var(--sa-surface)',
            border: '1px solid var(--sa-border)',
            minWidth: 220,
          }}
        />
      </div>

      <div className="sa-grid-2">
        {filtered.map((item) => (
          <div key={item.id} className="sa-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
              <span className="sa-pill">{item.category}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {item.author_username && <span style={{ fontSize: 12, color: 'var(--sa-muted)' }}>av {item.author_username}</span>}
                <button type="button" className="ai-copy-btn" onClick={() => void copyScript(item)}>
                  {copiedId === item.id ? 'Kopierad ✓' : 'Kopiera'}
                </button>
              </div>
            </div>
            <h2 style={{ fontSize: 16.5, fontWeight: 600, marginBottom: 8 }}>{item.title}</h2>
            <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{item.content}</p>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="sa-card" style={{ color: 'var(--sa-muted)' }}>Inga träffar i Playbook.</div>
        )}
      </div>
    </div>
  );
}
