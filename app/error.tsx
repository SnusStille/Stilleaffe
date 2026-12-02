'use client';

import React, { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('StilleAffe route error:', error);
  }, [error]);

  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        color: '#f4f6fb',
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: 460,
          width: '100%',
          padding: 28,
          display: 'grid',
          gap: 14,
          textAlign: 'left',
        }}
      >
        <div className="eyebrow" style={{ color: '#f87171' }}>
          Tillfälligt visningsfel
        </div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
          Kunde inte ladda sidan just nu
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
          Ett oväntat klientfel inträffade. Klicka nedan för att ladda om vyn eller gå tillbaka till startsidan.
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
          <button type="button" className="btn btn-primary" onClick={() => reset()}>
            Försök igen
          </button>
          <a className="btn btn-ghost" href="/login">
            Till inloggning
          </a>
        </div>
      </div>
    </main>
  );
}
