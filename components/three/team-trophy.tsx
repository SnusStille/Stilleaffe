'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function createPlaqueTexture(teamPct: number, teamSales: number, leaderName: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 512, 192);
  g.addColorStop(0, '#141821');
  g.addColorStop(0.5, '#1f2533');
  g.addColorStop(1, '#10131b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = '#fecb00';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#34d399';
  ctx.font = '700 22px "Inter", sans-serif';
  ctx.fillText('LABEL LAB · MÅNADSCUP', 256, 46);

  ctx.fillStyle = '#fecb00';
  ctx.font = '800 50px "Inter", sans-serif';
  ctx.fillText(`${teamPct}% · ${teamSales} ST`, 256, 102);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillText(`LEDARE: ${leaderName.toUpperCase()}`, 256, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function TrophySvgFallback({ teamPct, leaderName }: { teamPct: number; leaderName: string }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 12 }}>
      <svg viewBox="0 0 140 160" width={120} height={138} aria-label={`Teamtrofé ${teamPct}%`}>
        <defs>
          <linearGradient id="trophyGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <path d="M40 28 H100 L90 78 C86 92 54 92 50 78 Z" fill="url(#trophyGold)" />
        <path d="M40 36 C20 36 22 66 44 68" fill="none" stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" />
        <path d="M100 36 C120 36 118 66 96 68" fill="none" stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" />
        <rect x="64" y="86" width="12" height="26" fill="url(#trophyGold)" />
        <rect x="42" y="112" width="56" height="24" rx="4" fill="#111827" stroke="#fbbf24" strokeWidth="2" />
        <text x="70" y="128" textAnchor="middle" fill="#34d399" fontSize="11" fontWeight="800" fontFamily="Inter, sans-serif">
          {teamPct}% · {leaderName}
        </text>
      </svg>
    </div>
  );
}

