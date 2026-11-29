'use client';

import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type JerseyPlayer = {
  username: 'stille' | 'fredland' | 'affe';
  label: string;
  number: string;
  role: string;
};

export const TEAM_JERSEYS: JerseyPlayer[] = [
  { username: 'fredland', label: 'FREDLAND', number: '7', role: 'Chef' },
  { username: 'stille', label: 'STILLE', number: '10', role: 'Säljare' },
  { username: 'affe', label: 'AFFE', number: '9', role: 'Chef' },
];

type ErrorBoundaryProps = { fallback: React.ReactNode; children: React.ReactNode };
type ErrorBoundaryState = { hasError: boolean };

class SceneErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Generates a subtle woven fabric bump texture so the Sweden jersey catches
 * studio rim lighting like real athletic knitwear rather than flat plastic.
 */
function createFabricBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const weave = ((x + y) % 4 === 0 ? 18 : -14) + ((x % 4 === 0 && y % 4 === 0) ? 10 : 0);
      const v = Math.max(0, Math.min(255, 128 + weave));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 12);
  return tex;
}

function createFloorGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 250);
  g.addColorStop(0, 'rgba(0, 86, 168, 0.35)');
  g.addColorStop(0.45, 'rgba(52, 211, 153, 0.14)');
  g.addColorStop(0.75, 'rgba(254, 203, 0, 0.05)');
  g.addColorStop(1, 'rgba(7, 9, 13, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Draws a crisp 2048x1024 full-wrap Sweden jersey texture:
 * - Left half [0..1024]: BACK view with bold STILLE / FREDLAND / AFFE + number
 * - Right half [1024..2048]: FRONT view with Swedish crest, chest number & Label Lab emblem
 */
function createJerseyTexture(player: JerseyPlayer): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  // Base Sweden royal-to-deep-cobalt gradient across full wrap
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, '#0056a8');
  grad.addColorStop(0.55, '#00438a');
  grad.addColorStop(1, '#002857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 1024);

  // Subtle woven athletic mesh stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
  for (let y = 0; y < 1024; y += 6) {
    ctx.fillRect(0, y, 2048, 1);
  }

  // Helper to paint side seam gradients & gold rib trim on each 1024px panel
  const paintPanelBase = (ox: number) => {
    const sideL = ctx.createLinearGradient(ox, 0, ox + 200, 0);
    sideL.addColorStop(0, 'rgba(0, 14, 34, 0.45)');
    sideL.addColorStop(1, 'rgba(0, 14, 34, 0)');
    ctx.fillStyle = sideL;
    ctx.fillRect(ox, 0, 200, 1024);

    const sideR = ctx.createLinearGradient(ox + 824, 0, ox + 1024, 0);
    sideR.addColorStop(0, 'rgba(0, 14, 34, 0)');
    sideR.addColorStop(1, 'rgba(0, 14, 34, 0.45)');
    ctx.fillStyle = sideR;
    ctx.fillRect(ox + 824, 0, 200, 1024);

    // Shoulder & hem gold trim
    ctx.fillStyle = '#fecb00';
    ctx.fillRect(ox, 0, 1024, 28);
    ctx.fillRect(ox, 964, 1024, 16);

    // Side gold rib stripes
    ctx.fillStyle = 'rgba(254, 203, 0, 0.85)';
    ctx.fillRect(ox + 12, 130, 14, 770);
    ctx.fillRect(ox + 998, 130, 14, 770);
  };

  paintPanelBase(0);
  paintPanelBase(1024);

  // ---------- BACK PANEL (0..1024) ----------
  ctx.save();
  ctx.translate(512, 128);
  ctx.fillStyle = '#fecb00';
  for (const [cx, cy] of [[-18, -10], [18, -10], [0, 14]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const fontSize = player.label.length >= 8 ? 92 : 108;
  ctx.font = `800 ${fontSize}px "Inter", "Arial Narrow", "Helvetica Neue", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(0, 15, 38, 0.55)';
  ctx.fillText(player.label, 515, 294);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.label, 512, 290);

  ctx.font = '800 340px "Inter", "Arial Narrow", "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(0, 12, 32, 0.45)';
  ctx.fillText(player.number, 518, 592);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.number, 512, 584);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 240, 160, 0.45)';
  ctx.strokeText(player.number, 512, 584);

  ctx.font = '700 22px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(254, 203, 0, 0.72)';
  ctx.fillText('LABEL LAB · SVERIGE', 512, 910);

  // ---------- FRONT PANEL (1024..2048) ----------
  const fx = 1536;
  // Subtle vertical Nordic cross watermark in soft lighter cobalt
  ctx.fillStyle = 'rgba(254, 203, 0, 0.1)';
  ctx.fillRect(fx - 135, 0, 56, 964);
  ctx.fillRect(1024, 340, 1024, 52);

  // Left chest shield crest (Swedish gold shield)
  ctx.save();
  ctx.translate(fx - 145, 290);
  ctx.fillStyle = '#002c62';
  ctx.strokeStyle = '#fecb00';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-42, -46);
  ctx.lineTo(42, -46);
  ctx.lineTo(42, 10);
  ctx.quadraticCurveTo(42, 54, 0, 68);
  ctx.quadraticCurveTo(-42, 54, -42, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fecb00';
  for (const [cx, cy] of [[-14, -12], [14, -12], [0, 16]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Right chest number & clean Label Lab chest wordmark
  ctx.font = '800 84px "Inter", "Arial Narrow", sans-serif';
  ctx.fillStyle = 'rgba(0, 12, 32, 0.4)';
  ctx.fillText(player.number, fx + 150, 296);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.number, fx + 146, 292);

  ctx.font = '800 44px "Inter", sans-serif';
  ctx.fillStyle = '#fecb00';
  ctx.fillText('LABEL LAB', fx, 510);
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText('SALES PERFORMANCE', fx, 560);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Parametric, anatomically tapered 3D jersey torso with split UV seam at side ribs
 * so BACK maps cleanly to [0..0.5] and FRONT maps cleanly to [0.5..1.0].
 */
function createTorsoGeometry(): THREE.BufferGeometry {
  const segX = 36;
  const segY = 32;
  const height = 1.62;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rings = segY + 1;
  const cols = segX * 2;
  // Duplicate seam column at ix = segX so back ends at u=0 and front starts at u=1 cleanly
  const rowLen = cols + 2;

  for (let iy = 0; iy < rings; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * height;

    let halfW = 0.56;
    if (v > 0.72) {
      const t = (v - 0.72) / 0.28;
      halfW = 0.64 - t * 0.22;
    } else if (v > 0.35) {
      const t = (v - 0.35) / 0.37;
      halfW = 0.50 + t * 0.14;
    } else {
      const t = v / 0.35;
      halfW = 0.54 - t * 0.04;
    }

    const halfD = 0.17 + Math.sin(v * Math.PI) * 0.06;

    for (let k = 0; k < rowLen; k++) {
      const isFront = k > segX;
      const ix = isFront ? k - 1 : k;
      const frac = ix / cols;
      const angle = frac * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const px = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78) * halfW;
      let pz = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.85) * halfD;

      const foldAmp = (1 - Math.abs(v - 0.35)) * 0.012;
      pz += Math.sin(angle * 5) * foldAmp;

      let py = y;
      if (v > 0.92 && Math.abs(px) < 0.22) {
        const neckDepth = (1 - Math.abs(px) / 0.22) * (sinA > 0 ? 0.055 : 0.11);
        py -= neckDepth * ((v - 0.92) / 0.08);
      }

      positions.push(px, py, pz);

      const u = isFront ? 1.5 - frac : 0.5 - frac;
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let k = 0; k < rowLen - 1; k++) {
      if (k === segX) continue; // skip degenerate duplicated seam edge
      const a = iy * rowLen + k;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function SwedenJerseyMesh({
  player,
  position,
  baseRotationY,
  scale = 1,
  phase = 0,
  selected,
  hovered,
  reducedMotion,
  autoSpin,
  dragSpinRef,
  torsoGeo,
  bumpMap,
  onHover,
  onSelect,
}: {
  player: JerseyPlayer;
  position: [number, number, number];
  baseRotationY: number;
  scale?: number;
  phase?: number;
  selected: boolean;
  hovered: boolean;
  reducedMotion: boolean;
  autoSpin: boolean;
  dragSpinRef: React.MutableRefObject<number>;
  torsoGeo: THREE.BufferGeometry;
  bumpMap: THREE.CanvasTexture;
  onHover: (u: JerseyPlayer['username'] | null) => void;
  onSelect: (u: JerseyPlayer['username']) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const texture = useMemo(() => createJerseyTexture(player), [player]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  useFrame(({ clock, pointer }, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const t = clock.getElapsedTime();
    const targetScale = scale * (hovered || selected ? 1.08 : 1);
    const targetZ = position[2] + (selected ? 0.38 : hovered ? 0.24 : 0);
    const targetY = position[1] + (reducedMotion ? 0 : Math.sin(t * 1.15 + phase) * 0.055);
    const autoAngle = autoSpin && !reducedMotion ? t * 0.72 : 0;
    const targetRotY =
      baseRotationY +
      dragSpinRef.current +
      autoAngle +
      (reducedMotion ? 0 : pointer.x * 0.14 + Math.sin(t * 0.65 + phase) * 0.04) +
      (hovered ? 0.08 : 0);
    const targetRotX = reducedMotion ? 0 : -pointer.y * 0.06;

    const lerpAmt = Math.min(1, delta * 6.5);
    g.position.x = THREE.MathUtils.lerp(g.position.x, position[0], lerpAmt);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, lerpAmt);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, lerpAmt);
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetRotY, lerpAmt);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, lerpAmt);
    const s = THREE.MathUtils.lerp(g.scale.x, targetScale, lerpAmt);
    g.scale.setScalar(s);
  });

  const sleeveColor = '#004793';
  const cuffColor = '#fecb00';

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, baseRotationY, 0]}
      scale={scale}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'grab';
        onHover(player.username);
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(player.username);
      }}
    >
      {/* Torso with back name & number texture */}
      <mesh geometry={torsoGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={texture}
          bumpMap={bumpMap}
          bumpScale={0.015}
          roughness={0.72}
          metalness={0.08}
          emissive={selected ? new THREE.Color('#09294d') : new THREE.Color('#000000')}
          emissiveIntensity={selected ? 0.42 : 0}
        />
      </mesh>

      {/* Studio Pedestal Ring under selected / hovered jersey */}
      {(selected || hovered) && (
        <mesh position={[0, -0.96, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.56, 48]} />
          <meshBasicMaterial
            color={selected ? '#34d399' : '#fecb00'}
            transparent
            opacity={selected ? 0.48 : 0.34}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Ribbed Gold Collar */}
      <mesh position={[0, 0.77, 0.01]} rotation={[Math.PI / 2 - 0.1, 0, 0]}>
        <torusGeometry args={[0.215, 0.036, 16, 40]} />
        <meshStandardMaterial color={cuffColor} roughness={0.62} metalness={0.12} />
      </mesh>

      {/* Seamless Shoulder Caps (smoothly joins torso and sleeves) */}
      <mesh position={[-0.49, 0.56, 0]} scale={[1.05, 0.92, 0.88]}>
        <sphereGeometry args={[0.175, 20, 20]} />
        <meshStandardMaterial color={sleeveColor} bumpMap={bumpMap} bumpScale={0.012} roughness={0.76} metalness={0.07} />
      </mesh>
      <mesh position={[0.49, 0.56, 0]} scale={[1.05, 0.92, 0.88]}>
        <sphereGeometry args={[0.175, 20, 20]} />
        <meshStandardMaterial color={sleeveColor} bumpMap={bumpMap} bumpScale={0.012} roughness={0.76} metalness={0.07} />
      </mesh>

      {/* Left Sleeve + Gold Cuff */}
      <group position={[-0.64, 0.43, 0]} rotation={[0, 0, 0.62]}>
        <mesh>
          <cylinderGeometry args={[0.17, 0.145, 0.52, 24]} />
          <meshStandardMaterial
            color={sleeveColor}
            bumpMap={bumpMap}
            bumpScale={0.012}
            roughness={0.76}
            metalness={0.07}
          />
        </mesh>
        <mesh position={[0, -0.24, 0]}>
          <cylinderGeometry args={[0.147, 0.149, 0.055, 24]} />
          <meshStandardMaterial color={cuffColor} roughness={0.6} metalness={0.12} />
        </mesh>
      </group>

      {/* Right Sleeve + Gold Cuff */}
      <group position={[0.64, 0.43, 0]} rotation={[0, 0, -0.62]}>
        <mesh>
          <cylinderGeometry args={[0.17, 0.145, 0.52, 24]} />
          <meshStandardMaterial
            color={sleeveColor}
            bumpMap={bumpMap}
            bumpScale={0.012}
            roughness={0.76}
            metalness={0.07}
          />
        </mesh>
        <mesh position={[0, -0.24, 0]}>
          <cylinderGeometry args={[0.147, 0.149, 0.055, 24]} />
          <meshStandardMaterial color={cuffColor} roughness={0.6} metalness={0.12} />
        </mesh>
      </group>
    </group>
  );
}

function JerseysScene({
  selectedUser,
  hoveredUser,
  reducedMotion,
  showFront,
  autoSpin,
  isDraggingRef,
  dragSpinRef,
  onHover,
  onSelect,
}: {
  selectedUser: string;
  hoveredUser: string | null;
  reducedMotion: boolean;
  showFront: boolean;
  autoSpin: boolean;
  isDraggingRef: React.MutableRefObject<boolean>;
  dragSpinRef: React.MutableRefObject<number>;
  onHover: (u: JerseyPlayer['username'] | null) => void;
  onSelect: (u: JerseyPlayer['username']) => void;
}) {
  const torsoGeo = useMemo(() => createTorsoGeometry(), []);
  const bumpMap = useMemo(() => createFabricBumpTexture(), []);
  const floorTex = useMemo(() => createFloorGlowTexture(), []);

  useEffect(() => {
    return () => {
      torsoGeo.dispose();
      bumpMap.dispose();
      floorTex.dispose();
    };
  }, [torsoGeo, bumpMap, floorTex]);

  useFrame((_, delta) => {
    // Gently spring back to current target view (0 = back, PI = front) after user stops dragging
    const restAngle = showFront ? Math.PI : 0;
    if (!isDraggingRef.current && Math.abs(dragSpinRef.current - restAngle) > 0.001) {
      dragSpinRef.current = THREE.MathUtils.lerp(dragSpinRef.current, restAngle, Math.min(1, delta * 3.8));
    }
  });

  return (
    <>
      <fog attach="fog" args={['#07090d', 5.4, 11.5]} />
      <ambientLight intensity={0.78} color="#dbeafe" />
      <hemisphereLight args={['#e0f2fe', '#05080f', 0.85]} />
      <directionalLight position={[1.5, 4.2, 4.5]} intensity={1.75} color="#ffffff" />
      {/* Gold & Emerald rim lights behind/beside to lift jersey silhouettes seamlessly off Obsidian */}
      <pointLight position={[-3.2, 1.4, -1.8]} intensity={4.6} color="#34d399" distance={9} />
      <pointLight position={[3.2, 1.4, -1.8]} intensity={4.2} color="#fecb00" distance={9} />
      <pointLight position={[0, -1.8, 2.4]} intensity={1.7} color="#38bdf8" distance={7} />

      {/* Subtle floating studio floor glow underneath jerseys */}
      <mesh position={[0, -1.12, -0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.8, 3.2]} />
        <meshBasicMaterial map={floorTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      <SwedenJerseyMesh
        player={TEAM_JERSEYS[0]}
        position={[-1.62, -0.05, -0.35]}
        baseRotationY={0.22}
        scale={0.92}
        phase={0.0}
        selected={selectedUser === 'fredland'}
        hovered={hoveredUser === 'fredland'}
        reducedMotion={reducedMotion}
        autoSpin={autoSpin}
        dragSpinRef={dragSpinRef}
        torsoGeo={torsoGeo}
        bumpMap={bumpMap}
        onHover={onHover}
        onSelect={onSelect}
      />

      <SwedenJerseyMesh
        player={TEAM_JERSEYS[1]}
        position={[0, 0.08, 0.12]}
        baseRotationY={0}
        scale={1.04}
        phase={2.1}
        selected={selectedUser === 'stille'}
        hovered={hoveredUser === 'stille'}
        reducedMotion={reducedMotion}
        autoSpin={autoSpin}
        dragSpinRef={dragSpinRef}
        torsoGeo={torsoGeo}
        bumpMap={bumpMap}
        onHover={onHover}
        onSelect={onSelect}
      />

      <SwedenJerseyMesh
        player={TEAM_JERSEYS[2]}
        position={[1.62, -0.05, -0.35]}
        baseRotationY={-0.22}
        scale={0.92}
        phase={4.2}
        selected={selectedUser === 'affe'}
        hovered={hoveredUser === 'affe'}
        reducedMotion={reducedMotion}
        autoSpin={autoSpin}
        dragSpinRef={dragSpinRef}
        torsoGeo={torsoGeo}
        bumpMap={bumpMap}
        onHover={onHover}
        onSelect={onSelect}
      />
    </>
  );
}

function JerseySvgFallback({
  selectedUser,
  showFront,
  onSelect,
}: {
  selectedUser: string;
  showFront: boolean;
  onSelect: (u: JerseyPlayer['username']) => void;
}) {
  return (
    <div className="jersey-fallback" role="group" aria-label="Lagtröjor">
      {TEAM_JERSEYS.map((p, idx) => {
        const active = selectedUser === p.username;
        return (
          <button
            key={p.username}
            type="button"
            onClick={() => onSelect(p.username)}
            className={`jersey-fallback-item ${active ? 'on' : ''} ${idx === 1 ? 'center' : ''}`}
            aria-label={`Välj ${p.label}`}
          >
            <svg viewBox="0 0 180 190" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id={`jg-${p.username}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0056a8" />
                  <stop offset="100%" stopColor="#002857" />
                </linearGradient>
              </defs>
              <path
                d="M46 22 L68 14 C75 24 105 24 112 14 L134 22 L170 52 L148 84 L134 72 L134 176 L46 176 L46 72 L32 84 L10 52 Z"
                fill={`url(#jg-${p.username})`}
                stroke={active ? '#34d399' : 'rgba(254,203,0,0.45)'}
                strokeWidth="2.5"
              />
              <path d="M68 14 C75 26 105 26 112 14" stroke="#fecb00" strokeWidth="5" strokeLinecap="round" />
              {showFront ? (
                <>
                  <text x="114" y="68" textAnchor="middle" fill="#fecb00" fontSize="22" fontWeight="800" fontFamily="Inter, sans-serif">
                    {p.number}
                  </text>
                  <circle cx="68" cy="60" r="8" fill="#002c62" stroke="#fecb00" strokeWidth="2.5" />
                  <text x="90" y="114" textAnchor="middle" fill="#fecb00" fontSize="13" fontWeight="800" fontFamily="Inter, sans-serif">
                    LABEL LAB
                  </text>
                </>
              ) : (
                <>
                  <text x="90" y="64" textAnchor="middle" fill="#fecb00" fontSize="16" fontWeight="800" fontFamily="Inter, sans-serif">
                    {p.label}
                  </text>
                  <text x="90" y="130" textAnchor="middle" fill="#fecb00" fontSize="54" fontWeight="800" fontFamily="Inter, sans-serif">
                    {p.number}
                  </text>
                </>
              )}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

export function SwedenJerseysStage({
  selectedUser,
  onSelectUser,
  reducedMotion = false,
}: {
  selectedUser: string;
  onSelectUser: (username: JerseyPlayer['username']) => void;
  reducedMotion?: boolean;
}) {
  const [hoveredUser, setHoveredUser] = useState<JerseyPlayer['username'] | null>(null);
  const [showFront, setShowFront] = useState(false);
  const [autoSpin, setAutoSpin] = useState(false);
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

  const fallback = <JerseySvgFallback selectedUser={selectedUser} showFront={showFront} onSelect={onSelectUser} />;

  return (
    <div className="login-jerseys-wrap">
      <div
        className="login-jerseys-canvas"
        aria-label="Interaktiva 3D-Sverigetröjor för Fredland, Stille och Affe"
        onPointerDown={(e) => {
          isDraggingRef.current = true;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          dragSpinRef.current = Math.max(-3.6, Math.min(3.8, dragSpinRef.current + dx * 0.012));
        }}
        onPointerUp={() => { isDraggingRef.current = false; }}
        onPointerCancel={() => { isDraggingRef.current = false; }}
        onPointerLeave={() => { isDraggingRef.current = false; }}
      >
        {webglOk ? (
          <SceneErrorBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <Canvas
                dpr={[1, 1.75]}
                camera={{ position: [0, 0.15, 4.7], fov: 36 }}
                gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
                style={{ background: 'transparent' }}
              >
                <JerseysScene
                  selectedUser={selectedUser}
                  hoveredUser={hoveredUser}
                  reducedMotion={reducedMotion}
                  showFront={showFront}
                  autoSpin={autoSpin}
                  isDraggingRef={isDraggingRef}
                  dragSpinRef={dragSpinRef}
                  onHover={setHoveredUser}
                  onSelect={onSelectUser}
                />
              </Canvas>
            </Suspense>
          </SceneErrorBoundary>
        ) : (
          fallback
        )}
      </div>

      {/* Subtle player selector pills + front/back + 360° showcase toggles */}
      <div className="jersey-pills" role="group" aria-label="Snabbval av konto">
        {TEAM_JERSEYS.map((p) => {
          const active = selectedUser === p.username;
          return (
            <button
              key={p.username}
              type="button"
              onClick={() => onSelectUser(p.username)}
              onMouseEnter={() => setHoveredUser(p.username)}
              onMouseLeave={() => setHoveredUser(null)}
              className={`jersey-pill ${active ? 'on' : ''}`}
            >
              <span className="jersey-pill-num">#{p.number}</span>
              <span>{p.label.charAt(0) + p.label.slice(1).toLowerCase()}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setAutoSpin(false);
            setShowFront((f) => !f);
          }}
          className={`jersey-pill ${showFront && !autoSpin ? 'on' : ''}`}
          title="Vänd tröjorna 180° mellan rygg och bröst"
          aria-pressed={showFront}
        >
          <span>{showFront ? 'Visa rygg' : 'Vänd fram'}</span>
        </button>
        {!reducedMotion && webglOk && (
          <button
            type="button"
            onClick={() => setAutoSpin((a) => !a)}
            className={`jersey-pill ${autoSpin ? 'on' : ''}`}
            title="Snurra tröjorna mjukt 360°"
            aria-pressed={autoSpin}
          >
            <span>360°</span>
          </button>
        )}
      </div>
    </div>
  );
}
