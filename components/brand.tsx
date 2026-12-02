import type { CSSProperties } from 'react';

/** A compact SA monogram; the wordmark next to it carries the brand name. */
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
      <rect x="2" y="2" width="124" height="124" rx="32" fill="#111817" />
      <rect x="2.5" y="2.5" width="123" height="123" rx="31.5" fill="none" stroke="#d7e0d5" strokeOpacity=".15" />
      <path
        d="M87 35H57c-15 0-24 8-24 19 0 10 7 16 22 20l18 5c13 4 20 10 20 20 0 13-11 21-28 21H43"
        fill="none"
        stroke="#e9e5d8"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m36 91 18-48 18 48M42 75h24"
        fill="none"
        stroke="#83cbb6"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="96" cy="31" r="4" fill="#d9b77e" />
    </svg>
  );
}

export function BrandName({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const scale = size === 'sm' ? 0.85 : size === 'lg' ? 1.25 : 1;
  return (
    <span className="brand-name" style={{ fontSize: 13.5 * scale }} aria-label="StilleAffe">
      STILLE<span className="lab">AFFE</span>
    </span>
  );
}

export function BrandLockup({ markSize = 52, showSub = true }: { markSize?: number; showSub?: boolean }) {
  return (
    <div className="brand-lockup">
      <BrandMark size={markSize} />
      <div>
        <BrandName size={markSize >= 60 ? 'lg' : 'md'} />
        {showSub && <div className="brand-sub">SALES STUDIO</div>}
      </div>
    </div>
  );
}

export function BrandSubline() {
  return <div className="brand-sub">STILLEAFFE · SALES STUDIO</div>;
}
