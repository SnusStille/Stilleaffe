'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { Icon, type IconName } from '@/components/icons';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Badge, Skeleton } from '@/components/ui';
import { WhatIfSimulator } from '@/components/what-if-simulator';
import { SmartDayPlannerCard } from '@/components/smart-day-planner';
import { AskLabelLabWorkspace } from '@/components/ask-label-lab';
import { TeamDigitalTwinPanel } from '@/components/team-digital-twin';
import { DayReplayPanel } from '@/components/day-replay';
import { AnomalyDetectorPanel } from '@/components/anomaly-detector';
import { RevenueImpactPanel } from '@/components/revenue-impact';
import { OperationsHubPanel } from '@/components/ops-hub';
import { buildSmartGoalEngine } from '@/lib/evolution-engine';
import {
  buildOperationsIntelligencePack,
  detectSalesAnomalies,
} from '@/lib/next-evolution';
import { currentMonthKey, isWorkday, monthBounds, monthLabel, monthOptions, todayISO, workdaysBetween, workdaysInMonth } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

type ToolTabId = 'simulator' | 'planner' | 'ask' | 'replay' | 'impact' | 'ops' | 'twin';

const TOOL_TABS: {
  id: ToolTabId;
  label: string;
  sub: string;
  icon: IconName;
  badge?: string;
  managerOnly?: boolean;
}[] = [
  { id: 'simulator', label: 'What-If Simulator', sub: 'Simulera timmar, svarsfrekvens och TB', icon: 'sliders' },
  { id: 'planner', label: 'Dagsplanerare', sub: 'Planera kvarvarande arbetstimmar och ringbehov idag', icon: 'clock' },
  { id: 'ask', label: 'Snabbfråga (AI)', sub: 'Ställ frågor om siffror och takt', icon: 'sparkles', badge: 'AI' },
  { id: 'replay', label: 'Dags-replay', sub: 'Timme-för-timme puls för vald dag', icon: 'play' },
  { id: 'impact', label: 'Pacing & Anomalier', sub: 'Avvikelser och TB-påverkan', icon: 'activity' },
  { id: 'ops', label: 'Standup & Operativt', sub: 'Morgonavstämning till chatt & EOD', icon: 'check-circle' },
  { id: 'twin', label: 'Team Digital Twin', sub: 'Scenariomodellering för teamet', icon: 'team', managerOnly: true },
];

