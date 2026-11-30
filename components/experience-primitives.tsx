'use client';

import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useOptionalApp } from './app-provider';

/**
 * SpotlightSurface (React Bits-inspired Studio Container)
 * Adds a refined cursor-tracking aqua radial sheen in Studio mode,
 * gracefully degrading to crisp static glass in Quiet / Reduced Motion mode.
 */
export function SpotlightSurface({
  children,
  className = '',
  style,
  glowColor = 'rgba(85, 221, 224, 0.14)',
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glowColor?: string;
  ariaLabel?: string;
}) {
  const app = useOptionalApp();
  const quiet = !app || app.motionMode === 'quiet' || app.reducedMotion;
  const boxRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({ x: 50, y: 50, active: false });

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (quiet || e.pointerType !== 'mouse' || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setSpot({
      x: Math.round(((e.clientX - rect.left) / rect.width) * 100),
      y: Math.round(((e.clientY - rect.top) / rect.height) * 100),
      active: true,
    });
  }

  return (
    <motion.div
      ref={boxRef}
      aria-label={ariaLabel}
      className={`ll-spotlight-card ${className}`.trim()}
      onPointerMove={handleMove}
      onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
      initial={quiet ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: quiet ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      style={{
        ...style,
        ['--spot-x' as string]: `${spot.x}%`,
        ['--spot-y' as string]: `${spot.y}%`,
        ['--spot-color' as string]: glowColor,
        ['--spot-op' as string]: spot.active && !quiet ? '1' : '0',
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * ShinyKicker (React Bits-inspired metallic aqua shimmer badge)
 */
export function ShinyKicker({ children, tone = 'aqua' }: { children: React.ReactNode; tone?: 'aqua' | 'mint' | 'ice' | 'gold' }) {
  return <span className={`ll-shiny-kicker tone-${tone}`}>{children}</span>;
}
