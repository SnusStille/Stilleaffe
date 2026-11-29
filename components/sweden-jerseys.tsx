'use client';

type JerseyProps = {
  name: string;
  number: string;
  tagline: string;
  featured?: boolean;
};

function Jersey({ name, number, tagline, featured }: JerseyProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        transform: featured ? 'translateY(-10px) scale(1.04)' : 'none',
        transition: 'transform 0.3s ease',
      }}
    >
      <svg
        viewBox="0 0 220 250"
        style={{
          width: featured ? 'clamp(130px, 16vw, 185px)' : 'clamp(115px, 14vw, 165px)',
          height: 'auto',
          filter: 'drop-shadow(0 24px 48px rgba(0, 0, 0, 0.75))',
        }}
        aria-label={`Sverigetröja ${name} nummer ${number}`}
      >
        <defs>
          <linearGradient id={`swe-gold-${name}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
          <linearGradient id={`swe-blue-${name}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1d4ed8" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* Jersey silhouette (back view) */}
        <path
          d="M65 20 L88 12 Q110 26 132 12 L155 20 L205 56 L186 102 L162 88 L162 232 Q110 242 58 232 L58 88 L34 102 L15 56 Z"
          fill={`url(#swe-gold-${name})`}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="2"
        />

        {/* Collar & sleeve trim in Sweden blue */}
        <path
          d="M88 12 Q110 28 132 12"
          fill="none"
          stroke={`url(#swe-blue-${name})`}
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path d="M15 56 L34 102" stroke="#1e3a8a" strokeWidth="6" strokeLinecap="round" />
        <path d="M205 56 L186 102" stroke="#1e3a8a" strokeWidth="6" strokeLinecap="round" />

        {/* Subtle vertical stripe */}
        <rect x="106" y="34" width="8" height="196" fill="rgba(30, 58, 138, 0.14)" rx="4" />

        {/* Player Name */}
        <text
          x="110"
          y="78"
          textAnchor="middle"
          fill="#0f172a"
          fontSize="17"
          fontWeight="800"
          letterSpacing="2"
          fontFamily="Inter, system-ui, sans-serif"
        >
          {name}
        </text>

        {/* Player Number */}
        <text
          x="110"
          y="175"
          textAnchor="middle"
          fill="#0f172a"
          fontSize="82"
          fontWeight="900"
          letterSpacing="-3"
          fontFamily="Inter, system-ui, sans-serif"
        >
          {number}
        </text>
      </svg>

      <div
        style={{
          fontSize: 11.5,
          fontWeight: 500,
          color: 'rgba(250, 250, 250, 0.72)',
          background: 'rgba(9, 9, 11, 0.65)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          padding: '4px 10px',
          borderRadius: 999,
          backdropFilter: 'blur(8px)',
          whiteSpace: 'nowrap',
        }}
      >
        {tagline}
      </div>
    </div>
  );
}

export function SwedenJerseysBackdrop() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        background:
          'radial-gradient(900px 500px at 50% 35%, rgba(250, 204, 21, 0.10), transparent 65%), radial-gradient(900px 600px at 50% 80%, rgba(29, 78, 216, 0.14), transparent 70%), #07090c',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: 'clamp(14px, 3vw, 44px)',
          opacity: 0.42,
          padding: '0 16px',
          transform: 'translateY(-18px)',
        }}
      >
        <Jersey name="FREDLAND" number="7" tagline="Chefen · Taktik &amp; Tryck" />
        <Jersey name="STILLE" number="10" tagline="Säljmaskinen · Alltid på hugget" featured />
        <Jersey name="ANDREEN" number="9" tagline="Chefen · Avslut &amp; Tempo" />
      </div>
    </div>
  );
}
