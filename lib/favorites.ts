/* ------------------------------------------------------------------ *
 * Favoriter — stjärnmarkering av manus, invändningar och konkurrenter.
 * Sparas lokalt per användare (username) så Stille och Kvist har varsina.
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useState } from 'react';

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
 * en custom event håller dem synkade när någon instans ändrar listan. */
export function useFavorites(username: string) {
  const [favs, setFavs] = useState<string[]>([]);

  useEffect(() => {
    setFavs(loadFavorites(username));
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === username) setFavs(loadFavorites(username));
    };
    window.addEventListener('ll-favs-changed', onChange);
    return () => window.removeEventListener('ll-favs-changed', onChange);
  }, [username]);

  const toggle = useCallback(
    (id: string) => {
      setFavs((prev) => {
        const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
        saveFavorites(username, next);
        window.dispatchEvent(new CustomEvent('ll-favs-changed', { detail: username }));
        return next;
      });
    },
    [username],
  );

  const has = useCallback((id: string) => favs.includes(id), [favs]);

  return { favs, toggle, has };
}
