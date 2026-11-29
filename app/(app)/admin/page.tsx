'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { DEFAULT_GOALS, fmt, fmtMoney, monthOf, todayISO } from '@/lib/calc';
import { DEFAULT_DECEMBER_CONFIG, smartGoalEngine } from '@/lib/missions';
import type { Entry } from '@/lib/types';

export default function ManagerAdminPage() {
  const { me, data, reload, toast } = useApp();
  const today = todayISO();
  const [selectedYm, setSelectedYm] = useState(monthOf(today));

  const seller = data?.team.find((t) => t.role === 'seller');
  const [dailySales, setDailySales] = useState(seller?.goals.daily_sales ?? DEFAULT_GOALS.daily_sales);
  const [monthlyTb, setMonthlyTb] = useState(seller?.goals.monthly_tb ?? DEFAULT_GOALS.monthly_tb);

  const [minTb, setMinTb] = useState(DEFAULT_DECEMBER_CONFIG.min_target_tb);
  const [mainTb, setMainTb] = useState(DEFAULT_DECEMBER_CONFIG.main_target_tb);
  const [beastTb, setBeastTb] = useState(DEFAULT_DECEMBER_CONFIG.beast_target_tb);
  const [dailyFocus, setDailyFocus] = useState(DEFAULT_DECEMBER_CONFIG.daily_focus);

  const [missionTitle, setMissionTitle] = useState('');
  const [missionTarget, setMissionTarget] = useState(15000);
  const [missionReward, setMissionReward] = useState('Team Bonus');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (seller?.goals) {
      setDailySales(seller.goals.daily_sales);
      setMonthlyTb(seller.goals.monthly_tb);
    }
  }, [seller]);

  useEffect(() => {
    fetch('/api/december', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((j) => {
        if (j?.config) {
          setMinTb(j.config.min_target_tb);
          setMainTb(j.config.main_target_tb);
          setBeastTb(j.config.beast_target_tb);
          setDailyFocus(j.config.daily_focus);
        }
      })
      .catch(() => {});
  }, []);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]).filter((e) => e.entry_date.startsWith(selectedYm));
  }, [data, selectedYm]);

  const engine = useMemo(() => smartGoalEngine(allEntries, beastTb, today), [allEntries, beastTb, today]);
  const sellerMonthSales = useMemo(
    () => (seller?.entries || []).filter((e) => e.entry_date.startsWith(selectedYm)).reduce((s, e) => s + Number(e.sales || 0), 0),
    [seller, selectedYm],
  );

  if (me.role !== 'manager') {
    return (
      <div className="sa-page">
        <div className="sa-card">
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Åtkomst nekad</h1>
          <p style={{ color: 'var(--sa-text-2)', marginTop: 6 }}>Chefspanelen är endast tillgänglig för Affe och Fredland.</p>
        </div>
      </div>
    );
  }

  const saveSellerGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          target_username: seller?.username || 'stille',
          daily_sales: Number(dailySales),
          daily_tb: Math.round(Number(monthlyTb) / 20),
          weekly_sales: Number(dailySales) * 5,
          weekly_tb: Math.round(Number(monthlyTb) / 4),
          monthly_sales: Number(dailySales) * 20,
          monthly_tb: Number(monthlyTb),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara mål');
      toast('Mål uppdaterade för Stille', 'ok');
      await reload();
    } catch (err: any) {
      toast(err?.message || 'Fel vid sparning', 'err');
    } finally {
      setSaving(false);
    }
  };

  const saveDecember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/december', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          min_target_tb: Number(minTb),
          main_target_tb: Number(mainTb),
          beast_target_tb: Number(beastTb),
          daily_focus: dailyFocus,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte spara decembermål');
      toast('December Takeover uppdaterad', 'ok');
    } catch (err: any) {
      toast(err?.message || 'Fel vid sparning', 'err');
    } finally {
      setSaving(false);
    }
  };

  const createMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!missionTitle.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/missions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          title: missionTitle,
          description: `Skapad av ${me.display_name}`,
          metric: 'tb',
          target_value: Number(missionTarget),
          start_date: '2026-12-01',
          end_date: '2026-12-31',
          scope: 'team',
          reward: missionReward,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Kunde inte skapa mission');
      toast('Ny mission skapad', 'ok');
      setMissionTitle('');
    } catch (err: any) {
      toast(err?.message || 'Fel vid sparning', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sa-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>Affe &amp; Fredland · Management</div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em' }}>Chefspanel</h1>
        </div>
        <input
          type="month"
          value={selectedYm}
          onChange={(e) => { if (e.target.value) setSelectedYm(e.target.value); }}
          aria-label="Välj månad i chefspanelen"
          style={{
            padding: '7px 12px',
            borderRadius: 9,
            background: 'var(--sa-surface)',
            border: '1px solid var(--sa-border)',
            color: 'var(--sa-text)',
            fontSize: 13,
          }}
        />
      </div>

      {/* Team & Forecast */}
      <section className="sa-grid-3">
        <div className="sa-card">
          <div className="sa-label">Teamets totala TB</div>
          <div className="sa-value-lg" style={{ marginTop: 8 }}>{fmtMoney(engine.currentTb)}</div>
          <div style={{ fontSize: 12.5, color: 'var(--sa-muted)', marginTop: 4 }}>Prognos: {fmtMoney(engine.projectedTb)}</div>
        </div>
        <div className="sa-card">
          <div className="sa-label">Stille · Säljare ({selectedYm})</div>
          <div className="sa-value-lg" style={{ marginTop: 8 }}>{fmt(sellerMonthSales)} sälj</div>
          <div style={{ fontSize: 12.5, color: 'var(--sa-muted)', marginTop: 4 }}>
            Dagsmål: {seller?.goals.daily_sales ?? 7} sälj
          </div>
        </div>
        <div className="sa-card">
          <div className="sa-label">Krävs per dag</div>
          <div className="sa-value-lg" style={{ marginTop: 8 }}>{fmtMoney(engine.requiredDailyTb)}</div>
          <div style={{ fontSize: 12.5, color: 'var(--sa-muted)', marginTop: 4 }}>{engine.remainingDays} arbetsdagar kvar</div>
        </div>
      </section>

      <section className="sa-grid-2">
        {/* Seller Goals */}
        <form onSubmit={saveSellerGoals} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sa-label">Administrera mål (Stille)</div>
          <label style={{ fontSize: 13 }}>
            Dagsmål (antal sälj)
            <input
              type="number"
              value={dailySales}
              onChange={(e) => setDailySales(Number(e.target.value))}
              style={{ width: '100%', marginTop: 4, padding: '8px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Månadsmål (TB kr)
            <input
              type="number"
              value={monthlyTb}
              onChange={(e) => setMonthlyTb(Number(e.target.value))}
              style={{ width: '100%', marginTop: 4, padding: '8px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            />
          </label>
          <button type="submit" className="sa-btn sa-btn-primary" disabled={saving}>Spara säljmål</button>
        </form>

        {/* December Tiers */}
        <form onSubmit={saveDecember} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sa-label">December Takeover · Målnivåer</div>
          <div className="sa-grid-3">
            <label style={{ fontSize: 12 }}>
              Minimum
              <input type="number" value={minTb} onChange={(e) => setMinTb(Number(e.target.value))} style={{ width: '100%', marginTop: 4, padding: '8px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }} />
            </label>
            <label style={{ fontSize: 12 }}>
              Main
              <input type="number" value={mainTb} onChange={(e) => setMainTb(Number(e.target.value))} style={{ width: '100%', marginTop: 4, padding: '8px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }} />
            </label>
            <label style={{ fontSize: 12 }}>
              Beast Mode
              <input type="number" value={beastTb} onChange={(e) => setBeastTb(Number(e.target.value))} style={{ width: '100%', marginTop: 4, padding: '8px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }} />
            </label>
          </div>
          <label style={{ fontSize: 13 }}>
            Dagens fokus (visas i Daily Briefing)
            <input type="text" value={dailyFocus} onChange={(e) => setDailyFocus(e.target.value)} style={{ width: '100%', marginTop: 4, padding: '8px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }} />
          </label>
          <button type="submit" className="sa-btn sa-btn-primary" disabled={saving}>Uppdatera December</button>
        </form>
      </section>

      {/* Challenge Creator */}
      <form onSubmit={createMission} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="sa-label">Challenge Creator · Skapa ny Mission</div>
        <div className="sa-grid-3">
          <input
            type="text"
            placeholder="Namn (t.ex. FRIDAY FINALE)"
            value={missionTitle}
            onChange={(e) => setMissionTitle(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            required
          />
          <input
            type="number"
            placeholder="Mål (TB kr)"
            value={missionTarget}
            onChange={(e) => setMissionTarget(Number(e.target.value))}
            style={{ padding: '9px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
            required
          />
          <input
            type="text"
            placeholder="Belöning"
            value={missionReward}
            onChange={(e) => setMissionReward(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: 8, background: 'var(--sa-bg)', border: '1px solid var(--sa-border)' }}
          />
        </div>
        <div>
          <button type="submit" className="sa-btn sa-btn-primary" disabled={saving}>Skapa Mission</button>
        </div>
      </form>
    </div>
  );
}
