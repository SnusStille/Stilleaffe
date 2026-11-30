'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/app-provider';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon } from '@/components/icons';
import { CommandOrb3D } from '@/components/three/command-orb';
import { Badge, Skeleton } from '@/components/ui';
import { SalesRadarCard } from '@/components/sales-radar-chart';
import { buildAiSalesIntelligence, buildSalesRadarData } from '@/lib/evolution-engine';
import { currentMonthKey, monthLabel, monthOptions, todayISO } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

export default function SalesRadarPage() {
  const router = useRouter();
  const { me, data, loading, motionMode, reducedMotion } = useApp();
  const today = data?.now?.slice(0, 10) || todayISO();
  const isManager = me.role === 'manager';

  const months = useMemo(() => {
    const all = (data?.team || []).flatMap((m) => m.entries || []);
    return monthOptions(all, currentMonthKey()).slice().reverse();
  }, [data?.team]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonthKey());
  const [selectedScope, setSelectedScope] = useState<string>(() => (me.role === 'manager' ? 'team' : me.username));

  // Redirect legacy ?view= / ?tab= deep links into the new /tools hub
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const v = (params.get('view') || params.get('tab') || '').toLowerCase();
    if (v === 'ask' || v === 'twin' || v === 'replay' || v === 'impact' || v === 'ops' || v === 'simulator' || v === 'planner') {
      router.replace(`/tools?tool=${encodeURIComponent(v)}`);
    }
  }, [router]);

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

  const topInsights = useMemo(
    () =>
      buildAiSalesIntelligence({
        scope: activeScope === 'team' ? 'team' : 'personal',
        username: activeScope,
        displayName: scopeTarget.displayName,
        monthKey: selectedMonth,
        entries: scopeEntries,
        smartGoal: radar.smartGoal,
        today,
      }).slice(0, 3),
    [activeScope, scopeTarget.displayName, selectedMonth, scopeEntries, radar.smartGoal, today],
  );

  const radarScopes = useMemo(() => {
    const base = [{ id: 'team', label: 'Hela teamet' }];
    for (const s of sellers) base.push({ id: s.username, label: s.display_name });
    return base;
  }, [sellers]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={96} />
        <Skeleton height={340} />
      </div>
    );
  }

  return (
    <div className="ll-page">
      <SpotlightSurface className="card radar-hero-card" ariaLabel="Sales Radar huvud" beam>
        <div className="radar-hero-left">
          <div className="ll-kicker aqua">SALES RADAR · {monthLabel(selectedMonth).toUpperCase()}</div>
          <h1 className="ll-title" style={{ marginTop: 4 }}>
            Lugn lägesbild i 6 dimensioner
          </h1>
          <p className="ll-subtitle" style={{ marginTop: 4, maxWidth: 540 }}>
            Fysisk 3D-lägesbild över volym, takt, konvertering, TB, uthållighet och fokus.
          </p>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 14 }}>
            <Badge tone="aqua">Index {radar.overallScore}/100</Badge>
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
          </div>
        </div>

        <div className="radar-hero-orb-box" aria-hidden="true">
          <CommandOrb3D
            quiet={motionMode === 'quiet' || reducedMotion}
            score={radar.overallScore}
            size={148}
          />
          <div className="radar-hero-orb-meta num">
            <strong>{radar.overallScore}</strong>
            <span className="muted" style={{ fontSize: 11.5 }}>/ 100 radarindex</span>
          </div>
        </div>
      </SpotlightSurface>

      <SalesRadarCard
        radar={radar}
        scopes={radarScopes}
        selectedScope={activeScope}
        onSelectScope={(id) => setSelectedScope(id)}
      />

      <section className="card" style={{ padding: '18px 20px' }} aria-label="Fokus just nu">
        <div className="row-between" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <Icon name="sparkles" size={15} />
            <h2 className="ll-h2" style={{ margin: 0 }}>Fokus just nu</h2>
            {topInsights.length > 0 && <span className="ll-radar-tab-badge">{topInsights.length}</span>}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Badge tone="aqua">{scopeTarget.displayName} · {monthLabel(selectedMonth, 'short')}</Badge>
            <Link href="/month?view=analys" className="btn btn-xs btn-ghost">
              Personlig analys <Icon name="arrow-right" size={12} />
            </Link>
          </div>
        </div>

        {topInsights.length > 0 ? (
          <div className="grid g-3" style={{ gap: 12 }}>
            {topInsights.map((ins) => (
              <article
                key={ins.id}
                style={{
                  border: '1px solid var(--bd)',
                  borderRadius: 12,
                  padding: '14px 15px',
                  background: 'rgba(255,255,255,0.02)',
                }}
              >
                <div className="row-between" style={{ gap: 8, marginBottom: 6 }}>
                  <Badge tone={ins.priority === 'positive' ? 'mint' : ins.priority === 'high' ? 'gold' : 'aqua'}>
                    {ins.dataKind}
                  </Badge>
                  <span className="muted num" style={{ fontSize: 11 }}>{ins.category}</span>
                </div>
                <strong style={{ display: 'block', fontSize: 14, lineHeight: 1.35, marginBottom: 5 }}>
                  {ins.title}
                </strong>
                <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.45, marginBottom: 6 }}>
                  {ins.recommendation}
                </p>
                {ins.evidence && (
                  <span className="muted num" style={{ fontSize: 11 }}>{ins.evidence}</span>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>
            Logga fler dagar i vald månad för att se prioriterade signaler.
          </p>
        )}
      </section>
    </div>
  );
}
