'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { useCookieConsent } from '@/components/cookie-consent';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon } from '@/components/icons';
import { SHORTCUTS } from '@/components/shortcuts';
import { Avatar, Badge, Skeleton } from '@/components/ui';
import { addDays, downloadText, todayISO } from '@/lib/calc';
import { PRIVACY_POLICY_URL } from '@/lib/cookie-consent';
import { evaluatePasswordStrength } from '@/lib/password-strength';

type Health = {
  ok?: boolean;
  v?: string;
  db?: string | { status: string; detail?: string };
  tables?: Record<string, { status: string; detail?: string }>;
  migration?: Record<string, { status: string; detail?: string }>;
};

type HeroBaseStatus = {
  configured: boolean;
  baseUrl: string;
  usernameMasked: string | null;
  webhookConfigured: boolean;
  tablesReady: boolean;
  liveAccount?: {
    username: string | null;
    projectRights: string[];
    resourceRights: { resource?: string; rights?: string[] }[];
    leadDefinitionEntryAccess: string | null;
  } | null;
  liveUsers?: { orgCode: string; username: string; name: string; roles: string[] }[];
  liveError?: string | null;
  userMap: { herobase_org_code: string; herobase_username: string; herobase_name: string; label_username: string }[];
  syncRuns: { id: number; started_at: string; source: string; status: string; period_start: string; period_end: string; calls_fetched: number; leads_fetched: number; days_updated: number; message: string }[];
  sellers: { username: string; display_name: string }[];
};

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export default function SettingsPage() {
  const { me, data, reload, sound, haptics, setSound, setHaptics, motionMode, setMotionMode, reducedMotion, toast } = useApp();
  const { consent, openSettings: openCookieSettings } = useCookieConsent();
  const [health, setHealth] = useState<Health | null>(null);
  const [hero, setHero] = useState<HeroBaseStatus | null>(null);
  const [probing, setProbing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [fromDate, setFromDate] = useState(() => addDays(todayISO(), -2));
  const [toDate, setToDate] = useState(() => todayISO());
  const [syncSales, setSyncSales] = useState(false);
  const [mapOrgCode, setMapOrgCode] = useState('');
  const [mapLabelUser, setMapLabelUser] = useState('stille');

  // Säkerhet: Lösenordsbyte via Supabase Auth
  const [securityInfo, setSecurityInfo] = useState<{ provider: 'supabase-auth' | 'env-secret'; email: string } | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [andreenEmail, setAndreenEmail] = useState('');
  const [stilleEmail, setStilleEmail] = useState('');
  const [andreenEmailSaving, setAndreenEmailSaving] = useState(false);
  const [stilleEmailSaving, setStilleEmailSaving] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const remindersOn = !(data?.dailyFocusToday?.reminders_muted);
  const isManager = me.role === 'manager';

  const loadHero = useCallback(async (probe = false) => {
    if (!isManager) return;
    if (probe) setProbing(true);
    try {
      const res = await fetch(`/api/herobase/status${probe ? '?probe=1' : ''}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const j = await res.json();
        setHero(j);
        if (j.sellers?.length && !mapLabelUser) setMapLabelUser(j.sellers[0].username);
      }
    } catch {}
    finally {
      if (probe) setProbing(false);
    }
  }, [isManager, mapLabelUser]);

  useEffect(() => {
    fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false, db: 'FEL' }));
    fetch('/api/account/password', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j) setSecurityInfo(j); })
      .catch(() => {});
    fetch('/api/settings', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (isManager) {
          const affe = (j?.users || []).find((u: any) => u.username === 'affe');
          const stille = (j?.users || []).find((u: any) => u.username === 'stille');
          if (affe?.email) setAndreenEmail(affe.email);
          if (stille?.email) setStilleEmail(stille.email);
        } else if (j?.myEmail) {
          setStilleEmail(j.myEmail);
        }
      })
      .catch(() => {});
    if (isManager) loadHero(false);
  }, [isManager, loadHero]);

  async function saveRecipientEmail(username: 'affe' | 'stille', value: string, e: React.FormEvent) {
    e.preventDefault();
    if (username === 'affe') setAndreenEmailSaving(true);
    else setStilleEmailSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, email: value.trim() || null }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara');
      toast(
        username === 'affe' ? 'Andreens e-postadress sparades.' : 'Stilles e-postadress sparades.',
        'ok',
      );
    } catch (err: any) {
      toast(err?.message || 'Kunde inte spara e-post.', 'err');
    } finally {
      if (username === 'affe') setAndreenEmailSaving(false);
      else setStilleEmailSaving(false);
    }
  }

  async function toggleDailyFocusReminders(nextOn: boolean) {
    try {
      const res = await fetch('/api/daily-focus', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ focus_date: todayISO(), reminders_muted: !nextOn }),
      });
      if (res.ok) {
        toast(nextOn ? 'Påminnelser om dagens fokus är påslagna.' : 'Påminnelser om dagens fokus är avstängda.', 'info');
        await reload();
      }
    } catch {
      toast('Kunde inte ändra påminnelseläge.', 'err');
    }
  }

  async function submitPasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError('Fyll i alla tre fälten.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('De nya lösenorden matchar inte.');
      return;
    }
    if (!strength.valid) {
      setPwError('Lösenordet måste innehålla minst 8 tecken samt stor bokstav, liten bokstav och siffra eller specialtecken.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwError(json?.error || 'Kunde inte byta lösenord.');
        return;
      }
      setPwSuccess(json?.message || 'Lösenordet har uppdaterats säkert via Supabase Auth.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSecurityInfo((prev) => ({ provider: 'supabase-auth', email: prev?.email || `${me.username}@labellab.local` }));
      toast('Lösenordet uppdaterat via Supabase Auth!', 'ok');
    } catch {
      setPwError('Nätverksfel – försök igen.');
    } finally {
      setPwSaving(false);
    }
  }

  function exportMyData() {
    if (!data) return;
    const payload = {
      exported_at: new Date().toISOString(),
      account: data.me,
      entries: data.myEntries,
    };
    downloadText(`label-lab-${me.username}-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    toast('Dina data är nedladdade som JSON.');
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    window.location.href = '/login';
  }

  async function saveUserMap(e: React.FormEvent) {
    e.preventDefault();
    if (!mapOrgCode.trim()) return toast('Ange HeroBase OrgCode.', 'err');
    try {
      const matched = hero?.liveUsers?.find((u) => u.orgCode.toLowerCase() === mapOrgCode.trim().toLowerCase());
      const res = await fetch('/api/herobase/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'save-map',
          herobase_org_code: mapOrgCode.trim(),
          herobase_username: matched?.username || '',
          herobase_name: matched?.name || '',
          label_username: mapLabelUser,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara');
      setMapOrgCode('');
      toast('HeroBase-användare mappad.');
      await loadHero(false);
    } catch (err: any) {
      toast(err?.message || 'Fel', 'err');
    }
  }

  async function runHeroSync() {
    setSyncing(true);
    try {
      const res = await fetch('/api/herobase/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'sync', fromDate, toDate, syncSales }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Synk misslyckades');
      toast(j.message || 'HeroBase03-synk klar.');
      await Promise.all([loadHero(false), reload()]);
    } catch (err: any) {
      toast(err?.message || 'Synk misslyckades', 'err');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="ll-page">
      <SpotlightSurface className="card" ariaLabel="Kontohuvud">
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">KONTO · SÄKERHET &amp; SYSTEM</span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Konto</h1>
            <p className="ll-subtitle" style={{ marginTop: 4 }}>
              Hantera lösenord, ljud och notiser{isManager ? ', samt HeroBase03-synk och systemstatus' : ''}.
            </p>
          </div>
          <Badge tone={isManager ? 'ice' : 'aqua'}>{isManager ? 'Chefskonto' : 'Säljarkonto'}</Badge>
        </div>
      </SpotlightSurface>

      <div className="grid g-2">
        {/* Left column: Account + Security (Password Change) + Preferences */}
        <div className="stack">
          <section className="card">
            <div className="row-between" style={{ marginBottom: 16 }}>
              <div>
                <span className="ll-kicker">Konto</span>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>{me.display_name}</h2>
              </div>
              <Badge tone={isManager ? 'ice' : 'aqua'}>{isManager ? 'Chef' : 'Säljare'}</Badge>
            </div>

            <div className="row" style={{ gap: 12, marginBottom: 16 }}>
              <Avatar name={me.display_name} role={me.role} size="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>@{me.username}</div>
                <div style={{ fontSize: 12, color: 'var(--mu)' }}>HttpOnly-skyddad session</div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={exportMyData}>
                <Icon name="download" size={14} /> JSON
              </button>
              <button className="btn btn-danger btn-sm" onClick={logout}>
                <Icon name="logout" size={14} /> Logga ut
              </button>
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--mu)', paddingTop: 12, borderTop: '1px solid var(--bd)' }}>
              Mål för dag, vecka och månad sätts i{' '}
              <Link href="/goals" style={{ color: 'var(--aqua-2)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Mål
              </Link>.
            </div>
          </section>

          {/* Säkerhet: Lösenordsbyte med Supabase Auth */}
          <section className="card" aria-label="Säkerhet och lösenordsbyte">
            <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <span className="ll-kicker ice">Säkerhet</span>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Byta lösenord</h2>
              </div>
              <Badge tone={securityInfo?.provider === 'supabase-auth' ? 'mint' : 'ice'}>
                {securityInfo?.provider === 'supabase-auth' ? 'Supabase Auth aktiv' : 'Supabase Auth redo'}
              </Badge>
            </div>

            <p className="muted" style={{ fontSize: 12.5, marginTop: 0, marginBottom: 14 }}>
              Lösenord hanteras säkert av Supabase Auth i krypterad autentiseringskatalog — inga lösenord lagras någonsin i appens databas.
            </p>

            <form onSubmit={submitPasswordChange} className="stack" style={{ gap: 12 }}>
              <div>
                <label className="label" htmlFor="pw-current">Nuvarande lösenord</label>
                <div className="pw-input-wrap">
                  <input
                    id="pw-current"
                    type={showCur ? 'text' : 'password'}
                    className="input"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Ange ditt nuvarande lösenord"
                  />
                  <button
                    type="button"
                    className="pw-eye-btn"
                    onClick={() => setShowCur(!showCur)}
                    aria-label={showCur ? 'Dölj nuvarande lösenord' : 'Visa nuvarande lösenord'}
                  >
                    <Icon name={showCur ? 'eye-off' : 'eye'} size={15} />
                  </button>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="pw-new">Nytt lösenord</label>
                <div className="pw-input-wrap">
                  <input
                    id="pw-new"
                    type={showNew ? 'text' : 'password'}
                    className="input"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minst 8 tecken, stor/liten bokstav & siffra"
                  />
                  <button
                    type="button"
                    className="pw-eye-btn"
                    onClick={() => setShowNew(!showNew)}
                    aria-label={showNew ? 'Dölj nytt lösenord' : 'Visa nytt lösenord'}
                  >
                    <Icon name={showNew ? 'eye-off' : 'eye'} size={15} />
                  </button>
                </div>

                {newPassword.length > 0 && (
                  <div className="pw-strength-box">
                    <div className="pw-strength-bars" aria-label={`Lösenordsstyrka: ${strength.label}`}>
                      {[1, 2, 3, 4].map((step) => (
                        <span key={step} className={`pw-bar ${strength.score >= step ? `score-${strength.score}` : ''}`} />
                      ))}
                    </div>
                    <div className="row-between" style={{ fontSize: 11.5, marginTop: 4 }}>
                      <span className="muted">Styrka: <strong>{strength.label}</strong></span>
                      <span className="muted">
                        {strength.checks.minLength ? '✓ 10+ tecken' : 'Min 8 tecken'} · {strength.checks.hasUpper && strength.checks.hasLower ? '✓ A/a' : 'A/a'} · {strength.checks.hasDigitOrSymbol ? '✓ 0–9/!' : '0–9/!'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="label" htmlFor="pw-confirm">Bekräfta nytt lösenord</label>
                <div className="pw-input-wrap">
                  <input
                    id="pw-confirm"
                    type={showConf ? 'text' : 'password'}
                    className="input"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Upprepa det nya lösenordet"
                  />
                  <button
                    type="button"
                    className="pw-eye-btn"
                    onClick={() => setShowConf(!showConf)}
                    aria-label={showConf ? 'Dölj bekräftelse' : 'Visa bekräftelse'}
                  >
                    <Icon name={showConf ? 'eye-off' : 'eye'} size={15} />
                  </button>
                </div>
              </div>

              {pwError && (
                <div className="auth-alert" role="alert">
                  <Icon name="alert-circle" size={15} />
                  <span>{pwError}</span>
                </div>
              )}

              {pwSuccess && (
                <div className="ll-info-box mint" role="status">
                  <Icon name="check-circle" size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
                  {pwSuccess}
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={pwSaving}>
                <Icon name="key" size={15} />
                {pwSaving ? 'Uppdaterar lösenord…' : 'Byt lösenord säkert'}
              </button>
            </form>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="ll-kicker">Upplevelse &amp; Påminnelser</span>
                <h3>Ljud, haptik, fokus &amp; rörelse</h3>
              </div>
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Daily Focus-påminnelser</div>
                <div className="s-desc">Diskreta påminnelser om ditt eget morgonmål under arbetsdagen.</div>
              </div>
              <Switch on={remindersOn} onChange={toggleDailyFocusReminders} label="Daily Focus-påminnelser" />
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Ljud</div>
                <div className="s-desc">Diskret bekräftelse när sälj sparas.</div>
              </div>
              <Switch on={sound} onChange={setSound} label="Ljud" />
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Haptik</div>
                <div className="s-desc">Subtil vibration på mobil.</div>
              </div>
              <Switch on={haptics} onChange={setHaptics} label="Haptik" />
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">3D-bakgrund &amp; rörelse</div>
                <div className="s-desc">{reducedMotion ? 'Reducerad rörelse aktiv i OS.' : 'Studio (3D-bakgrund, ljusdesign & animationer) eller Tyst läge.'}</div>
              </div>
              <div className="segmented">
                <button className={motionMode === 'studio' ? 'on' : ''} onClick={() => setMotionMode('studio')}>Studio</button>
                <button className={motionMode === 'quiet' ? 'on' : ''} onClick={() => setMotionMode('quiet')}>Tyst</button>
              </div>
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Cookies &amp; integritet</div>
                <div className="s-desc">
                  {consent.preferences || consent.analytics || consent.marketing
                    ? 'Anpassat samtycke sparat.'
                    : 'Bara nödvändiga cookies aktiva.'}
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={openCookieSettings}>
                  Hantera
                </button>
                <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                  Policy
                </a>
              </div>
            </div>
          </section>
        </div>

        {/* Right column: Julkalendern, Kortkommandon (symmetrical), HeroBase03 & System Status */}
        <div className="stack">
          {isManager ? (
            <>
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="row-between">
                  <div>
                    <span className="ll-kicker aqua">Julkalendern · Mejlnotis</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Andreen &amp; Stilles morgonmejl (10:00 mån–fre)</h2>
                  </div>
                  <Badge tone={andreenEmail && stilleEmail ? 'green' : andreenEmail || stilleEmail ? 'mint' : 'gold'}>
                    {andreenEmail && stilleEmail ? 'Båda sparade' : andreenEmail || stilleEmail ? 'Delvis angiven' : 'E-post saknas'}
                  </Badge>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--tx-2)', lineHeight: 1.55 }}>
                  Varje vardag kl 10:00 svensk tid skickas dagens upplåsta lucka i Julkalendern automatiskt till både Andreen och Stille (Fredland får inget utskick).
                </p>
                <form onSubmit={(e) => void saveRecipientEmail('affe', andreenEmail, e)} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="email"
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Andreen · andreen@exempel.se"
                    value={andreenEmail}
                    onChange={(e) => setAndreenEmail(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-primary" disabled={andreenEmailSaving}>
                    {andreenEmailSaving ? 'Sparar…' : 'Spara Andreen'}
                  </button>
                </form>
                <form onSubmit={(e) => void saveRecipientEmail('stille', stilleEmail, e)} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="email"
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Stille · stille@exempel.se"
                    value={stilleEmail}
                    onChange={(e) => setStilleEmail(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-primary" disabled={stilleEmailSaving}>
                    {stilleEmailSaving ? 'Sparar…' : 'Spara Stille'}
                  </button>
                </form>
                <div>
                  <Link href="/advent" className="btn btn-sm btn-ghost">
                    Öppna Julkalendern
                  </Link>
                </div>
              </section>

              <section className="card" aria-label="Kortkommandon">
                <div className="card-head">
                  <div>
                    <span className="ll-kicker aqua">Navigering</span>
                    <h3>Kortkommandon</h3>
                  </div>
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 0, marginBottom: 12 }}>
                  Snabba tangentbordsgenvägar som fungerar i hela appen när du inte skriver i ett fält.
                </p>
                <div className="kbd-list">
                  {SHORTCUTS.map((s) => (
                    <div className="kbd-row" key={s.label}>
                      <span className="kbd-keys">
                        {s.keys.map((k, i) => (
                          <kbd className="kbd" key={i}>{k === 'mod' ? '⌘/Ctrl' : k}</kbd>
                        ))}
                      </span>
                      <span className="kbd-label">{s.label}</span>
                      <span className="kbd-where">{s.where}</span>
                    </div>
                  ))}
                </div>
              </section>

              <details className="card ll-disclosure">
                <summary className="ll-disclosure-summary">
                  <div>
                    <span className="ll-kicker ice">HeroBase03 · Outbound API</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Automatisk synk &amp; telemetri</h2>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <Badge tone={hero?.configured ? 'green' : 'gold'}>
                      {hero?.configured ? 'Ansluten' : 'Väntar på Webservice-konto'}
                    </Badge>
                    <Icon name="chevron-down" size={15} className="ll-disclosure-chev" />
                  </div>
                </summary>
                <div className="ll-disclosure-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {!hero ? (
                  <Skeleton height={110} />
                ) : (
                  <>
                    <div className="ll-kv-list">
                      <div className="ll-kv">
                        <span>API-värd</span>
                        <code>{hero.baseUrl}</code>
                      </div>
                      <div className="ll-kv">
                        <span>Webservice-konto</span>
                        <b>{hero.usernameMasked || 'Ej konfigurerat i Vercel'}</b>
                      </div>
                      <div className="ll-kv">
                        <span>Realtids-webhook</span>
                        <Badge tone={hero.webhookConfigured ? 'mint' : 'default'}>
                          {hero.webhookConfigured ? 'Aktiv (/api/herobase/webhook)' : 'Ej konfigurerad'}
                        </Badge>
                      </div>
                      <div className="ll-kv">
                        <span>Timstämplar (hourly_sales)</span>
                        <Badge tone={data?.heroBaseStatus?.hasHourlyData ? 'mint' : 'default'}>
                          {data?.heroBaseStatus?.hasHourlyData
                            ? `Aktiv (${data.heroBaseStatus.verifiedSyncedDays} synkade dgr)`
                            : 'Väntar på synk'}
                        </Badge>
                      </div>
                      <div className="ll-kv">
                        <span>Tidsuppdelning</span>
                        <span className="muted" style={{ fontSize: 12 }}>
                          Ready-tid, samtalstid &amp; paustid lagras separat — inga estimat blandas som arbetstid
                        </span>
                      </div>
                    </div>

                    {!hero.configured && (
                      <div className="ll-info-box">
                        <b>Så aktiverar du:</b> Skapa ett Webservice-konto (API-konto) i HeroBase03 med <code>GET</code> på{' '}
                        <code>Account</code>, <code>Calls</code>, <code>Organization</code> &amp; <code>SimpleLeads</code>, och lägg in{' '}
                        <code>HEROBASE_USERNAME</code> + <code>HEROBASE_PASSWORD</code> i Vercel.
                      </div>
                    )}

                    {hero.liveError && (
                      <div className="auth-alert" role="alert">
                        <Icon name="alert-circle" size={15} />
                        <span>{hero.liveError}</span>
                      </div>
                    )}

                    {hero.liveAccount && (
                      <div className="ll-info-box mint">
                        <div><b>Rättigheter:</b> Lead-data: {hero.liveAccount.leadDefinitionEntryAccess || 'Okänd'} · Projekt: {(hero.liveAccount.projectRights || []).join(', ') || '—'}</div>
                        {hero.liveUsers && hero.liveUsers.length > 0 && (
                          <div style={{ marginTop: 4, color: 'var(--mu)' }}>
                            Agenter: {hero.liveUsers.map((u) => `${u.name || u.username} (${u.orgCode})`).join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="row" style={{ gap: 8 }}>
                      <button type="button" className="btn btn-sm" onClick={() => loadHero(true)} disabled={!hero.configured || probing}>
                        <Icon name="refresh" size={14} /> {probing ? 'Kontrollerar…' : 'Kontrollera API & rättigheter'}
                      </button>
                    </div>

                    <div style={{ borderTop: '1px solid var(--bd)', paddingTop: 14 }}>
                      <span className="ll-kicker" style={{ marginBottom: 10 }}>Synkronisera datumintervall</span>
                      <div className="grid g-2" style={{ gap: 10, marginBottom: 10 }}>
                        <div>
                          <label className="label" htmlFor="hb-from">Från</label>
                          <input id="hb-from" type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                        </div>
                        <div>
                          <label className="label" htmlFor="hb-to">Till</label>
                          <input id="hb-to" type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                        </div>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--tx-2)', marginBottom: 12, cursor: 'pointer' }}>
                        <input type="checkbox" checked={syncSales} onChange={(e) => setSyncSales(e.target.checked)} />
                        Uppdatera även antal sälj/TB från HeroBase Success-leads
                      </label>
                      <button type="button" className="btn btn-primary btn-sm" onClick={runHeroSync} disabled={!hero.configured || !hero.tablesReady || syncing}>
                        <Icon name="refresh" size={14} /> {syncing ? 'Synkar…' : 'Synka från HeroBase03'}
                      </button>
                    </div>

                    <form onSubmit={saveUserMap} style={{ borderTop: '1px solid var(--bd)', paddingTop: 14 }}>
                      <span className="ll-kicker" style={{ marginBottom: 10 }}>Användarmappning (OrgCode → säljare)</span>
                      <div className="row" style={{ gap: 8 }}>
                        <input
                          type="text"
                          className="input"
                          style={{ flex: 1, minWidth: 130 }}
                          placeholder="HeroBase OrgCode"
                          value={mapOrgCode}
                          onChange={(e) => setMapOrgCode(e.target.value)}
                        />
                        <select className="select" value={mapLabelUser} onChange={(e) => setMapLabelUser(e.target.value)}>
                          {hero.sellers.map((s) => <option key={s.username} value={s.username}>{s.display_name}</option>)}
                        </select>
                        <button type="submit" className="btn btn-sm" disabled={!hero.tablesReady}>Mappa</button>
                      </div>
                      {hero.userMap.length > 0 && (
                        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--mu)' }}>
                          Aktiva: {hero.userMap.map((m) => `${m.herobase_org_code} → @${m.label_username}`).join(' · ')}
                        </div>
                      )}
                    </form>

                    {hero.syncRuns.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--bd)', paddingTop: 12 }}>
                        <span className="ll-kicker" style={{ marginBottom: 8 }}>Senaste synkningar</span>
                        <div className="ll-kv-list">
                          {hero.syncRuns.slice(0, 4).map((r) => (
                            <div key={r.id} className="ll-kv">
                              <span>{r.source} · {r.message || `${r.period_start}–${r.period_end}`}</span>
                              <Badge tone={r.status === 'ok' ? 'green' : r.status === 'error' ? 'red' : 'gold'}>{r.status}</Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
                </div>
              </details>

              <details className="card ll-disclosure">
                <summary className="ll-disclosure-summary">
                  <div>
                    <span className="ll-kicker">System</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Databas &amp; Migration</h2>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <Badge tone={health?.ok ? 'green' : 'red'}>{health?.ok ? 'Drift' : 'Kontrollera'}</Badge>
                    <Icon name="chevron-down" size={15} className="ll-disclosure-chev" />
                  </div>
                </summary>
                <div className="ll-disclosure-body">
                  {!health ? (
                    <Skeleton height={80} />
                  ) : (
                    <div className="ll-kv-list">
                      <div className="ll-kv">
                        <span>Databas</span>
                        <b>{typeof health.db === 'string' ? health.db : health.db?.status || (health.ok ? 'ok' : 'FEL')}</b>
                      </div>
                      {health.migration && Object.entries(health.migration).map(([k, v]) => (
                        <div key={k} className="ll-kv">
                          <span>{k}</span>
                          <Badge tone={v.status === 'ok' ? 'green' : 'red'}>{v.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </>
          ) : (
            <>
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="row-between">
                  <div>
                    <span className="ll-kicker aqua">Julkalendern · Mejlnotis</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Mitt morgonmejl (10:00 mån–fre)</h2>
                  </div>
                  <Badge tone={stilleEmail ? 'green' : 'gold'}>
                    {stilleEmail ? 'Adress sparad' : 'E-post saknas'}
                  </Badge>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--tx-2)', lineHeight: 1.55 }}>
                  Varje vardag kl 10:00 svensk tid skickas dagens lucka i Julkalendern automatiskt till din mejl med arbetstid, säljmål och fokusområde.
                </p>
                <form onSubmit={(e) => void saveRecipientEmail(me.username as 'stille', stilleEmail, e)} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="email"
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="stille@exempel.se"
                    value={stilleEmail}
                    onChange={(e) => setStilleEmail(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-primary" disabled={stilleEmailSaving}>
                    {stilleEmailSaving ? 'Sparar…' : 'Spara min e-post'}
                  </button>
                  <Link href="/advent" className="btn btn-sm btn-ghost">
                    Öppna Julkalendern
                  </Link>
                </form>
              </section>

              <section className="card" aria-label="Kortkommandon">
                <div className="card-head">
                  <div>
                    <span className="ll-kicker aqua">Navigering</span>
                    <h3>Kortkommandon</h3>
                  </div>
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 0, marginBottom: 12 }}>
                  Snabba tangentbordsgenvägar som fungerar i hela appen när du inte skriver i ett fält.
                </p>
                <div className="kbd-list">
                  {SHORTCUTS.map((s) => (
                    <div className="kbd-row" key={s.label}>
                      <span className="kbd-keys">
                        {s.keys.map((k, i) => (
                          <kbd className="kbd" key={i}>{k === 'mod' ? '⌘/Ctrl' : k}</kbd>
                        ))}
                      </span>
                      <span className="kbd-label">{s.label}</span>
                      <span className="kbd-where">{s.where}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="card">
                <span className="ll-kicker aqua">Integritet &amp; Data</span>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Säker lagring &amp; behörighet</h2>
                <p style={{ fontSize: 13, color: 'var(--tx-2)', marginTop: 8, lineHeight: 1.6 }}>
                  Alla siffror, dagliga fokusmål och chattmeddelanden skyddas av rollbaserad behörighet och Row Level Security i Supabase. Endast du kan logga och redigera dina egna säljdagar.
                </p>
                <div className="ll-kv-list" style={{ marginTop: 14 }}>
                  <div className="ll-kv">
                    <span>Sparade preferenser</span>
                    <b>{consent.preferences ? 'Aktiverat' : 'Bara nödvändiga'}</b>
                  </div>
                  <div className="ll-kv">
                    <span>Analys &amp; tredjepart</span>
                    <b>{consent.analytics || consent.marketing ? 'Anpassad' : 'Blockerat'}</b>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
