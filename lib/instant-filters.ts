/* Lätta konstanter för Cmd/Ctrl+K-sökningen. Hålls utan tunga importer,
 * så att de kan användas i den globala shellen utan att dra in manusdata. */

export type InstantFilter = 'alla' | 'oppningar' | 'behovsfragor' | 'invandningar' | 'forklaringar' | 'avslut' | 'loopar' | 'skamtsamma';

export const INSTANT_FILTERS: { id: InstantFilter; label: string }[] = [
  { id: 'alla', label: 'Alla' },
  { id: 'oppningar', label: 'Öppningar' },
  { id: 'behovsfragor', label: 'Behovsfrågor' },
  { id: 'invandningar', label: 'Invändningar' },
  { id: 'forklaringar', label: 'Förklaringar' },
  { id: 'avslut', label: 'Avslut' },
  { id: 'loopar', label: 'Loopar' },
];

export type InstantSize = 'kort' | 'naturlig' | 'utforlig';

export const INSTANT_SIZES: { id: InstantSize; label: string }[] = [
  { id: 'kort', label: 'Kort' },
  { id: 'naturlig', label: 'Naturlig' },
  { id: 'utforlig', label: 'Utförlig' },
];
