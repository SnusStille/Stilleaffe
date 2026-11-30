'use client';

import { useEffect, useRef, useState } from 'react';
import {
  StudioBackdrop3D,
  studioSceneModeForPath,
  type StudioSceneMode,
} from '@/components/three/studio-backdrop-3d';

export { studioSceneModeForPath, type StudioSceneMode };

/**
 * Midnight Aqua Studio 3D-bakgrund + lättviktig CSS-ljussättning som fallback.
 * Renderar ruttanpassad Three.js WebGL-scen i Studio-läge och kopplar bort helt i Tyst läge.
 */
export function PlatinumAurora({
  active = true,
  mode = 'overview',
}: {
  active?: boolean;
  mode?: StudioSceneMode;
}) {
  if (!active) return null;
  return (
    <div className="platinum-aurora-canvas" aria-hidden="true">
      <StudioBackdrop3D mode={mode} quiet={!active} />
    </div>
  );
}

/**
 * Spatial 3D-kristall (Three.js med lättvikts SVG-fallback) för AI Coach.
 * Renderas enbart på /ai-coach med kontrollerad frame-cap och automatisk WebGL-kontroll.
 */
export function AiCoachPrism({ quiet = false }: { quiet?: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    if (quiet) return;
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let raf = 0;
    let cleanupFn = () => {};

    void import('three')
      .then((THREE) => {
        if (cancelled || !host) return;
        const probe = document.createElement('canvas');
        const hasGl = Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
        if (!hasGl) return;
        let renderer: InstanceType<typeof THREE.WebGLRenderer>;
        try {
          renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        } catch {
          return;
        }
        const size = 112;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(size, size);
        renderer.domElement.className = 'ai-prism-canvas';
        while (host.firstChild) {
          host.removeChild(host.firstChild);
        }
        host.appendChild(renderer.domElement);
        setWebglReady(true);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
        camera.position.set(0, 0, 4.1);

        const group = new THREE.Group();
        scene.add(group);

        const outerGeo = new THREE.IcosahedronGeometry(1.12, 0);
        const wireGeo = new THREE.WireframeGeometry(outerGeo);
        const wireMat = new THREE.LineBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.78 });
        const wire = new THREE.LineSegments(wireGeo, wireMat);
        group.add(wire);

        const innerGeo = new THREE.OctahedronGeometry(0.68, 0);
        const innerMat = new THREE.MeshBasicMaterial({ color: 0x20bfc7, wireframe: true, transparent: true, opacity: 0.75 });
        const inner = new THREE.Mesh(innerGeo, innerMat);
        group.add(inner);

        const ringGeo = new THREE.TorusGeometry(1.42, 0.016, 12, 64);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x78f0ed, transparent: true, opacity: 0.36 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2.6;
        group.add(ring);

        let t = 0;
        let last = 0;
        const tick = (now: number) => {
          raf = window.requestAnimationFrame(tick);
          if (document.hidden || now - last < 33) return;
          last = now;
          t += 0.016;
          wire.rotation.y = t * 0.65;
          wire.rotation.x = Math.sin(t * 0.4) * 0.22;
          inner.rotation.y = -t * 0.95;
          inner.rotation.z = t * 0.45;
          ring.rotation.z = t * 0.32;
          renderer.render(scene, camera);
        };
        raf = window.requestAnimationFrame(tick);

        cleanupFn = () => {
          window.cancelAnimationFrame(raf);
          outerGeo.dispose();
          wireGeo.dispose();
          wireMat.dispose();
          innerGeo.dispose();
          innerMat.dispose();
          ringGeo.dispose();
          ringMat.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === host) {
            host.removeChild(renderer.domElement);
          }
        };
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      cleanupFn();
    };
  }, [quiet]);

  return (
    <div className="ai-prism-wrap" aria-hidden="true">
      <div className="ai-prism-halo" />
      <div
        ref={hostRef}
        className="ai-prism-host"
        style={{ display: webglReady ? 'grid' : 'none' }}
      />
      {!webglReady && (
        <div className="ai-prism-host">
          <svg viewBox="0 0 120 120" width="108" height="108" className="ai-prism-svg">
            <defs>
              <linearGradient id="prismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#78F0ED" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#20BFC7" stopOpacity="0.88" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="46" fill="none" stroke="url(#prismGrad)" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 4" />
            <polygon points="60,18 96,42 84,88 36,88 24,42" fill="rgba(85,221,224,0.08)" stroke="url(#prismGrad)" strokeWidth="1.4" />
            <polygon points="60,32 82,58 60,86 38,58" fill="rgba(120,240,237,0.1)" stroke="#55DDE0" strokeWidth="1.1" />
          </svg>
        </div>
      )}
    </div>
  );
}
