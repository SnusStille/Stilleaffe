'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './app-provider';
import { Icon, type IconName } from './icons';
import { openWorkdays } from '@/lib/analysis';
import { f1, fmt, fmtMoney, isWorkday, monthBounds, monthEntries, monthOf, todayISO, workdaysBetween, workdaysInMonth } from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import type { Entry, Goals } from '@/lib/types';

type NotificationCategory = 'Takt & förslag' | 'Teamchatt' | 'Mål & milstolpar' | 'System & synk';

export type StudioNotification = {
  id: string;
  category: NotificationCategory;
  priority: number; // 1 = high, 2 = medium, 3 = info
  title: string;
  detail: string;
  icon: IconName;
  href?: string;
  actionLabel?: string;
  onAction?: () => void;
};

const STORAGE_KEY = 'll_read_notifications_v1';

function readDismissedIds(): Set<string> {
  try {
    const c = readStoredCookieConsent();
    if (c !== null && !c.preferences) return new Set();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeDismissedIds(ids: Set<string>) {
  try {
    const c = readStoredCookieConsent();
    if (c !== null && !c.preferences) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids].slice(-60)));
  } catch {}
}

export function NotificationCenter() {
  const { me, data, isOffline, error, unreadChatCount, chatSnapshot, openRegister, openDailyFocus } = useApp();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReadIds(readDismissedIds());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = useMemo<StudioNotification[]>(() => {
    const list: StudioNotification[] = [];
    const today = data?.now?.slice(0, 10) || todayISO();
    const monthKey = monthOf(today);

    if (isOffline || error) {
      list.push({
        id: `sys-net-${isOffline ? 'off' : 'err'}-${today}`,
        category: 'System & synk',
        priority: 1,
        title: isOffline ? 'Offline-läge aktivt' : 'Anslutningsproblem upptäckt',
        detail: isOffline
          ? 'Visar senast hämtade värden. Nya registreringar pausas tills du är online igen.'
          : error || 'Kunde inte uppdatera alla fält från servern.',
        icon: 'alert-circle',
      });
    }

    if (unreadChatCount > 0) {
      const latestMsg = chatSnapshot?.messages
        ?.filter((m) => !m.deleted_at && m.sender_username !== me.username)
        .slice(-1)[0];
      list.push({
        id: `chat-unread-${latestMsg?.id ?? unreadChatCount}`,
        category: 'Teamchatt',
        priority: 1,
        title: `${unreadChatCount} oläst${unreadChatCount === 1 ? ' meddelande' : 'a meddelanden'} i Teamchatt`,
        detail: latestMsg
          ? `${latestMsg.sender_name}: "${latestMsg.body.slice(0, 64)}${latestMsg.body.length > 64 ? '…' : ''}"`
          : 'Nya meddelanden väntar i lagets interna chatt.',
        icon: 'comments',
        href: '/team/chat',
        actionLabel: 'Öppna chatt',
      });
    }

    if (data) {
      const sellers = data.team.filter((m) => m.role === 'seller');
      const baselineByUser: Record<string, Goals> = {};
      for (const m of data.team) baselineByUser[m.username] = m.goals;
      const monthGoals = resolveMonthGoals(data.monthlyGoals || [], monthKey, data.team || [], baselineByUser);

      const bounds = monthBounds(monthKey);
      const totalWorkdays = Math.max(1, workdaysInMonth(monthKey));
      const elapsedWorkdays = today < bounds.start ? 0 : workdaysBetween(bounds.start, today > bounds.end ? bounds.end : today);
      const remainingWorkdays = Math.max(1, totalWorkdays - elapsedWorkdays + (isWorkday(today) && today <= bounds.end ? 1 : 0));
      const expectedPacePct = Math.round((elapsedWorkdays / totalWorkdays) * 100);

      if (me.role === 'seller') {
        const todayEntry = data.myEntries.find((e) => e.entry_date === today);
        const myTeam = sellers.find((s) => s.username === me.username);
        const dailyGoal = Number(myTeam?.goals?.daily_sales || 7);
        const myMonthEntries = monthEntries(data.myEntries, monthKey);
        const monthSales = myMonthEntries.reduce((s, e) => s + e.sales, 0);
        const monthTb = myMonthEntries.reduce((s, e) => s + e.tb_sek, 0);
        const target = monthGoals.personal[me.username];
        const monthTarget = target?.sales_target || 140;
        const monthPct = monthTarget > 0 ? Math.round((monthSales / monthTarget) * 100) : 0;
        const paceDiffPct = monthPct - expectedPacePct;
        const remainingSales = Math.max(0, monthTarget - monthSales);
        const needPerDay = remainingSales / remainingWorkdays;

        if (elapsedWorkdays >= 2 && paceDiffPct <= -4 && remainingSales > 0) {
          list.push({
            id: `pace-nudge-${monthKey}-${today}`,
            category: 'Takt & förslag',
            priority: 1,
            title: `Under måltakt (${paceDiffPct}%) — lägg in ett fokuspass`,
            detail: `Du behöver ${f1(needPerDay)} sälj/dag resterande ${remainingWorkdays} arbetsdagar för att nå ${fmt(monthTarget)} sälj.`,
            icon: 'trend',
            href: '/tools?tool=planner',
            actionLabel: 'Planera dagen',
          });
        }

        if (!data.dailyFocusToday) {
          list.push({
            id: `daily-focus-${today}`,
            category: 'Mål & milstolpar',
            priority: 1,
            title: 'Glöm inte sätta dagens mål & fokus',
            detail: `Starta ${today} med ett tydligt säljmål och fokusområde.`,
            icon: 'target',
            actionLabel: 'Sätt dagens fokus',
            onAction: () => {
              setOpen(false);
              openDailyFocus();
            },
          });
        }

        if (data.dailyMissionBridge?.revealed && !data.dailyMissionBridge.openedBySellerAt) {
          list.push({
            id: `advent-door-${data.dailyMissionBridge.missionDate}`,
            category: 'Mål & milstolpar',
            priority: 1,
            title: 'Ny lucka redo i Kalender',
            detail: `Luckan för ${data.dailyMissionBridge.missionDate} är redo — se arbetstid, säljmål och fokus.`,
            icon: 'calendar',
            href: '/advent',
            actionLabel: 'Öppna luckan',
          });
        }

        if (!todayEntry) {
          list.push({
            id: `goal-missing-${today}`,
            category: 'Mål & milstolpar',
            priority: 2,
            title: `Dagens siffror för ${today} saknas`,
            detail: `Dagsmål: ${dailyGoal} sälj. Logga dina avslut eller TB när du är redo.`,
            icon: 'plus',
            actionLabel: 'Registrera',
            onAction: () => {
              setOpen(false);
              openRegister({ date: today });
            },
          });
        } else if (todayEntry.sales >= dailyGoal) {
          list.push({
            id: `goal-daily-hit-${today}`,
            category: 'Mål & milstolpar',
            priority: 2,
            title: `Dagsmål nått (${fmt(todayEntry.sales)} / ${fmt(dailyGoal)} sälj)`,
            detail: `Du har loggat ${fmtMoney(todayEntry.tb_sek)} i TB idag.`,
            icon: 'award',
            href: '/',
            actionLabel: 'Visa översikt',
          });
        } else if (todayEntry.sales < dailyGoal && paceDiffPct < 0) {
          list.push({
            id: `daily-gap-${today}-${todayEntry.sales}`,
            category: 'Takt & förslag',
            priority: 2,
            title: `${fmt(dailyGoal - todayEntry.sales)} sälj kvar till dagens mål`,
            detail: `Kör en snabb simulering eller planera nästa ringtimme för att komma ikapp dagsmålet.`,
            icon: 'clock',
            href: '/tools?tool=simulator',
            actionLabel: 'Simulera pass',
          });
        }

        // Kalenderstyrt dag 1-förslag: dagens lucka har ett högre avtalsmål än standard
        const bridgeTodayTarget = data.dailyMissionBridge?.todayMission?.salesTarget;
        if (
          !todayEntry &&
          data.dailyMissionBridge?.todayMission?.revealed &&
          typeof bridgeTodayTarget === 'number' &&
          bridgeTodayTarget > dailyGoal
        ) {
          list.push({
            id: `mission-pace-${today}`,
            category: 'Takt & förslag',
            priority: 2,
            title: `Dagens lucka kräver ${fmt(bridgeTodayTarget)} avtal — högre än standard`,
            detail: `Kalenderns mål är ${fmt(bridgeTodayTarget)} avtal idag (standard ${fmt(dailyGoal)}). Planera ett extra ringpass för att hålla takt.`,
            icon: 'trend',
            href: '/tools?tool=planner',
            actionLabel: 'Planera pass',
          });
        }

        const missingWorkdays = openWorkdays(data.myEntries as Entry[], today, 5).filter((d) => d !== today);
        if (missingWorkdays.length > 0) {
          list.push({
            id: `missing-workdays-${missingWorkdays[0]}`,
            category: 'Mål & milstolpar',
            priority: 2,
            title: `${missingWorkdays.length} ologgad${missingWorkdays.length === 1 ? ' arbetsdag' : 'e arbetsdagar'}`,
            detail: `Saknas för ${missingWorkdays.join(', ')}.`,
            icon: 'calendar',
            actionLabel: `Registrera ${missingWorkdays[0]}`,
            onAction: () => {
              setOpen(false);
              openRegister({ date: missingWorkdays[0] });
            },
          });
        }

        if (monthPct >= 50) {
          const milestone = monthPct >= 100 ? 100 : monthPct >= 75 ? 75 : 50;
          list.push({
            id: `goal-month-${monthKey}-${milestone}`,
            category: 'Mål & milstolpar',
            priority: 2,
            title: `Månadsmilstolpe ${milestone}% passerad`,
            detail: `${fmt(monthSales)} sälj och ${fmtMoney(monthTb)} i TB hittills denna månad.`,
            icon: 'target',
            href: '/month',
            actionLabel: 'Visa månad',
          });
        }
      } else {
        // Manager notifications: real team coverage + team pace nudges
        const activeToday = sellers.filter((s) => s.entries.some((e) => e.entry_date === today && (e.sales > 0 || (e.calls || 0) > 0)));
        const teamSales = sellers.reduce(
          (sum, s) => sum + s.entries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end).reduce((x, e) => x + e.sales, 0),
          0,
        );
        const teamTarget = monthGoals.team.sales_target;
        const teamPct = teamTarget > 0 ? Math.round((teamSales / teamTarget) * 100) : 0;
        const teamPaceDiff = teamPct - expectedPacePct;
        const teamNeed = Math.max(0, teamTarget - teamSales) / remainingWorkdays;

        if (elapsedWorkdays >= 2 && teamPaceDiff <= -4 && teamSales < teamTarget) {
          list.push({
            id: `team-pace-nudge-${monthKey}-${today}`,
            category: 'Takt & förslag',
            priority: 1,
            title: `Teamet ligger ${Math.abs(teamPaceDiff)}% under måltakt`,
            detail: `Krävs ${f1(teamNeed)} sälj/dag i snitt för att nå teammålet på ${fmt(teamTarget)} sälj.`,
            icon: 'trend',
            href: '/tools?tool=impact',
            actionLabel: 'Se Pacing & Avvikelser',
          });
        }

        if (data.dailyMissionBridge?.revealed) {
          list.push({
            id: `advent-door-mgr-${data.dailyMissionBridge.missionDate}`,
            category: 'Mål & milstolpar',
            priority: 2,
            title: 'Dagens lucka i Kalender är upplåst',
            detail: `Luckan för ${data.dailyMissionBridge.missionDate} är öppen för säljteamet.`,
            icon: 'calendar',
            href: '/advent',
            actionLabel: 'Visa lucka',
          });
        }

        list.push({
          id: `team-today-${today}-${activeToday.length}`,
          category: 'Mål & milstolpar',
          priority: 2,
          title: `${activeToday.length} av ${sellers.length} säljare loggade idag`,
          detail: `Teamet ligger på ${fmt(teamSales)} / ${fmt(teamTarget)} sälj (${teamPct}%) efter ${elapsedWorkdays}/${totalWorkdays} arbetsdagar.`,
          icon: 'team',
          href: '/team',
          actionLabel: 'Öppna Team',
        });
      }

      if (data.heroBaseStatus) {
        const hb = data.heroBaseStatus;
        list.push({
          id: `hb-sync-${hb.lastSyncedAt || hb.verifiedSyncedDays}`,
          category: 'System & synk',
          priority: 3,
          title: hb.configured ? 'HeroBase03 koppling aktiv' : 'HeroBase03 inväntar konfiguration',
          detail: hb.configured
            ? `${hb.verifiedSyncedDays} verifierade synkdagar${hb.lastSyncedAt ? ` · Senast ${hb.lastSyncedAt.slice(0, 10)}` : ''}.`
            : 'Registrering sker manuellt tills HeroBase03-nycklar har aktiverats.',
          icon: 'activity',
          href: '/month',
          actionLabel: 'Se data',
        });
      }
    }

    return list.sort((a, b) => a.priority - b.priority);
  }, [data, error, isOffline, me.role, me.username, openRegister, openDailyFocus, unreadChatCount, chatSnapshot]);

  const unreadItems = items.filter((n) => !readIds.has(n.id));
  const unreadCount = unreadItems.length;

  const markRead = (id: string) => {
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    writeDismissedIds(next);
  };

  const markAllRead = () => {
    const next = new Set(readIds);
    items.forEach((n) => next.add(n.id));
    setReadIds(next);
    writeDismissedIds(next);
  };

  const categories: NotificationCategory[] = ['Takt & förslag', 'Teamchatt', 'Mål & milstolpar', 'System & synk'];

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`icon-btn notif-trigger ${open ? 'on' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifikationer${unreadCount > 0 ? ` (${unreadCount} olästa)` : ''}`}
        aria-expanded={open}
        title="Notifikationscenter"
      >
        <Icon name="bell" size={16} />
        {unreadCount > 0 && (
          <span className="notif-dot-badge" aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-popover" role="dialog" aria-label="Notifikationer">
          <div className="notif-head">
            <div className="notif-head-title">
              <span className="status-pip ok" />
              <span>Notifikationer</span>
              {unreadCount > 0 && <span className="notif-pill">{unreadCount} nya</span>}
            </div>
            {unreadCount > 0 && (
              <button type="button" className="notif-clear-btn" onClick={markAllRead}>
                Markera allt som läst
              </button>
            )}
          </div>

          <div className="notif-body">
            {items.length === 0 ? (
              <div className="notif-empty">
                <Icon name="check-circle" size={18} />
                <span>Allt är i fas just nu.</span>
              </div>
            ) : (
              categories.map((cat) => {
                const group = items.filter((n) => n.category === cat);
                if (!group.length) return null;
                return (
                  <div key={cat} className="notif-group">
                    <div className="notif-cat">{cat}</div>
                    {group.map((n) => {
                      const isUnread = !readIds.has(n.id);
                      return (
                        <div key={n.id} className={`notif-item ${isUnread ? 'unread' : 'read'}`}>
                          <div className={`notif-item-ic p-${n.priority}`}>
                            <Icon name={n.icon} size={14} />
                          </div>
                          <div className="notif-item-main">
                            <div className="notif-item-top">
                              <span className="notif-item-title">{n.title}</span>
                              {isUnread && <span className="notif-unread-pip" aria-label="Oläst" />}
                            </div>
                            <p className="notif-item-detail">{n.detail}</p>
                            <div className="notif-item-actions">
                              {n.href && (
                                <Link
                                  href={n.href}
                                  className="notif-link"
                                  onClick={() => {
                                    markRead(n.id);
                                    setOpen(false);
                                  }}
                                >
                                  {n.actionLabel || 'Öppna'} →
                                </Link>
                              )}
                              {n.onAction && (
                                <button
                                  type="button"
                                  className="notif-link"
                                  onClick={() => {
                                    markRead(n.id);
                                    n.onAction?.();
                                  }}
                                >
                                  {n.actionLabel || 'Kör'} →
                                </button>
                              )}
                              {isUnread && (
                                <button type="button" className="notif-mark" onClick={() => markRead(n.id)}>
                                  Markera läst
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
