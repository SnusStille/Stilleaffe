'use client';

const FLAKES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 19 + 7) % 100}%`,
  delay: `${(i * 0.7) % 8}s`,
  duration: `${10 + (i % 6) * 2}s`,
  size: 2 + (i % 3),
  opacity: 0.15 + (i % 4) * 0.08,
}));

export function AdventSnow() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 1,
        overflow: 'hidden',
      }}
    >
      <style>{`
        @keyframes sa-snow-fall {
          0% { transform: translateY(-10vh) translateX(0); }
          50% { transform: translateY(50vh) translateX(12px); }
          100% { transform: translateY(110vh) translateX(-8px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .sa-flake { animation: none !important; display: none; }
        }
      `}</style>
      {FLAKES.map((f) => (
        <span
          key={f.id}
          className="sa-flake"
          style={{
            position: 'absolute',
            top: 0,
            left: f.left,
            width: f.size,
            height: f.size,
            borderRadius: '50%',
            background: '#fafafa',
            opacity: f.opacity,
            animation: `sa-snow-fall ${f.duration} linear ${f.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
}
