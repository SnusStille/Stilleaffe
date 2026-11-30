'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion, MotionConfig } from 'motion/react';

export function PageTransition({
  children,
  motionMode = 'studio',
}: {
  children: React.ReactNode;
  motionMode?: 'studio' | 'quiet';
}) {
  const pathname = usePathname();
  const prevPathRef = useRef<string | null>(null);
  const hasNavigatedRef = useRef(false);
  const [routePulse, setRoutePulse] = useState(false);
  const quiet = motionMode === 'quiet';

  useEffect(() => {
    if (prevPathRef.current !== null && prevPathRef.current !== pathname) {
      hasNavigatedRef.current = true;
      if (typeof window !== 'undefined') {
        try {
          window.scrollTo({ top: 0, behavior: 'auto' });
        } catch {}
      }
      if (!quiet) {
        setRoutePulse(true);
        const timer = window.setTimeout(() => setRoutePulse(false), 260);
        prevPathRef.current = pathname;
        return () => window.clearTimeout(timer);
      }
    }
    prevPathRef.current = pathname;
  }, [pathname, quiet]);

  return (
    <MotionConfig reducedMotion={quiet ? 'always' : 'user'}>
      <div className={`ll-route-progress ${routePulse ? 'is-active' : ''}`} aria-hidden="true" />
      <motion.div
        key={pathname}
        className="ll-route-stage"
        initial={quiet || !hasNavigatedRef.current ? false : { opacity: 0.9, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: quiet ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
