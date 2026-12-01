'use client';

import { useRef, type ReactNode } from 'react';
import { useApp } from '@/components/app-provider';

/**
 * Tilt — subtilt 3D-perspektiv som följer pekaren (max ~3.5°).
 * Avstängt för touch-enheter och i quiet/reduced motion.
 */
export function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: React.PointerEvent) {
    const el = ref.current;
    if (!el || quiet || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1100px) rotateX(${(-py * 3.5).toFixed(2)}deg) rotateY(${(px * 3.5).toFixed(2)}deg)`;
  }

  function onLeave() {
    const el = ref.current;
    if (el) el.style.transform = '';
  }

  return (
    <div ref={ref} className={`tilt-surface ${className}`} onPointerMove={onMove} onPointerLeave={onLeave}>
      {children}
    </div>
  );
}
