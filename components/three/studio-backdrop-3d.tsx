'use client';

import { useEffect, useState } from 'react';

export type StudioSceneMode =
  | 'overview'
  | 'radar'
  | 'personal'
  | 'advent'
  | 'motivation'
  | 'team'
  | 'tools'
  | 'coach'
  | 'settings';

export function studioSceneModeForPath(pathname: string): StudioSceneMode {
  if (!pathname || pathname === '/') return 'overview';
  if (pathname.startsWith('/radar')) return 'radar';
  if (pathname.startsWith('/advent') || pathname.startsWith('/mission')) return 'advent';
  if (pathname.startsWith('/motivation')) return 'motivation';
  if (pathname.startsWith('/team')) return 'team';
  if (pathname.startsWith('/ai-coach')) return 'coach';
  if (pathname.startsWith('/tools') || pathname.startsWith('/strategies') || pathname.startsWith('/phrases')) return 'tools';
  if (pathname.startsWith('/settings')) return 'settings';
  if (
    pathname.startsWith('/month') ||
    pathname.startsWith('/stats') ||
    pathname.startsWith('/goals') ||
    pathname.startsWith('/history')
  ) {
    return 'personal';
  }
  return 'overview';
}

/**
 * Lightweight, GPU-friendly CSS mesh & subtle dark-blue/slate aurora backdrop.
 * - Zero WebGL, zero particle loops, zero large blur filters.
 * - Automatically pauses animations when tab is hidden or prefers-reduced-motion is active.
 * - Always renders a crisp static mesh fallback when quiet or reduced motion is enabled.
 */
export function StudioBackdrop3D({
  mode = 'overview',
  quiet = false,
}: {
  mode?: StudioSceneMode;
  quiet?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const updateVisibility = () => {
      setHidden(document.visibilityState === 'hidden');
    };
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(Boolean(mq?.matches));
    updateMotion();
    mq?.addEventListener?.('change', updateMotion);

    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      mq?.removeEventListener?.('change', updateMotion);
    };
  }, []);

  const paused = quiet || hidden || reducedMotion;

  return (
    <div
      className={`studio-css-aurora mode-${mode}${paused ? ' is-paused' : ''}${quiet || reducedMotion ? ' is-static' : ''}`}
      data-scene-mode={mode}
      aria-hidden="true"
    >
      <div className="studio-mesh-base" />
      <div className="studio-mesh-layer layer-a" />
      <div className="studio-mesh-layer layer-b" />
    </div>
  );
}
