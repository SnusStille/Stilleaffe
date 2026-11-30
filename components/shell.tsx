'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from './app-provider';
import { BrandMark } from './brand';
import { SiteFooter } from './cookie-consent';
import { Icon } from './icons';
import { EntryForm } from './entry-form';
import { Modal } from './ui';
import { CommandPalette } from './command-palette';
import { DailyFocusModal } from './daily-focus';
import { ShortcutsModal } from './shortcuts';
import { PlatinumAurora, studioSceneModeForPath } from './platinum-backdrop';
import { NotificationCenter } from './notification-center';
import { MiniMusicPlayer } from './mini-player';
import { LabelLabRadio } from './label-lab-radio';
import { AskLabelLabFloating } from './ask-label-lab';
import { PageTransition } from './page-transition';
import { useQuickPlus } from './use-quick-plus';
import { buildCommands, buildDynamicEntryCommands, buildDynamicPersonAndPeriodCommands, commandsFor, NAV_ITEMS, type Command, type NavItem } from '@/lib/command';
import { getMemberStatusDef } from '@/lib/chat-constants';
import { buildDayStandupText, buildShareText, buildWeeklyDigest } from '@/lib/report';
import {
  addDays,
  dateLabel,
  fmt,
  monthBounds,
  monthEntries,
  monthOf,
  todayISO,
  weekMonday,
  workdaysInMonth,
} from '@/lib/calc';
import { resolveMonthGoals } from '@/lib/monthly-goals';
import type { Entry, Goals } from '@/lib/types';

const ROUTE_META: Record<string, { section: string; title: string }> = {
  '/': { section: 'Översikt', title: 'Dashboard' },
  '/radar': { section: 'Översikt', title: 'Sales Radar' },
  '/month': { section: 'Personligt', title: 'Månad' },
  '/goals': { section: 'Personligt', title: 'Mina mål' },
  '/stats': { section: 'Personligt', title: 'Månad · Analys' },
  '/history': { section: 'Personligt', title: 'Historik' },
  '/motivation': { section: 'Personligt', title: 'Motivation' },
  '/advent': { section: 'Översikt', title: 'Julkalendern' },
  '/mission': { section: 'Översikt', title: 'Julkalendern' },
  '/team': { section: 'Team', title: 'Teamöversikt' },
  '/team/stats': { section: 'Team', title: 'Teamöversikt · Analys' },
  '/team/chat': { section: 'Team', title: 'Gruppchatt' },
  '/tools': { section: 'Verktyg', title: 'Verktyg' },
  '/ai-coach': { section: 'Verktyg', title: 'AI Coach' },
  '/settings': { section: 'Konto', title: 'Konto' },
};

