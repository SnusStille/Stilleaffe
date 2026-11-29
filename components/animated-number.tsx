'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from './app-provider';

type AnimatedNumberProps = {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
};

/**
 * Mjuk 60fps sifferanimation inspirerad av ReactBits CountUp & data-viz-dashboard.
 * Respekterar automatiskt prefers-reduced-motion och Tyst-läget (motionMode === 'quiet').
 */
export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString('sv-SE'),
  duration = 680,
  className,
}: AnimatedNumberProps) {
  const { motionMode, reducedMotion } = useApp();
  const instant = motionMode === 'quiet' || reducedMotion;
  const [display, setDisplay] = useState<number>(value);
  const currentRef = useRef<number>(value);

  useEffect(() => {
    if (instant || !Number.isFinite(value)) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }

    const from = Number.isFinite(currentRef.current) ? currentRef.current : 0;
    if (Math.abs(from - value) < 0.0001) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (value - from) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value, duration, instant]);

  return <span className={className}>{format(display)}</span>;
}
