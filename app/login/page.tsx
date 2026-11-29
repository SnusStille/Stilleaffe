'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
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

const PARTICLES = [
  { top: '14%', left: '16%', dx: '26px', dy: '-34px', dur: '17s', delay: '0s' },
  { top: '24%', left: '78%', dx: '-22px', dy: '-28px', dur: '21s', delay: '-4s' },
  { top: '62%', left: '12%', dx: '18px', dy: '-40px', dur: '19s', delay: '-7s' },
  { top: '76%', left: '84%', dx: '-30px', dy: '-22px', dur: '23s', delay: '-2s' },
  { top: '42%', left: '90%', dx: '-18px', dy: '-30px', dur: '16s', delay: '-5s' },
  { top: '84%', left: '34%', dx: '24px', dy: '-26px', dur: '20s', delay: '-9s' },
  { top: '12%', left: '54%', dx: '-16px', dy: '24px', dur: '22s', delay: '-3s' },
];

const QUICK_ACCOUNTS = [
  { username: 'stille', label: 'Stille', role: 'Säljare' },
  { username: 'affe', label: 'Affe', role: 'Chef' },
  { username: 'fredland', label: 'Fredland', role: 'Chef' },
];

export default function LoginPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; kind?: 'warn' | 'ok' } | null>(null);
  const [shake, setShake] = useState(false);
  const [scene, setScene] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [caps, setCaps] = useState(false);
  const [userReady, setUserReady] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get('e');
    if (e && MSG[e]) setError(MSG[e]);
    try {
      const saved = localStorage.getItem('ll_user');
      if (saved && saved !== 'kvist') setUsername(saved);
    } catch {}
    setUserReady(true);
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const isReduced = !!mq?.matches;
    setReducedMotion(isReduced);
    const desktop = window.matchMedia?.('(min-width: 960px)').matches;
    if (desktop && !isReduced && webglAvailable()) {
      const id = window.setTimeout(() => setScene(true), 450);
      return () => window.clearTimeout(id);
    }
  }, []);

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    if (reducedMotion || !rootRef.current) return;
    const x = `${Math.round(e.clientX)}px`;
    const y = `${Math.round(e.clientY)}px`;
    rootRef.current.style.setProperty('--lx', x);
    rootRef.current.style.setProperty('--ly', y);
  }

  function bad() {
    setShake(true);
    window.setTimeout(() => setShake(false), 480);
  }

  function capsState(e: React.KeyboardEvent<HTMLInputElement> | React.MouseEvent<HTMLInputElement>) {
    const ke = e as React.KeyboardEvent<HTMLInputElement>;
    if (typeof ke.getModifierState === 'function') setCaps(ke.getModifierState('CapsLock'));
  }

  function pickAccount(u: string) {
    setUsername(u);
    setError(null);
    window.setTimeout(() => passwordRef.current?.focus(), 20);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password) {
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
        body: JSON.stringify({ username: cleanUser, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ text: json?.error || 'Fel användarnamn eller lösenord.' });
        bad();
        return;
      }
      try {
        localStorage.setItem('ll_user', cleanUser);
      } catch {}
      router.replace('/');
      router.refresh();
    } catch {
      setError({ text: 'Kunde inte nå servern. Kontrollera anslutningen.' });
      bad();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main ref={rootRef} className="login-root" onPointerMove={onPointerMove}>
      <div className="login-grid-bg" aria-hidden="true" />
      <div className="login-lamp" aria-hidden="true" />

      {!reducedMotion && (
        <div className="login-particles" aria-hidden="true">
          {PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="login-particle"
              style={
                {
                  top: p.top,
                  left: p.left,
                  animationDuration: p.dur,
                  animationDelay: p.delay,
                  '--dx': p.dx,
                  '--dy': p.dy,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {scene && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.45 }}>
          <SceneBoundary fallback={null}>
            <LoginScene />
          </SceneBoundary>
        </div>
      )}

      <div className="login-wrap">
        <div className="login-header">
          <div className="login-badge">
            <span className="login-badge-dot" aria-hidden="true" />
            Label Lab · Sales Command Center
          </div>
          <BrandLockup markSize={40} />
          <p style={{ color: '#a1a1aa', fontSize: 13.5, margin: 0, maxWidth: 460 }}>
            Realtidsöversikt, måltakt och säljanalys för Vipo-teamet — byggd för fokus.
          </p>
        </div>

        <div className="login-grid">
          {/* Left: Team Showcase Panel */}
          <section className="login-showcase" aria-label="Team Label Lab">
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div className="sa-label" style={{ color: '#34d399', marginBottom: 6 }}>
                ACTIVE ROSTER · ONE TARGET
              </div>
              <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: '#fafafa' }}>
                Affe · Fredland · Stille
              </h1>
              <p style={{ fontSize: 13, color: '#a1a1aa', marginTop: 4 }}>
                Brandkollen &amp; Konsumentkollen · Road to 100K TB
              </p>
            </div>

            <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'center', padding: '6px 0' }}>
              <SwedenJerseysBackdrop />
            </div>

            <div className="login-pillars" style={{ position: 'relative', zIndex: 1 }}>
              <div className="login-pillar">
                <b>Dag till År</b>
                <span>6 tidsperioder</span>
              </div>
              <div className="login-pillar">
                <b>Ärliga KPI:er</b>
                <span>Aldrig fejkade nollor</span>
              </div>
              <div className="login-pillar">
                <b>AI &amp; Takt</b>
                <span>Live coach-stöd</span>
              </div>
            </div>
          </section>

          {/* Right: Obsidian Frosted Glass Auth Card */}
          <section className={`login-card ${shake ? 'shake' : ''}`} aria-label="Inloggning">
            <div className="eyebrow mint">SÄKER INLOGGNING</div>
            <h2>Välkommen tillbaka</h2>
            <p className="sub">Välj konto eller skriv användarnamn för att fortsätta.</p>

            <div className="login-quick-users" role="group" aria-label="Snabbval av konto">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  className={`login-user-pill ${username === acc.username ? 'on' : ''}`}
                  onClick={() => pickAccount(acc.username)}
                  disabled={busy}
                >
                  <b>{acc.label}</b>
                  <span>{acc.role}</span>
                </button>
              ))}
            </div>

            {error && (
              <div className={`auth-alert ${error.kind === 'ok' ? 'ok' : ''}`} role="alert" style={{ marginBottom: 16 }}>
                <Icon name={error.kind === 'ok' ? 'check-circle' : 'alert-circle'} size={15} />
                <span>{error.text}</span>
              </div>
            )}

            <form onSubmit={onSubmit} noValidate>
              <div className="auth-field">
                <label className="label" htmlFor="username">Användarnamn</label>
                <div className="input-group">
                  <span className="input-icon">
                    <Icon name="user" size={15} />
                  </span>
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
                    placeholder="t.ex. stille, affe eller fredland"
                    disabled={busy || !userReady}
                  />
                </div>
              </div>

              <div className="auth-field">
                <label className="label" htmlFor="password">Lösenord</label>
                <div className="input-group">
                  <span className="input-icon">
                    <Icon name="lock" size={15} />
                  </span>
                  <input
                    ref={passwordRef}
                    id="password"
                    name="password"
                    className="input has-icon"
                    style={{ paddingRight: 42 }}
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
                  <button
                    type="button"
                    className="toggle"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? 'Dölj lösenord' : 'Visa lösenord'}
                    tabIndex={0}
                  >
                    <Icon name={show ? 'eye-off' : 'eye'} size={16} />
                  </button>
                </div>
                {caps && (
                  <div id="caps-warn" className="caps-warn" role="status">
                    <Icon name="alert" size={13} /> Caps Lock är påslaget.
                  </div>
                )}
              </div>

              <button
                className="btn btn-primary btn-lg btn-block"
                type="submit"
                disabled={busy}
                style={{
                  marginTop: 8,
                  height: 46,
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #34d399, #10b981)',
                  color: '#041f17',
                  fontWeight: 700,
                  border: 'none',
                  boxShadow: '0 12px 30px -10px rgba(16, 185, 129, 0.5)',
                }}
              >
                {busy ? (
                  <>
                    <span
                      className="spin"
                      aria-hidden="true"
                      style={{
                        width: 14,
                        height: 14,
                        border: '2px solid rgba(4,31,23,.28)',
                        borderTopColor: '#041f17',
                        borderRadius: '50%',
                        display: 'inline-block',
                        animation: 'spin 0.7s linear infinite',
                      }}
                    />
                    Loggar in…
                  </>
                ) : (
                  <>
                    Logga in <Icon name="arrow-right" size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="auth-note" style={{ marginTop: 18 }}>
              <b>Säker session:</b> Roll och åtkomst verifieras server-side med krypterad HttpOnly-cookie (12 h).
              Glömt lösenordet? Kontakta Affe eller Fredland.
            </div>
          </section>
        </div>

        <footer style={{ fontSize: 12, color: '#71717a', textAlign: 'center' }}>
          Label Lab · Partner till ViPo Säkerhetstjänster · {new Date().getFullYear()}
        </footer>
      </div>

      <style jsx global>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </main>
  );
}
