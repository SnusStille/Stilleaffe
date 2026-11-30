'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Badge, Skeleton } from '@/components/ui';
import { CommandOrb3D } from '@/components/three/command-orb';
import { SalesRadarCard } from '@/components/sales-radar-chart';
import { AiIntelligencePanel } from '@/components/ai-intelligence-panel';
import { SmartGoalEngineCard } from '@/components/smart-goal-engine-card';
import { SellerDnaPanel } from '@/components/seller-dna-panel';
import { CommandCenterFeed } from '@/components/command-center-feed';
import { ManagerLensPanel } from '@/components/manager-lens';
import { AskLabelLabWorkspace } from '@/components/ask-label-lab';
import { TeamDigitalTwinPanel } from '@/components/team-digital-twin';
import { DayReplayPanel } from '@/components/day-replay';
import { AnomalyDetectorPanel } from '@/components/anomaly-detector';
import { RevenueImpactPanel } from '@/components/revenue-impact';
import { OperationsHubPanel } from '@/components/ops-hub';
import {
  buildAiSalesIntelligence,
  buildCommandCenterFeed,
  buildManagerLensRows,
  buildSalesRadarData,
  buildSellerDnaProfile,
  buildSmartGoalEngine,
} from '@/lib/evolution-engine';
import {
  buildOperationsIntelligencePack,
  detectSalesAnomalies,
} from '@/lib/next-evolution';
import { currentMonthKey, monthBounds, monthLabel, monthOptions, todayISO, workdaysInMonth } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

type RadarViewTab = 'overview' | 'ask' | 'twin' | 'replay' | 'impact' | 'ops';

const RADAR_TABS: { id: RadarViewTab; label: string; badge?: string }[] = [
  { id: 'overview', label: 'Command Center' },
  { id: 'ask', label: 'Ask Label Lab', badge: 'AI' },
  { id: 'twin', label: 'Team Digital Twin' },
  { id: 'replay', label: 'Day Replay' },
  { id: 'impact', label: 'Anomalier & Impact' },
  { id: 'ops', label: 'CRM & Ops Suite', badge: '12+' },
];