function isTypingTarget(el: EventTarget | null) {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    me,
    data,
    error,
    isOffline,
    reload,
    toast,
    motionMode,
    sound,
    setSound,
    setMotionMode,
    sidebarCollapsed,
    setSidebarCollapsed,
    focusMode,
    setFocusMode,
    register,
    openRegister,
    closeRegister,
    dailyFocusOpen,
    closeDailyFocus,
    paletteOpen,
    setPaletteOpen,
    askOpen,
    setAskOpen,
    helpOpen,
    setHelpOpen,
    unreadChatCount,
    chatSnapshot,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const rafMoveRef = useRef<number>(0);
  const prevPathRef = useRef<string>(pathname);
  const { plus } = useQuickPlus();

  const meta = ROUTE_META[pathname] || { section: 'Label Lab', title: 'Label Lab' };

  useEffect(() => {
    if (prevPathRef.current === '/' && pathname !== '/' && focusMode) {
      setFocusMode(false);
    }
    prevPathRef.current = pathname;
    setMenuOpen(false);
    setAccountMenuOpen(false);
    if (typeof document !== 'undefined') {
      document.title = `${meta.title} — Label Lab`;
    }
  }, [pathname, meta.title, focusMode, setFocusMode]);

  useEffect(() => {
    return () => {
      if (rafMoveRef.current) window.cancelAnimationFrame(rafMoveRef.current);
    };
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [accountMenuOpen]);

  function onShellPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (motionMode === 'quiet' || e.pointerType !== 'mouse' || !shellRef.current) return;
    const x = Math.round(e.clientX);
    const y = Math.round(e.clientY);
    if (rafMoveRef.current) window.cancelAnimationFrame(rafMoveRef.current);
    rafMoveRef.current = window.requestAnimationFrame(() => {
      shellRef.current?.style.setProperty('--sx', `${x}px`);
      shellRef.current?.style.setProperty('--sy', `${y}px`);
    });
  }

  const isSeller = me.role === 'seller';
  const active = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/month') return pathname === '/month' || pathname === '/stats';
    if (href === '/team') return pathname === '/team' || pathname === '/team/stats';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const overviewNav = useMemo(() => NAV_ITEMS.filter((n) => n.section === 'ÖVERSIKT'), []);
  const personalNav = useMemo(() => NAV_ITEMS.filter((n) => n.section === 'PERSONLIGT'), []);
  const teamNav = useMemo(() => NAV_ITEMS.filter((n) => n.section === 'TEAM'), []);
  const toolsNav = useMemo(() => NAV_ITEMS.filter((n) => n.section === 'VERKTYG'), []);
  const accountNav = useMemo(() => NAV_ITEMS.filter((n) => n.section === 'KONTO'), []);

  const commands = useMemo(() => {
    const staticCmds = commandsFor(buildCommands(), me.role);
    const dynamicPeopleAndPeriod = data
      ? buildDynamicPersonAndPeriodCommands({
          role: me.role,
          teamMembers: data.team || [],
          today: data.now?.slice(0, 10),
        })
      : [];
    const dynamicEntries = data
      ? buildDynamicEntryCommands({
          role: me.role,
          myEntries: data.myEntries || [],
          teamMembers: data.team || [],
        })
      : [];
    return [...staticCmds, ...dynamicPeopleAndPeriod, ...dynamicEntries];
  }, [me.role, data]);

  // Real month pulse shown in sidebar footer (zero simulated numbers)
  const sidePulse = useMemo(() => {
    if (!data) return null;
    const today = data.now?.slice(0, 10) || todayISO();
    const monthKey = monthOf(today);
    const bounds = monthBounds(monthKey);
    const baselineByUser: Record<string, Goals> = {};
    for (const m of data.team || []) baselineByUser[m.username] = m.goals;
    const goals = resolveMonthGoals(data.monthlyGoals || [], monthKey, data.team || [], baselineByUser);
    const sellers = (data.team || []).filter((m) => m.role === 'seller');
    if (isSeller) {
      const myMonth = monthEntries(data.myEntries || [], monthKey);
      const sales = myMonth.reduce((s, e) => s + e.sales, 0);
      const target = goals.personal[me.username]?.sales_target || 140;
      const pct = target > 0 ? Math.min(100, Math.round((sales / target) * 100)) : 0;
      return { label: 'Månadstakt', sales, target, pct, href: '/month' };
    }
    const teamSales = sellers.reduce(
      (sum, s) => sum + s.entries.filter((e) => e.entry_date >= bounds.start && e.entry_date <= bounds.end).reduce((x, e) => x + e.sales, 0),
      0,
    );
    const target = goals.team.sales_target || 1;
    const pct = Math.min(100, Math.round((teamSales / target) * 100));
    return { label: 'Teamtakt', sales: teamSales, target, pct, href: '/team' };
  }, [data, isSeller, me.username]);

  // Real daily goal badge next to profile name (e.g. "5/7")
  const dailyProfileStat = useMemo(() => {
    if (!data) return null;
    const today = data.now?.slice(0, 10) || todayISO();
    const monthKey = monthOf(today);
    const workdays = Math.max(1, workdaysInMonth(monthKey));
    const baselineByUser: Record<string, Goals> = {};
    for (const m of data.team || []) baselineByUser[m.username] = m.goals;
    const goals = resolveMonthGoals(data.monthlyGoals || [], monthKey, data.team || [], baselineByUser);
    const sellers = (data.team || []).filter((m) => m.role === 'seller');

    if (isSeller) {
      const myMember = sellers.find((s) => s.username === me.username);
      const todaySales = (data.myEntries || [])
        .filter((e) => e.entry_date === today)
        .reduce((s, e) => s + Number(e.sales || 0), 0);
      const target =
        data.dailyFocusToday?.sales_target && data.dailyFocusToday.sales_target > 0
          ? data.dailyFocusToday.sales_target
          : myMember?.goals?.daily_sales && myMember.goals.daily_sales > 0
            ? myMember.goals.daily_sales
            : Math.max(1, Math.round((goals.personal[me.username]?.sales_target || 140) / workdays));
      return { todaySales, target, label: `${todaySales}/${target}` };
    }

    const teamTodaySales = sellers.reduce(
      (sum, s) => sum + s.entries.filter((e) => e.entry_date === today).reduce((x, e) => x + Number(e.sales || 0), 0),
      0,
    );
    const sellerDailySum = sellers.reduce((sum, s) => sum + Number(s.goals?.daily_sales || 0), 0);
    const target = sellerDailySum > 0 ? sellerDailySum : Math.max(1, Math.round((goals.team.sales_target || 140) / workdays));
    return { todaySales: teamTodaySales, target, label: `${teamTodaySales}/${target}` };
  }, [data, isSeller, me.username]);

  const myChatPresence = useMemo(() => {
    const found = chatSnapshot?.presence?.find((p) => p.username === me.username);
    return found ? getMemberStatusDef(found.status) : null;
  }, [chatSnapshot?.presence, me.username]);

  async function refresh(quiet = false) {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
    if (!quiet) toast('Siffrorna är uppdaterade.');
  }

  async function copyReport() {
    if (!data) return toast('Ingen data att kopiera ännu.', 'err');
    const members = (data.team || []).map((t) => ({
      ...t,
      entries: t.entries.map((e) => ({ ...e, note: null, rating: null, mood: null, tags: [] })) as Entry[],
    }));
    const text = buildShareText(todayISO().slice(0, 7), members, me);
    try {
      await navigator.clipboard.writeText(text);
      toast('Månadsrapporten är kopierad.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function copyWeekly() {
    if (!data) return toast('Ingen data att kopiera ännu.', 'err');
    const members = (data.team || []).map((t) => ({
      ...t,
      entries: t.entries.map((e) => ({ ...e, note: null, rating: null, mood: null, tags: [] })) as Entry[],
    }));
    const text = buildWeeklyDigest(members, me);
    try {
      await navigator.clipboard.writeText(text);
      toast('Veckobrevet är kopierat.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function copyDayStandup() {
    if (!data) return toast('Ingen data att kopiera ännu.', 'err');
    const today = data.now?.slice(0, 10) || todayISO();
    const sellers = (data.team || []).filter((t) => t.role === 'seller');
    const subject = me.role === 'seller' ? sellers.find((s) => s.username === me.username) : sellers[0];
    const src = (me.role === 'seller' ? data.myEntries : sellers.flatMap((s) => s.entries)) as Entry[];
    const todayRows = src.filter((e) => e.entry_date === today);
    const mon = weekMonday(today);
    const sun = addDays(mon, 6);
    const weekSales = src.filter((e) => e.entry_date >= mon && e.entry_date <= sun).reduce((s, e) => s + Number(e.sales || 0), 0);
    const { start, end } = monthBounds(today.slice(0, 7));
    const monthSales = src.filter((e) => e.entry_date >= start && e.entry_date <= end).reduce((s, e) => s + Number(e.sales || 0), 0);
    const monthTarget = me.role === 'seller' ? Number(subject?.goals.monthly_sales || 140) : sellers.reduce((s, m) => s + Number(m.goals.monthly_sales || 0), 0);
    const weekTarget = me.role === 'seller' ? Number(subject?.goals.weekly_sales || 35) : sellers.reduce((s, m) => s + Number(m.goals.weekly_sales || 0), 0);
    const workdays = Math.max(1, workdaysInMonth(today.slice(0, 7)));
    const dailyTarget = Math.max(1, Math.round(monthTarget / workdays));
    const text = buildDayStandupText({
      displayName: me.role === 'seller' ? me.display_name : 'Teamet',
      today,
      todaySales: todayRows.reduce((s, e) => s + Number(e.sales || 0), 0),
      todayTb: todayRows.reduce((s, e) => s + Number(e.tb_sek || 0), 0),
      todayCalls: todayRows.reduce((s, e) => s + Number(e.calls || 0), 0),
      todayHours: todayRows.reduce((s, e) => s + Number(e.hours || 0), 0),
      dailyTarget,
      weekSales,
      weekTarget,
      monthSales,
      monthTarget,
      note: me.role === 'seller' ? todayRows[0]?.note : null,
    });
    try {
      await navigator.clipboard.writeText(text);
      toast('Dagens avstämning är kopierad.');
    } catch {
      toast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function runCommand(c: Command) {
    switch (c.action.type) {
      case 'navigate': return router.push(c.action.href);
      case 'register': return openRegister({ date: c.action.date });
      case 'edit-entry': return openRegister({ date: c.action.entry.entry_date, entry: c.action.entry });
      case 'quick-plus': return void plus();
      case 'refresh': return void refresh();
      case 'copy-day': return void copyDayStandup();
      case 'copy-report': return void copyReport();
      case 'copy-weekly': return void copyWeekly();
      case 'toggle-sound':
        setSound(!sound);
        return toast(sound ? 'Ljudet är avstängt.' : 'Ljudet är påslaget.', 'info');
      case 'toggle-motion': {
        const next = motionMode === 'studio' ? 'quiet' : 'studio';
        setMotionMode(next);
        return toast(next === 'studio' ? 'Studio-läge: 3D-bakgrund & full rörelse.' : 'Tyst läge: minimal rörelse.', 'info');
      }
      case 'toggle-sidebar': {
        const next = !sidebarCollapsed;
        setSidebarCollapsed(next);
        return toast(next ? 'Kompakt sidomeny aktiverad.' : 'Expanderad sidomeny aktiverad.', 'info');
      }
      case 'toggle-focus': {
        const next = !focusMode;
        setFocusMode(next);
        if (next && pathname !== '/') router.push('/');
        return toast(next ? 'Focus Mode aktiverat.' : 'Återgick till vanlig vy.', 'info');
      }
      case 'ask-ai':
        setAskOpen(true);
        return;
      case 'shortcuts': return setHelpOpen(true);
      case 'logout': return logout();
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    router.replace('/login?e=logged_out');
    router.refresh();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
        return;
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false);
        setAskOpen(false);
        setHelpOpen(false);
        setMenuOpen(false);
        setAccountMenuOpen(false);
        return;
      }
      if (isTypingTarget(e.target) || mod || e.altKey) return;
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setHelpOpen(!helpOpen);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setAskOpen(!askOpen);
      } else if (e.key === 'n' || e.key === 'N') {
        if (isSeller) { e.preventDefault(); openRegister(); }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        void refresh();
      } else if (e.key === '[') {
        e.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        const next = !focusMode;
        setFocusMode(next);
        if (next && pathname !== '/') router.push('/');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSeller, openRegister, setPaletteOpen, setAskOpen, askOpen, setHelpOpen, paletteOpen, helpOpen, sidebarCollapsed, setSidebarCollapsed, focusMode, setFocusMode, pathname]);

  function renderNavLink(item: NavItem) {
    const isOn = active(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`nav-item ${isOn ? 'on' : ''}`}
        aria-current={isOn ? 'page' : undefined}
        title={sidebarCollapsed ? item.label : undefined}
      >
        <Icon name={item.icon} />
        <span className="nav-item-text">{item.label}</span>
        {item.badge === 'chat' && unreadChatCount > 0 && (
          <span className="nav-badge-count" aria-label={`${unreadChatCount} olästa meddelanden`}>
            {unreadChatCount > 99 ? '99+' : unreadChatCount}
          </span>
        )}
      </Link>
    );
  }

  return (
    <div
      ref={shellRef}
      className={`app-shell${sidebarCollapsed ? ' is-collapsed' : ''}${focusMode && pathname === '/' ? ' is-focus-mode' : ''}`}
      data-motion={motionMode}
      onPointerMove={onShellPointerMove}
    >
      <PlatinumAurora
        active={motionMode === 'studio'}
        mode={studioSceneModeForPath(pathname)}
      />
      <div className="shell-lantern" aria-hidden="true" />

      <aside className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}`} aria-label="Huvudnavigation">
        <div className="sidebar_brand">
          <div className="brand-lockup">
            <BrandMark size={32} />
            <div className="brand-copy">
              <div className="brand-name">LABEL <span className="lab">LAB</span></div>
              <div className="brand-sub">STUDIO PERFORMANCE</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expandera sidomeny ([)' : 'Kollapsa sidomeny ([)'}
            title={sidebarCollapsed ? 'Expandera sidomeny ([)' : 'Kollapsa sidomeny ([)'}
          >
            <Icon name="panel-left" size={15} />
          </button>
        </div>

        <nav className="nav-sections" aria-label="Meny">
          <div className="nav-section">
            <div className="nav-section-label">ÖVERSIKT</div>
            <div className="nav-group">{overviewNav.map(renderNavLink)}</div>
          </div>

          <div className="nav-section">
            <div className="nav-section-label">PERSONLIGT</div>
            <div className="nav-group">{personalNav.map(renderNavLink)}</div>
          </div>

          <div className="nav-section">
            <div className="nav-section-label">TEAM</div>
            <div className="nav-group">{teamNav.map(renderNavLink)}</div>
          </div>

          <div className="nav-section">
            <div className="nav-section-label">VERKTYG</div>
            <div className="nav-group">{toolsNav.map(renderNavLink)}</div>
          </div>

          <div className="nav-section">
            <div className="nav-section-label">KONTO</div>
            <div className="nav-group">{accountNav.map(renderNavLink)}</div>
          </div>
        </nav>

        <div className="sidebar-footer">
          {sidePulse && !sidebarCollapsed && (
            <Link href={sidePulse.href} className="sidebar-pulse">
              <div className="sidebar-pulse-head">
                <span className="sidebar-pulse-lbl">
                  <span className="status-pip aqua" aria-hidden="true" />
                  {sidePulse.label}
                </span>
                <span className="sidebar-pulse-pct">{sidePulse.pct}%</span>
              </div>
              <div className="sidebar-pulse-bar">
                <span style={{ width: `${sidePulse.pct}%` }} />
              </div>
              <div className="sidebar-pulse-meta">
                {fmt(sidePulse.sales)} av {fmt(sidePulse.target)} sälj
              </div>
            </Link>
          )}

          <div className="sidebar-account-wrap" ref={accountRef}>
            {accountMenuOpen && (
              <div className="sidebar-account-pop" role="menu">
                <Link href="/settings" className="account-pop-item" onClick={() => setAccountMenuOpen(false)}>
                  <Icon name="settings" size={14} /> Mina inställningar
                </Link>
                <Link href="/ai-coach" className="account-pop-item" onClick={() => setAccountMenuOpen(false)}>
                  <Icon name="ai" size={14} /> AI Coach
                </Link>
                <button
                  type="button"
                  className="account-pop-item"
                  onClick={() => {
                    const next = motionMode === 'studio' ? 'quiet' : 'studio';
                    setMotionMode(next);
                    setAccountMenuOpen(false);
                    toast(next === 'studio' ? 'Studio-läge aktivt.' : 'Tyst läge aktivt.', 'info');
                  }}
                >
                  <Icon name="sparkles" size={14} />
                  {motionMode === 'studio' ? 'Byt till Tyst läge' : 'Byt till Studio-läge'}
                </button>
                <div className="account-pop-sep" />
                <button type="button" className="account-pop-item danger" onClick={logout}>
                  <Icon name="logout" size={14} /> Logga ut
                </button>
              </div>
            )}

            <div
              className="sidebar-user"
              role="button"
              tabIndex={0}
              aria-expanded={accountMenuOpen}
              aria-label="Kontomeny"
              onClick={() => setAccountMenuOpen((o) => !o)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAccountMenuOpen((o) => !o);
                }
              }}
            >
              <div className="sidebar-avatar-wrap">
                <div className={`avatar ${isSeller ? '' : 'manager'}`}>{me.display_name.slice(0, 1)}</div>
                <span
                  className={`sidebar-presence-dot tone-${myChatPresence?.tone || 'ok'}`}
                  title={myChatPresence ? `Status: ${myChatPresence.label}` : 'Aktiv'}
                  aria-hidden="true"
                />
              </div>
              <div className="sidebar-user-copy">
                <div className="sidebar-user-top">
                  <div className="u-name">{me.display_name}</div>
                  {dailyProfileStat && (
                    <span
                      className="sidebar-user-goal num"
                      title={isSeller ? `Dagens sälj / dagsmål (${dailyProfileStat.label})` : `Teamets sälj / dagsmål idag (${dailyProfileStat.label})`}
                    >
                      {dailyProfileStat.label}
                    </span>
                  )}
                </div>
                <div className="u-role">
                  {isSeller ? 'Säljare' : 'Chef'}
                  {myChatPresence && myChatPresence.id !== 'available' ? ` · ${myChatPresence.shortLabel}` : ''}
                </div>
              </div>
              <span className="sidebar-user-chev" aria-hidden="true">
                <Icon name="chevrons-up-down" size={13} />
              </span>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn mobile-only" aria-label="Meny" onClick={() => setMenuOpen(true)}>
              <Icon name="menu" />
            </button>
            <div className="mobile-brand">
              <BrandMark size={26} />
              <span className="brand-name" style={{ fontSize: 12 }}>LABEL <span className="lab">LAB</span></span>
            </div>
            <div className="topbar-crumbs">
              <span className="topbar-crumb-sec">{meta.section}</span>
              <span className="topbar-crumb-slash" aria-hidden="true">/</span>
              <span className="topbar-title">{meta.title}</span>
            </div>
            <span className="topbar-sep">·</span>
            <span className="topbar-date num">
              <span className="topbar-live-dot" aria-hidden="true" />
              {data?.now?.slice(0, 10) || todayISO()}
            </span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className={`ll-topbar-focus-btn${focusMode && pathname === '/' ? ' on' : ''}`}
              onClick={() => {
                if (pathname !== '/') {
                  setFocusMode(true);
                  router.push('/');
                } else {
                  setFocusMode(!focusMode);
                }
              }}
              aria-label={focusMode && pathname === '/' ? 'Lämna Focus Mode' : 'Aktivera Focus Mode'}
              title="Focus Mode (F)"
            >
              <Icon name={focusMode && pathname === '/' ? 'minimize' : 'maximize'} size={13} />
              <span className="hide-mobile">Focus Mode</span>
            </button>

            <button
              type="button"
              className={`ll-topbar-ask-btn${askOpen ? ' on' : ''}`}
              onClick={() => setAskOpen(!askOpen)}
              aria-label="Öppna Ask Label Lab AI-assistent"
              title="Ask Label Lab AI (A)"
            >
              <Icon name="sparkles" size={14} />
              <span className="hide-mobile">Ask AI</span>
            </button>

            <button
              type="button"
              className="icon-btn hide-mobile"
              onClick={() => setPaletteOpen(true)}
              aria-label="Globalt kommandocenter (⌘K)"
              title="Kommandocenter (⌘K)"
            >
              <Icon name="search" size={15} />
            </button>

            <NotificationCenter />

            <Link href="/team/chat" className="icon-btn chat-top-btn" aria-label="Gruppchatt" title="Gruppchatt">
              <Icon name="comments" size={16} />
              {unreadChatCount > 0 && <span className="top-dot-badge">{unreadChatCount > 9 ? '9+' : unreadChatCount}</span>}
            </Link>
            <button className="icon-btn" onClick={() => refresh()} aria-label="Uppdatera (R)" title="Uppdatera (R)">
              <Icon name="refresh" size={16} className={refreshing ? 'spin-icon' : ''} />
            </button>
            {isSeller && (
              <button className="btn btn-primary btn-sm hide-mobile" onClick={() => openRegister()}>
                <Icon name="plus" size={14} /> Registrera dag
              </button>
            )}
          </div>
        </header>

        {(isOffline || error) && (
          <div className={`shell-status-bar ${isOffline ? 'offline' : 'error'}`} role="status">
            <Icon name="alert-circle" size={15} />
            <span className="shell-status-text">
              {isOffline
                ? 'Ingen nätverksanslutning — väntar på uppkoppling. Eventuella formulärutkast sparas lokalt.'
                : `Kunde inte synka senaste datan: ${error}`}
            </span>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => void refresh()}>
              Försök igen
            </button>
          </div>
        )}

        <main className="page" id="main">
          <PageTransition motionMode={motionMode}>{children}</PageTransition>
        </main>
        <MiniMusicPlayer />
        <LabelLabRadio inFocusMode={focusMode} />
        {!focusMode && <AskLabelLabFloating />}
        <SiteFooter />
      </div>

      {register && (
        <RegisterDialog
          date={register.date}
          entry={register.entry}
          onClose={closeRegister}
        />
      )}

      {dailyFocusOpen && (
        <DailyFocusModal
          focus={data?.dailyFocusToday ?? null}
          today={data?.now?.slice(0, 10) || todayISO()}
          defaultSalesTarget={Number(data?.team?.find((m) => m.username === me.username)?.goals?.daily_sales || 7)}
          defaultTbTarget={Number(data?.team?.find((m) => m.username === me.username)?.goals?.daily_tb || 3000)}
          onClose={closeDailyFocus}
          onSaved={async () => {
            closeDailyFocus();
            await reload();
          }}
        />
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} onRun={runCommand} />
      <ShortcutsModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {menuOpen && (
        <div className="modal-backdrop" style={{ alignItems: 'stretch', padding: 0 }} onClick={() => setMenuOpen(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: 18 }}>
              <div className="row" style={{ gap: 10 }}>
                <BrandMark size={28} />
                <div className="brand-name" style={{ fontSize: 13.5 }}>LABEL <span className="lab">LAB</span></div>
              </div>
              <button className="modal-x" onClick={() => setMenuOpen(false)} aria-label="Stäng"><Icon name="x" size={16} /></button>
            </div>
            <div className="nav-section" style={{ marginBottom: 14 }}>
              <div className="nav-section-label">ÖVERSIKT</div>
              <div className="stack" style={{ gap: 3 }}>{overviewNav.map(renderNavLink)}</div>
            </div>
            <div className="nav-section" style={{ marginBottom: 14 }}>
              <div className="nav-section-label">PERSONLIGT</div>
              <div className="stack" style={{ gap: 3 }}>{personalNav.map(renderNavLink)}</div>
            </div>
            <div className="nav-section" style={{ marginBottom: 14 }}>
              <div className="nav-section-label">TEAM</div>
              <div className="stack" style={{ gap: 3 }}>{teamNav.map(renderNavLink)}</div>
            </div>
            <div className="nav-section" style={{ marginBottom: 14 }}>
              <div className="nav-section-label">VERKTYG</div>
              <div className="stack" style={{ gap: 3 }}>{toolsNav.map(renderNavLink)}</div>
            </div>
            <div className="nav-section">
              <div className="nav-section-label">KONTO</div>
              <div className="stack" style={{ gap: 3 }}>{accountNav.map(renderNavLink)}</div>
            </div>
            <div className="divider" />
            <div className="sidebar-user" style={{ marginBottom: 8 }}>
              <div className={`avatar ${isSeller ? '' : 'manager'}`}>{me.display_name.slice(0, 1)}</div>
              <div className="sidebar-user-copy">
                <div className="sidebar-user-top">
                  <div className="u-name">{me.display_name}</div>
                  {dailyProfileStat && (
                    <span className="sidebar-user-goal num">{dailyProfileStat.label}</span>
                  )}
                </div>
                <div className="u-role">{isSeller ? 'Säljare' : 'Chef'}</div>
              </div>
            </div>
            <button className="btn btn-ghost btn-block" onClick={logout}>
              <Icon name="logout" size={15} /> Logga ut
            </button>
          </div>
        </div>
      )}

      <nav className="mobile-dock" aria-label="Snabbmeny mobil">
        <Link href="/" className={`mobile-dock-item ${active('/') ? 'on' : ''}`}>
          <Icon name="overview" size={17} />
          <span>Översikt</span>
        </Link>
        <Link href="/advent" className={`mobile-dock-item ${active('/advent') ? 'on' : ''}`}>
          <Icon name="calendar" size={17} />
          <span>Kalender</span>
        </Link>
        {isSeller ? (
          <button type="button" className="mobile-dock-item cta" onClick={() => openRegister()}>
            <Icon name="plus" size={18} />
            <span>Logga</span>
          </button>
        ) : (
          <Link href="/month" className={`mobile-dock-item ${active('/month') ? 'on' : ''}`}>
            <Icon name="month" size={17} />
            <span>Månad</span>
          </Link>
        )}
        <Link href="/team/chat" className={`mobile-dock-item ${active('/team/chat') ? 'on' : ''}`} style={{ position: 'relative' }}>
          <Icon name="comments" size={17} />
          <span>Chatt</span>
          {unreadChatCount > 0 && <span className="dock-unread">{unreadChatCount > 9 ? '9+' : unreadChatCount}</span>}
        </Link>
        <button type="button" className="mobile-dock-item" onClick={() => setMenuOpen(true)}>
          <Icon name="menu" size={17} />
          <span>Meny</span>
        </button>
      </nav>
    </div>
  );
}

function RegisterDialog({ date, entry, onClose }: { date: string | null; entry: Entry | null; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={entry?.id ? 'Uppdatera registrering' : date && date !== todayISO() ? `Registrera ${dateLabel(date).toLowerCase()}` : 'Registrera dagens resultat'} width={720}>
      <EntryForm key={`${date || 'today'}-${entry?.id || 'new'}`} initial={entry} date={date || undefined} onSaved={onClose} onCancel={onClose} />
    </Modal>
  );
}
