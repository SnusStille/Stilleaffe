'use client';

import { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Inspirerad av WebGL GLSL 3D simplex-noise aurora: flytande norrsken i emerald, isblå och djup obsidian.
const FRAGMENT_SHADER = `
precision mediump float;
uniform vec2 u_resolution;
uniform float u_time;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = u_time * 0.085;
  float n1 = snoise(vec3(p * 1.15 + vec2(0.0, t * 0.35), t));
  float n2 = snoise(vec3(p * 1.9 + vec2(n1 * 0.45, -t * 0.2), t * 1.15 + 7.2));
  float wave = smoothstep(-0.35, 0.85, n1 * 0.6 + n2 * 0.4);

  // Subtil norrskensmask — topp och högra kanten, mjukt tonad in i obsidian-bakgrunden
  float topMask = smoothstep(0.0, 0.92, uv.y) * 0.85 + 0.15;
  vec3 base = vec3(0.016, 0.024, 0.043);
  vec3 emerald = vec3(0.04, 0.32, 0.25);
  vec3 arctic = vec3(0.04, 0.25, 0.42);
  vec3 plum = vec3(0.16, 0.11, 0.32);

  vec3 aurora = mix(emerald, arctic, smoothstep(-0.5, 0.6, n2));
  aurora = mix(aurora, plum, smoothstep(0.25, 0.9, -n1) * 0.45);

  vec3 col = mix(base, base + aurora * 0.48, wave * topMask);
  gl_FragColor = vec4(col, 0.58);
}
`;

export function PlatinumAurora({ active = true }: { active?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    } catch {
      return;
    }
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl!.createShader(type);
      if (!sh) return null;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(prog, 'u_resolution');
    const timeLoc = gl.getUniformLocation(prog, 'u_time');

    const resize = () => {
      if (!canvas || !gl) return;
      // Lättviktsupplösning: håller CPU/GPU låg även på MacBook Air & mobil
      const scale = Math.min(window.devicePixelRatio || 1, 1) * 0.65;
      const w = Math.max(320, Math.floor(window.innerWidth * scale));
      const h = Math.max(240, Math.floor(window.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastDraw = 0;
    const start = performance.now();

    const frame = (now: number) => {
      raf = window.requestAnimationFrame(frame);
      if (document.hidden || now - lastDraw < 34) return; // ~30 fps cap
      lastDraw = now;
      if (!gl || !canvas) return;
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    raf = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      try {
        gl?.deleteBuffer(buf);
        gl?.deleteProgram(prog);
        gl?.deleteShader(vs);
        gl?.deleteShader(fs);
      } catch {}
    };
  }, [active]);

  if (!active) return null;

  return <canvas ref={canvasRef} className="platinum-aurora-canvas" aria-hidden="true" />;
}

/**
 * Unik 3D-spatial detalj (Three.js kristallinsk kärna med automatisk SVG-fallback)
 * för AI Coach & Platinum-upplevelsen. Håller låg GPU-kostnad.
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
        const size = 132;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(size, size);
        renderer.domElement.className = 'ai-prism-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);
        setWebglReady(true);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
        camera.position.set(0, 0, 4.1);

        const group = new THREE.Group();
        scene.add(group);

        const outerGeo = new THREE.IcosahedronGeometry(1.12, 0);
        const wireGeo = new THREE.WireframeGeometry(outerGeo);
        const wireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
        const wire = new THREE.LineSegments(wireGeo, wireMat);
        group.add(wire);

        const innerGeo = new THREE.OctahedronGeometry(0.68, 0);
        const innerMat = new THREE.MeshBasicMaterial({ color: 0x10b981, wireframe: true, transparent: true, opacity: 0.72 });
        const inner = new THREE.Mesh(innerGeo, innerMat);
        group.add(inner);

        const ringGeo = new THREE.TorusGeometry(1.42, 0.016, 12, 64);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.32 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2.6;
        group.add(ring);

        let t = 0;
        let last = 0;
        const tick = (now: number) => {
          raf = window.requestAnimationFrame(tick);
          if (document.hidden || now - last < 33) return;
          last = now;
          t += 0.018;
          wire.rotation.y = t * 0.7;
          wire.rotation.x = Math.sin(t * 0.4) * 0.25;
          inner.rotation.y = -t * 1.05;
          inner.rotation.z = t * 0.5;
          ring.rotation.z = t * 0.35;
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
      <div ref={hostRef} className="ai-prism-host">
        {!webglReady && (
          <svg viewBox="0 0 120 120" width="116" height="116" className="ai-prism-svg">
            <defs>
              <linearGradient id="prismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="46" fill="none" stroke="url(#prismGrad)" strokeOpacity="0.28" strokeWidth="1.2" strokeDasharray="4 4" />
            <polygon points="60,18 96,42 84,88 36,88 24,42" fill="rgba(16,185,129,0.08)" stroke="url(#prismGrad)" strokeWidth="1.4" />
            <polygon points="60,32 82,58 60,86 38,58" fill="rgba(56,189,248,0.08)" stroke="#38bdf8" strokeWidth="1.1" />
          </svg>
        )}
      </div>
    </div>
  );
}