export default function SalesRadarPage() {
  const { me, data, loading, motionMode, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const today = data?.now?.slice(0, 10) || todayISO();
  const curMonth = currentMonthKey();

  const [activeTab, setActiveTab] = useState<RadarViewTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [selectedScope, setSelectedScope] = useState<string>(isManager ? 'team' : me.username);
  const [showDeepDiagnostics, setShowDeepDiagnostics] = useState(false);

  const visibleTabs = useMemo(
    () => RADAR_TABS.filter((t) => t.id !== 'twin' || isManager || activeTab === 'twin'),
    [isManager, activeTab],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const v = new URLSearchParams(window.location.search).get('view');
    if (v === 'ask' || v === 'twin' || v === 'replay' || v === 'impact' || v === 'ops' || v === 'overview') {
      setActiveTab(v);
    }
  }, []);

  function selectTab(tab: RadarViewTab) {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const next = tab === 'overview' ? '/radar' : `/radar?view=${tab}`;
      window.history.replaceState({}, '', next);
    }
  }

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

  const anomalies = useMemo(
    () =>
      detectSalesAnomalies({
        sellers,
        monthlyGoals: data?.monthlyGoals || [],
        monthKey: selectedMonth,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [sellers, data?.monthlyGoals, selectedMonth, data?.heroBaseStatus, today],
  );

  const opsPack = useMemo(
    () =>
      buildOperationsIntelligencePack({
        sellers,
        monthlyGoals: data?.monthlyGoals || [],
        monthKey: selectedMonth,
        subjectUsername: activeScope === 'team' ? 'team' : activeScope,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [sellers, data?.monthlyGoals, selectedMonth, activeScope, data?.heroBaseStatus, today],
  );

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

  const totalWd = Math.max(1, workdaysInMonth(selectedMonth));
  const impactBaselineDailySales =
    radar.smartGoal.currentSalesPerDay != null && radar.smartGoal.currentSalesPerDay > 0
      ? radar.smartGoal.currentSalesPerDay
      : Math.max(1, scopeTarget.sales / totalWd);
  const impactBaselineAvgTb =
    radar.smartGoal.avgTbPerSale != null && radar.smartGoal.avgTbPerSale > 0
      ? radar.smartGoal.avgTbPerSale
      : scopeTarget.sales > 0
        ? Math.round(scopeTarget.tb / scopeTarget.sales)
        : 420;
  const { start, end } = monthBounds(selectedMonth);
  const scopedMonthRows = scopeEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const impactDailyHours =
    scopedMonthRows.length > 0 && radar.smartGoal.workedHours > 0
      ? Math.round((radar.smartGoal.workedHours / scopedMonthRows.length) * 10) / 10
      : 7.5;
  const impactRatePerHour =
    radar.smartGoal.currentSalesPerHour != null && radar.smartGoal.currentSalesPerHour > 0
      ? radar.smartGoal.currentSalesPerHour
      : impactBaselineDailySales / Math.max(1, impactDailyHours);

  return (
    <div className="ll-page">
      {/* Executive Command Header with discrete 3D Signature Orb */}
      <SpotlightSurface className="card radar-hero-card" ariaLabel="Sales Radar översikt">
        <div className="radar-hero-left">
          <div className="ll-kicker aqua num">
            <span className="live-dot aqua" />
            SALES RADAR &amp; EXPERIENCE ENGINE · {monthLabel(selectedMonth).toUpperCase()}
          </div>
          <h1 className="ll-title" style={{ marginTop: 8 }}>
            Label Lab Intelligence
          </h1>
          <p className="ll-subtitle" style={{ maxWidth: 660 }}>
            Multi-dimensionell säljradar, Ask Label Lab AI, {isManager ? 'Team Digital Twin, ' : ''}Day Replay, Anomaly Detector och Revenue Impact — allt i ett samlat arbetsverktyg.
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
      </SpotlightSurface>

      {/* Experience Engine Suite Navigation Tabs */}
      <nav className="ll-radar-tabs" aria-label="Intelligensmoduler">
        {visibleTabs.map((tab) => {
          const isOn = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => selectTab(tab.id)}
              aria-current={isOn ? 'page' : undefined}
            >
              <span>{tab.label}</span>
              {tab.badge && <span className="ll-radar-tab-badge">{tab.badge}</span>}
              {tab.id === 'impact' && anomalies.some((a) => a.classification === 'actual_issue') && (
                <span className="ll-radar-tab-dot" aria-label="Aktiv avvikelse" />
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: COMMAND CENTER (Original Flagship Radar + Manager Lens + DNA + Feed) */}
      {activeTab === 'overview' && (
        <>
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

          <SalesRadarCard
            radar={radar}
            scopes={radarScopes}
            selectedScope={activeScope}
            onSelectScope={(id) => setSelectedScope(id)}
          />

          <SmartGoalEngineCard
            snapshot={radar.smartGoal}
            canEditPlannedHours={activeScope === me.username || isManager}
            onSavePlannedHours={savePlannedHours}
          />

          <AiIntelligencePanel insights={insights} radar={radar} />

          {/* Progressive disclosure for deeper Seller DNA & Command Center Live Feed */}
          <section className="card ll-diagnostics-bar" aria-label="Utökad diagnostik">
            <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="ll-kicker ice" style={{ margin: 0 }}>SELLER DNA</span>
                  <span className="muted">·</span>
                  <span className="ll-kicker aqua" style={{ margin: 0 }}>COMMAND CENTER</span>
                  <Badge tone="default">{commandFeed.length} händelser</Badge>
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                  {sellerDna
                    ? `${sellerDna.displayName}: ${sellerDna.strengths[0] || `${sellerDna.lifetimeSales} totala sälj`} — öppna för full DNA-profil och live händelsefeed.`
                    : 'Öppna för djupare säljar-DNA och fullständig händelsefeed.'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setShowDeepDiagnostics((v) => !v)}
                aria-expanded={showDeepDiagnostics}
              >
                {showDeepDiagnostics ? 'Dölj detaljer' : 'Visa detaljer'}{' '}
                <Icon name={showDeepDiagnostics ? 'chevron-up' : 'chevron-down'} size={13} />
              </button>
            </div>
          </section>

          {showDeepDiagnostics && (
            <>
              {sellerDna && (
                <SellerDnaPanel
                  profile={sellerDna}
                  sellerChoices={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
                  onSelectSeller={(u) => setSelectedScope(u)}
                />
              )}

              <CommandCenterFeed
                events={commandFeed}
                sellers={sellers.map((s) => ({ username: s.username, display_name: s.display_name }))}
              />
            </>
          )}
        </>
      )}

      {/* TAB 2: ASK LABEL LAB (Full Analysis Mode) */}
      {activeTab === 'ask' && (
        <section className="card" style={{ padding: '20px 22px' }}>
          <AskLabelLabWorkspace monthKey={selectedMonth} />
        </section>
      )}

      {/* TAB 3: TEAM DIGITAL TWIN */}
      {activeTab === 'twin' && (
        <TeamDigitalTwinPanel
          sellers={sellers}
          monthlyGoals={data?.monthlyGoals || []}
          monthKey={selectedMonth}
          heroBaseStatus={data?.heroBaseStatus}
          isManager={isManager}
          today={today}
        />
      )}

      {/* TAB 4: DAY REPLAY */}
      {activeTab === 'replay' && (
        <DayReplayPanel sellers={sellers} today={today} />
      )}

      {/* TAB 5: ANOMALY DETECTOR + REVENUE IMPACT */}
      {activeTab === 'impact' && (
        <div className="stack" style={{ gap: 18 }}>
          <AnomalyDetectorPanel anomalies={anomalies} />
          <RevenueImpactPanel
            baselineDailySales={impactBaselineDailySales}
            baselineAvgTbPerSale={impactBaselineAvgTb}
            baselineDailyHours={impactDailyHours}
            baselineSalesPerHour={impactRatePerHour}
            workdaysInMonth={totalWd}
          />
        </div>
      )}

      {/* TAB 6: 12+ AUTOMATION & CRM INTELLIGENCE TOOLS */}
      {activeTab === 'ops' && (
        <OperationsHubPanel
          pack={opsPack}
          isManager={isManager}
          targetTb={scopeTarget.tb}
          onToast={toast}
        />
      )}
    </div>
  );
}
