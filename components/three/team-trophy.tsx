'use client';

import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

class TrophyErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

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

function TrophyMesh({
  teamPct,
  teamSales,
  leaderName,
  reducedMotion,
  dragSpinRef,
}: {
  teamPct: number;
  teamSales: number;
  leaderName: string;
  reducedMotion: boolean;
  dragSpinRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const plaqueTex = useMemo(
    () => createPlaqueTexture(teamPct, teamSales, leaderName),
    [teamPct, teamSales, leaderName],
  );

  useEffect(() => () => plaqueTex.dispose(), [plaqueTex]);

  useFrame(({ clock, pointer }, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const spin = reducedMotion ? 0 : t * 0.42;
    const targetY = spin + dragSpinRef.current + (reducedMotion ? 0 : pointer.x * 0.25);
    const targetX = reducedMotion ? 0 : -pointer.y * 0.09;
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetY, Math.min(1, delta * 5));
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetX, Math.min(1, delta * 5));
    g.position.y = reducedMotion ? 0 : Math.sin(t * 1.4) * 0.04;
  });

  const goldMat = {
    color: '#fbbf24',
    metalness: 0.82,
    roughness: 0.22,
  };

  return (
    <group ref={groupRef} scale={1.08}>
      {/* Obsidian tiered pedestal */}
      <mesh position={[0, -0.82, 0]}>
        <cylinderGeometry args={[0.56, 0.64, 0.22, 32]} />
        <meshStandardMaterial color="#0b0f17" roughness={0.35} metalness={0.45} />
      </mesh>
      <mesh position={[0, -0.62, 0]}>
        <boxGeometry args={[0.88, 0.24, 0.56]} />
        <meshStandardMaterial color="#111724" roughness={0.4} metalness={0.38} />
      </mesh>
      {/* Front & Back Engraved Plaques */}
      <mesh position={[0, -0.62, 0.285]}>
        <planeGeometry args={[0.74, 0.2]} />
        <meshBasicMaterial map={plaqueTex} />
      </mesh>
      <mesh position={[0, -0.62, -0.285]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.74, 0.2]} />
        <meshBasicMaterial map={plaqueTex} />
      </mesh>

      {/* Gold Collar & Stem */}
      <mesh position={[0, -0.44, 0]}>
        <cylinderGeometry args={[0.26, 0.34, 0.12, 28]} />
        <meshStandardMaterial {...goldMat} />
      </mesh>
      <mesh position={[0, -0.22, 0]}>
        <cylinderGeometry args={[0.1, 0.16, 0.38, 24]} />
        <meshStandardMaterial {...goldMat} />
      </mesh>

      {/* Glowing Emerald Core Crystal inside stem ring */}
      <mesh position={[0, 0.02, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial
          color="#34d399"
          emissive="#10b981"
          emissiveIntensity={0.85}
          metalness={0.3}
          roughness={0.15}
        />
      </mesh>

      {/* Gold Cup Bowl */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.56, 0.2, 0.68, 36, 1, false]} />
        <meshStandardMaterial {...goldMat} />
      </mesh>
      {/* Rim Ring */}
      <mesh position={[0, 0.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.56, 0.04, 16, 48]} />
        <meshStandardMaterial color="#fde68a" metalness={0.88} roughness={0.18} />
      </mesh>

      {/* Left & Right Handles */}
      <mesh position={[-0.56, 0.44, 0]} rotation={[0, 0, Math.PI * 0.55]}>
        <torusGeometry args={[0.26, 0.036, 14, 32, Math.PI * 1.15]} />
        <meshStandardMaterial {...goldMat} />
      </mesh>
      <mesh position={[0.56, 0.44, 0]} rotation={[0, 0, -Math.PI * 0.55]}>
        <torusGeometry args={[0.26, 0.036, 14, 32, Math.PI * 1.15]} />
        <meshStandardMaterial {...goldMat} />
      </mesh>
    </group>
  );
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
  const [webglOk, setWebglOk] = useState(true);
  const isDraggingRef = useRef(false);
  const dragSpinRef = useRef(0);
  const lastXRef = useRef(0);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) setWebglOk(false);
    } catch {
      setWebglOk(false);
    }
  }, []);

  const fallback = <TrophySvgFallback teamPct={teamPct} leaderName={leaderName} />;

  return (
    <div
      className="ll-trophy-canvas"
      aria-label={`3D-pokal för teamets månadsmål (${teamPct}%)`}
      onPointerDown={(e) => {
        isDraggingRef.current = true;
        lastXRef.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (!isDraggingRef.current) return;
        const dx = e.clientX - lastXRef.current;
        lastXRef.current = e.clientX;
        dragSpinRef.current += dx * 0.014;
      }}
      onPointerUp={() => { isDraggingRef.current = false; }}
      onPointerCancel={() => { isDraggingRef.current = false; }}
      onPointerLeave={() => { isDraggingRef.current = false; }}
    >
      {webglOk ? (
        <TrophyErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <Canvas
              dpr={[1, 1.75]}
              camera={{ position: [0, 0.1, 3.3], fov: 36 }}
              gl={{ alpha: true, antialias: true }}
              style={{ background: 'transparent' }}
            >
              <ambientLight intensity={0.8} color="#fffbeb" />
              <directionalLight position={[2.2, 4, 3.5]} intensity={2.2} color="#ffffff" />
              <pointLight position={[-2.5, 1.2, -1.5]} intensity={4.0} color="#34d399" distance={8} />
              <pointLight position={[2.5, 1.2, -1.5]} intensity={3.5} color="#fbbf24" distance={8} />
              <TrophyMesh
                teamPct={teamPct}
                teamSales={teamSales}
                leaderName={leaderName}
                reducedMotion={reducedMotion}
                dragSpinRef={dragSpinRef}
              />
            </Canvas>
          </Suspense>
        </TrophyErrorBoundary>
      ) : (
        fallback
      )}
    </div>
  );
}
