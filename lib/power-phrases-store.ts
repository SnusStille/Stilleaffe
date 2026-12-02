/* ------------------------------------------------------------------ *
 * Power Phrases — delat klienttillstånd per användare.
 *
 * Ett enda objekt per inloggad användare delas av alla komponenter (huvudvyn
 * och Call Companion), så att skrivningar aldrig skriver över varandra.
 * Servern är källan (power_phrase_user_data). En lokal cache gör att
 * biblioteket visas direkt och fungerar även om anropet fallerar.
 * ------------------------------------------------------------------ */

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { EMPTY_PERSONAL_DATA, sanitizePersonalData, type PersonalPhraseData } from '@/lib/power-phrases-data';

const cacheKey = (username: string) => `ll_pp_data_v2:${username}`;
const SAVE_DELAY_MS = 500;

export type PhraseDataState = {
  data: PersonalPhraseData;
  loaded: boolean;
  /** true när senaste sparningen misslyckades. Lokal kopia finns kvar. */
  saveError: boolean;
  /** true när servern inte gick att läsa. Då skrivs inget upp, för att inte ersätta serverdata med en gammal kopia. */
  loadError: boolean;
};

function readCache(username: string): PersonalPhraseData {
  try {
    const raw = window.localStorage.getItem(cacheKey(username));
    return raw ? sanitizePersonalData(JSON.parse(raw)) : EMPTY_PERSONAL_DATA;
  } catch {
    return EMPTY_PERSONAL_DATA;
  }
}

function writeCache(username: string, data: PersonalPhraseData) {
  try {
    window.localStorage.setItem(cacheKey(username), JSON.stringify(data));
  } catch {
    // Full eller blockerad lagring. Servern är ändå källan.
  }
}

class PhraseDataStore {
  private state: PhraseDataState;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private touchedBeforeLoad = false;

  constructor(private readonly username: string) {
    this.state = { data: readCache(username), loaded: false, saveError: false, loadError: false };
    void this.load();
  }

  /** Sant när servern har svarat minst en gång. Innan dess skrivs ingenting upp. */
  private serverOk = false;

  snapshot = (): PhraseDataState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(next: Partial<PhraseDataState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((l) => l());
  }

  private async load() {
    try {
      const res = await fetch('/api/power-phrases', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { data?: unknown };
      const server = sanitizePersonalData(json.data);
      // Ändringar som hann göras innan svaret kom behålls och skickas upp.
      const data = this.touchedBeforeLoad ? this.state.data : server;
      writeCache(this.username, data);
      this.serverOk = true;
      this.emit({ data, loaded: true, saveError: false, loadError: false });
      if (this.touchedBeforeLoad) this.schedule();
    } catch {
      // Offline eller fel i API:t: lokal kopia visas, men ingenting skrivs upp förrän servern svarar.
      this.emit({ loaded: true, loadError: true });
    }
  }

  /** Uppdaterar personlig data och sparar till servern (samlad, fördröjd skrivning). */
  update(fn: (d: PersonalPhraseData) => PersonalPhraseData) {
    if (!this.state.loaded) this.touchedBeforeLoad = true;
    const data = sanitizePersonalData(fn(this.state.data));
    writeCache(this.username, data);
    this.emit({ data });
    this.schedule();
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, SAVE_DELAY_MS);
  }

  private async flush() {
    if (!this.serverOk) {
      // Servern har aldrig svarat i den här sessionen. Skriv inte över den med en lokal kopia.
      this.emit({ saveError: true });
      return;
    }
    try {
      const res = await fetch('/api/power-phrases', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: this.state.data }),
      });
      this.emit({ saveError: !res.ok });
    } catch {
      this.emit({ saveError: true });
    }
  }
}

const stores = new Map<string, PhraseDataStore>();

function storeFor(username: string): PhraseDataStore {
  let s = stores.get(username);
  if (!s) {
    s = new PhraseDataStore(username);
    stores.set(username, s);
  }
  return s;
}

const EMPTY_STATE: PhraseDataState = { data: EMPTY_PERSONAL_DATA, loaded: false, saveError: false, loadError: false };
const noopSubscribe = () => () => {};
const noopSnapshot = () => EMPTY_STATE;

/** Delat tillstånd för inloggad användare. Skrivningar sker via `update`. */
export function usePhraseData(username: string) {
  const store = useMemo(() => (typeof window === 'undefined' || !username ? null : storeFor(username)), [username]);
  const state = useSyncExternalStore(store ? store.subscribe : noopSubscribe, store ? store.snapshot : noopSnapshot, noopSnapshot);
  const update = useCallback((fn: (d: PersonalPhraseData) => PersonalPhraseData) => store?.update(fn), [store]);
  return useMemo(() => ({ ...state, update }), [state, update]);
}

/** Test: nollställ registret mellan tester. */
export function __resetPhraseStoresForTests() {
  stores.forEach((s) => {
    if (s['timer']) clearTimeout(s['timer']);
  });
  stores.clear();
}
