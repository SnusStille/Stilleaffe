'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import { TiltCard } from '@/components/tilt-card';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import {
  currentMonthKey,
  dateLabel,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  pct,
  todayISO,
  workdaysInMonth,
} from '@/lib/calc';

const TeamTrophy3D = dynamic(
  () => import('@/components/three/team-trophy').then((m) => m.TeamTrophy3D),
  { ssr: false, loading: () => <div className="ll-trophy-canvas" aria-hidden="true" /> },
);

const JERSEY_NUMBER: Record<string, string> = {
  stille: '10',
  fredland: '7',
  affe: '9',
};
import { evaluateAchievements } from '@/lib/achievements';
import { weekDuel } from '@/lib/analysis';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { computeTeamRecords } from '@/lib/records';
import type { Entry, Goals } from '@/lib/types';

export default function TeamPage() {
  const { data, loading, me, reload, toast, reducedMotion, motionMode } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const [selectedMonth, setSelectedMonth] = useState<string>(curMonth);
  const [goalModal, setGoalModal] = useState<{ scope: 'team' | 'personal'; username?: string } | null>(null);

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const managers = useMemo(() => (data?.team || []).filter((t) => t.role === 'manager'), [data]);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    return data.team.flatMap((t) => t.entries as Entry[]);
  }, [data]);

  const months = useMemo(
    () => monthOptions(allEntries, curMonth).slice().reverse(),
    [allEntries, curMonth],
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

  const bounds = useMemo(() => monthBounds(selectedMonth), [selectedMonth]);

  const sellerRows = useMemo(() => {
    return sellers.map((s) => {
      const monthEntries = s.entries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end);
      const sales = monthEntries.reduce((sum, e) => sum + Number(e.sales || 0), 0);
      const tb = monthEntries.reduce((sum, e) => sum + Number(e.tb_sek || 0), 0);
      const hours = monthEntries.reduce((sum, e) => sum + Number(e.hours || 0), 0);
      const target = resolvedGoals.personal[s.username] || {
        sales_target: s.goals.monthly_sales,
        tb_target: s.goals.monthly_tb,
        goal_note: '',
      };
      return {
        username: s.username,
        display_name: s.display_name,
        days: monthEntries.length,
        sales,
        tb,
        hours,
        salesPerHour: hours > 0 ? sales / hours : null,
        salesTarget: target.sales_target,
        tbTarget: target.tb_target,
        goalNote: target.goal_note,
        salesPct: pct(sales, target.sales_target),
        tbPct: pct(tb, target.tb_target),
      };
    });
  }, [sellers, bounds, resolvedGoals.personal]);

  const teamSales = sellerRows.reduce((s, r) => s + r.sales, 0);
  const teamTb = sellerRows.reduce((s, r) => s + r.tb, 0);
  const teamSalesPct = pct(teamSales, resolvedGoals.team.sales_target);
  const teamTbPct = pct(teamTb, resolvedGoals.team.tb_target);

  const bestMonthDay = useMemo(() => {
    const inMonth = allEntries.filter(
      (e) => sellers.some((s) => s.username === e.seller_username) && e.entry_date >= bounds.start && e.entry_date <= bounds.end,
    );
    return inMonth.reduce<{ entry_date: string; sales: number; tb_sek: number } | null>(
      (best, e) => (!best || Number(e.sales) > best.sales ? { entry_date: e.entry_date, sales: Number(e.sales), tb_sek: Number(e.tb_sek) } : best),
      null,
    );
  }, [allEntries, sellers, bounds]);

  const records = useMemo(() => {
    const sellerIds = new Set(sellers.map((s) => s.username));
    const nameByUser: Record<string, string> = {};
    for (const m of data?.team || []) nameByUser[m.username] = m.display_name;
    return computeTeamRecords(
      allEntries.filter((e) => sellerIds.has(e.seller_username)),
      nameByUser,
    );
  }, [allEntries, sellers, data?.team]);

  const today = data?.now?.slice(0, 10) || todayISO();
  const topSeller = useMemo(
    () => sellerRows.slice().sort((a, b) => b.sales - a.sales || b.tb - a.tb)[0] || sellerRows[0],
    [sellerRows],
  );
  const teamAchievements = useMemo(() => {
    const sellerIds = new Set(sellers.map((s) => s.username));
    const sellerEntries = allEntries.filter((e) => sellerIds.has(e.seller_username));
    const workdays = Math.max(1, workdaysInMonth(selectedMonth));
    return evaluateAchievements(
      sellerEntries,
      { daily_sales: Math.max(1, Math.round(resolvedGoals.team.sales_target / workdays)) },
      today,
    );
  }, [allEntries, sellers, selectedMonth, resolvedGoals.team.sales_target, today]);

  const duel = useMemo(() => {
    if (!data?.team) return null;
    return weekDuel(
      data.team.map((t) => ({ ...t, entries: t.entries as Entry[] })),
      today,
    );
  }, [data?.team, today]);

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={106} />
        <Skeleton height={200} />
      </div>
    );
  }

  if (!data) {
    return <div className="ll-page"><div className="card"><h3>Kunde inte ladda teamet</h3></div></div>;
  }

  const editingTarget = goalModal
    ? goalModal.scope === 'team'
      ? resolvedGoals.team
      : resolvedGoals.personal[goalModal.username || ''] || { sales_target: 140, tb_target: 60000, goal_note: '' }
    : null;

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker mint">Team · {monthLabel(selectedMonth)}</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Team &amp; Säljare</h1>
          <p className="ll-subtitle">
            Aktiva säljare, personliga mål och lagets gemensamma tempo.
          </p>
        </div>

        <div className="ll-actions">
          <select className="select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} aria-label="Välj månad">
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          {isManager && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setGoalModal({ scope: 'team' })}>
              <Icon name="target" size={14} /> Teammål
            </button>
          )}
          <Link href="/month" className="btn btn-sm btn-ghost">
            Månadsöversikt
          </Link>
        </div>
      </header>

      {/* Team Strip */}
      <section className="ll-strip" aria-label="Lagets totalsummering">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Teamets sälj</span>
          <span className="ll-strip-val">{fmt(teamSales)} <small style={{ fontSize: 13, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(resolvedGoals.team.sales_target)}</small></span>
          <span className="ll-strip-sub" style={{ color: 'var(--mint)' }}>{teamSalesPct}% uppfyllt</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Teamets TB</span>
          <span className="ll-strip-val">{fmtMoney(teamTb)}</span>
          <span className="ll-strip-sub">{teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Bästa säljdag</span>
          <span className="ll-strip-val">{bestMonthDay ? `${fmt(bestMonthDay.sales)} st` : '—'}</span>
          <span className="ll-strip-sub">{bestMonthDay ? `${dateLabel(bestMonthDay.entry_date)} · ${fmtMoney(bestMonthDay.tb_sek)}` : `${workdaysInMonth(selectedMonth)} arbetsdagar`}</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Ledning</span>
          <span className="ll-strip-val" style={{ fontSize: 17, marginTop: 4 }}>{managers.map((m) => `#${JERSEY_NUMBER[m.username] || '·'} ${m.display_name}`).join(' · ')}</span>
          <span className="ll-strip-sub">Chefer</span>
        </div>
      </section>

      {/* Active Sellers */}
      <div className="stack">
        {sellerRows.map((row) => (
          <TiltCard key={row.username} maxTilt={2.8}>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="ll-jersey-crest" title={`Sverigetröja #${JERSEY_NUMBER[row.username] || '10'}`}>
                    #{JERSEY_NUMBER[row.username] || '10'}
                  </span>
                  <Avatar name={row.display_name} role="seller" size="sm" />
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 650 }}>
                      {row.display_name}
                      {row.username === me.username && <span style={{ fontSize: 12, color: 'var(--mu)', marginLeft: 6 }}>(du)</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--mu)' }}>
                      {row.days} loggade dagar · {row.hours > 0 ? `${f1(row.hours)} h arbetad tid` : 'inga timmar loggade'}
                    </div>
                  </div>
                </div>

                <div className="row" style={{ gap: 8 }}>
                  <Badge tone={row.salesPct >= 100 ? 'mint' : 'ice'}>{row.salesPct}% säljmål</Badge>
                  {(isManager || row.username === me.username) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setGoalModal({ scope: 'personal', username: row.username })}
                    >
                      <Icon name="edit" size={14} /> Ändra mål
                    </button>
                  )}
                </div>
              </div>

              <Progress value={row.salesPct} />

              <div className="ll-card-foot" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                <div>
                  <div className="ll-card-foot-label">Försäljningar</div>
                  <div className="ll-card-foot-val">
                    {fmt(row.sales)} <span style={{ fontSize: 12, color: 'var(--mu)', fontWeight: 500 }}>/ {fmt(row.salesTarget)}</span>
                  </div>
                </div>
                <div>
                  <div className="ll-card-foot-label">Total TB</div>
                  <div className="ll-card-foot-val">
                    {fmtMoney(row.tb)} <span style={{ fontSize: 12, color: 'var(--mu)', fontWeight: 500 }}>({row.tbPct}%)</span>
                  </div>
                </div>
                <div>
                  <div className="ll-card-foot-label">Sälj / timme</div>
                  <div className="ll-card-foot-val">{row.salesPerHour != null ? f1(row.salesPerHour) : '—'}</div>
                </div>
                <div>
                  <div className="ll-card-foot-label">Återstår</div>
                  <div className="ll-card-foot-val">
                    {row.sales >= row.salesTarget ? 'Uppnått' : `${fmt(row.salesTarget - row.sales)} st`}
                  </div>
                </div>
              </div>
            </section>
          </TiltCard>
        ))}
      </div>

      {/* Team Records & Milestones */}
      <section aria-label="Rekord & Milstolpar">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 650 }}>Rekord &amp; Milstolpar</h2>
          <Badge tone="gold">Hela historiken</Badge>
        </div>
        <div className="ll-strip">
          <div className="ll-strip-item">
            <span className="ll-strip-label">Bästa enskilda dag</span>
            <span className="ll-strip-val">{records.bestDay ? `${fmt(records.bestDay.sales)} st` : '—'}</span>
            <span className="ll-strip-sub">
              {records.bestDay
                ? `${records.bestDay.display_name} · ${dateLabel(records.bestDay.entry_date)}`
                : 'Inga loggade dagar än'}
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Bästa månad</span>
            <span className="ll-strip-val">{records.bestMonth ? `${fmt(records.bestMonth.sales)} st` : '—'}</span>
            <span className="ll-strip-sub">
              {records.bestMonth
                ? `${monthLabel(records.bestMonth.month_key)} · ${fmtMoney(records.bestMonth.tb_sek)}`
                : '—'}
            </span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Längsta teamstreak</span>
            <span className="ll-strip-val">{records.longestStreak} dgr</span>
            <span className="ll-strip-sub">Arbetsdagar i följd med sälj</span>
          </div>
          <div className="ll-strip-item">
            <span className="ll-strip-label">Total historik</span>
            <span className="ll-strip-val">{fmt(records.lifetime.sales)} st</span>
            <span className="ll-strip-sub">{fmtMoney(records.lifetime.tb)} · {records.lifetime.days} aktiva dagar</span>
          </div>
        </div>
      </section>

      {/* 3D Championship Trophy & Team Badges Showcase */}
      <section className="card ll-trophy-grid" aria-label="Månadscup och Utmärkelser">
        <div className="ll-trophy-stage">
          <TeamTrophy3D
            teamPct={teamSalesPct}
            teamSales={teamSales}
            leaderName={topSeller?.display_name || 'Team'}
            reducedMotion={reducedMotion || motionMode === 'quiet'}
          />
          <div style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--mu)', marginTop: 4 }}>
            Dra för att rotera 3D-pokalen · {monthLabel(selectedMonth)}
          </div>
        </div>

        <div className="ll-trophy-badges">
          <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="ll-kicker gold">Troféskåp &amp; Utmärkelser</span>
              <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
                {teamAchievements.unlockedCount} av {teamAchievements.badges.length} upplåsta
              </h2>
            </div>
            {teamAchievements.currentStreak > 0 && (
              <Badge tone="gold">🔥 {teamAchievements.currentStreak} dgr aktiv svit</Badge>
            )}
          </div>
          <div className="ll-badges-grid">
            {teamAchievements.badges.map((b) => (
              <div key={b.id} className={`ll-ach-card ${b.unlocked ? `unlocked tone-${b.tone}` : 'locked'}`}>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <span style={{ fontSize: 18 }}>{b.emoji}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 650, color: b.unlocked ? 'var(--mint)' : 'var(--mu)' }}>
                    {b.unlocked ? 'Upplåst' : b.progressText}
                  </span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 650, color: b.unlocked ? 'var(--tx)' : 'var(--tx-2)' }}>
                  {b.title}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 2, lineHeight: 1.4 }}>
                  {b.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Head-to-Head Weekly Duel when 2+ sellers exist */}
      {duel && (
        <section className="card" aria-label="Veckoduell">
          <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="ll-kicker ice">Veckoduell · {duel.rangeLabel}</span>
              <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
                {duel.leader != null
                  ? `${duel.sellers[duel.leader].display_name} leder veckan med +${fmt(duel.margin)} sälj`
                  : 'Veckans ställning mellan säljarna'}
              </h2>
            </div>
            <Badge tone="ice">{duel.weekKey}</Badge>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Säljare</th>
                  {duel.days.map((d) => <th key={d.date} className="r">{d.label}</th>)}
                  <th className="r">Totalt</th>
                </tr>
              </thead>
              <tbody>
                {duel.sellers.map((s, si) => (
                  <tr key={s.username}>
                    <td><b>{s.display_name}</b></td>
                    {duel.days.map((d) => (
                      <td key={d.date} className="r num">
                        {d.future ? '·' : d.values[si] == null ? '—' : fmt(d.values[si]!)}
                      </td>
                    ))}
                    <td className="r num"><b>{fmt(s.week)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {goalModal && editingTarget && (
        <MonthlyGoalModal
          open
          onClose={() => setGoalModal(null)}
          monthKey={selectedMonth}
          scope={goalModal.scope}
          username={goalModal.username}
          displayName={
            goalModal.scope === 'personal'
              ? sellers.find((s) => s.username === goalModal.username)?.display_name
              : undefined
          }
          initialSales={editingTarget.sales_target}
          initialTb={editingTarget.tb_target}
          initialNote={editingTarget.goal_note}
          onSaved={async () => {
            await reload();
            toast('Månadsmålet är uppdaterat.');
          }}
        />
      )}
    </div>
  );
}
