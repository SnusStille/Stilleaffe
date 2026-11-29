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
 * Draws a crisp, high-resolution 1024x1024 Sweden national team back-of-jersey texture
 * with authentic royal blue gradient, gold collar/shoulder accents, subtle triple-crown mark,
 * bold back name (STILLE / FREDLAND / AFFE), and number.
 */
function createJerseyTexture(player: JerseyPlayer): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  // Base Sweden royal-to-deep-cobalt gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, '#0056a8');
  grad.addColorStop(0.55, '#00438a');
  grad.addColorStop(1, '#002857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle woven athletic mesh stripes & breathability texture
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < 1024; y += 6) {
    ctx.fillRect(0, y, 1024, 1);
  }
  // Subtle vertical side shadow/athletic seam shading
  const sideShadowL = ctx.createLinearGradient(0, 0, 220, 0);
  sideShadowL.addColorStop(0, 'rgba(0, 14, 34, 0.48)');
  sideShadowL.addColorStop(1, 'rgba(0, 14, 34, 0)');
  ctx.fillStyle = sideShadowL;
  ctx.fillRect(0, 0, 220, 1024);

  const sideShadowR = ctx.createLinearGradient(804, 0, 1024, 0);
  sideShadowR.addColorStop(0, 'rgba(0, 14, 34, 0)');
  sideShadowR.addColorStop(1, 'rgba(0, 14, 34, 0.48)');
  ctx.fillStyle = sideShadowR;
  ctx.fillRect(804, 0, 220, 1024);

  // Classic Sweden yellow/gold shoulder trim bands (back view spans centered UV [0..1])
  ctx.fillStyle = '#fecb00';
  ctx.fillRect(0, 0, 1024, 32);

  // Side gold athletic trim down the ribs
  ctx.fillStyle = 'rgba(254, 203, 0, 0.85)';
  ctx.fillRect(16, 140, 18, 760);
  ctx.fillRect(990, 140, 18, 760);

  // Bottom hem double gold trim
  ctx.fillStyle = '#fecb00';
  ctx.fillRect(0, 964, 1024, 16);

  // Subtle geometric Three-Crowns / Star crest at the upper neck
  ctx.save();
  ctx.translate(512, 128);
  ctx.fillStyle = '#fecb00';
  const drawCrownDot = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCrownDot(-18, -10, 6);
  drawCrownDot(18, -10, 6);
  drawCrownDot(0, 14, 6);
  ctx.restore();

  // Player Name on back (e.g. STILLE, FREDLAND, AFFE)
  const fontSize = player.label.length >= 8 ? 92 : 108;
  ctx.font = `800 ${fontSize}px "Inter", "Arial Narrow", "Helvetica Neue", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft depth shadow behind letters
  ctx.fillStyle = 'rgba(0, 15, 38, 0.55)';
  ctx.fillText(player.label, 515, 294);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.label, 512, 290);

  // Jersey Number
  ctx.font = '800 340px "Inter", "Arial Narrow", "Helvetica Neue", sans-serif';
  ctx.fillStyle = 'rgba(0, 12, 32, 0.45)';
  ctx.fillText(player.number, 518, 592);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.number, 512, 584);

  // Subtle crisp inner highlight stroke on number
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 240, 160, 0.45)';
  ctx.strokeText(player.number, 512, 584);

  // Small Label Lab monogram near the hem
  ctx.font = '700 22px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(254, 203, 0, 0.72)';
  ctx.fillText('LABEL LAB · SVERIGE', 512, 910);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Parametric, anatomically tapered 3D jersey torso (shoulders, chest/back curve,
 * tapered waist, subtle vertical fabric folds) with clean back UV mapping.
 */
function createTorsoGeometry(): THREE.BufferGeometry {
  const segX = 36;
  const segY = 32;
  const height = 1.62;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Build double-sided rounded torso shell (front + back fused smoothly into closed loop)
  // Parametric angle theta in [0, 2*PI]: theta around PI/2 = back facing +Z, 3*PI/2 = front
  const rings = segY + 1;
  const cols = segX * 2;

  for (let iy = 0; iy < rings; iy++) {
    const v = iy / segY; // 0 = hem, 1 = shoulders/collar
    const y = (v - 0.5) * height;

    // Width profile: slightly wider at shoulders, tapered at waist, flare at hem
    let halfW = 0.56;
    if (v > 0.72) {
      // Shoulder slope up to neck opening
      const t = (v - 0.72) / 0.28;
      halfW = 0.64 - t * 0.22;
    } else if (v > 0.35) {
      const t = (v - 0.35) / 0.37;
      halfW = 0.50 + t * 0.14;
    } else {
      const t = v / 0.35;
      halfW = 0.54 - t * 0.04;
    }

    // Depth profile (chest/back thickness)
    const halfD = 0.17 + Math.sin(v * Math.PI) * 0.06;

    for (let ix = 0; ix <= cols; ix++) {
      const frac = ix / cols; // 0..1 around circumference
      const angle = frac * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Slightly squared athletic torso silhouette (superellipse)
      const px = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78) * halfW;
      let pz = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.85) * halfD;

      // Subtle vertical athletic drapery folds on lower back & sides
      const foldAmp = (1 - Math.abs(v - 0.35)) * 0.012;
      pz += Math.sin(angle * 5) * foldAmp;

      // Gentle neck scoop on top edge
      let py = y;
      if (v > 0.92 && Math.abs(px) < 0.22) {
        const neckDepth = (1 - Math.abs(px) / 0.22) * (sinA > 0 ? 0.055 : 0.11);
        py -= neckDepth * ((v - 0.92) / 0.08);
      }

      positions.push(px, py, pz);

      // Map back face cleanly (sinA >= 0 corresponds to frac 0..0.5) across [0..1]
      // Map front face cleanly too so shoulders/sides stay blue
      let u = 0.5;
      if (frac <= 0.5) {
        u = 1 - frac * 2; // 0..0.5 -> 1..0 across the back (+Z)
      } else {
        u = (frac - 0.5) * 2;
      }
      uvs.push(u, v);
    }
  }

  const stride = cols + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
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
    const targetScale = scale * (hovered || selected ? 1.07 : 1);
    const targetZ = position[2] + (selected ? 0.36 : hovered ? 0.24 : 0);
    const targetY = position[1] + (reducedMotion ? 0 : Math.sin(t * 1.15 + phase) * 0.055);
    const targetRotY =
      baseRotationY +
      dragSpinRef.current +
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
          roughness={0.74}
          metalness={0.07}
          emissive={selected ? new THREE.Color('#09294d') : new THREE.Color('#000000')}
          emissiveIntensity={selected ? 0.38 : 0}
        />
      </mesh>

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
  isDraggingRef,
  dragSpinRef,
  onHover,
  onSelect,
}: {
  selectedUser: string;
  hoveredUser: string | null;
  reducedMotion: boolean;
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
    // Gently spring back to back view after user stops dragging
    if (!isDraggingRef.current && Math.abs(dragSpinRef.current) > 0.001) {
      dragSpinRef.current = THREE.MathUtils.lerp(dragSpinRef.current, 0, Math.min(1, delta * 3.2));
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
  onSelect,
}: {
  selectedUser: string;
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
              <text x="90" y="64" textAnchor="middle" fill="#fecb00" fontSize="16" fontWeight="800" fontFamily="Inter, sans-serif">
                {p.label}
              </text>
              <text x="90" y="130" textAnchor="middle" fill="#fecb00" fontSize="54" fontWeight="800" fontFamily="Inter, sans-serif">
                {p.number}
              </text>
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

  const fallback = <JerseySvgFallback selectedUser={selectedUser} onSelect={onSelectUser} />;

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
          dragSpinRef.current = Math.max(-2.8, Math.min(2.8, dragSpinRef.current + dx * 0.012));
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

      {/* Subtle player selector pills under the floating 3D jerseys */}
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
      </div>
    </div>
  );
}
