'use client';

import { useEffect, useState } from 'react';
import { useApp } from './app-provider';
import type { CommentItem } from '@/lib/types';

export function TeamPulse() {
  const { toast } = useApp();
  const [latest, setLatest] = useState<CommentItem | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const load = () => {
    fetch('/api/comments', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j?.items) && j.items.length) {
          setLatest(j.items[0]);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ body: body.trim() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte skicka');
      setBody('');
      toast('Team Pulse uppdaterad', 'ok');
      load();
    } catch (err: any) {
      toast(err?.message || 'Fel vid utskick', 'err');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="sa-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
      <div style={{ minWidth: 220, flex: 1 }}>
        <div className="sa-label">Team Pulse</div>
        <div style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
          {latest ? (
            <>
              <strong style={{ color: 'var(--sa-text)' }}>{latest.author_name}:</strong> {latest.body}
            </>
          ) : (
            'Dela dagens fokus eller en snabb uppdatering med teamet.'
          )}
        </div>
      </div>
      <form onSubmit={send} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Skriv en snabb pulse..."
          style={{
            padding: '8px 12px',
            borderRadius: 9,
            background: 'var(--sa-bg)',
            border: '1px solid var(--sa-border)',
            fontSize: 13,
            minWidth: 190,
          }}
        />
        <button type="submit" className="sa-btn" disabled={sending || !body.trim()}>
          {sending ? '...' : 'Skicka'}
        </button>
      </form>
    </div>
  );
}
