'use client';

import { useEffect, useRef } from 'react';
import { useOptionalMusicPlayer } from './music-player-provider';

export function AudioVisualizer({
  reducedMotion = false,
  accentHex = '#55DDE0',
}: {
  reducedMotion?: boolean;
  accentHex?: string;
}) {
  const player = useOptionalMusicPlayer();
  const isPlaying = player?.isPlaying ?? false;
  const muted = player?.muted ?? false;
  const readAudioLevels = player?.readAudioLevels;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;

    const renderFrame = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 110;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const levels = readAudioLevels
        ? readAudioLevels()
        : { bass: 0, mid: 0, treble: 0, overall: 0, bins: new Array(32).fill(0) };
      const bins = levels.bins;
      const barCount = bins.length;
      const midY = h * 0.52;

      // Baslinje — tunn stilren horisontlinje
      ctx.strokeStyle = 'rgba(85, 221, 224, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      // Symmetrisk ljudvåg & diskreta frekvensstaplar
      const activeSignal = isPlaying && !muted && !reducedMotion;
      const slotW = w / (barCount * 2);

      for (let i = 0; i < barCount; i++) {
        const energy = activeSignal ? Math.max(0.03, bins[i] || 0) : 0.03;
        const barH = energy * (h * 0.42);
        const alpha = activeSignal ? 0.2 + energy * 0.72 : 0.14;
        const xRight = w / 2 + i * slotW + 2;
        const xLeft = w / 2 - (i + 1) * slotW - 2;
        const bw = Math.max(2, slotW - 4);

        ctx.fillStyle = `rgba(85, 221, 224, ${alpha.toFixed(3)})`;
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(xRight, midY - barH, bw, barH * 2, 2);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(xLeft, midY - barH, bw, barH * 2, 2);
          ctx.fill();
        } else {
          ctx.fillRect(xRight, midY - barH, bw, barH * 2);
          ctx.fillRect(xLeft, midY - barH, bw, barH * 2);
        }
      }

      // Diskret basreaktiv aura bakom visualiseringen (aldrig disco)
      if (glowRef.current) {
        const bassScale = activeSignal ? 1 + levels.bass * 0.28 : 1;
        const bassOpacity = activeSignal ? 0.12 + levels.bass * 0.42 : 0.08;
        glowRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${bassScale.toFixed(3)})`;
        glowRef.current.style.opacity = bassOpacity.toFixed(3);
      }

      if (activeSignal) {
        raf = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    if (isPlaying && !muted && !reducedMotion) {
      raf = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [isPlaying, muted, reducedMotion, readAudioLevels, accentHex]);

  return (
    <div className="mot-viz-wrap" aria-hidden="true">
      <div
        ref={glowRef}
        className="mot-viz-glow"
        style={{ background: `radial-gradient(circle, ${accentHex}44 0%, transparent 70%)` }}
      />
      <canvas ref={canvasRef} className="mot-viz-canvas" />
    </div>
  );
}