export default function ToolsHubPage() {
  const router = useRouter();
  const { me, data, loading, toast, setFocusMode, motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;
  const today = data?.now?.slice(0, 10) || todayISO();
  const isManager = me.role === 'manager';

  const months = useMemo(() => {
    const all = (data?.team || []).flatMap((m) => m.entries || []);
    return monthOptions(all, currentMonthKey()).slice().reverse();
  }, [data?.team]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonthKey());
  const [selectedScope, setSelectedScope] = useState<string>(() => (me.role === 'manager' ? 'team' : me.username));
  const [activeTool, setActiveTool] = useState<ToolTabId>('simulator');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('tool') || params.get('view') || params.get('tab') || '').toLowerCase();
    if (q === 'simulator' || q === 'planner' || q === 'ask' || q === 'replay' || q === 'impact' || q === 'ops' || q === 'twin') {
      if (q === 'twin' && !isManager) {
        setActiveTool('simulator');
      } else {
        setActiveTool(q);
      }
    }
  }, [isManager]);

  const visibleTabs = useMemo(
    () => TOOL_TABS.filter((t) => !t.managerOnly || isManager),
    [isManager],
  );

  function selectTool(id: ToolTabId) {
    setActiveTool(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tool', id);
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }

  const sellers = useMemo(
    () => (data?.team || []).filter((m) => m.role === 'seller'),
    [data?.team],
  );

  const allSellerEntries = useMemo(
    () => sellers.flatMap((m) => (m.entries || []) as Entry[]),
    [sellers],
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
    return isManager ? 'team' : me.username;
  }, [selectedScope, sellers, isManager, me.username]);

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

  const smartGoal = useMemo(
    () =>
      buildSmartGoalEngine({
        scope: activeScope === 'team' ? 'team' : 'personal',
        username: activeScope,
        displayName: scopeTarget.displayName,
        monthKey: selectedMonth,
        entries: scopeEntries,
        targetSales: scopeTarget.sales,
        targetTb: scopeTarget.tb,
        explicitPlannedHours: scopeTarget.plannedHours,
        heroBaseStatus: data?.heroBaseStatus,
        today,
      }),
    [activeScope, scopeTarget, selectedMonth, scopeEntries, data?.heroBaseStatus, today],
  );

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

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={116} />
        <Skeleton height={340} />
      </div>
    );
  }

  const totalWd = Math.max(1, workdaysInMonth(selectedMonth));
  const { start, end } = monthBounds(selectedMonth);
  const curMonth = currentMonthKey();
  const isCurrentMonth = selectedMonth === curMonth;
  const elapsedWd = isCurrentMonth
    ? Math.max(0, today < start ? 0 : workdaysBetween(start, today > end ? end : today))
    : selectedMonth < curMonth
      ? totalWd
      : 0;
  const remainingWorkdays = isCurrentMonth
    ? Math.max(1, totalWd - elapsedWd + (isWorkday(today) && today <= end ? 1 : 0))
    : totalWd;

  const scopedMonthRows = scopeEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  const totalSales = scopedMonthRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const totalTb = scopedMonthRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const avgTbPerSale = totalSales > 0 ? Math.round(totalTb / totalSales) : scopeTarget.sales > 0 ? Math.round(scopeTarget.tb / scopeTarget.sales) : 450;

  const withCalls = scopedMonthRows.filter((e) => (e.calls || 0) > 0);
  const totalC = withCalls.reduce((s, e) => s + Number(e.calls || 0), 0);
  const totalK = withCalls.reduce((s, e) => s + Number(e.contacts || 0), 0);
  const totalSWithCalls = withCalls.reduce((s, e) => s + Number(e.sales || 0), 0);
  const callsPerDay = withCalls.length ? Math.round(totalC / withCalls.length) : 45;
  const contactRatePct = totalC > 0 ? Math.min(95, Math.max(5, Math.round((totalK / totalC) * 100))) : 35;
  const conversionPct = totalK > 0 ? Math.min(85, Math.max(5, Math.round((totalSWithCalls / totalK) * 100))) : 30;
  const hasSimTelemetry = withCalls.length >= 2 && totalK > 0;

  const impactBaselineDailySales =
    smartGoal.currentSalesPerDay != null && smartGoal.currentSalesPerDay > 0
      ? smartGoal.currentSalesPerDay
      : Math.max(1, scopeTarget.sales / totalWd);
  const impactDailyHours =
    scopedMonthRows.length > 0 && smartGoal.workedHours > 0
      ? Math.round((smartGoal.workedHours / scopedMonthRows.length) * 10) / 10
      : 7.5;
  const impactRatePerHour =
    smartGoal.currentSalesPerHour != null && smartGoal.currentSalesPerHour > 0
      ? smartGoal.currentSalesPerHour
      : impactBaselineDailySales / Math.max(1, impactDailyHours);

  const todayRows = scopeEntries.filter((e) => e.entry_date === today);
  const todaySales = todayRows.reduce((s, e) => s + Number(e.sales || 0), 0);
  const todayTb = todayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0);
  const plannerDailySalesGoal =
    activeScope === 'team'
      ? Math.max(1, sellers.reduce((sum, s) => sum + Number(s.goals?.daily_sales || 0), 0) || Math.round(scopeTarget.sales / totalWd))
      : activeSeller?.goals?.daily_sales || Math.max(1, Math.round(scopeTarget.sales / totalWd));
  const plannerDailyTbGoal =
    activeScope === 'team'
      ? Math.max(1000, sellers.reduce((sum, s) => sum + Number(s.goals?.daily_tb || 0), 0) || Math.round(scopeTarget.tb / totalWd))
      : activeSeller?.goals?.daily_tb || Math.max(1000, Math.round(scopeTarget.tb / totalWd));
  const plannerCallsPerSale = totalSWithCalls > 0 ? totalC / totalSWithCalls : null;

  const currentTabMeta = visibleTabs.find((t) => t.id === activeTool) || visibleTabs[0];

  function launchFocusMode() {
    setFocusMode(true);
    router.push('/');
  }

  return (
    <div className="ll-page">
      <SpotlightSurface className="card" ariaLabel="Verktygshubb" beam>
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">
              <Icon name="wrench" size={12} /> VERKTYG &amp; SIMULATORER
            </span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>
              Label Lab Verktyg
            </h1>
            <p className="ll-subtitle" style={{ marginTop: 4, maxWidth: 620 }}>
              Alla interaktiva simulatorer, snabbfrågor, dags-replay och operativa hjälpmedel samlade på en ren arbetsyta.
            </p>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj månad för verktyg"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={activeScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              aria-label="Välj dataunderlag"
            >
              <option value="team">Hela teamet</option>
              {sellers.map((s) => (
                <option key={s.username} value={s.username}>
                  {s.display_name}
                </option>
              ))}
            </select>

            <button type="button" className="btn btn-sm btn-ghost" onClick={launchFocusMode}>
              <Icon name="maximize" size={14} /> Fokusläge
            </button>
            <Link href="/ai-coach" className="btn btn-sm btn-ghost">
              <Icon name="ai" size={14} /> AI Coach
            </Link>
          </div>
        </div>
      </SpotlightSurface>

      <nav className="ll-radar-tabs" aria-label="Välj verktyg">
        {visibleTabs.map((tab) => {
          const isOn = activeTool === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`ll-radar-tab ${isOn ? 'on' : ''}`}
              onClick={() => selectTool(tab.id)}
              aria-current={isOn ? 'page' : undefined}
            >
              {isOn && !quiet && (
                <motion.span
                  layoutId="tools-tab-pill"
                  className="ll-tab-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                />
              )}
              <span className="ll-tab-inner">
                <Icon name={tab.icon} size={14} />
                <span>{tab.label}</span>
                {tab.badge && <span className="ll-radar-tab-badge">{tab.badge}</span>}
                {tab.id === 'impact' && anomalies.some((a) => a.classification === 'actual_issue') && (
                  <span className="ll-radar-tab-dot" aria-label="Aktiv avvikelse" />
                )}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="row-between" style={{ padding: '0 2px', gap: 10, flexWrap: 'wrap' }}>
        <div className="muted" style={{ fontSize: 12.5 }}>
          <strong style={{ color: 'var(--tx)' }}>{currentTabMeta.label}</strong> — {currentTabMeta.sub}
        </div>
        <Badge tone="aqua">{scopeTarget.displayName} · {monthLabel(selectedMonth)}</Badge>
      </div>

      {activeTool === 'simulator' && (
        <WhatIfSimulator
          defaultCallsPerDay={callsPerDay}
          defaultContactRatePct={contactRatePct}
          defaultConversionPct={conversionPct}
          defaultAvgTb={avgTbPerSale}
          workdays={totalWd}
          salesTarget={scopeTarget.sales}
          tbTarget={scopeTarget.tb}
          hasHistoricalTelemetry={hasSimTelemetry}
          actualSales={totalSales}
          actualTb={totalTb}
          defaultRemainingWorkdays={remainingWorkdays}
          defaultFutureHours={smartGoal.remainingPlannedHours ?? Math.max(8, remainingWorkdays * 6)}
          defaultDealsPerHour={smartGoal.currentSalesPerHour ?? 1.0}
        />
      )}

      {activeTool === 'planner' && (
        <div className="stack" style={{ gap: 16 }}>
          <SmartDayPlannerCard
            dailySalesGoal={plannerDailySalesGoal}
            dailyTbGoal={plannerDailyTbGoal}
            todaySales={todaySales}
            todayTb={todayTb}
            historicalSalesPerHour={smartGoal.currentSalesPerHour}
            historicalCallsPerSale={plannerCallsPerSale}
            historicalAvgTb={avgTbPerSale}
          />
          <section className="card" aria-label="Relaterade arbetsverktyg">
            <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div>
                <span className="ll-kicker aqua">KOPPLAT HJÄLPMEDEL</span>
                <div style={{ fontSize: 15, fontWeight: 650, marginTop: 3 }}>
                  Redo för fokuserat ringpass?
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                  Starta Fokusläge med samtalstimer, live-takt och 3D-kommandozon — eller justera dina dagsmål.
                </p>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={launchFocusMode}>
                  <Icon name="maximize" size={14} /> Starta Fokusläge
                </button>
                <Link href="/goals" className="btn btn-sm btn-ghost">
                  <Icon name="goals" size={14} /> Mina mål
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTool === 'ask' && (
        <section className="card" style={{ padding: '20px 22px' }}>
          <AskLabelLabWorkspace monthKey={selectedMonth} />
        </section>
      )}

      {activeTool === 'replay' && (
        <DayReplayPanel sellers={sellers} today={today} />
      )}

      {activeTool === 'impact' && (
        <div className="stack" style={{ gap: 18 }}>
          <AnomalyDetectorPanel anomalies={anomalies} />
          <RevenueImpactPanel
            baselineDailySales={impactBaselineDailySales}
            baselineAvgTbPerSale={avgTbPerSale}
            baselineDailyHours={impactDailyHours}
            baselineSalesPerHour={impactRatePerHour}
            workdaysInMonth={totalWd}
          />
        </div>
      )}

      {activeTool === 'ops' && (
        <OperationsHubPanel
          pack={opsPack}
          isManager={isManager}
          targetTb={scopeTarget.tb}
          onToast={toast}
        />
      )}

      {activeTool === 'twin' && isManager && (
        <TeamDigitalTwinPanel
          sellers={sellers}
          monthlyGoals={data?.monthlyGoals || []}
          monthKey={selectedMonth}
          heroBaseStatus={data?.heroBaseStatus}
          isManager={isManager}
          today={today}
        />
      )}
    </div>
  );
}
