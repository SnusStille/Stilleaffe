'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  { username: 'affe', label: 'ANDREEN', number: '9', role: 'Chef' },
];

const JERSEY_LAYOUT: {
  player: JerseyPlayer;
  position: [number, number, number];
  baseRotationY: number;
  scale: number;
  phase: number;
}[] = [
  { player: TEAM_JERSEYS[0], position: [-1.62, -0.05, -0.35], baseRotationY: 0.22, scale: 0.92, phase: 0.0 },
  { player: TEAM_JERSEYS[1], position: [0, 0.08, 0.12], baseRotationY: 0, scale: 1.04, phase: 2.1 },
  { player: TEAM_JERSEYS[2], position: [1.62, -0.05, -0.35], baseRotationY: -0.22, scale: 0.92, phase: 4.2 },
];

function createFabricBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const weave = ((x + y) % 4 === 0 ? 18 : -14) + (x % 4 === 0 && y % 4 === 0 ? 10 : 0);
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
 * - Left half [0..1024]: BACK view with bold STILLE / FREDLAND / ANDREEN + number
 * - Right half [1024..2048]: FRONT view with Swedish crest, chest number & Label Lab emblem
 */
function createJerseyTexture(player: JerseyPlayer): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, '#0056a8');
  grad.addColorStop(0.55, '#00438a');
  grad.addColorStop(1, '#002857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 1024);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
  for (let y = 0; y < 1024; y += 6) {
    ctx.fillRect(0, y, 2048, 1);
  }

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

    ctx.fillStyle = '#fecb00';
    ctx.fillRect(ox, 0, 1024, 28);
    ctx.fillRect(ox, 964, 1024, 16);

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

  const fontSize = player.label.length >= 7 ? 92 : 108;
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
  ctx.fillText('STILLEAFFE · SVERIGE', 512, 910);

  // ---------- FRONT PANEL (1024..2048) ----------
  const fx = 1536;
  ctx.fillStyle = 'rgba(254, 203, 0, 0.1)';
  ctx.fillRect(fx - 135, 0, 56, 964);
  ctx.fillRect(1024, 340, 1024, 52);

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

  ctx.font = '800 84px "Inter", "Arial Narrow", sans-serif';
  ctx.fillStyle = 'rgba(0, 12, 32, 0.4)';
  ctx.fillText(player.number, fx + 150, 296);
  ctx.fillStyle = '#fecb00';
  ctx.fillText(player.number, fx + 146, 292);

  ctx.font = '800 44px "Inter", sans-serif';
  ctx.fillStyle = '#fecb00';
  ctx.fillText('STILLEAFFE', fx, 510);
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText('SALES PERFORMANCE', fx, 560);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTorsoGeometry(): THREE.BufferGeometry {
  const segX = 36;
  const segY = 32;
  const height = 1.62;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rings = segY + 1;
  const cols = segX * 2;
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
      if (k === segX) continue;
      const a = iy * rowLen + k;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      // Counter-clockwise outward winding from outside the torso
      indices.push(a, d, b, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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
                    STILLEAFFE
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredUser, setHoveredUser] = useState<JerseyPlayer['username'] | null>(null);
  const [showFront, setShowFront] = useState(false);
  const [autoSpin, setAutoSpin] = useState(false);
  const [webglOk, setWebglOk] = useState(true);

  const stateRef = useRef({
    selectedUser,
    hoveredUser,
    showFront,
    autoSpin,
    reducedMotion,
    onSelectUser,
  });
  stateRef.current = {
    selectedUser,
    hoveredUser,
    showFront,
    autoSpin,
    reducedMotion,
    onSelectUser,
  };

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

      const width = Math.max(240, container.clientWidth || 540);
      const height = Math.max(180, container.clientHeight || 340);

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog('#07090d', 5.4, 11.5);

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
      camera.position.set(0, 0.15, 4.7);
      renderer.setSize(width, height, false);

      // Studio lighting
      scene.add(new THREE.AmbientLight('#dbeafe', 0.78));
      scene.add(new THREE.HemisphereLight('#e0f2fe', '#05080f', 0.85));

      const dirLight = new THREE.DirectionalLight('#ffffff', 1.75);
      dirLight.position.set(1.5, 4.2, 4.5);
      scene.add(dirLight);

      const emeraldRim = new THREE.PointLight('#34d399', 4.6, 9);
      emeraldRim.position.set(-3.2, 1.4, -1.8);
      scene.add(emeraldRim);

      const goldRim = new THREE.PointLight('#fecb00', 4.2, 9);
      goldRim.position.set(3.2, 1.4, -1.8);
      scene.add(goldRim);

      const skyUnder = new THREE.PointLight('#38bdf8', 1.7, 7);
      skyUnder.position.set(0, -1.8, 2.4);
      scene.add(skyUnder);

      // Shared geometries & materials
      const torsoGeo = track(createTorsoGeometry());
      const bumpMap = track(createFabricBumpTexture());
      const floorTex = track(createFloorGlowTexture());

      const floorPlane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(5.8, 3.2)),
        track(
          new THREE.MeshBasicMaterial({
            map: floorTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.85,
          }),
        ),
      );
      floorPlane.position.set(0, -1.12, -0.1);
      floorPlane.rotation.x = -Math.PI / 2;
      scene.add(floorPlane);

      const sleeveMat = track(
        new THREE.MeshStandardMaterial({
          color: '#004793',
          bumpMap,
          bumpScale: 0.012,
          roughness: 0.76,
          metalness: 0.07,
        }),
      );
      const cuffMat = track(
        new THREE.MeshStandardMaterial({
          color: '#fecb00',
          roughness: 0.6,
          metalness: 0.12,
        }),
      );
      const collarGeo = track(new THREE.TorusGeometry(0.215, 0.036, 16, 40));
      const shoulderGeo = track(new THREE.SphereGeometry(0.175, 20, 20));
      const sleeveGeo = track(new THREE.CylinderGeometry(0.17, 0.145, 0.52, 24));
      const cuffGeo = track(new THREE.CylinderGeometry(0.147, 0.149, 0.055, 24));
      const ringGeo = track(new THREE.RingGeometry(0.42, 0.56, 48));

      const rayTargets: THREE.Object3D[] = [];
      const jerseyObjects = JERSEY_LAYOUT.map((cfg) => {
        const group = new THREE.Group();
        group.position.set(...cfg.position);
        group.rotation.y = cfg.baseRotationY;
        group.scale.setScalar(cfg.scale);

        const tex = track(createJerseyTexture(cfg.player));
        const torsoMat = track(
          new THREE.MeshStandardMaterial({
            map: tex,
            bumpMap,
            bumpScale: 0.015,
            roughness: 0.72,
            metalness: 0.08,
            emissive: new THREE.Color('#000000'),
            emissiveIntensity: 0,
          }),
        );

        const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
        torsoMesh.userData.username = cfg.player.username;
        group.add(torsoMesh);
        rayTargets.push(torsoMesh);

        const collar = new THREE.Mesh(collarGeo, cuffMat);
        collar.position.set(0, 0.77, 0.01);
        collar.rotation.set(Math.PI / 2 - 0.1, 0, 0);
        group.add(collar);

        for (const sign of [-1, 1] as const) {
          const cap = new THREE.Mesh(shoulderGeo, sleeveMat);
          cap.position.set(sign * 0.49, 0.56, 0);
          cap.scale.set(1.05, 0.92, 0.88);
          group.add(cap);

          const sleeveGroup = new THREE.Group();
          sleeveGroup.position.set(sign * 0.64, 0.43, 0);
          sleeveGroup.rotation.z = -sign * 0.62;
          const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
          sleeve.userData.username = cfg.player.username;
          rayTargets.push(sleeve);
          const cuff = new THREE.Mesh(cuffGeo, cuffMat);
          cuff.position.y = -0.24;
          sleeveGroup.add(sleeve, cuff);
          group.add(sleeveGroup);
        }

        const ringMat = track(
          new THREE.MeshBasicMaterial({
            color: '#34d399',
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
          }),
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(0, -0.96, 0);
        ring.rotation.x = -Math.PI / 2;
        ring.visible = false;
        group.add(ring);

        scene.add(group);
        return { cfg, group, torsoMat, ring, ringMat };
      });

      // Pointer & raycaster interaction
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2(0, 0);
      let pointerPx = { x: 0, y: 0 };
      let downPx = { x: 0, y: 0 };
      let isDragging = false;
      let dragSpin = 0;

      const updatePointer = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const pickJersey = (): JerseyPlayer['username'] | null => {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(rayTargets, false);
        const hitUser = hits[0]?.object?.userData?.username as JerseyPlayer['username'] | undefined;
        return hitUser || null;
      };

      const onPointerDown = (e: PointerEvent) => {
        isDragging = true;
        pointerPx = { x: e.clientX, y: e.clientY };
        downPx = { x: e.clientX, y: e.clientY };
        updatePointer(e.clientX, e.clientY);
      };

      const onPointerMove = (e: PointerEvent) => {
        updatePointer(e.clientX, e.clientY);
        if (isDragging) {
          const dx = e.clientX - pointerPx.x;
          pointerPx = { x: e.clientX, y: e.clientY };
          dragSpin = Math.max(-3.6, Math.min(3.8, dragSpin + dx * 0.012));
          renderer.domElement.style.cursor = 'grabbing';
          return;
        }
        const hit = pickJersey();
        setHoveredUser(hit);
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!isDragging) return;
        isDragging = false;
        const moved = Math.hypot(e.clientX - downPx.x, e.clientY - downPx.y);
        if (moved < 6) {
          updatePointer(e.clientX, e.clientY);
          const hit = pickJersey();
          if (hit) stateRef.current.onSelectUser(hit);
        }
        renderer.domElement.style.cursor = 'grab';
      };

      const onPointerLeave = () => {
        isDragging = false;
        setHoveredUser(null);
        renderer.domElement.style.cursor = 'auto';
      };

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setWebglOk(false);
      };

      const dom = renderer.domElement;
      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointerleave', onPointerLeave);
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

        const st = stateRef.current;
        const restAngle = st.showFront ? Math.PI : 0;
        if (!isDragging && !st.autoSpin && Math.abs(dragSpin - restAngle) > 0.001) {
          dragSpin = THREE.MathUtils.lerp(dragSpin, restAngle, Math.min(1, delta * 3.8));
        }

        const lerpAmt = Math.min(1, delta * 6.5);
        for (const item of jerseyObjects) {
          const { cfg, group, torsoMat, ring, ringMat } = item;
          const selected = st.selectedUser === cfg.player.username;
          const hovered = st.hoveredUser === cfg.player.username;

          torsoMat.emissive.set(selected ? '#09294d' : '#000000');
          torsoMat.emissiveIntensity = selected ? 0.42 : 0;

          if (selected || hovered) {
            ring.visible = true;
            ringMat.color.set(selected ? '#34d399' : '#fecb00');
            ringMat.opacity = selected ? 0.48 : 0.34;
          } else {
            ring.visible = false;
          }

          const targetScale = cfg.scale * (hovered || selected ? 1.08 : 1);
          const targetZ = cfg.position[2] + (selected ? 0.38 : hovered ? 0.24 : 0);
          const targetY =
            cfg.position[1] + (st.reducedMotion ? 0 : Math.sin(t * 1.15 + cfg.phase) * 0.055);
          const autoAngle = st.autoSpin && !st.reducedMotion ? t * 0.72 : 0;
          const targetRotY =
            cfg.baseRotationY +
            dragSpin +
            autoAngle +
            (st.reducedMotion ? 0 : pointerNdc.x * 0.14 + Math.sin(t * 0.65 + cfg.phase) * 0.04) +
            (hovered ? 0.08 : 0);
          const targetRotX = st.reducedMotion ? 0 : -pointerNdc.y * 0.06;

          group.position.x = THREE.MathUtils.lerp(group.position.x, cfg.position[0], lerpAmt);
          group.position.y = THREE.MathUtils.lerp(group.position.y, targetY, lerpAmt);
          group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, lerpAmt);
          group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetRotY, lerpAmt);
          group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetRotX, lerpAmt);
          const s = THREE.MathUtils.lerp(group.scale.x, targetScale, lerpAmt);
          group.scale.setScalar(s);
        }

        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(tick);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro?.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointerleave', onPointerLeave);
        dom.removeEventListener('webglcontextlost', onContextLost);
        for (const d of disposables) d.dispose();
        renderer.dispose();
        if (dom.parentNode === container) container.removeChild(dom);
      };
    } catch {
      for (const d of disposables) d.dispose();
      renderer.dispose();
      setWebglOk(false);
    }
  }, []);

  return (
    <div className="login-jerseys-wrap">
      <div
        className="login-jerseys-canvas"
        aria-label="Interaktiva 3D-Sverigetröjor för Fredland, Stille och Andreen"
      >
        {webglOk ? (
          <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
        ) : (
          <JerseySvgFallback selectedUser={selectedUser} showFront={showFront} onSelect={onSelectUser} />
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
