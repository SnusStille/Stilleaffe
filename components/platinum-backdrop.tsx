'use client';

import {
  StudioBackdrop3D,
  studioSceneModeForPath,
  type StudioSceneMode,
} from '@/components/three/studio-backdrop-3d';

export { studioSceneModeForPath, type StudioSceneMode };

/**
 * Lightweight CSS Mesh & Nordic Dark-Blue Aurora backdrop.
 * Zero WebGL / zero Three.js runtime on app shell routes.
 * Renders a static fallback whenever active=false, tab is hidden, or reduced-motion is set.
 */
export function PlatinumAurora({
  active = true,
  mode = 'overview',
}: {
  active?: boolean;
  mode?: StudioSceneMode;
}) {
  return (
    <div className={`platinum-aurora-canvas${active ? '' : ' is-quiet'}`} aria-hidden="true">
      <StudioBackdrop3D mode={mode} quiet={!active} />
    </div>
  );
}
