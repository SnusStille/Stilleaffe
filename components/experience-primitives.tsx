'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { useOptionalApp } from './app-provider';

/**
 * Minimal static specular optical edge helper (CSS-only, zero continuous loop).
 */
export function BorderBeam() {
  return <span className="ll-glass-rim" aria-hidden="true" />;
}

/**
 * Clean Apple-inspired dark glass surface.
 * Zero continuous pointer-move motion value updates, zero infinite runner loops.
 */
export function SpotlightSurface({
  children,
  className = '',
  style,
  ariaLabel,
  beam = false,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glowColor?: string;
  ariaLabel?: string;
  beam?: boolean;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={`ll-spotlight-card${beam ? ' has-rim' : ''} ${className}`.trim()}
      style={style}
    >
      <span className="ll-glass-rim" aria-hidden="true" />
      {children}
    </div>
  );
}

/**
 * StudioTabs (shared layoutId pill tabs with clean quiet-mode fallback)
 */
export interface StudioTabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: string;
}

export function StudioTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
  tabClassName = '',
  layoutNamespace,
}: {
  items: readonly StudioTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  tabClassName?: string;
  layoutNamespace?: string;
}) {
  const autoId = useId();
  const app = useOptionalApp();
  const quiet = !app || app.motionMode === 'quiet' || app.reducedMotion;
  const pillId = `studio-pill-${layoutNamespace || autoId}`;

  return (
    <div className={`ll-radar-tabs ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`ll-radar-tab ${active ? 'on' : ''} ${tabClassName}`.trim()}
            onClick={() => onChange(item.id)}
          >
            {active && !quiet && (
              <motion.span
                layoutId={pillId}
                className="ll-tab-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
              />
            )}
            <span className="ll-tab-inner">
              <span>{item.label}</span>
              {item.badge ? <span className="ll-radar-tab-badge">{item.badge}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
