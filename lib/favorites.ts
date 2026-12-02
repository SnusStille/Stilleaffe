/* ------------------------------------------------------------------ *
 * Favoriter — stjärnmarkering av manus, invändningar och konkurrenter.
 * Sparas lokalt per konto (username), åtskilt mellan inloggade användare.
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from 'react';

const key = (username: string) => `ll_favs_v1:${username}`;

export function loadFavorites(username: string): string[] {
  if (typeof window === 'undefined' || !username) return [];
  try {
    const raw = window.localStorage.getItem(key(username));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavorites(username: string, ids: string[]) {
  if (typeof window === 'undefined' || !username) return;
  try {
    window.localStorage.setItem(key(username), JSON.stringify(ids));
  } catch {}
}

/** Favoriter för inloggad användare. `id` är t.ex. 'script:manus-grunden',
 * 'konk:verisure' eller 'inv:2'. Flera komponenter kan hålla egna instanser —
 * custom event synkar samma flik och storage-event synkar andra flikar. */
export function useFavorites(username: string) {
  const [favs, setFavs] = useState<string[]>([]);
  // Keep the latest value outside React's state updater so persistence and
  // cross-component notifications never run as render-phase side effects.
  const favsRef = useRef<string[]>([]);

  useEffect(() => {
    const sync = () => {
      const next = loadFavorites(username);
      favsRef.current = next;
      setFavs(next);
    };
    sync();

    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === username) sync();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === key(username) || e.key === null) sync();
    };
    window.addEventListener('ll-favs-changed', onChange);
    // The native storage event covers other browser tabs; the custom event
    // covers separate hook instances in this tab.
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('ll-favs-changed', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [username]);

  const toggle = useCallback(
    (id: string) => {
      const prev = favsRef.current;
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      favsRef.current = next;
      setFavs(next);
      saveFavorites(username, next);
      window.dispatchEvent(new CustomEvent('ll-favs-changed', { detail: username }));
    },
    [username],
  );

  const has = useCallback((id: string) => favs.includes(id), [favs]);

  return { favs, toggle, has };
}