export function TeamTrophy3D({
  teamPct,
  teamSales,
  leaderName,
  reducedMotion = false,
}: {
  teamPct: number;
  teamSales: number;
  leaderName: string;
  reducedMotion?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglOk, setWebglOk] = useState(true);
  const plaqueMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stateRef = useRef({ reducedMotion });
  stateRef.current = { reducedMotion };

  // Update engraved plaque texture dynamically when team metrics change
  useEffect(() => {
    const mat = plaqueMatRef.current;
    if (!mat) return;
    const prev = mat.map;
    mat.map = createPlaqueTexture(teamPct, teamSales, leaderName);
    mat.needsUpdate = true;
    prev?.dispose();
  }, [teamPct, teamSales, leaderName]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) {
        setWebglOk(false);
        return;
      }
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return;
    }

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    try {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const width = Math.max(180, container.clientWidth || 240);
      const height = Math.max(180, container.clientHeight || 220);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
      camera.position.set(0, 0.1, 3.3);
      renderer.setSize(width, height, false);

      scene.add(new THREE.AmbientLight('#fffbeb', 0.8));
      const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
      keyLight.position.set(2.2, 4, 3.5);
      scene.add(keyLight);

      const emeraldLight = new THREE.PointLight('#34d399', 4.0, 8);
      emeraldLight.position.set(-2.5, 1.2, -1.5);
      scene.add(emeraldLight);

      const goldLight = new THREE.PointLight('#fbbf24', 3.5, 8);
      goldLight.position.set(2.5, 1.2, -1.5);
      scene.add(goldLight);

      const group = new THREE.Group();
      group.scale.setScalar(1.08);
      scene.add(group);

      const goldMat = track(
        new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          metalness: 0.82,
          roughness: 0.22,
        }),
      );
      const rimMat = track(
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          metalness: 0.88,
          roughness: 0.18,
        }),
      );
      const baseLowerMat = track(
        new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.35, metalness: 0.45 }),
      );
      const baseUpperMat = track(
        new THREE.MeshStandardMaterial({ color: '#111724', roughness: 0.4, metalness: 0.38 }),
      );
      const crystalMat = track(
        new THREE.MeshStandardMaterial({
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 0.85,
          metalness: 0.3,
          roughness: 0.15,
        }),
      );

      const plaqueTex = createPlaqueTexture(teamPct, teamSales, leaderName);
      const plaqueMat = track(new THREE.MeshBasicMaterial({ map: plaqueTex }));
      plaqueMatRef.current = plaqueMat;

      const baseLower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.64, 0.22, 32)), baseLowerMat);
      baseLower.position.set(0, -0.82, 0);

      const baseUpper = new THREE.Mesh(track(new THREE.BoxGeometry(0.88, 0.24, 0.56)), baseUpperMat);
      baseUpper.position.set(0, -0.62, 0);

      const plaqueGeo = track(new THREE.PlaneGeometry(0.74, 0.2));
      const frontPlaque = new THREE.Mesh(plaqueGeo, plaqueMat);
      frontPlaque.position.set(0, -0.62, 0.285);
      const backPlaque = new THREE.Mesh(plaqueGeo, plaqueMat);
      backPlaque.position.set(0, -0.62, -0.285);
      backPlaque.rotation.y = Math.PI;

      const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.34, 0.12, 28)), goldMat);
      collar.position.set(0, -0.44, 0);

      const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.16, 0.38, 24)), goldMat);
      stem.position.set(0, -0.22, 0);

      const crystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.16, 0)), crystalMat);
      crystal.position.set(0, 0.02, 0);
      crystal.rotation.y = Math.PI / 4;

      const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.2, 0.68, 36, 1, false)), goldMat);
      bowl.position.set(0, 0.42, 0);

      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.56, 0.04, 16, 48)), rimMat);
      rim.position.set(0, 0.76, 0);
      rim.rotation.x = Math.PI / 2;

      const handleGeo = track(new THREE.TorusGeometry(0.26, 0.036, 14, 32, Math.PI * 1.15));
      const handleL = new THREE.Mesh(handleGeo, goldMat);
      handleL.position.set(-0.56, 0.44, 0);
      handleL.rotation.z = Math.PI * 0.55;

      const handleR = new THREE.Mesh(handleGeo, goldMat);
      handleR.position.set(0.56, 0.44, 0);
      handleR.rotation.z = -Math.PI * 0.55;

      group.add(
        baseLower,
        baseUpper,
        frontPlaque,
        backPlaque,
        collar,
        stem,
        crystal,
        bowl,
        rim,
        handleL,
        handleR,
      );

      let isDragging = false;
      let lastX = 0;
      let dragSpin = 0;
      const pointerNdc = new THREE.Vector2(0, 0);

      const dom = renderer.domElement;
      dom.style.cursor = 'grab';

      const onPointerDown = (e: PointerEvent) => {
        isDragging = true;
        lastX = e.clientX;
        dom.style.cursor = 'grabbing';
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = dom.getBoundingClientRect();
        if (rect.width && rect.height) {
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        }
        if (!isDragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        dragSpin += dx * 0.014;
      };

      const onPointerUp = () => {
        isDragging = false;
        dom.style.cursor = 'grab';
      };

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setWebglOk(false);
      };

      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointerleave', onPointerUp);
      dom.addEventListener('webglcontextlost', onContextLost);

      const ro =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver((entries) => {
              const rect = entries[0]?.contentRect;
              if (!rect || rect.width <= 0 || rect.height <= 0) return;
              camera.aspect = rect.width / rect.height;
              camera.updateProjectionMatrix();
              renderer.setSize(rect.width, rect.height, false);
            })
          : null;
      ro?.observe(container);

      let rafId = 0;
      let prevTime = performance.now();
      const startTime = prevTime;

      const tick = (now: number) => {
        rafId = window.requestAnimationFrame(tick);
        const delta = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;
        const t = (now - startTime) / 1000;
        const rm = stateRef.current.reducedMotion;
        const spin = rm ? 0 : t * 0.42;
        const targetY = spin + dragSpin + (rm ? 0 : pointerNdc.x * 0.25);
        const targetX = rm ? 0 : -pointerNdc.y * 0.09;
        group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetY, Math.min(1, delta * 5));
        group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetX, Math.min(1, delta * 5));
        group.position.y = rm ? 0 : Math.sin(t * 1.4) * 0.04;
        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(tick);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro?.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointerleave', onPointerUp);
        dom.removeEventListener('webglcontextlost', onContextLost);
        plaqueMat.map?.dispose();
        plaqueMatRef.current = null;
        for (const d of disposables) d.dispose();
        renderer.dispose();
        if (dom.parentNode === container) container.removeChild(dom);
      };
    } catch {
      for (const d of disposables) d.dispose();
      renderer.dispose();
      setWebglOk(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ll-trophy-canvas" aria-label={`3D-pokal för teamets månadsmål (${teamPct}%)`}>
      {webglOk ? (
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      ) : (
        <TrophySvgFallback teamPct={teamPct} leaderName={leaderName} />
      )}
    </div>
  );
}
