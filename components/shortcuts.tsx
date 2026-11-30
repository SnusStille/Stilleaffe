'use client';

import { Modal } from './ui';

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

export const SHORTCUTS: { keys: string[]; label: string; where?: string; sellerOnly?: boolean }[] = [
  { keys: ['mod', 'K'], label: 'Öppna Globalt Kommandocenter (sidor, åtgärder & datum)', where: 'Överallt' },
  { keys: ['A'], label: 'Öppna Ask Label Lab AI-assistent', where: 'Överallt' },
  { keys: ['F'], label: 'Växla Fokusläge (Focus Mode)', where: 'Överallt' },
  { keys: ['N'], label: 'Registrera dagens siffror', where: 'Överallt (säljare)', sellerOnly: true },
  { keys: ['['], label: 'Kollapsa / expandera sidomenyn', where: 'Överallt' },
  { keys: ['R'], label: 'Uppdatera siffrorna', where: 'Överallt' },
  { keys: ['?'], label: 'Visa kortkommandon', where: 'Överallt' },
  { keys: ['mod', 'Enter'], label: 'Spara registreringen (trycks samtidigt)', where: 'Registreringsdialogen', sellerOnly: true },
  { keys: ['Esc'], label: 'Stäng dialog, palett eller Fokusläge', where: 'Överallt' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Kortkommandon" width={540}>
      <p className="card-note" style={{ marginBottom: 14 }}>
        Tangenter trycks en i taget om inget annat anges. Textfält fångar alltid tangenterna först.
      </p>
      <div className="kbd-list">
        {SHORTCUTS.map((s) => (
          <div className="kbd-row" key={s.label}>
            <span className="kbd-keys">
              {s.keys.map((k, i) => (
                <kbd className="kbd" key={i}>{k === 'mod' ? (isMac() ? '⌘' : 'Ctrl') : k}</kbd>
              ))}
            </span>
            <span className="kbd-label">{s.label}</span>
            <span className="kbd-where">{s.where}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
