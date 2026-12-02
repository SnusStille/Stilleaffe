import type { CSSProperties } from 'react';

/** LL-monogram: två L i isblått och aqua med en brass etikettprick. Solida färger, inga id:n. */
export function BrandMark({ size = 40, className = '', style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
      style={style}
    >
      <rect x="2" y="2" width="124" height="124" rx="32" fill="#0d1412" />
      <rect x="2.5" y="2.5" width="123" height="123" rx="31.5" fill="none" stroke="#d7e0d5" strokeOpacity=".15" />
      <path d="M36 34 V92 H56" fill="none" stroke="#b7d9d2" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M70 34 V92 H92" fill="none" stroke="#83cbb6" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="102" cy="30" r="4" fill="#d9b77e" />
    </svg>
  );
}

export function BrandName({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const scale = size === 'sm' ? 0.85 : size === 'lg' ? 1.25 : 1;
  return (
    <span className="brand-name" style={{ fontSize: 13.5 * scale }} aria-label="Label Lab">
      LABEL <span className="lab">LAB</span>
    </span>
  );
}

export function BrandLockup({ markSize = 52, showSub = true }: { markSize?: number; showSub?: boolean }) {
  return (
    <div className="brand-lockup">
      <BrandMark size={markSize} />
      <div>
        <BrandName size={markSize >= 60 ? 'lg' : 'md'} />
        {showSub && <div className="brand-sub">SALES PERFORMANCE</div>}
      </div>
    </div>
  );
}

export function BrandSubline() {
  return <div className="brand-sub">LABEL LAB · SALES PERFORMANCE</div>;
}
