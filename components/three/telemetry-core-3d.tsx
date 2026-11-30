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

/**
 * Label Lab Signature 3D Element — The Kinetic Telemetry Astrolabe.
 * Renders a physically-lit Three.js glass core enclosed by precision-milled
 * titanium & aqua gyroscope rings with spring-damped pointer interactivity.
 * Cleanly degrades to a precision geometric SVG emblem in Quiet / JSDOM environments.
 */
export function TelemetryCore3D({
  quiet = false,
  score = 75,
  size = 148,
  interactive = true,
  className = '',
}: {
  quiet?: boolean;
  score?: number;
  size?: number;
  interactive?: boolean;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [webglReady, setWebglReady] = useState(false);

  const clampedScore = Math.max(0, Math.min(120, Number(score || 0)));
  const goalHit = clampedScore >= 100;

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

        const has = <K extends keyof typeof THREE>(key: K): boolean =>
          Object.prototype.hasOwnProperty.call(THREE, key);

        const orbSize = Math.max(56, size);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
        camera.position.set(0, 0.08, 6.2);

        const r = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'low-power',
        });
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        r.setSize(orbSize, orbSize);
        if (has('ACESFilmicToneMapping') && THREE.ACESFilmicToneMapping != null) {
          r.toneMapping = THREE.ACESFilmicToneMapping;
          r.toneMappingExposure = 1.18;
        }
        r.domElement.className = 'command-orb-canvas';
        r.domElement.setAttribute('aria-hidden', 'true');
        renderer = r;

        // Three-point studio lighting for crisp specular reflections when full Three.js is loaded
        if (has('AmbientLight') && has('DirectionalLight') && has('PointLight')) {
          const ambient = new THREE.AmbientLight(0xdbeafe, 0.72);
          const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.3);
          keyLight.position.set(3.2, 4.5, 4.8);
          const aquaRim = new THREE.PointLight(goalHit ? 0x34d399 : 0x55dde0, 8.5, 16);
          aquaRim.position.set(2.8, -1.2, 3.2);
          const iceFill = new THREE.PointLight(0x38bdf8, 5.2, 14);
          iceFill.position.set(-3.1, 2.1, -1.8);
          scene.add(ambient, keyLight, aquaRim, iceFill);
        }

        const GroupCtor = has('Group') ? THREE.Group : THREE.Scene;
        const hasStdMat = has('MeshStandardMaterial');
        const makeStandardMat = (
          params: ConstructorParameters<typeof THREE.MeshStandardMaterial>[0],
        ) =>
          hasStdMat
            ? new THREE.MeshStandardMaterial(params)
            : new THREE.MeshBasicMaterial({
                color: params?.color,
                transparent: params?.transparent,
                opacity: params?.opacity,
                wireframe: params?.wireframe,
              });

        const stage = new GroupCtor();
        scene.add(stage);

        // 1. Inner solid core crystal (emissive energy heart)
        const heartGeo = new THREE.OctahedronGeometry(0.42, 0);
        const heartMat = makeStandardMat({
          color: goalHit ? 0x6ee7b7 : 0x78f0ed,
          emissive: goalHit ? 0x10b981 : 0x20bfc7,
          emissiveIntensity: 0.75,
          metalness: 0.35,
          roughness: 0.18,
          wireframe: !hasStdMat,
        });
        const heartMesh = new THREE.Mesh(heartGeo, heartMat);
        geometries.push(heartGeo);
        materials.push(heartMat);
        stage.add(heartMesh);

        // 2. Refractive Physical Glass Crystal Shell
        const crystalGeo = new THREE.IcosahedronGeometry(0.92, 0);
        const crystalMat = has('MeshPhysicalMaterial')
          ? new THREE.MeshPhysicalMaterial({
              color: goalHit ? 0xa7f3d0 : 0x99f6f4,
              metalness: 0.08,
              roughness: 0.1,
              transmission: 0.62,
              ior: 1.48,
              thickness: 1.2,
              clearcoat: 1.0,
              clearcoatRoughness: 0.08,
              transparent: true,
              opacity: 0.92,
            })
          : makeStandardMat({
              color: goalHit ? 0xa7f3d0 : 0x99f6f4,
              transparent: true,
              opacity: 0.82,
            });
        const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
        const crystalEdges = new THREE.EdgesGeometry(crystalGeo);
        const crystalEdgeMat = new THREE.LineBasicMaterial({
          color: goalHit ? 0x6ee7b7 : 0x78f0ed,
          transparent: true,
          opacity: 0.42,
        });
        const crystalWire = new THREE.LineSegments(crystalEdges, crystalEdgeMat);
        if (typeof crystalMesh.add === 'function') {
          crystalMesh.add(crystalWire);
        } else {
          stage.add(crystalWire);
        }
        geometries.push(crystalGeo, crystalEdges);
        materials.push(crystalMat, crystalEdgeMat);
        stage.add(crystalMesh);

        // 3. Precision-Milled Aqua Gimbal Ring + Orbital Nodes
        const innerGimbal = new GroupCtor();
        const ring1Geo = new THREE.TorusGeometry(1.36, 0.024, 18, 96);
        const ring1Mat = makeStandardMat({
          color: goalHit ? 0x34d399 : 0x55dde0,
          emissive: goalHit ? 0x065f46 : 0x0e4f56,
          emissiveIntensity: 0.48,
          metalness: 0.78,
          roughness: 0.2,
          transparent: true,
          opacity: 0.85,
        });
        const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
        innerGimbal.add(ring1);

        if (has('SphereGeometry')) {
          const nodeGeo = new THREE.SphereGeometry(0.062, 16, 16);
          const nodeMat = makeStandardMat({
            color: 0xf2f7f8,
            emissive: goalHit ? 0x34d399 : 0x78f0ed,
            emissiveIntensity: 0.9,
            metalness: 0.4,
            roughness: 0.15,
          });
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            const node = new THREE.Mesh(nodeGeo, nodeMat);
            if (node.position?.set) {
              node.position.set(Math.cos(a) * 1.36, Math.sin(a) * 1.36, 0);
            }
            innerGimbal.add(node);
          }
          geometries.push(nodeGeo);
          materials.push(nodeMat);
        }
        if (innerGimbal.rotation) {
          innerGimbal.rotation.x = Math.PI * 0.34;
          innerGimbal.rotation.y = Math.PI * 0.14;
        }
        geometries.push(ring1Geo);
        materials.push(ring1Mat);
        stage.add(innerGimbal);

        // 4. Brushed Titanium Outer Calibration Ring
        const outerRingGeo = new THREE.TorusGeometry(1.66, 0.018, 16, 96);
        const outerRingMat = makeStandardMat({
          color: 0xb8c7d4,
          metalness: 0.88,
          roughness: 0.24,
          transparent: true,
          opacity: 0.82,
        });
        const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
        outerRing.rotation.x = -Math.PI * 0.28;
        outerRing.rotation.y = -Math.PI * 0.32;
        outerRing.rotation.z = 0.2;
        geometries.push(outerRingGeo);
        materials.push(outerRingMat);
        stage.add(outerRing);

        // 5. Fine Equatorial Hairline Halo
        const haloGeo = new THREE.TorusGeometry(1.88, 0.008, 12, 96);
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x64748b,
          transparent: true,
          opacity: 0.28,
        });
        const haloRing = new THREE.Mesh(haloGeo, haloMat);
        haloRing.rotation.x = Math.PI * 0.46;
        geometries.push(haloGeo);
        materials.push(haloMat);
        stage.add(haloRing);

        hostRef.current.replaceChildren(r.domElement);
        setWebglReady(true);

        const speed = 0.68 + (clampedScore / 100) * 0.42;
        let tiltX = 0;
        let tiltY = 0;
        let elapsed = 0;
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
          elapsed += dt;

          // Smooth spring damping toward cursor target
          const damp = 1 - Math.exp(-7.5 * dt);
          tiltX += (pointerTargetRef.current.y * 0.36 - tiltX) * damp;
          tiltY += (pointerTargetRef.current.x * 0.42 - tiltY) * damp;
          if (stage.rotation) {
            stage.rotation.x = tiltX;
            stage.rotation.y = tiltY;
          }

          crystalMesh.rotation.y += dt * 0.34 * speed;
          crystalMesh.rotation.x += dt * 0.16 * speed;
          heartMesh.rotation.y -= dt * 0.58 * speed;
          heartMesh.rotation.z += dt * 0.22 * speed;
          const breath = 1 + Math.sin(elapsed * 2.1) * 0.04;
          heartMesh.scale?.setScalar?.(breath);

          if (innerGimbal.rotation) {
            innerGimbal.rotation.z += dt * 0.32 * speed;
          }
          outerRing.rotation.z -= dt * 0.18 * speed;
          haloRing.rotation.z += dt * 0.11 * speed;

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
  }, [quiet, clampedScore, size, goalHit]);

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!interactive || quiet || e.pointerType === 'touch' || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerTargetRef.current = {
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
    };
  }

  function onPointerLeave() {
    pointerTargetRef.current = { x: 0, y: 0 };
  }

  return (
    <div
      ref={wrapRef}
      className={`command-orb-wrap telemetry-core-wrap ${goalHit ? 'is-goal-hit' : ''} ${className}`.trim()}
      style={{ width: size, height: size }}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      aria-hidden="true"
    >
      <div className="command-orb-glow" />
      <div ref={hostRef} className="command-orb-host" />
      {!webglReady && (
        <svg className="command-orb-svg" viewBox="0 0 120 120" fill="none">
          <circle cx="60" cy="60" r="47" stroke="rgba(184,199,212,0.22)" strokeWidth="1" strokeDasharray="2 4" />
          <ellipse
            cx="60"
            cy="60"
            rx="44"
            ry="17"
            transform="rotate(-26 60 60)"
            stroke={goalHit ? 'rgba(52,211,153,0.62)' : 'rgba(85,221,224,0.62)'}
            strokeWidth="1.25"
          />
          <ellipse
            cx="60"
            cy="60"
            rx="44"
            ry="17"
            transform="rotate(34 60 60)"
            stroke="rgba(184,199,212,0.38)"
            strokeWidth="1"
          />
          <polygon
            points="60,26 88,43 88,77 60,94 32,77 32,43"
            stroke={goalHit ? 'rgba(110,231,183,0.82)' : 'rgba(120,240,237,0.82)'}
            strokeWidth="1.3"
            fill={goalHit ? 'rgba(52,211,153,0.08)' : 'rgba(85,221,224,0.07)'}
          />
          <polygon
            points="60,40 76,50 76,70 60,80 44,70 44,50"
            stroke={goalHit ? '#34d399' : '#78F0ED'}
            strokeWidth="1"
            fill={goalHit ? 'rgba(52,211,153,0.12)' : 'rgba(120,240,237,0.1)'}
          />
          <circle cx="60" cy="60" r="4.5" fill={goalHit ? '#34d399' : '#78F0ED'} />
        </svg>
      )}
    </div>
  );
}
