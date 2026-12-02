/**
 * "Fortsätt där du slutade" — kommer ihåg SIDA (ingen affärsdata) per användare.
 *
 * Säkerhet & behörighet:
 * - Endast sökvägar som finns i NAV_ITEMS (samma källa som sidomenyn) accepteras.
 * - Navigationen är samma för alla roller (sidomenyn), så ingen extra rollregel
 *   införs här. Datarestriktioner ligger kvar på servern (API/Supabase).
 * - Nyckeln är per användarnamn och lagras i localStorage — inga serverdata,
 *   ingen ny datamodell, inga siffror, inga personuppgifter.
 */
import { NAV_ITEMS, type Command } from './command';

const KEY_PREFIX = 'stilleaffe.resume.v1:';

/** Sidor som får återupptas. Hämtas från samma lista som sidomenyn. */
export const RESUMABLE_HREFS: readonly string[] = NAV_ITEMS.map((n) => n.href);

/** Sidor som aldrig ska återupptas (t.ex. sidor som bara är omdirigeringar). */
const NEVER_RESUME = new Set<string>(['/mission']);

export function isResumableHref(href: unknown): href is string {
  return typeof href === 'string' && RESUMABLE_HREFS.includes(href) && !NEVER_RESUME.has(href);
}

type ResumeStorage = Pick<Storage, 'getItem' | 'setItem'>;

function keys(username: string) {
  const base = KEY_PREFIX + String(username || '').trim().toLowerCase();
  return { current: base + ':current', previous: base + ':previous' };
}

/**
 * Registrerar besökt sida. Körs vid varje sidbyte (även vid helsidesladdning),
 * så att "föregående sida" finns kvar även efter att användaren laddat om.
 * Lagrar bara sökvägar från NAV_ITEMS — aldrig data eller siffror.
 */
export function recordVisit(storage: ResumeStorage | null | undefined, username: string, href: string): void {
  if (!storage || !username || !isResumableHref(href)) return;
  try {
    const k = keys(username);
    const current = storage.getItem(k.current);
    if (current === href) return;
    if (isResumableHref(current)) storage.setItem(k.previous, current);
    storage.setItem(k.current, href);
  } catch {
    /* privat läge / full lagring — ignorera tyst */
  }
}

/** Sidan användaren var på innan den nuvarande (eller null). */
export function readPreviousHref(storage: Pick<Storage, 'getItem'> | null | undefined, username: string): string | null {
  if (!storage || !username) return null;
  try {
    const raw = storage.getItem(keys(username).previous);
    return isResumableHref(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Bygger ett kommando för att fortsätta där användaren slutade.
 * Returnerar null om det inte finns något att återuppta, om sidan redan är öppen,
 * eller om sidan inte längre är tillåten för rollen.
 */
export function buildResumeCommand(params: {
  href: string | null;
  currentPath: string;
}): Command | null {
  const { href, currentPath } = params;
  if (!href || !isResumableHref(href)) return null;
  if (href === currentPath) return null;
  const nav = NAV_ITEMS.find((n) => n.href === href);
  if (!nav) return null;
  return {
    id: 'resume:last',
    label: `Fortsätt där du slutade · ${nav.label}`,
    group: 'Navigera',
    icon: nav.icon,
    action: { type: 'navigate', href },
    keywords: 'fortsätt återuppta senast forts resume continue last',
    meta: 'senast',
  };
}
