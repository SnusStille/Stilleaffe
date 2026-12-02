'use client';

import React, { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('StilleAffe global error:', error);
  }, [error]);

  return (
    <html lang="sv" style={{ colorScheme: 'dark' }}>
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          background: '#07080b',
          color: '#f4f6fb',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            padding: 28,
            borderRadius: 16,
            background: '#0d1118',
            border: '1px solid rgba(255,255,255,0.09)',
            display: 'grid',
            gap: 14,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: '#f87171', textTransform: 'uppercase' }}>
            StilleAffe · Systemfel
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
            Något gick fel vid laddning
          </h1>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 14, lineHeight: 1.5 }}>
            Ladda om sidan för att fortsätta. Om problemet kvarstår kan du logga in på nytt.
          </p>
          {error?.message && (
            <code
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                fontSize: 12,
                color: '#cbd5e1',
                wordBreak: 'break-word',
              }}
            >
              {error.message}
            </code>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                padding: '10px 16px',
                borderRadius: 10,
                border: 'none',
                background: '#34d399',
                color: '#032016',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Ladda om
            </button>
            <a
              href="/login"
              style={{
                padding: '10px 16px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#e2e8f0',
                textDecoration: 'none',
                fontWeight: 600,
              }}
            >
              Till inloggning
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
