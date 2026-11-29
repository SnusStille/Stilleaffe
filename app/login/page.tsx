'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { BrandLockup } from '@/components/brand';
import { Icon } from '@/components/icons';
import { SceneBoundary, webglAvailable } from '@/components/three/scene-boundary';

import { SwedenJerseysBackdrop } from '@/components/sweden-jerseys';

const LoginScene = dynamic(() => import('@/components/three/login-scene'), {
  ssr: false,
  loading: () => null,
});

const MSG: Record<string, { text: string; kind?: 'warn' | 'ok' }> = {
  session: { text: 'Sessionen har gått ut. Logga in igen.' },
  logged_out: { text: 'Du är nu utloggad.', kind: 'ok' },
  server: { text: 'Serverfel – försök igen om en stund.' },
};

function Orb() {
  return (
    <div className="orb-fallback" aria-hidden="true">
      <div className="orb">
        <span className="ll">LL</span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; kind?: 'warn' | 'ok' } | null>(null);
  const [shake, setShake] = useState(false);
  const [scene, setScene] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [caps, setCaps] = useState(false);
  const [userReady, setUserReady] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get('e');
    if (e && MSG[e]) setError(MSG[e]);
    try {
      const saved = localStorage.getItem('ll_user');
      if (saved) setUsername(saved);
    } catch {}
    setUserReady(true);
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    setReduced(!!mq?.matches);
    const desktop = window.matchMedia?.('(min-width: 900px)').matches;
    if (desktop && !mq?.matches && webglAvailable()) {
      const start = () => setScene(true);
      const id = window.setTimeout(start, 500);
      return () => window.clearTimeout(id);
    }
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!username.trim() || !password) {
      setError({ text: 'Ange användarnamn och lösenord.' });
      bad();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ text: json?.error || 'Fel användarnamn eller lösenord.' });
        bad();
        return;
      }
      try { localStorage.setItem('ll_user', username.trim()); } catch {}
      router.replace('/');
      router.refresh();
    } catch {
      setError({ text: 'Kunde inte nå servern. Kontrollera anslutningen.' });
      bad();
    } finally {
      setBusy(false);
    }
  }

  function bad() {
    setShake(true);
    window.setTimeout(() => setShake(false), 480);
  }

  function capsState(e: React.KeyboardEvent<HTMLInputElement> | React.MouseEvent<HTMLInputElement>) {
    const ke = e as React.KeyboardEvent<HTMLInputElement>;
    if (typeof ke.getModifierState === 'function') setCaps(ke.getModifierState('CapsLock'));
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        background: '#09090b',
        overflow: 'hidden',
      }}
    >
      {/* 3D Background */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.7 }}>
        {scene ? (
          <SceneBoundary fallback={<Orb />}>
            <LoginScene />
          </SceneBoundary>
        ) : (
          <Orb />
        )}
      </div>

      {/* Centered Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 920,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 28,
        }}
      >
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <BrandLockup markSize={42} />
          <p style={{ color: 'var(--sa-text-2)', fontSize: 13.5, margin: 0, letterSpacing: '0.02em' }}>
            Sales Intelligence &amp; Command Center
          </p>
        </div>

        <div
          style={{
            width: '100%',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 20,
            alignItems: 'stretch',
          }}
        >
          {/* Left: Sweden Jerseys Showcase */}
          <div
            style={{
              background: 'rgba(17, 17, 20, 0.58)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 20,
              padding: '28px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
            }}
          >
            <SwedenJerseysBackdrop />
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              One Team · One Target
            </div>
          </div>

          {/* Right: Glass Login Card */}
          <div
            className={`auth-card ${shake ? 'shake' : ''}`}
            style={{
              width: '100%',
              maxWidth: '100%',
              background: 'rgba(17, 17, 20, 0.78)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: 20,
              padding: '32px 28px',
              margin: 0,
            }}
          >
            <div className="eyebrow">SÄKER INLOGGNING</div>
            <h2 style={{ marginTop: 6 }}>Välkommen tillbaka</h2>
            <p className="sub">Logga in med dina personliga uppgifter.</p>

          {error && (
            <div className={`auth-alert ${error.kind === 'ok' ? 'ok' : ''}`} role="alert">
              <Icon name={error.kind === 'ok' ? 'check-circle' : 'alert-circle'} size={15} />
              <span>{error.text}</span>
            </div>
          )}

          <form onSubmit={onSubmit} noValidate>
            <div className="auth-field">
              <label className="label" htmlFor="username">Användarnamn</label>
              <div className="input-group">
                <span className="input-icon"><Icon name="user" size={15} /></span>
                <input
                  id="username"
                  name="username"
                  className="input has-icon"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  placeholder="ditt förnamn, t.ex. stille"
                  disabled={busy || !userReady}
                />
              </div>
            </div>
            <div className="auth-field">
              <label className="label" htmlFor="password">Lösenord</label>
              <div className="input-group">
                <span className="input-icon"><Icon name="lock" size={15} /></span>
                <input
                  id="password"
                  name="password"
                  className="input has-icon"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={capsState}
                  onKeyDown={capsState}
                  placeholder="Ditt lösenord"
                  disabled={busy}
                  aria-invalid={!!error && !caps}
                  aria-describedby={caps ? 'caps-warn' : undefined}
                />
                <button type="button" className="toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Dölj lösenord' : 'Visa lösenord'} tabIndex={0}>
                  <Icon name={show ? 'eye-off' : 'eye'} size={16} />
                </button>
              </div>
              {caps && <div id="caps-warn" className="caps-warn" role="status"><Icon name="alert" size={13} /> Caps Lock är påslaget.</div>}
            </div>
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy} style={{ marginTop: 6 }}>
              {busy ? (
                <>
                  <span className="spin" aria-hidden="true" style={{ width: 14, height: 14, border: '2px solid rgba(3,35,29,.3)', borderTopColor: '#03231d', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />
                  Loggar in…
                </>
              ) : (
                <>
                  Logga in <Icon name="arrow-right" size={16} />
                </>
              )}
            </button>
          </form>

          <div className="auth-note">
            <b>Så fungerar det:</b> användarnamnet är ditt förnamn i små bokstäver. Servern hämtar din roll från
            den autentiserade identiteten — den kan inte ändras från webbläsaren. Sessionen är HttpOnly, Secure
            och gäller i 12 timmar. Glömt lösenordet? Hör av dig till ledningen som uppdaterar det.
          </div>

          <div className="auth-foot">
            Label Lab · partner till ViPo Säkerhetstjänster · {new Date().getFullYear()}
          </div>
        </div>
        </div>
      </div>
      <style jsx global>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </main>
  );
}
