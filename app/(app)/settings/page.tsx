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
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker mint">Konto &amp; System</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Inställningar</h1>
          <p className="ll-subtitle">
            Konto, upplevelse och för chefer — HeroBase03-synk och databasstatus.
          </p>
        </div>
      </header>

      <div className="grid g-2">
        {/* Left column: Account + Preferences */}
        <div className="stack">
          <section className="card">
            <div className="row-between" style={{ marginBottom: 16 }}>
              <div>
                <span className="ll-kicker">Konto</span>
                <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>{me.display_name}</h2>
              </div>
              <Badge tone={isManager ? 'violet' : 'mint'}>{isManager ? 'Chef' : 'Säljare'}</Badge>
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
              Mål per månad sätts och sparas direkt i{' '}
              <Link href="/month" style={{ color: 'var(--mint)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Månadsöversikten
              </Link>.
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="ll-kicker">Upplevelse</span>
                <h3>Ljud, haptik &amp; rörelse</h3>
              </div>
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
                <div className="s-title">Rörelse</div>
                <div className="s-desc">{reducedMotion ? 'Reducerad rörelse aktiv i OS.' : 'Studio eller Tyst läge.'}</div>
              </div>
              <div className="segmented">
                <button className={motionMode === 'studio' ? 'on' : ''} onClick={() => setMotionMode('studio')}>Studio</button>
                <button className={motionMode === 'quiet' ? 'on' : ''} onClick={() => setMotionMode('quiet')}>Tyst</button>
              </div>
            </div>
          </section>
        </div>

        {/* Right column: HeroBase03 & System Status */}
        <div className="stack">
          {isManager ? (
            <>
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="row-between">
                  <div>
                    <span className="ll-kicker ice">HeroBase03 · Outbound API</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Automatisk synk &amp; telemetri</h2>
                  </div>
                  <Badge tone={hero?.configured ? 'green' : 'gold'}>
                    {hero?.configured ? 'Ansluten' : 'Väntar på Webservice-konto'}
                  </Badge>
                </div>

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
                    </div>

                    {!hero.configured && (
                      <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--bd)', fontSize: 12, color: 'var(--tx-2)', lineHeight: 1.55 }}>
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
                      <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(52, 211, 153, 0.2)', fontSize: 12.5 }}>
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
              </section>

              <section className="card">
                <div className="row-between" style={{ marginBottom: 12 }}>
                  <div>
                    <span className="ll-kicker">System</span>
                    <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Databas &amp; Migration</h2>
                  </div>
                  <Badge tone={health?.ok ? 'green' : 'red'}>{health?.ok ? 'Drift' : 'Kontrollera'}</Badge>
                </div>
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
              </section>
            </>
          ) : (
            <section className="card">
              <span className="ll-kicker">Säkerhet</span>
              <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>Säker lagring &amp; behörighet</h2>
              <p style={{ fontSize: 13, color: 'var(--tx-2)', marginTop: 8, lineHeight: 1.6 }}>
                Alla siffror sparas säkert i Supabase. Endast du kan logga och redigera dina egna säljdagar. HeroBase03-koppling och systemstatus sköts av chefer.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
