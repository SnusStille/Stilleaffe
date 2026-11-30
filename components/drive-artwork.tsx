'use client';

import type { DriveTrack } from '@/lib/drive-album';

export function DriveArtwork({
  track,
  size = 56,
  playing = false,
}: {
  track: DriveTrack;
  size?: number;
  playing?: boolean;
}) {
  const uid = `art-${track.id}-${size}`;
  const accent = track.accentHex;
  const num = String(track.number).padStart(2, '0');

  return (
    <div
      className={`drive-art ${playing ? 'is-playing' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" width={size} height={size} style={{ display: 'block', borderRadius: Math.max(8, Math.round(size * 0.18)) }}>
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#09101A" />
            <stop offset="55%" stopColor="#0D1928" />
            <stop offset="100%" stopColor="#070A10" />
          </linearGradient>
          <radialGradient id={`${uid}-glow`} cx="68%" cy="32%" r="65%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.48" />
            <stop offset="65%" stopColor={accent} stopOpacity="0.08" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="120" height="120" rx="18" fill={`url(#${uid}-bg)`} />
        <rect width="120" height="120" rx="18" fill={`url(#${uid}-glow)`} />

        {/* Unique architectural geometry per track */}
        {track.number % 4 === 1 && (
          <>
            <circle cx="60" cy="60" r="38" fill="none" stroke={accent} strokeOpacity="0.32" strokeWidth="1.5" />
            <circle cx="60" cy="60" r="24" fill="none" stroke="#EAF2F4" strokeOpacity="0.2" strokeWidth="1" strokeDasharray="4 4" />
            <path d="M24 84 L54 44 L72 62 L98 30" fill="none" stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {track.number % 4 === 2 && (
          <>
            <path d="M16 78 Q42 36 62 60 T106 34" fill="none" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M16 90 Q46 52 66 72 T106 50" fill="none" stroke="#EAF2F4" strokeOpacity="0.28" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="88" cy="34" r="7" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.4" />
          </>
        )}
        {track.number % 4 === 3 && (
          <>
            <polygon points="60,20 96,86 24,86" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.55" />
            <polygon points="60,36 82,78 38,78" fill={accent} fillOpacity="0.12" stroke="#EAF2F4" strokeOpacity="0.28" strokeWidth="1" />
            <line x1="20" y1="60" x2="100" y2="60" stroke={accent} strokeOpacity="0.25" strokeWidth="1" />
          </>
        )}
        {track.number % 4 === 0 && (
          <>
            {[0, 1, 2, 3, 4, 5].map((bar) => (
              <rect
                key={bar}
                x={24 + bar * 13}
                y={82 - ((bar * 17 + track.number * 7) % 44) - 12}
                width="7"
                height={((bar * 17 + track.number * 7) % 44) + 12}
                rx="3.5"
                fill={bar % 2 === 0 ? accent : '#CBD5E1'}
                fillOpacity={bar % 2 === 0 ? 0.72 : 0.28}
              />
            ))}
          </>
        )}

        <rect width="119" height="119" x="0.5" y="0.5" rx="18" fill="none" stroke="rgba(255,255,255,0.12)" />
        <text
          x="12"
          y="23"
          fill="#EAF2F4"
          fillOpacity="0.72"
          fontSize="11"
          fontWeight="700"
          letterSpacing="0.08em"
          fontFamily="ui-monospace, monospace"
        >
          {num}
        </text>
      </svg>
    </div>
  );
}
