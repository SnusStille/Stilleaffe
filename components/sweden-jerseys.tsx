'use client';

type JerseyProps = {
  name: string;
  number: string;
  featured?: boolean;
};

function Jersey({ name, number, featured }: JerseyProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        transform: featured ? 'translateY(-10px) scale(1.06)' : 'none',
        transition: 'transform 0.3s ease',
      }}
    >
      <svg
        viewBox="0 0 220 250"
        style={{
          width: featured ? 'clamp(108px, 12vw, 152px)' : 'clamp(92px, 10.5vw, 132px)',
          height: 'auto',
          filter: featured
            ? 'drop-shadow(0 24px 44px rgba(52, 211, 153, 0.16)) drop-shadow(0 18px 34px rgba(0, 0, 0, 0.8))'
            : 'drop-shadow(0 20px 36px rgba(0, 0, 0, 0.78))',
        }}
        aria-label={`Sverigetröja ${name} nummer ${number}`}
      >
        <defs>
          <linearGradient id={`swe-gold-${name}`} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
          <linearGradient id={`swe-blue-${name}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        <path
          d="M65 20 L88 12 Q110 26 132 12 L155 20 L205 56 L186 102 L162 88 L162 232 Q110 242 58 232 L58 88 L34 102 L15 56 Z"
          fill={`url(#swe-gold-${name})`}
          stroke={featured ? 'rgba(52, 211, 153, 0.45)' : 'rgba(255,255,255,0.22)'}
          strokeWidth="2.2"
        />
        <path
          d="M88 12 Q110 28 132 12"
          fill="none"
          stroke={`url(#swe-blue-${name})`}
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path d="M15 56 L34 102" stroke="#1e3a8a" strokeWidth="6" strokeLinecap="round" />
        <path d="M205 56 L186 102" stroke="#1e3a8a" strokeWidth="6" strokeLinecap="round" />
        <rect x="106" y="34" width="8" height="196" fill="rgba(30, 58, 138, 0.14)" rx="4" />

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
    </div>
  );
}

export function SwedenJerseysBackdrop() {
  return (
    <div
      aria-hidden="true"
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        gap: 'clamp(12px, 2vw, 28px)',
        padding: '12px 0',
      }}
    >
      <Jersey name="FREDLAND" number="7" />
      <Jersey name="STILLE" number="10" featured />
      <Jersey name="ANDREEN" number="9" />
    </div>
  );
}
