'use client';

/**
 * Lightweight SVG Telemetry Ring (replaces heavy Three.js WebGL astrolabe).
 * Zero WebGL context, zero animation frames, crisp at every DPI.
 */
export function TelemetryCore3D({
  quiet = false,
  score = 75,
  size = 148,
  className = '',
}: {
  quiet?: boolean;
  score?: number;
  size?: number;
  interactive?: boolean;
  className?: string;
}) {
  const clampedScore = Math.max(0, Math.min(120, Number(score || 0)));
  const goalHit = clampedScore >= 100;
  const ringPct = Math.min(100, clampedScore);
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - ringPct / 100);
  const accent = goalHit ? '#34d399' : '#55dde0';
  const accentSoft = goalHit ? 'rgba(52, 211, 153, 0.22)' : 'rgba(85, 221, 224, 0.22)';

  return (
    <div
      className={`command-orb-wrap telemetry-core-wrap${goalHit ? ' goal-hit' : ''}${quiet ? ' is-quiet' : ''} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg className="command-orb-svg" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="44" stroke="rgba(148, 163, 184, 0.14)" strokeWidth="1" />
        <circle cx="50" cy="50" r={r} stroke="rgba(148, 163, 184, 0.14)" strokeWidth="4.5" />
        <circle
          cx="50"
          cy="50"
          r={r}
          stroke={accent}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
        />
        <circle cx="50" cy="50" r="22" stroke={accentSoft} strokeWidth="1.2" strokeDasharray="3 4" />
        <polygon points="50,35 62,50 50,65 38,50" stroke={accent} strokeWidth="1.35" fill={accentSoft} />
        <circle cx="50" cy="50" r="2.8" fill={accent} />
      </svg>
    </div>
  );
}
