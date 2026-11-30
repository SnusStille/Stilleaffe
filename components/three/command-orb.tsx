'use client';

import { useEffect, useRef, useState } from 'react';

function probeWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function CommandOrb3D({
  quiet = false,
  score = 75,
  size = 156,
}: {
  quiet?: boolean;
  score?: number;
  size?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    if (quiet || !hostRef.current) {
      setWebglReady(false);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !probeWebGL()) {
      setWebglReady(false);
      return;
    }

    let disposed = false;
    let rafId = 0;
    let renderer: { dispose: () => void; domElement: HTMLCanvasElement } | null = null;
    const geometries: { dispose: () => void }[] = [];
    const materials: { dispose: () => void }[] = [];

    (async () => {
      try {
        const THREE = await import('three');
        if (disposed || !hostRef.current) return;

        const orbSize = Math.max(48, size);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
        camera.position.set(0, 0.1, 5.2);

        const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        r.setSize(orbSize, orbSize);
        r.domElement.className = 'command-orb-canvas';
        r.domElement.setAttribute('aria-hidden', 'true');
        renderer = r;

        const outerGeo = new THREE.IcosahedronGeometry(1.08, 1);
        const outerEdges = new THREE.EdgesGeometry(outerGeo);
        const outerMat = new THREE.LineBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.72 });
        const outerMesh = new THREE.LineSegments(outerEdges, outerMat);
        geometries.push(outerGeo, outerEdges);
        materials.push(outerMat);
        scene.add(outerMesh);

        const innerGeo = new THREE.OctahedronGeometry(0.46, 0);
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0x78f0ed,
          wireframe: true,
          transparent: true,
          opacity: 0.42,
        });
        const innerMesh = new THREE.Mesh(innerGeo, innerMat);
        geometries.push(innerGeo);
        materials.push(innerMat);
        scene.add(innerMesh);

        const ringGeo = new THREE.TorusGeometry(1.52, 0.015, 8, 72);
        const ringMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.44 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI * 0.37;
        ring.rotation.y = Math.PI * 0.16;
        geometries.push(ringGeo);
        materials.push(ringMat);
        scene.add(ring);

        const ring2Geo = new THREE.TorusGeometry(1.76, 0.012, 8, 72);
        const ring2Mat = new THREE.LineBasicMaterial({ color: 0x91a0aa, transparent: true, opacity: 0.24 });
        const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
        ring2.rotation.x = -Math.PI * 0.28;
        ring2.rotation.y = -Math.PI * 0.31;
        geometries.push(ring2Geo);
        materials.push(ring2Mat);
        scene.add(ring2);

        hostRef.current.replaceChildren(r.domElement);
        setWebglReady(true);

        const speedFactor = 0.7 + Math.min(1, Math.max(0, score / 100)) * 0.45;
        let last = performance.now();
        const tick = (now: number) => {
          if (disposed) return;
          rafId = window.requestAnimationFrame(tick);
          if (document.hidden) {
            last = now;
            return;
          }
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          outerMesh.rotation.y += dt * 0.42 * speedFactor;
          outerMesh.rotation.x += dt * 0.21 * speedFactor;
          innerMesh.rotation.y -= dt * 0.65 * speedFactor;
          innerMesh.rotation.z += dt * 0.24 * speedFactor;
          ring.rotation.z += dt * 0.28 * speedFactor;
          ring2.rotation.z -= dt * 0.19 * speedFactor;
          r.render(scene, camera);
        };
        r.render(scene, camera);
        rafId = window.requestAnimationFrame(tick);
      } catch {
        setWebglReady(false);
      }
    })();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      renderer?.dispose();
      if (hostRef.current) hostRef.current.replaceChildren();
    };
  }, [quiet, score, size]);

  return (
    <div className="command-orb-wrap" style={{ width: size, height: size }} aria-hidden="true">
      <div className="command-orb-glow" />
      <div ref={hostRef} className="command-orb-host" />
      {!webglReady && (
        <svg className="command-orb-svg" viewBox="0 0 120 120" fill="none">
          <circle cx="60" cy="60" r="46" stroke="rgba(145,160,170,0.22)" strokeWidth="1" strokeDasharray="3 4" />
          <ellipse cx="60" cy="60" rx="44" ry="18" transform="rotate(-24 60 60)" stroke="rgba(56,189,248,0.45)" strokeWidth="1.1" />
          <ellipse cx="60" cy="60" rx="44" ry="18" transform="rotate(36 60 60)" stroke="rgba(85,221,224,0.34)" strokeWidth="1" />
          <polygon points="60,26 88,43 88,77 60,94 32,77 32,43" stroke="rgba(85,221,224,0.78)" strokeWidth="1.3" fill="rgba(85,221,224,0.06)" />
          <polygon points="60,40 76,50 76,70 60,80 44,70 44,50" stroke="rgba(120,240,237,0.6)" strokeWidth="1" fill="rgba(120,240,237,0.08)" />
          <circle cx="60" cy="60" r="4.5" fill="#78F0ED" />
        </svg>
      )}
    </div>
  );
}
