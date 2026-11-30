'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
import { CommandOrb3D } from '@/components/three/command-orb';
import { SalesRadarCard } from '@/components/sales-radar-chart';
import { AiIntelligencePanel } from '@/components/ai-intelligence-panel';
import { SmartGoalEngineCard } from '@/components/smart-goal-engine-card';
import { SellerDnaPanel } from '@/components/seller-dna-panel';
import { CommandCenterFeed } from '@/components/command-center-feed';
import { ManagerLensPanel } from '@/components/manager-lens';
import {
  buildAiSalesIntelligence,
  buildCommandCenterFeed,
  buildManagerLensRows,
  buildSalesRadarData,
  buildSellerDnaProfile,
  buildSmartGoalEngine,
} from '@/lib/evolution-engine';
import { currentMonthKey, monthLabel, monthOptions, todayISO } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

export default function SalesRadarPage() {
  const { me, data, loading, motionMode, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const today = data?.now?.slice(0, 10) || todayISO();
  const curMonth = currentMonthKey();

  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [selectedScope, setSelectedScope] = useState<string>(isManager ? 'team' : me.username);

  const sellers = useMemo(() => (data?.team || []).filter((m) => m.role === 'seller'), [data?.team]);

  const allSellerEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    const sellerIds = new Set(sellers.map((s) => s.username));
    return data.team
      .flatMap((t) => t.entries as Entry[])
      .filter((e) => sellerIds.size === 0 || sellerIds.has(e.seller_username));
  }, [data, sellers]);

  const months = useMemo(
    () => monthOptions(allSellerEntries, curMonth).slice().reverse(),
    [allSellerEntries, curMonth],
  );

  const baselineByUser = useMemo(() => {
    const map: Record<string, Goals> = {};
    for (const m of data?.team || []) map[m.username] = m.goals;
    return map;
  }, [data?.team]);

  const resolvedGoals = useMemo(
    () => resolveMonthGoals(data?.monthlyGoals || [], selectedMonth, data?.team || [], baselineByUser),
    [data?.monthlyGoals, selectedMonth, data?.team, baselineByUser],
  );

  const activeScope = useMemo(() => {
    if (selectedScope === 'team') return 'team';
    if (sellers.some((s) => s.username === selectedScope)) return selectedScope;
    return sellers[0]?.username || me.username;
  }, [selectedScope, sellers, me.username]);

  const activeSeller = useMemo(
    () => sellers.find((s) => s.username === activeScope) || sellers[0] || null,
    [sellers, activeScope],
  );

  const scopeEntries = useMemo(() => {
    if (activeScope === 'team') return allSellerEntries;
    if (!isManager && activeScope === me.username && data?.myEntries) return data.myEntries;
    return (activeSeller?.entries || []) as Entry[];
  }, [activeScope, allSellerEntries, isManager, me.username, data?.myEntries, activeSeller]);

  const scopeTarget = useMemo(() => {
    if (activeScope === 'team') {
      return {
        displayName: 'Hela teamet',
        sales: resolvedGoals.team.sales_target,
        tb: resolvedGoals.team.tb_target,
        plannedHours: resolvedGoals.team.planned_hours,
      };
    }
    const p = resolvedGoals.personal[activeScope];
    return {
      displayName: activeSeller?.display_name || activeScope,
      sales: p?.sales_target ?? activeSeller?.goals.monthly_sales ?? 140,
      tb: p?.tb_target ?? activeSeller?.goals.monthly_tb ?? 60000,
      plannedHours: p?.planned_hours ?? activeSeller?.goals.planned_hours ?? null,
    };
  }, [activeScope, activeSeller, resolvedGoals]);

  const radar = useMemo(
    () =>
      buildSalesRadarData({
        scope: activeScope === 'team' ? 'team' : 'personal',
        username: activeScope,
        displayName: scopeTarget.displayName,
        monthKey: selectedMonth,
        allSellerEntries,
        subjectEntries: scopeEntries,
        targetSales: scopeTarget.sales,
        targetTb: scopeTarget.tb,
        plannedHours: scopeTarget.plannedHours,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [activeScope, scopeTarget, selectedMonth, allSellerEntries, scopeEntries, data?.heroBaseStatus, today],
  );

  const insights = useMemo(
    () =>
      buildAiSalesIntelligence({
        scope: activeScope === 'team' ? 'team' : 'personal',
        username: activeScope,
        displayName: scopeTarget.displayName,
        monthKey: selectedMonth,
        entries: scopeEntries,
        smartGoal: radar.smartGoal,
        today,
      }),
    [activeScope, scopeTarget.displayName, selectedMonth, scopeEntries, radar.smartGoal, today],
  );

  const dnaSeller = activeSeller;
  const sellerDna = useMemo(() => {
    if (!dnaSeller) return null;
    const entries =
      !isManager && dnaSeller.username === me.username && data?.myEntries
        ? data.myEntries
        : (dnaSeller.entries as Entry[]);
    return buildSellerDnaProfile({
      username: dnaSeller.username,
      displayName: dnaSeller.display_name,
      monthKey: selectedMonth,
      entries,
      monthlyGoals: data?.monthlyGoals || [],
      baselineGoals: dnaSeller.goals,
      heroBaseStatus: data?.heroBaseStatus,
      today,
    });
  }, [dnaSeller, isManager, me.username, data?.myEntries, selectedMonth, data?.monthlyGoals, data?.heroBaseStatus, today]);

  const commandFeed = useMemo(
    () =>
      buildCommandCenterFeed({
        sellers,
        monthlyGoals: data?.monthlyGoals || [],
        monthKey: selectedMonth,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [sellers, data?.monthlyGoals, selectedMonth, data?.heroBaseStatus, today],
  );

  const teamSmartGoal = useMemo(
    () =>
      buildSmartGoalEngine({
        scope: 'team',
        username: 'team',
        displayName: 'Hela teamet',
        monthKey: selectedMonth,
        entries: allSellerEntries,
        targetSales: resolvedGoals.team.sales_target,
        targetTb: resolvedGoals.team.tb_target,
        explicitPlannedHours: resolvedGoals.team.planned_hours,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [selectedMonth, allSellerEntries, resolvedGoals.team, data?.heroBaseStatus, today],
  );

  const managerLensRows = useMemo(() => {
    if (!isManager) return [];
    return buildManagerLensRows({
      sellers,
      monthlyGoals: data?.monthlyGoals || [],
      monthKey: selectedMonth,
      heroBaseStatus: data?.heroBaseStatus,
      today,
    });
  }, [isManager, sellers, data?.monthlyGoals, selectedMonth, data?.heroBaseStatus, today]);

  const radarScopes = useMemo(() => {
    const base = [{ id: 'team', label: 'Hela teamet' }];
    for (const s of sellers) base.push({ id: s.username, label: s.display_name });
    return base;
  }, [sellers]);

  async function savePlannedHours(plannedHours: number | null) {
    const scope = activeScope === 'team' ? 'team' : 'personal';
    const res = await fetch('/api/monthly-goals', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        month_key: selectedMonth,
        scope,
        username: scope === 'team' ? undefined : activeScope,
        sales_target: scopeTarget.sales,
        tb_target: scopeTarget.tb,
        planned_hours: plannedHours,
        goal_note: '',
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(j.error || 'Kunde inte spara planerade timmar.', 'err');
      return;
    }
    toast('Planerade timmar uppdaterade.');
    await reload();
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={132} />
        <Skeleton height={340} />
        <Skeleton height={240} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      {/* Executive Command Header with discrete 3D Signature Orb */}
      <header className="card radar-hero-card">
        <div className="radar-hero-left">
          <div className="ll-kicker aqua num">
            <span className="live-dot aqua" />
            SALES RADAR &amp; COMMAND CENTER · {monthLabel(selectedMonth).toUpperCase()}
          </div>
          <h1 className="ll-title" style={{ marginTop: 8 }}>
            Label Lab Intelligence
          </h1>
          <p className="ll-subtitle" style={{ maxWidth: 640 }}>
            Multi-dimensionell säljradar, timnormaliserad målmotor, verifierad AI Sales Intelligence och signalfiltrerat händelseflöde.
          </p>

          <div className="row" style={{ gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad för Sales Radar"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <Link href="/month?view=analys" className="btn btn-sm btn-ghost">
              <Icon name="sliders" size={14} /> What-If Simulator
            </Link>
            <Link href="/goals" className="btn btn-sm btn-ghost">
              <Icon name="goals" size={14} /> Mina mål
            </Link>
            <Badge tone="aqua">
              {isManager ? 'Manager Lens aktiv' : 'Säljarvy'}
            </Badge>
          </div>
        </div>

        <div className="radar-hero-orb-box">
          <CommandOrb3D quiet={motionMode === 'quiet'} score={radar.overallScore} />
          <div className="radar-hero-orb-meta num">
            <span className="ll-kicker">RADARINDEX</span>
            <strong>{radar.overallScore}/100</strong>
          </div>
        </div>
      </header>

      {/* Manager Lens — strictly server/role-gated to Andreen & Fredland */}
      {isManager && managerLensRows.length > 0 && (
        <ManagerLensPanel
          managerName={me.display_name}
          teamSmartGoal={teamSmartGoal}
          rows={managerLensRows}
          monthKey={selectedMonth}
          selectedUsername={activeScope === 'team' ? undefined : activeScope}
          onInspectSeller={(username) => setSelectedScope(username)}
        />
      )}

      {/* Signature 6-Axis Interactive Radar */}
      <SalesRadarCard
        radar={radar}
        scopes={radarScopes}
        selectedScope={activeScope}
        onSelectScope={(id) => setSelectedScope(id)}
      />

      {/* Smart Goal Engine (Capacity & Hours-Adjusted Pacing) */}
      <SmartGoalEngineCard
        snapshot={radar.smartGoal}
        canEditPlannedHours={activeScope === me.username || isManager}
        onSavePlannedHours={savePlannedHours}
      />

      {/* AI Sales Intelligence — 3-5 structured insights */}
      <AiIntelligencePanel insights={insights} radar={radar} />

      {/* Seller DNA Profile */}
      {sellerDna && (
        <SellerDnaPanel
          profile={sellerDna}
          sellerChoices={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
          onSelectSeller={(u) => setSelectedScope(u)}
        />
      )}

      {/* Command Center Signal Feed */}
      <CommandCenterFeed
        events={commandFeed}
        sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
      />
    </div>
  );
}
