/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — 05. Phrase Collections
 *
 * Egna samlingar av formuleringar. En samling pekar bara på id, aldrig på
 * kopior av texten. Biblioteket ändras inte. Samlingarna lagras i användarens
 * egen rad (samma som favoriter och egna formuleringar).
 * ------------------------------------------------------------------ */

export const COLLECTIONS_MAX = 12;
export const COLLECTION_ITEMS_MAX = 50;
export const COLLECTION_NAME_MAX = 60;

const ID_RE = /^[\p{L}\p{N}_:.-]{1,80}$/u;

export type PhraseCollection = {
  id: string;
  name: string;
  /** Formuleringarnas id i den ordning säljaren valt. */
  items: string[];
  updatedAt: string;
};

/** Förslag på namn när en samling skapas. */
export const COLLECTION_TEMPLATES = [
  'Mina bästa öppningar',
  'Mina roligaste kommentarer',
  'Mina bästa behovsfrågor',
  'Svåra invändningar',
  'Mina bästa avslut',
  'Formuleringar att öva på',
];

export function sanitizeCollections(raw: unknown): PhraseCollection[] {
  if (!Array.isArray(raw)) return [];
  const out: PhraseCollection[] = [];
  const ids = new Set<string>();
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const r = c as Record<string, unknown>;
    const id = typeof r.id === 'string' && ID_RE.test(r.id) ? r.id : null;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, COLLECTION_NAME_MAX) : '';
    if (!id || !name || ids.has(id)) continue;
    const items: string[] = [];
    if (Array.isArray(r.items)) {
      for (const x of r.items) {
        if (typeof x !== 'string' || !ID_RE.test(x) || items.includes(x)) continue;
        items.push(x);
        if (items.length >= COLLECTION_ITEMS_MAX) break;
      }
    }
    const updatedAt = typeof r.updatedAt === 'string' ? r.updatedAt : new Date(0).toISOString();
    ids.add(id);
    out.push({ id, name, items, updatedAt });
    if (out.length >= COLLECTIONS_MAX) break;
  }
  return out;
}

export type CollectionResult = { ok: true; list: PhraseCollection[]; id?: string } | { ok: false; error: string };

export function createCollection(list: PhraseCollection[], name: string, now: string, newId: string): CollectionResult {
  const clean = name.trim();
  if (!clean) return { ok: false, error: 'Ge samlingen ett namn.' };
  if (clean.length > COLLECTION_NAME_MAX) return { ok: false, error: `Namnet får vara högst ${COLLECTION_NAME_MAX} tecken.` };
  if (list.length >= COLLECTIONS_MAX) return { ok: false, error: `Du kan ha högst ${COLLECTIONS_MAX} samlingar.` };
  if (!ID_RE.test(newId)) return { ok: false, error: 'Ogiltigt id.' };
  return { ok: true, id: newId, list: [...list, { id: newId, name: clean, items: [], updatedAt: now }] };
}

function update(list: PhraseCollection[], id: string, fn: (c: PhraseCollection) => PhraseCollection): PhraseCollection[] {
  return list.map((c) => (c.id === id ? fn(c) : c));
}

export function renameCollection(list: PhraseCollection[], id: string, name: string, now: string): CollectionResult {
  const clean = name.trim();
  if (!clean) return { ok: false, error: 'Ge samlingen ett namn.' };
  if (clean.length > COLLECTION_NAME_MAX) return { ok: false, error: `Namnet får vara högst ${COLLECTION_NAME_MAX} tecken.` };
  return { ok: true, list: update(list, id, (c) => ({ ...c, name: clean, updatedAt: now })) };
}

export function deleteCollection(list: PhraseCollection[], id: string): PhraseCollection[] {
  return list.filter((c) => c.id !== id);
}

/** Lägger till en formulering längst ner. Dubbletter och fulla samlingar nekas. */
export function addToCollection(list: PhraseCollection[], id: string, phraseId: string, now: string): CollectionResult {
  if (!ID_RE.test(phraseId)) return { ok: false, error: 'Ogiltig formulering.' };
  const c = list.find((x) => x.id === id);
  if (!c) return { ok: false, error: 'Samlingen finns inte.' };
  if (c.items.includes(phraseId)) return { ok: false, error: 'Formuleringen finns redan i samlingen.' };
  if (c.items.length >= COLLECTION_ITEMS_MAX) return { ok: false, error: `En samling kan ha högst ${COLLECTION_ITEMS_MAX} formuleringar.` };
  return { ok: true, list: update(list, id, (x) => ({ ...x, items: [...x.items, phraseId], updatedAt: now })) };
}

export function removeFromCollection(list: PhraseCollection[], id: string, phraseId: string, now: string): PhraseCollection[] {
  return update(list, id, (c) => ({ ...c, items: c.items.filter((x) => x !== phraseId), updatedAt: now }));
}

/** Flyttar en formulering upp (-1) eller ner (+1) i samlingen. Ingen annan ordning ändras. */
export function moveInCollection(list: PhraseCollection[], id: string, phraseId: string, dir: -1 | 1, now: string): PhraseCollection[] {
  return update(list, id, (c) => {
    const i = c.items.indexOf(phraseId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= c.items.length) return c;
    const items = [...c.items];
    [items[i], items[j]] = [items[j], items[i]];
    return { ...c, items, updatedAt: now };
  });
}
