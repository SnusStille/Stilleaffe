'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app-provider';
import { Icon } from '@/components/icons';
import { Avatar, Badge, Progress, Skeleton } from '@/components/ui';
import { MonthlyGoalModal } from '@/components/monthly-goal-modal';
import {
  currentMonthKey,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  pct,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

export default function TeamPage() {
  const { data, loading, me, reload, toast } = useApp();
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

  if (loading) {
    return (
      <div className="sa-page">
        <Skeleton height={68} />
        <Skeleton height={180} />
        <Skeleton height={220} />
      </div>
    );
  }

  if (!data) {
    return <div className="card"><h3>Kunde inte ladda teamet</h3></div>;
  }

  const editingTarget = goalModal
    ? goalModal.scope === 'team'
      ? resolvedGoals.team
      : resolvedGoals.personal[goalModal.username || ''] || { sales_target: 140, tb_target: 60000, goal_note: '' }
    : null;

  return (
    <div className="sa-page">
      <div className="sa-hero" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <div className="sa-label" style={{ color: 'var(--sa-accent)', marginBottom: 6 }}>
            TEAM &amp; SÄLJARE · {monthLabel(selectedMonth).toUpperCase()}
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            Teamöversikt
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--sa-text-2)', marginTop: 4 }}>
            Aktiva säljare, personliga mål och lagets samlade resultat.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Välj månad"
          >
            {months.map((m) => (
              <option key={m} value={m}>{monthLabel(m)}</option>
            ))}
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
      </div>

      {/* Team summary row */}
      <section className="sa-card" aria-label="Lagets totalsummering">
        <div className="grid g-4">
          <div>
            <div className="sa-label">Teamets försäljningar</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>
              {fmt(teamSales)} <span style={{ fontSize: 13, color: 'var(--sa-muted)' }}>/ {fmt(resolvedGoals.team.sales_target)}</span>
            </div>
            <div style={{ fontSize: 12, color: '#34d399', marginTop: 2 }}>{teamSalesPct}% uppfyllt</div>
          </div>
          <div>
            <div className="sa-label">Teamets TB</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{fmtMoney(teamTb)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>{teamTbPct}% av {fmtMoney(resolvedGoals.team.tb_target)}</div>
          </div>
          <div>
            <div className="sa-label">Arbetsdagar i månaden</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>{workdaysInMonth(selectedMonth)}</div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>{sellers.length} aktiv säljare</div>
          </div>
          <div>
            <div className="sa-label">Ledning</div>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>
              {managers.map((m) => m.display_name).join(' · ')}
            </div>
            <div style={{ fontSize: 12, color: 'var(--sa-muted)', marginTop: 2 }}>Chefer</div>
          </div>
        </div>
      </section>

      {/* Active Sellers List */}
      <div className="stack" style={{ gap: 12 }}>
        {sellerRows.map((row) => (
          <section key={row.username} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name={row.display_name} role="seller" size="sm" />
                <div>
                  <div style={{ fontSize: 17, fontWeight: 650 }}>
                    {row.display_name}
                    {row.username === me.username && (
                      <span style={{ fontSize: 11, color: 'var(--sa-muted)', marginLeft: 6 }}>(du)</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--sa-muted)' }}>
                    {row.days} registrerade dagar · {row.hours > 0 ? `${f1(row.hours)} h arbetad tid` : 'inga timmar loggade'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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

            <div className="grid g-4">
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>Försäljningar</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {fmt(row.sales)} <span style={{ fontSize: 13, color: 'var(--sa-muted)', fontWeight: 500 }}>/ {fmt(row.salesTarget)}</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>Total TB</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{fmtMoney(row.tb)}</div>
                <div style={{ fontSize: 11, color: 'var(--sa-muted)' }}>{row.tbPct}% av {fmtMoney(row.tbTarget)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>Sälj / arbetad timme</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{row.salesPerHour != null ? f1(row.salesPerHour) : '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--sa-muted)' }}>Återstår till säljmål</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {row.sales >= row.salesTarget ? 'Uppnått' : `${fmt(row.salesTarget - row.sales)} st`}
                </div>
              </div>
            </div>

            <Progress value={row.salesPct} />
          </section>
        ))}
      </div>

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
