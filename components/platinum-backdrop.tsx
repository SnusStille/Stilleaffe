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
export function AiCoachPrism({
  quiet = false,
  thinking = false,
  size = 112,
}: {
  quiet?: boolean;
  thinking?: boolean;
  size?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const thinkingRef = useRef(thinking);
  thinkingRef.current = thinking;
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    if (quiet) {
      setWebglReady(false);
      return;
    }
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
        const renderSize = Math.max(44, size);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(renderSize, renderSize);
        renderer.domElement.className = 'ai-prism-canvas';
        while (host.firstChild) {
          host.removeChild(host.firstChild);
        }
        host.appendChild(renderer.domElement);
        setWebglReady(true);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
        camera.position.set(0, 0, 4.45);

        const group = new THREE.Group();
        scene.add(group);

        const outerGeo = new THREE.IcosahedronGeometry(1.12, 1);
        const wireGeo = new THREE.EdgesGeometry(outerGeo);
        const wireMat = new THREE.LineBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.84 });
        const wire = new THREE.LineSegments(wireGeo, wireMat);
        group.add(wire);

        const innerGeo = new THREE.OctahedronGeometry(0.68, 0);
        const innerMat = new THREE.MeshBasicMaterial({ color: 0x78f0ed, wireframe: true, transparent: true, opacity: 0.72 });
        const inner = new THREE.Mesh(innerGeo, innerMat);
        group.add(inner);

        const coreGeo = new THREE.IcosahedronGeometry(0.3, 0);
        const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 });
        const core = new THREE.Mesh(coreGeo, coreMat);
        group.add(core);

        const ringGeo = new THREE.TorusGeometry(1.44, 0.015, 10, 64);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.44 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2.6;
        ring.rotation.y = Math.PI / 7;
        group.add(ring);

        const ring2Geo = new THREE.TorusGeometry(1.66, 0.011, 10, 64);
        const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.3 });
        const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
        ring2.rotation.x = -Math.PI / 3.1;
        ring2.rotation.y = -Math.PI / 4.2;
        group.add(ring2);

        const count = 32;
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const r = 1.52 + ((i % 3) - 1) * 0.14;
          pos[i * 3] = Math.cos(a) * r;
          pos[i * 3 + 1] = Math.sin(a * 2) * 0.42;
          pos[i * 3 + 2] = Math.sin(a) * r;
        }
        const ptsGeo = new THREE.BufferGeometry();
        ptsGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const ptsMat = new THREE.PointsMaterial({ color: 0x8cf5f7, size: 0.06, transparent: true, opacity: 0.78 });
        const pts = new THREE.Points(ptsGeo, ptsMat);
        group.add(pts);

        let t = 0;
        let last = 0;
        const tick = (now: number) => {
          raf = window.requestAnimationFrame(tick);
          if (document.hidden || now - last < 33) return;
          last = now;
          const mult = thinkingRef.current ? 2.2 : 1;
          t += 0.016 * mult;
          wire.rotation.y = t * 0.62;
          wire.rotation.x = Math.sin(t * 0.4) * 0.24;
          inner.rotation.y = -t * 0.95;
          inner.rotation.z = t * 0.45;
          core.rotation.y = t * 1.1;
          const pulse = 1 + Math.sin(t * 2.4) * (thinkingRef.current ? 0.12 : 0.05);
          core.scale.setScalar(pulse);
          ring.rotation.z = t * 0.34;
          ring2.rotation.z = -t * 0.26;
          pts.rotation.y = t * 0.28;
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
          coreGeo.dispose();
          coreMat.dispose();
          ringGeo.dispose();
          ringMat.dispose();
          ring2Geo.dispose();
          ring2Mat.dispose();
          ptsGeo.dispose();
          ptsMat.dispose();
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
  }, [quiet, size]);

  return (
    <div
      className={`ai-prism-wrap${thinking ? ' is-thinking' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <div className="ai-prism-halo" />
      <div
        ref={hostRef}
        className="ai-prism-host"
        style={{ width: size, height: size, display: webglReady ? 'grid' : 'none' }}
      />
      {!webglReady && (
        <div className="ai-prism-host" style={{ width: size, height: size }}>
          <svg viewBox="0 0 120 120" width={size} height={size} className="ai-prism-svg">
            <defs>
              <linearGradient id="prismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#78F0ED" stopOpacity="0.98" />
                <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#34D399" stopOpacity="0.88" />
              </linearGradient>
              <radialGradient id="prismCoreGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#8CF5F7" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#55DDE0" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="60" cy="60" r="46" fill="none" stroke="url(#prismGrad)" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 4" />
            <ellipse cx="60" cy="60" rx="50" ry="20" transform="rotate(-24 60 60)" fill="none" stroke="#55DDE0" strokeOpacity="0.48" strokeWidth="1.1" />
            <ellipse cx="60" cy="60" rx="50" ry="20" transform="rotate(30 60 60)" fill="none" stroke="#34D399" strokeOpacity="0.34" strokeWidth="1" />
            <polygon points="60,16 96,42 84,88 36,88 24,42" fill="rgba(85,221,224,0.09)" stroke="url(#prismGrad)" strokeWidth="1.4" />
            <polygon points="60,30 82,58 60,86 38,58" fill="rgba(120,240,237,0.14)" stroke="#78F0ED" strokeWidth="1.15" />
            <circle cx="60" cy="58" r="16" fill="url(#prismCoreGlow)" />
            <circle cx="60" cy="58" r="4.5" fill="#8CF5F7" />
          </svg>
        </div>
      )}
    </div>
  );
}
