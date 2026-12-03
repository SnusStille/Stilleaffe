/* ------------------------------------------------------------------ *
 * Power Phrases 6.0 — Samtalskompass. Följer manusets befintliga avsnitt.
 * Ingen hårdkodad lista: rubrikerna läses från det manus som visas.
 * ------------------------------------------------------------------ */

export type CompassItem = {
  /** Index i manusets sections-lista. Används för att hoppa och markera. */
  index: number;
  no: string;
  title: string;
  heading: string;
};

export function compassItems(sections: { heading?: string }[]): CompassItem[] {
  const out: CompassItem[] = [];
  sections.forEach((s, index) => {
    const heading = s.heading?.trim();
    if (!heading) return;
    const m = heading.match(/^(\d+)\.\s*(.*)$/);
    out.push({
      index,
      no: m ? m[1].padStart(2, '0') : String(out.length + 1).padStart(2, '0'),
      title: m ? m[2] || heading : heading,
      heading,
    });
  });
  return out;
}

/** Den markerade positionen om den finns, annars den senast aktiva sektionen. */
export function currentCompassItem(items: CompassItem[], marked: number | null, active: number): CompassItem | null {
  if (items.length === 0) return null;
  if (marked != null) {
    const exact = items.find((x) => x.index === marked);
    if (exact) return exact;
  }
  let best: CompassItem | null = items[0];
  for (const it of items) if (it.index <= active) best = it;
  return best;
}

/** Nästa avsnitt efter den markerade. Null när samtalet är vid sista avsnittet. */
export function nextCompassItem(items: CompassItem[], marked: number | null, active: number): CompassItem | null {
  const from = marked ?? active;
  return items.find((x) => x.index > from) ?? null;
}

export function compassKey(username: string, scriptId: string): string {
  return `ll_compass_v1:${username}:${scriptId}`;
}

export function parseMarked(raw: string | null): number | null {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}
