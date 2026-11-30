'use client';

import { useId, useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { useOptionalApp } from './app-provider';

/**
 * BorderBeam (Magic UI-inspired ultra-thin optical edge light)
 * Renders a restrained 1px specular gleam traversing the perimeter of primary hero cards.
 */
export function BorderBeam({
  colorFrom = 'rgba(120, 240, 237, 0.55)',
  colorTo = 'rgba(56, 189, 248, 0.14)',
  duration = 9,
  size = 110,
}: {
  colorFrom?: string;
  colorTo?: string;
  duration?: number;
  size?: number;
}) {
  return (
    <span className="ll-border-beam" aria-hidden="true">
      <motion.span
        className="ll-border-beam-runner"
        style={{
          width: size,
          height: size,
          offsetPath: `rect(0 auto auto 0 round ${size}px)`,
          background: `radial-gradient(circle, ${colorFrom} 0%, ${colorTo} 45%, transparent 72%)`,
        }}
        initial={{ offsetDistance: '0%' }}
        animate={{ offsetDistance: ['0%', '100%'] }}
        transition={{
          repeat: Infinity,
          ease: 'linear',
          duration,
        }}
      />
    </span>
  );
}

/**
 * SpotlightSurface (Magic UI MagicCard + React Bits GlassSurface synthesis)
 * Zero-re-render spring-interpolated pointer spotlight with optical top-edge specular rim.
 * Gracefully simplifies in Quiet / Reduced Motion mode.
 */
export function SpotlightSurface({
  children,
  className = '',
  style,
  glowColor = 'rgba(85, 221, 224, 0.13)',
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
  const app = useOptionalApp();
  const quiet = !app || app.motionMode === 'quiet' || app.reducedMotion;
  const boxRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(-320);
  const mouseY = useMotionValue(-320);
  const spotX = useSpring(mouseX, { stiffness: 320, damping: 34, mass: 0.55 });
  const spotY = useSpring(mouseY, { stiffness: 320, damping: 34, mass: 0.55 });
  const spotOpacity = useSpring(0, { stiffness: 280, damping: 32 });
  const spotlightBg = useMotionTemplate`radial-gradient(460px circle at ${spotX}px ${spotY}px, ${glowColor}, transparent 68%)`;

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (quiet || e.pointerType !== 'mouse' || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
    spotOpacity.set(1);
  }

  function handleLeave() {
    spotOpacity.set(0);
  }

  return (
    <motion.div
      ref={boxRef}
      aria-label={ariaLabel}
      className={`ll-spotlight-card ${className}`.trim()}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      initial={quiet ? false : { opacity: 0, y: 7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: quiet ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
      style={style}
    >
      {!quiet && (
        <motion.span
          className="ll-spotlight-aura"
          aria-hidden="true"
          style={{
            background: spotlightBg,
            opacity: spotOpacity,
          }}
        />
      )}
      <span className="ll-glass-rim" aria-hidden="true" />
      {beam && !quiet && <BorderBeam />}
      {children}
    </motion.div>
  );
}

/**
 * StudioTabs (Motion Primitives AnimatedBackground-inspired shared layoutId pill tabs)
 * Preserves .ll-radar-tabs / .ll-radar-tab classes & ARIA tab semantics for zero regression.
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
            <span className="ll-tab-label">
              {item.label}
              {item.badge ? <span className="ll-tab-badge">{item.badge}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * ShinyKicker (React Bits-inspired metallic aqua shimmer badge)
 */
export function ShinyKicker({
  children,
  tone = 'aqua',
}: {
  children: React.ReactNode;
  tone?: 'aqua' | 'mint' | 'ice' | 'gold';
}) {
  return <span className={`ll-shiny-kicker tone-${tone}`}>{children}</span>;
}
