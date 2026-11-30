'use client';

import { useEffect, useRef, useState } from 'react';
import type * as THREE_NS from 'three';

export type StudioSceneMode =
  | 'overview'
  | 'radar'
  | 'personal'
  | 'advent'
  | 'motivation'
  | 'team'
  | 'tools'
  | 'settings';

export function studioSceneModeForPath(pathname: string): StudioSceneMode {
  if (!pathname || pathname === '/') return 'overview';
  if (pathname.startsWith('/radar')) return 'radar';
  if (pathname.startsWith('/advent') || pathname.startsWith('/mission')) return 'advent';
  if (pathname.startsWith('/motivation')) return 'motivation';
  if (pathname.startsWith('/team')) return 'team';
  if (pathname.startsWith('/tools') || pathname.startsWith('/ai-coach')) return 'tools';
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
 * Route-aware Three.js 3D ambient backdrop for Label Lab.
 * Renders a single persistent low-power WebGL context into an isolated childless host
 * and swaps scene geometry cleanly per route without tearing down WebGL state.
 */
export function StudioBackdrop3D({
  mode = 'overview',
  quiet = false,
}: {
  mode?: StudioSceneMode;
  quiet?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<StudioSceneMode>(mode);
  modeRef.current = mode;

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
    let renderer: THREE_NS.WebGLRenderer | null = null;
    let removeListeners = () => {};
    const geometries: THREE_NS.BufferGeometry[] = [];
    const materials: THREE_NS.Material[] = [];

    const trackGeo = <T extends THREE_NS.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE_NS.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    (async () => {
      try {
        const THREE = await import('three');
        if (disposed || !hostRef.current) return;

        const r = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'low-power',
        });
        const w = Math.max(320, window.innerWidth || 1280);
        const h = Math.max(240, window.innerHeight || 720);
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        r.setSize(w, h, false);
        r.setClearColor(0x000000, 0);
        r.domElement.className = 'studio-3d-canvas';
        r.domElement.setAttribute('aria-hidden', 'true');
        renderer = r;

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x070a10, 0.042);

        const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
        camera.position.set(0, 0.4, 11.5);

        const makeStars = (count: number, spreadX: number, spreadY: number, spreadZ: number, color: number, size: number, opacity: number) => {
          const pos = new Float32Array(count * 3);
          for (let i = 0; i < count; i++) {
            pos[i * 3] = (Math.random() - 0.5) * spreadX;
            pos[i * 3 + 1] = (Math.random() - 0.5) * spreadY;
            pos[i * 3 + 2] = (Math.random() - 0.5) * spreadZ - 2;
          }
          const geo = trackGeo(new THREE.BufferGeometry());
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          const mat = trackMat(
            new THREE.PointsMaterial({
              color,
              size,
              transparent: true,
              opacity,
              depthWrite: false,
            }),
          );
          return new THREE.Points(geo, mat);
        };

        // Shared subtle deep-space particle field across all modes
        const deepStars = makeStars(110, 26, 15, 14, 0x78f0ed, 0.075, 0.42);
        scene.add(deepStars);

        // ------------------------------------------------------------
        // 1. OVERVIEW: Telemetry Horizon Wave + Orbiting Octahedron
        // ------------------------------------------------------------
        const overviewGroup = new THREE.Group();
        const waveGeo = trackGeo(new THREE.PlaneGeometry(34, 20, 36, 20));
        const waveBasePos = new Float32Array(waveGeo.attributes.position.array);
        const waveMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x55dde0,
            wireframe: true,
            transparent: true,
            opacity: 0.16,
          }),
        );
        const waveMesh = new THREE.Mesh(waveGeo, waveMat);
        waveMesh.rotation.x = -Math.PI * 0.41;
        waveMesh.position.set(0, -3.1, -3.2);
        overviewGroup.add(waveMesh);

        const ovSatGroup = new THREE.Group();
        ovSatGroup.position.set(4.8, 2.1, -3.4);
        const ovIcoGeo = trackGeo(new THREE.IcosahedronGeometry(1.15, 0));
        const ovIcoEdges = trackGeo(new THREE.EdgesGeometry(ovIcoGeo));
        const ovIcoMat = trackMat(new THREE.LineBasicMaterial({ color: 0x78f0ed, transparent: true, opacity: 0.28 }));
        const ovIco = new THREE.LineSegments(ovIcoEdges, ovIcoMat);
        ovSatGroup.add(ovIco);

        const ovRingGeo = trackGeo(new THREE.TorusGeometry(1.72, 0.014, 8, 64));
        const ovRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x20bfc7, transparent: true, opacity: 0.28 }));
        const ovRing = new THREE.Mesh(ovRingGeo, ovRingMat);
        ovRing.rotation.x = Math.PI * 0.36;
        ovSatGroup.add(ovRing);
        overviewGroup.add(ovSatGroup);
        scene.add(overviewGroup);

        // ------------------------------------------------------------
        // 2. RADAR: 3D Spatial Orbital Radar Dish + Sweep + Beacons
        // ------------------------------------------------------------
        const radarGroup = new THREE.Group();
        const radarStage = new THREE.Group();
        radarStage.position.set(1.6, -1.6, -2.8);
        radarStage.rotation.x = -Math.PI * 0.36;

        const radarRadii = [1.4, 2.6, 3.8, 5.0, 6.3];
        radarRadii.forEach((radius, idx) => {
          const pts: THREE_NS.Vector3[] = [];
          const segs = 72;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
          }
          const ringGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
          const ringMat = trackMat(
            new THREE.LineBasicMaterial({
              color: idx % 2 === 0 ? 0x55dde0 : 0x34d399,
              transparent: true,
              opacity: idx === 4 ? 0.3 : 0.22,
            }),
          );
          radarStage.add(new THREE.LineLoop(ringGeo, ringMat));
        });

        // Crosshair axes
        const axisPts = [
          new THREE.Vector3(-6.6, 0, 0),
          new THREE.Vector3(6.6, 0, 0),
          new THREE.Vector3(0, -6.6, 0),
          new THREE.Vector3(0, 6.6, 0),
          new THREE.Vector3(-4.6, -4.6, 0),
          new THREE.Vector3(4.6, 4.6, 0),
          new THREE.Vector3(-4.6, 4.6, 0),
          new THREE.Vector3(4.6, -4.6, 0),
        ];
        const axisGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(axisPts));
        const axisMat = trackMat(new THREE.LineBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.14 }));
        radarStage.add(new THREE.LineSegments(axisGeo, axisMat));

        // Rotating sweep wedge + radial leading needle
        const sweepGroup = new THREE.Group();
        const wedgeGeo = trackGeo(new THREE.CircleGeometry(6.25, 32, 0, 0.58));
        const wedgeMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x55dde0,
            transparent: true,
            opacity: 0.12,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        sweepGroup.add(new THREE.Mesh(wedgeGeo, wedgeMat));

        const needleGeo = trackGeo(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0.02),
            new THREE.Vector3(6.35, 0, 0.02),
          ]),
        );
        const needleMat = trackMat(new THREE.LineBasicMaterial({ color: 0x78f0ed, transparent: true, opacity: 0.65 }));
        sweepGroup.add(new THREE.Line(needleGeo, needleMat));
        radarStage.add(sweepGroup);

        // Orbiting 3D telemetry beacons floating above radar rings
        const radarBeaconGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
        const radarBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x78f0ed, wireframe: true, transparent: true, opacity: 0.58 }));
        const radarBeaconSpecs = [
          { r: 2.4, a: 0.4, z: 0.55 },
          { r: 3.7, a: 1.9, z: 0.9 },
          { r: 4.9, a: 3.3, z: 0.65 },
          { r: 3.2, a: 4.7, z: 1.1 },
          { r: 5.5, a: 5.5, z: 0.75 },
        ];
        const radarBeacons = radarBeaconSpecs.map((spec) => {
          const m = new THREE.Mesh(radarBeaconGeo, radarBeaconMat);
          m.position.set(Math.cos(spec.a) * spec.r, Math.sin(spec.a) * spec.r, spec.z);
          radarStage.add(m);
          return { mesh: m, ...spec };
        });

        // Distant radar upper halo ring
        const radarHaloGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.015, 8, 72));
        const radarHaloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 }));
        const radarHalo = new THREE.Mesh(radarHaloGeo, radarHaloMat);
        radarHalo.position.set(-4.6, 2.3, -4.5);
        radarHalo.rotation.x = Math.PI * 0.35;
        radarGroup.add(radarHalo);
        radarGroup.add(radarStage);
        scene.add(radarGroup);

        // ------------------------------------------------------------
        // 3. PERSONAL: Ascending Horizon Lattice + TorusKnot Sculpture
        // ------------------------------------------------------------
        const personalGroup = new THREE.Group();
        const pPlaneGeo = trackGeo(new THREE.PlaneGeometry(30, 18, 24, 16));
        const pPlaneMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.13 }));
        const pPlane = new THREE.Mesh(pPlaneGeo, pPlaneMat);
        pPlane.rotation.set(-Math.PI * 0.38, 0.14, 0.18);
        pPlane.position.set(-0.5, -2.9, -3.5);
        personalGroup.add(pPlane);

        const knotGeo = trackGeo(new THREE.TorusKnotGeometry(1.05, 0.24, 64, 10));
        const knotMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x55dde0, wireframe: true, transparent: true, opacity: 0.22 }));
        const knot = new THREE.Mesh(knotGeo, knotMat);
        knot.position.set(4.9, 1.8, -3.8);
        personalGroup.add(knot);
        scene.add(personalGroup);

        // ------------------------------------------------------------
        // 4. ADVENT: Nordic Winter Crystal Field & Aurora Halos
        // ------------------------------------------------------------
        const adventGroup = new THREE.Group();
        const flakeGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
        const flakeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x78f0ed, wireframe: true, transparent: true, opacity: 0.36 }));
        const flakes = Array.from({ length: 26 }, () => {
          const m = new THREE.Mesh(flakeGeo, flakeMat);
          m.position.set(
            (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 12,
            (Math.random() - 0.5) * 7 - 2,
          );
          const s = 0.65 + Math.random() * 0.9;
          m.scale.setScalar(s);
          adventGroup.add(m);
          return {
            mesh: m,
            speedY: 0.24 + Math.random() * 0.28,
            drift: 0.3 + Math.random() * 0.6,
            phase: Math.random() * Math.PI * 2,
          };
        });
        const advRingGeo = trackGeo(new THREE.TorusGeometry(3.8, 0.018, 8, 84));
        const advRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.2 }));
        const advRing = new THREE.Mesh(advRingGeo, advRingMat);
        advRing.position.set(3.2, 2.2, -5.5);
        advRing.rotation.x = Math.PI * 0.42;
        adventGroup.add(advRing);
        scene.add(adventGroup);

        // ------------------------------------------------------------
        // 5. MOTIVATION: Kinetic Acoustic Wave Matrix
        // ------------------------------------------------------------
        const motGroup = new THREE.Group();
        const motWaveGeo = trackGeo(new THREE.PlaneGeometry(34, 18, 38, 18));
        const motBasePos = new Float32Array(motWaveGeo.attributes.position.array);
        const motWaveMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.2 }));
        const motWave = new THREE.Mesh(motWaveGeo, motWaveMat);
        motWave.rotation.x = -Math.PI * 0.4;
        motWave.position.set(0, -2.5, -3.0);
        motGroup.add(motWave);

        const motRingGeo = trackGeo(new THREE.TorusGeometry(2.2, 0.018, 8, 72));
        const motRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.26 }));
        const motRing = new THREE.Mesh(motRingGeo, motRingMat);
        motRing.position.set(-4.5, 1.8, -4.5);
        motRing.rotation.x = Math.PI * 0.35;
        motGroup.add(motRing);
        scene.add(motGroup);

        // ------------------------------------------------------------
        // 6. TEAM: Connected Network Constellation
        // ------------------------------------------------------------
        const teamGroup = new THREE.Group();
        const teamNet = new THREE.Group();
        teamNet.position.set(1.4, 0.2, -2.5);
        const nodeCoords: THREE_NS.Vector3[] = [];
        for (let i = 0; i < 18; i++) {
          const theta = (i / 18) * Math.PI * 2;
          const phi = Math.acos(1 - (2 * (i + 0.5)) / 18);
          const rad = 3.2 + (i % 3) * 0.85;
          nodeCoords.push(
            new THREE.Vector3(
              rad * Math.sin(phi) * Math.cos(theta) * 1.45,
              rad * Math.cos(phi) * 0.88,
              rad * Math.sin(phi) * Math.sin(theta) * 0.9,
            ),
          );
        }
        const nodeGeo = trackGeo(new THREE.IcosahedronGeometry(0.14, 0));
        const nodeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x78f0ed, wireframe: true, transparent: true, opacity: 0.55 }));
        for (const p of nodeCoords) {
          const m = new THREE.Mesh(nodeGeo, nodeMat);
          m.position.copy(p);
          teamNet.add(m);
        }
        const edgePts: THREE_NS.Vector3[] = [];
        for (let i = 0; i < nodeCoords.length; i++) {
          for (let j = i + 1; j < nodeCoords.length; j++) {
            if (nodeCoords[i].distanceTo(nodeCoords[j]) < 3.6) {
              edgePts.push(nodeCoords[i], nodeCoords[j]);
            }
          }
        }
        const edgeGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(edgePts));
        const edgeMat = trackMat(new THREE.LineBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.22 }));
        teamNet.add(new THREE.LineSegments(edgeGeo, edgeMat));
        teamGroup.add(teamNet);
        scene.add(teamGroup);

        // ------------------------------------------------------------
        // 7. TOOLS: Precision Blueprint Grid + Nested Gyroscope
        // ------------------------------------------------------------
        const toolsGroup = new THREE.Group();
        const bpGeo = trackGeo(new THREE.PlaneGeometry(36, 22, 26, 18));
        const bpMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x55dde0, wireframe: true, transparent: true, opacity: 0.13 }));
        const bpFloor = new THREE.Mesh(bpGeo, bpMat);
        bpFloor.rotation.x = -Math.PI * 0.45;
        bpFloor.position.set(0, -3.1, -3.4);
        toolsGroup.add(bpFloor);

        const gyro = new THREE.Group();
        gyro.position.set(4.8, 1.8, -3.2);
        const gOuterGeo = trackGeo(new THREE.TorusGeometry(1.7, 0.015, 8, 72));
        const gOuterMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.34 }));
        const gOuter = new THREE.Mesh(gOuterGeo, gOuterMat);

        const gInnerGeo = trackGeo(new THREE.TorusGeometry(1.22, 0.015, 8, 64));
        const gInnerMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32 }));
        const gInner = new THREE.Mesh(gInnerGeo, gInnerMat);

        const gCoreGeo = trackGeo(new THREE.DodecahedronGeometry(0.68, 0));
        const gCoreEdges = trackGeo(new THREE.EdgesGeometry(gCoreGeo));
        const gCoreMat = trackMat(new THREE.LineBasicMaterial({ color: 0x78f0ed, transparent: true, opacity: 0.38 }));
        const gCore = new THREE.LineSegments(gCoreEdges, gCoreMat);

        gyro.add(gOuter, gInner, gCore);
        toolsGroup.add(gyro);
        scene.add(toolsGroup);

        // ------------------------------------------------------------
        // 8. SETTINGS: Calm Deep-Space Horizon Ring
        // ------------------------------------------------------------
        const settingsGroup = new THREE.Group();
        const setRingGeo = trackGeo(new THREE.TorusGeometry(4.4, 0.014, 8, 96));
        const setRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x55dde0, transparent: true, opacity: 0.16 }));
        const setRing = new THREE.Mesh(setRingGeo, setRingMat);
        setRing.position.set(3.2, -1.6, -5.0);
        setRing.rotation.x = Math.PI * 0.42;
        settingsGroup.add(setRing);
        scene.add(settingsGroup);

        const groups: Record<StudioSceneMode, THREE_NS.Group> = {
          overview: overviewGroup,
          radar: radarGroup,
          personal: personalGroup,
          advent: adventGroup,
          motivation: motGroup,
          team: teamGroup,
          tools: toolsGroup,
          settings: settingsGroup,
        };

        // Mount isolated DOM canvas safely
        const host = hostRef.current;
        if (!host || disposed) return;
        host.replaceChildren(r.domElement);
        setWebglReady(true);

        // Pointer parallax & viewport resize
        let targetX = 0;
        let targetY = 0;
        const onPointerMove = (e: PointerEvent) => {
          const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
          const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
          targetX = nx * 0.55;
          targetY = -ny * 0.32;
        };
        const onResize = () => {
          if (!renderer) return;
          const nw = Math.max(320, window.innerWidth || 1280);
          const nh = Math.max(240, window.innerHeight || 720);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
        };
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });
        removeListeners = () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('resize', onResize);
        };

        let t = 0;
        let lastFrame = 0;
        const animate = (now: number) => {
          if (disposed || !renderer) return;
          rafId = window.requestAnimationFrame(animate);
          if (document.hidden || now - lastFrame < 30) return;
          lastFrame = now;
          t += 0.022;

          const activeMode = modeRef.current;
          (Object.keys(groups) as StudioSceneMode[]).forEach((k) => {
            groups[k].visible = k === activeMode;
          });

          // Smooth pointer parallax
          camera.position.x += (targetX - camera.position.x) * 0.045;
          camera.position.y += (0.4 + targetY - camera.position.y) * 0.045;
          camera.lookAt(0, -0.35, -3);

          deepStars.rotation.y = t * 0.025;
          deepStars.rotation.x = Math.sin(t * 0.14) * 0.03;

          if (activeMode === 'overview') {
            const pos = waveGeo.attributes.position as THREE_NS.BufferAttribute;
            for (let i = 0; i < pos.count; i++) {
              const bx = waveBasePos[i * 3];
              const by = waveBasePos[i * 3 + 1];
              const waveZ =
                Math.sin(bx * 0.34 + t * 0.9) * 0.42 +
                Math.cos(by * 0.42 + t * 0.7) * 0.32;
              pos.setZ(i, waveZ);
            }
            pos.needsUpdate = true;
            ovIco.rotation.y = t * 0.38;
            ovIco.rotation.x = t * 0.21;
            ovRing.rotation.z = t * 0.25;
          } else if (activeMode === 'radar') {
            sweepGroup.rotation.z = -t * 0.85;
            radarHalo.rotation.z = t * 0.28;
            radarHalo.rotation.y = Math.sin(t * 0.4) * 0.18;
            radarBeacons.forEach((b, idx) => {
              const angle = b.a + t * 0.14;
              b.mesh.position.x = Math.cos(angle) * b.r;
              b.mesh.position.y = Math.sin(angle) * b.r;
              b.mesh.position.z = b.z + Math.sin(t * 1.4 + idx) * 0.16;
              b.mesh.rotation.y = t * 0.7 + idx;
              b.mesh.rotation.x = t * 0.45;
            });
          } else if (activeMode === 'personal') {
            knot.rotation.y = t * 0.28;
            knot.rotation.x = t * 0.18;
            pPlane.position.y = -2.9 + Math.sin(t * 0.5) * 0.12;
          } else if (activeMode === 'advent') {
            advRing.rotation.z = t * 0.16;
            for (const f of flakes) {
              f.mesh.position.y -= f.speedY * 0.04;
              f.mesh.position.x += Math.sin(t * 0.6 + f.phase) * 0.008 * f.drift;
              f.mesh.rotation.y += 0.015;
              f.mesh.rotation.x += 0.01;
              if (f.mesh.position.y < -6.2) {
                f.mesh.position.y = 6.2;
                f.mesh.position.x = (Math.random() - 0.5) * 20;
              }
            }
          } else if (activeMode === 'motivation') {
            const pos = motWaveGeo.attributes.position as THREE_NS.BufferAttribute;
            for (let i = 0; i < pos.count; i++) {
              const bx = motBasePos[i * 3];
              const by = motBasePos[i * 3 + 1];
              const z =
                Math.sin(bx * 0.48 + t * 1.35) * 0.52 +
                Math.sin(by * 0.62 - t * 1.1) * 0.34;
              pos.setZ(i, z);
            }
            pos.needsUpdate = true;
            motRing.rotation.z = -t * 0.35;
          } else if (activeMode === 'team') {
            teamNet.rotation.y = t * 0.18;
            teamNet.rotation.x = Math.sin(t * 0.25) * 0.12;
          } else if (activeMode === 'tools') {
            gOuter.rotation.x = t * 0.34;
            gOuter.rotation.y = t * 0.22;
            gInner.rotation.y = -t * 0.46;
            gInner.rotation.z = t * 0.28;
            gCore.rotation.y = t * 0.55;
            gCore.rotation.x = t * 0.32;
          } else if (activeMode === 'settings') {
            setRing.rotation.z = t * 0.12;
          }

          renderer.render(scene, camera);
        };

        rafId = window.requestAnimationFrame(animate);
      } catch {
        if (!disposed) setWebglReady(false);
      }
    })();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      removeListeners();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      if (hostRef.current) {
        hostRef.current.replaceChildren();
      }
    };
  }, [quiet]);

  return (
    <div
      ref={hostRef}
      className={`studio-3d-host${webglReady ? ' ready' : ''}`}
      aria-hidden="true"
    />
  );
}
