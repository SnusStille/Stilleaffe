'use client';

import { useState } from 'react';
import { Modal } from './ui';
import { Icon } from './icons';
import { monthLabel } from '@/lib/calc';

type Props = {
  open: boolean;
  onClose: () => void;
  monthKey: string;
  scope: 'team' | 'personal';
  username?: string;
  displayName?: string;
  initialSales: number;
  initialTb: number;
  initialNote?: string;
  onSaved: () => Promise<void> | void;
};

export function MonthlyGoalModal({
  open,
  onClose,
  monthKey,
  scope,
  username,
  displayName,
  initialSales,
  initialTb,
  initialNote = '',
  onSaved,
}: Props) {
  const [sales, setSales] = useState(String(initialSales || 0));
  const [tb, setTb] = useState(String(initialTb || 0));
  const [note, setNote] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const title =
    scope === 'team'
      ? `Teammål · ${monthLabel(monthKey)}`
      : `Personligt mål (${displayName || username || 'mig'}) · ${monthLabel(monthKey)}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const salesTarget = Number(sales);
    const tbTarget = Number(tb);
    if (!Number.isInteger(salesTarget) || salesTarget < 0) {
      setError('Försäljningsmål måste vara ett heltal ≥ 0.');
      return;
    }
    if (!Number.isFinite(tbTarget) || tbTarget < 0) {
      setError('TB-mål måste vara ett tal ≥ 0.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/monthly-goals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          month_key: monthKey,
          scope,
          username: scope === 'personal' ? username : '',
          sales_target: salesTarget,
          tb_target: tbTarget,
          goal_note: note.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Kunde inte spara månadsmålet.');
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Något gick fel.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={title} width={480}>
      <form onSubmit={submit} className="stack" style={{ gap: 14 }}>
        <p className="card-note" style={{ margin: 0 }}>
          Sparas enbart för <b>{monthLabel(monthKey)}</b>. Tidigare och kommande månaders mål och resultat påverkas aldrig.
        </p>

        {error && (
          <div className="auth-alert" role="alert">
            <Icon name="alert-circle" size={15} />
            <span>{error}</span>
          </div>
        )}

        <div className="grid g-2">
          <div>
            <label className="label" htmlFor="mg-sales">Försäljningsmål (antal)</label>
            <input
              id="mg-sales"
              type="number"
              min={0}
              step={1}
              className="input"
              value={sales}
              onChange={(e) => setSales(e.target.value)}
              disabled={busy}
            />
          </div>
          <div>
            <label className="label" htmlFor="mg-tb">TB-mål (kr)</label>
            <input
              id="mg-tb"
              type="number"
              min={0}
              step={100}
              className="input"
              value={tb}
              onChange={(e) => setTb(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="mg-note">Månadens målsättning / fokus (valfritt)</label>
          <input
            id="mg-note"
            type="text"
            maxLength={300}
            className="input"
            placeholder={scope === 'team' ? 'T.ex. Hög kvalitet och jämn dagsrytm' : 'T.ex. 7 sälj/dag och minst 3500 kr TB'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Avbryt
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Icon name="save" size={14} /> {busy ? 'Sparar…' : 'Spara mål'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
