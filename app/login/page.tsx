'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { BrandLockup } from '@/components/brand';
import { SiteFooter } from '@/components/cookie-consent';
import { Icon } from '@/components/icons';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import type { JerseyPlayer } from '@/components/three/sweden-jerseys';

const SwedenJerseysStage = dynamic(
  () => import('@/components/three/sweden-jerseys').then((m) => m.SwedenJerseysStage),
  {
    ssr: false,
    loading: () => <div className="login-jerseys-canvas" aria-hidden="true" />,
  },
);

const MSG: Record<string, { text: string; kind?: 'warn' | 'ok' }> = {
  session: { text: 'Sessionen har gått ut. Logga in igen.' },
  logged_out: { text: 'Du är nu utloggad.', kind: 'ok' },
  server: { text: 'Serverfel – försök igen om en stund.' },
};

export default function LoginPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; kind?: 'warn' | 'ok' } | null>(null);
  const [shake, setShake] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [caps, setCaps] = useState(false);
  const [userReady, setUserReady] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get('e');
    if (e && MSG[e]) setError(MSG[e]);
    try {
      const c = readStoredCookieConsent();
      if (c === null || c.preferences) {
        const saved = localStorage.getItem('ll_user');
        if (saved && saved !== 'kvist') setUsername(saved);
      }
    } catch {}
    setUserReady(true);
    setReducedMotion(!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }, []);

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    if (reducedMotion || !rootRef.current) return;
    rootRef.current.style.setProperty('--lx', `${Math.round(e.clientX)}px`);
    rootRef.current.style.setProperty('--ly', `${Math.round(e.clientY)}px`);
  }

  function onSelectJersey(u: JerseyPlayer['username']) {
    setUsername(u);
    setError(null);
    window.setTimeout(() => pwRef.current?.focus(), 40);
  }

  function bad() {
    setShake(true);
    window.setTimeout(() => setShake(false), 450);
  }

  function capsState(e: React.KeyboardEvent<HTMLInputElement> | React.MouseEvent<HTMLInputElement>) {
    const ke = e as React.KeyboardEvent<HTMLInputElement>;
    if (typeof ke.getModifierState === 'function') setCaps(ke.getModifierState('CapsLock'));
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
        const c = readStoredCookieConsent();
        if (c === null || c.preferences) localStorage.setItem('ll_user', cleanUser);
        else localStorage.removeItem('ll_user');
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

      <div className="login-stage">
        <div className="login-jerseys-col">
          <SwedenJerseysStage
            selectedUser={username}
            onSelectUser={onSelectJersey}
            reducedMotion={reducedMotion}
          />
        </div>

        <div className="login-wrap">
          <BrandLockup markSize={40} />

          <section className={`login-card ${shake ? 'shake' : ''}`} aria-label="Inloggning">
            <span className="ll-kicker aqua" style={{ marginBottom: 10 }}>
              <span className="live-dot aqua" /> Label Lab Workspace
            </span>
            <h1>Logga in</h1>
            <p className="sub">Välj tröja eller ange dina uppgifter för Label Lab.</p>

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
                    placeholder="Användarnamn"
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
                    ref={pwRef}
                    id="password"
                    name="password"
                    className="input has-icon"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={capsState}
                    onKeyDown={capsState}
                    placeholder="Lösenord"
                    disabled={busy}
                    aria-invalid={!!error && !caps}
                    aria-describedby={caps ? 'caps-warn' : undefined}
                  />
                  <button
                    type="button"
                    className="toggle"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? 'Dölj lösenord' : 'Visa lösenord'}
                  >
                    <Icon name={show ? 'eye-off' : 'eye'} size={15} />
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
                style={{ marginTop: 8 }}
              >
                {busy ? 'Loggar in…' : (
                  <>
                    Logga in <Icon name="arrow-right" size={15} />
                  </>
                )}
              </button>
            </form>
          </section>

          <div className="login-meta-foot">
            <div style={{ fontSize: 12, color: 'var(--mu)', textAlign: 'center', marginBottom: 4 }}>
              Label Lab · Partner till ViPo Säkerhetstjänster
            </div>
            <SiteFooter compact />
          </div>
        </div>
      </div>
    </main>
  );
}
