'use client';

/* ------------------------------------------------------------------ *
 * Lazy-laddade diagram (recharts). Hålls utanför första JS-paketet på
 * startsidan, /month och /team. Platshållaren har ungefär samma höjd, så
 * att sidan inte hoppar när diagrammet visas. Samma namn och props som i
 * charts-pro.tsx.
 * ------------------------------------------------------------------ */

import dynamic from 'next/dynamic';

const ChartPlaceholder = () => (
  <div className="chart-lazy" aria-busy="true" aria-label="Laddar diagram" style={{ minHeight: 320, width: '100%' }} />
);

export const SalesTrendPro = dynamic(
  () => import('./charts-pro').then((m) => m.SalesTrendPro),
  { ssr: false, loading: ChartPlaceholder },
);

export const ProductMixPro = dynamic(
  () => import('./charts-pro').then((m) => m.ProductMixPro),
  { ssr: false, loading: ChartPlaceholder },
);
