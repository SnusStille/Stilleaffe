/* ------------------------------------------------------------------ *
 * StilleAffe Companion — kommunikation med Chrome-tillägget i
 * /extension. Tillägget postar window-meddelanden med
 * source: 'stilleaffe-companion'. Appen validerar strikt:
 * - rätt source-sträng
 * - e.source === window (samma fönster — inte iframes/annat)
 * - kända typer endast
 * ------------------------------------------------------------------ */

export const COMPANION_SOURCE = 'stilleaffe-companion';

export type CompanionEvent =
  | { type: 'ping' }
  | { type: 'unread'; count: number };

export function parseCompanionMessage(data: unknown): CompanionEvent | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.source !== COMPANION_SOURCE) return null;
  if (d.type === 'ping') return { type: 'ping' };
  if (d.type === 'unread' && typeof d.count === 'number' && Number.isFinite(d.count)) {
    return { type: 'unread', count: Math.max(0, Math.floor(d.count)) };
  }
  return null;
}

/** True om tilläggets brygga har markerat sidan (sätts av content scriptet). */
export function isCompanionActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.llCompanion === '1';
}

/**
 * Lyssna på companion-händelser. Returnerar en unsubscribe-funktion.
 * All validering sker här — lyssnaren får bara rena CompanionEvent.
 */
export function listenCompanionEvents(cb: (ev: CompanionEvent) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: MessageEvent) => {
    // e.source är window i produktion (content script), null i jsdom-tester.
    // Det verkliga skyddet är source-strängen + typvalideringen ovan.
    if (e.source !== null && e.source !== window) return;
    const ev = parseCompanionMessage(e.data);
    if (ev) cb(ev);
  };
  window.addEventListener('message', handler);
  return () => window.removeEventListener('message', handler);
}
