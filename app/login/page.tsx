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

const LOGIN_ACCOUNTS: {
  username: JerseyPlayer['username'];
  label: string;
  number: string;
  role: string;
}[] = [
  { username: 'fredland', label: 'Fredland', number: '7', role: 'Chef' },
  { username: 'stille', label: 'Stille', number: '10', role: 'Säljare' },
  { username: 'affe', label: 'Andreen', number: '9', role: 'Chef' },
];

const VALID_USERNAMES = new Set<string>(LOGIN_ACCOUNTS.map((a) => a.username));

const MSG: Record<string, { text: string; kind?: 'warn' | 'ok' }> = {
  session: { text: 'Sessionen har gått ut. Logga in igen.' },
  logged_out: { text: 'Du är nu utloggad.', kind: 'ok' },
  server: { text: 'Serverfel – försök igen om en stund.' },
};

export default function LoginPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState<JerseyPlayer['username'] | ''>('');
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
        if (saved && VALID_USERNAMES.has(saved)) {
          setUsername(saved as JerseyPlayer['username']);
        }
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

  function selectAccount(u: JerseyPlayer['username']) {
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
    if (!cleanUser || !VALID_USERNAMES.has(cleanUser)) {
      setError({ text: 'Välj konto genom att klicka på Fredland, Stille eller Andreen.' });
      bad();
      return;
    }
    if (!password) {
      setError({ text: 'Ange lösenord för valt konto.' });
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
        setError({ text: json?.error || 'Fel konto eller lösenord.' });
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

  const selectedAccount = LOGIN_ACCOUNTS.find((a) => a.username === username) || null;

  return (
    <main ref={rootRef} className="login-root" onPointerMove={onPointerMove}>
      <div className="login-grid-bg" aria-hidden="true" />
      <div className="login-lamp" aria-hidden="true" />

      <div className="login-stage">
        <div className="login-jerseys-col">
          <SwedenJerseysStage
            selectedUser={username}
            onSelectUser={selectAccount}
            reducedMotion={reducedMotion}
          />
        </div>

        <div className="login-wrap">
          <BrandLockup markSize={40} />

          <section className={`login-card ${shake ? 'shake' : ''}`} aria-label="Inloggning">
            <span className="ll-kicker aqua" style={{ marginBottom: 10 }}>
              <span className="live-dot aqua" /> Label Lab · Sales Performance
            </span>
            <h1>Logga in</h1>
            <p className="sub">Klicka på Fredland, Stille eller Andreen och ange lösenord.</p>

            {error && (
              <div className={`auth-alert ${error.kind === 'ok' ? 'ok' : ''}`} role="alert" style={{ marginBottom: 16 }}>
                <Icon name={error.kind === 'ok' ? 'check-circle' : 'alert-circle'} size={15} />
                <span>{error.text}</span>
              </div>
            )}

            <form onSubmit={onSubmit} noValidate>
              <div className="auth-field">
                <span className="label" style={{ marginBottom: 8 }}>Välj konto</span>
                <div className="login-account-grid" role="radiogroup" aria-label="Välj konto att logga in på">
                  {LOGIN_ACCOUNTS.map((acc) => {
                    const active = username === acc.username;
                    return (
                      <button
                        key={acc.username}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`login-account-btn ${active ? 'on' : ''}`}
                        onClick={() => selectAccount(acc.username)}
                        disabled={busy || !userReady}
                      >
                        <span className="login-account-num">#{acc.number}</span>
                        <span className="login-account-name">{acc.label}</span>
                        <span className="login-account-role">{acc.role}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="auth-field">
                <label className="label" htmlFor="password">
                  Lösenord{selectedAccount ? ` · ${selectedAccount.label}` : ''}
                </label>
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
                    placeholder={selectedAccount ? `Lösenord för ${selectedAccount.label}` : 'Välj konto ovan först'}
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
                    Logga in{selectedAccount ? ` som ${selectedAccount.label}` : ''} <Icon name="arrow-right" size={15} />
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
