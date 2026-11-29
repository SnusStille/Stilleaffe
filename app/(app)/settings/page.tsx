'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Skeleton } from '@/components/ui';
import { addDays, downloadText, todayISO } from '@/lib/calc';

type Health = {
  ok?: boolean;
  v?: string;
  db?: string;
  env?: Record<string, boolean | string>;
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
  const [health, setHealth] = useState<Health | null>(null);
  const [hero, setHero] = useState<HeroBaseStatus | null>(null);
  const [probing, setProbing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [fromDate, setFromDate] = useState(() => addDays(todayISO(), -2));
  const [toDate, setToDate] = useState(() => todayISO());
  const [syncSales, setSyncSales] = useState(false);
  const [mapOrgCode, setMapOrgCode] = useState('');
  const [mapLabelUser, setMapLabelUser] = useState('stille');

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
    if (isManager) loadHero(false);
  }, [isManager, loadHero]);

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
    <div className="sa-page">
      <div className="sa-hero">
        <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>KONTO · SYSTEM · INTEGRATION</div>
        <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.03em' }}>Inställningar</h1>
        <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
          Konto, upplevelse och för chefer — säker HeroBase03-integration och systemstatus.
        </p>
      </div>

      <div className="grid g-2">
        {/* Left column: Account + Preferences */}
        <div className="stack" style={{ gap: 14 }}>
          <section className="sa-card">
            <div className="row-between" style={{ marginBottom: 14 }}>
              <div>
                <div className="sa-label">KONTO</div>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 2 }}>{me.display_name}</h2>
              </div>
              <Badge tone={isManager ? 'violet' : 'mint'}>{isManager ? 'Chef' : 'Säljare'}</Badge>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <Avatar name={me.display_name} role={me.role} size="lg" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>@{me.username}</div>
                <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>Inloggad med säker HttpOnly-session</div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={exportMyData}>
                <Icon name="download" size={14} /> Mina data
              </button>
              <button className="btn btn-danger btn-sm" onClick={logout}>
                <Icon name="logout" size={14} /> Logga ut
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--sa-muted)' }}>
              Mål per månad hanteras under <Link href="/month" style={{ color: '#34d399', textDecoration: 'underline' }}>Månadsöversikt</Link>.
            </div>
          </section>

          <section className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>UPPLEVELSE</div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Ljud</div>
                <div className="s-desc">Diskret ljud vid sparad registrering.</div>
              </div>
              <Switch on={sound} onChange={setSound} label="Ljud" />
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Haptik</div>
                <div className="s-desc">Vibration på mobil vid bekräftelse.</div>
              </div>
              <Switch on={haptics} onChange={setHaptics} label="Haptik" />
            </div>
            <div className="setting-row">
              <div style={{ flex: 1 }}>
                <div className="s-title">Rörelse</div>
                <div className="s-desc">{reducedMotion ? 'Reducerad rörelse aktiv i systemet.' : 'Studio eller Tyst läge.'}</div>
              </div>
              <div className="segmented">
                <button className={motionMode === 'studio' ? 'on' : ''} onClick={() => setMotionMode('studio')}>Studio</button>
                <button className={motionMode === 'quiet' ? 'on' : ''} onClick={() => setMotionMode('quiet')}>Tyst</button>
              </div>
            </div>
          </section>
        </div>

        {/* Right column: HeroBase03 & System Status (Managers only for admin diagnostics) */}
        <div className="stack" style={{ gap: 14 }}>
          {isManager ? (
            <>
              <section className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div className="sa-label" style={{ color: '#38bdf8' }}>HEROBASE03 · OUTBOUND API</div>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 2 }}>Automatisk synk &amp; telemetri</h2>
                  </div>
                  <Badge tone={hero?.configured ? 'green' : 'gold'}>
                    {hero?.configured ? 'Ansluten (Vercel)' : 'Väntar på Webservice-konto'}
                  </Badge>
                </div>

                {!hero ? (
                  <Skeleton height={110} />
                ) : (
                  <>
                    <div style={{ fontSize: 12.5, color: 'var(--sa-text-2)', lineHeight: 1.5 }}>
                      Ansluter enbart via server-side HTTP Basic Auth mot <code>{hero.baseUrl}</code>. Lösenord lagras endast i Vercel Secrets, aldrig i webbläsaren.
                    </div>

                    <div className="grid g-2" style={{ gap: 8 }}>
                      <div className="stat-tile">
                        <span>API-konto</span>
                        <b style={{ fontSize: 14 }}>{hero.usernameMasked || 'Saknas'}</b>
                        <small>{hero.configured ? 'HEROBASE_USERNAME satt' : 'Lägg till i Vercel'}</small>
                      </div>
                      <div className="stat-tile">
                        <span>Realtids-webhook</span>
                        <b style={{ fontSize: 14 }}>{hero.webhookConfigured ? 'Aktiv' : 'Ej konfigurerad'}</b>
                        <small>POST /api/herobase/webhook</small>
                      </div>
                    </div>

                    {hero.liveError && (
                      <div className="auth-alert" role="alert">
                        <Icon name="alert-circle" size={15} />
                        <span>{hero.liveError}</span>
                      </div>
                    )}

                    {hero.liveAccount && (
                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(52, 211, 153, 0.06)', border: '1px solid rgba(52, 211, 153, 0.18)', fontSize: 12 }}>
                        <div><b>Kontorättigheter:</b> Lead-data: {hero.liveAccount.leadDefinitionEntryAccess || 'Okänd'} · Projekt: {(hero.liveAccount.projectRights || []).join(', ') || '—'}</div>
                        {hero.liveUsers && hero.liveUsers.length > 0 && (
                          <div style={{ marginTop: 4, color: 'var(--sa-muted)' }}>
                            HeroBase-agenter hittade: {hero.liveUsers.map((u) => `${u.name || u.username} (${u.orgCode})`).join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => loadHero(true)}
                        disabled={!hero.configured || probing}
                      >
                        <Icon name="refresh" size={14} /> {probing ? 'Kontrollerar…' : 'Kontrollera API & rättigheter'}
                      </button>
                    </div>

                    {/* Manual Sync Window */}
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 12 }}>
                      <div className="sa-label" style={{ marginBottom: 8 }}>SYNKRONISERA DATA</div>
                      <div className="grid g-2" style={{ gap: 8, marginBottom: 8 }}>
                        <div>
                          <label className="label" htmlFor="hb-from">Från</label>
                          <input id="hb-from" type="date" className="input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                        </div>
                        <div>
                          <label className="label" htmlFor="hb-to">Till</label>
                          <input id="hb-to" type="date" className="input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                        </div>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--sa-text-2)', marginBottom: 10, cursor: 'pointer' }}>
                        <input type="checkbox" checked={syncSales} onChange={(e) => setSyncSales(e.target.checked)} />
                        Uppdatera även antal sälj/TB från HeroBase Success-leads (annars bara samtal, svarstid &amp; ready-tid)
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={runHeroSync}
                        disabled={!hero.configured || !hero.tablesReady || syncing}
                      >
                        <Icon name="refresh" size={14} /> {syncing ? 'Synkar…' : 'Synka från HeroBase03'}
                      </button>
                    </div>

                    {/* OrgCode -> Label Lab seller mapping */}
                    <form onSubmit={saveUserMap} style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 12 }}>
                      <div className="sa-label" style={{ marginBottom: 8 }}>ANVÄNDARMAPPNING (ORGCODE → SÄLJARE)</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          className="input"
                          style={{ flex: 1, minWidth: 140 }}
                          placeholder="HeroBase OrgCode"
                          value={mapOrgCode}
                          onChange={(e) => setMapOrgCode(e.target.value)}
                        />
                        <select className="select" value={mapLabelUser} onChange={(e) => setMapLabelUser(e.target.value)}>
                          {hero.sellers.map((s) => (
                            <option key={s.username} value={s.username}>{s.display_name}</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-sm" disabled={!hero.tablesReady}>Mappa</button>
                      </div>
                      {hero.userMap.length > 0 && (
                        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--sa-muted)' }}>
                          Aktiva mappningar: {hero.userMap.map((m) => `${m.herobase_org_code} → @${m.label_username}`).join(' · ')}
                        </div>
                      )}
                    </form>

                    {hero.syncRuns.length > 0 && (
                      <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 10 }}>
                        <div className="sa-label" style={{ marginBottom: 6 }}>SENASTE KÖRNINGAR</div>
                        <div className="stack" style={{ gap: 6 }}>
                          {hero.syncRuns.slice(0, 4).map((r) => (
                            <div key={r.id} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', gap: 8, color: 'var(--sa-text-2)' }}>
                              <span>{r.source} · {r.message || `${r.period_start}–${r.period_end}`}</span>
                              <Badge tone={r.status === 'ok' ? 'green' : r.status === 'error' ? 'red' : 'gold'}>{r.status}</Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              <section className="sa-card">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <div>
                    <div className="sa-label">SYSTEM</div>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 2 }}>Databas &amp; Miljö</h2>
                  </div>
                  <Badge tone={health?.ok ? 'green' : 'red'}>{health?.ok ? 'Drift' : 'Kontrollera'}</Badge>
                </div>
                {!health ? (
                  <Skeleton height={80} />
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--sa-text-2)' }}>
                    <div className="metric-row"><span>Databas</span><b>{health.db}</b></div>
                    {health.migration && Object.entries(health.migration).map(([k, v]: [string, any]) => (
                      <div key={k} className="metric-row">
                        <span>{k}</span>
                        <Badge tone={v.status === 'ok' ? 'green' : 'red'}>{v.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="sa-card">
              <div className="sa-label" style={{ marginBottom: 6 }}>SYSTEM</div>
              <h2 style={{ fontSize: 17, fontWeight: 650 }}>Säkerhet &amp; Status</h2>
              <p style={{ fontSize: 13, color: 'var(--sa-text-2)', marginTop: 6 }}>
                Dina siffror lagras säkert i Supabase. Endast du kan lägga in eller redigera dina egna säljdagar. Systeminställningar och integrationer hanteras av chefer.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
