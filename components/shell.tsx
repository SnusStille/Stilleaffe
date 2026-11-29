'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from './app-provider';
import { BrandMark } from './brand';
import { Icon, type IconName } from './icons';
import { EntryForm } from './entry-form';
import { Modal } from './ui';
import { CommandPalette } from './command-palette';
import { ShortcutsModal } from './shortcuts';
import { useQuickPlus } from './use-quick-plus';
import { buildCommands, commandsFor, type Command } from '@/lib/command';
import { buildDayStandupText, buildShareText, buildWeeklyDigest } from '@/lib/report';
import { addDays, dateLabel, monthBounds, todayISO, weekMonday, workdaysInMonth } from '@/lib/calc';
import type { Entry } from '@/lib/types';

type NavItem = { href: string; label: string; icon: IconName };

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: 'overview' },
  { href: '/month', label: 'Månad', icon: 'month' },
  { href: '/stats', label: 'Statistik', icon: 'stats' },
  { href: '/team', label: 'Team', icon: 'team' },
  { href: '/advent', label: 'Julkalendern', icon: 'calendar' },
  { href: '/settings', label: 'Inställningar', icon: 'settings' },
];

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/month': 'Månadsöversikt',
  '/stats': 'Statistik',
  '/team': 'Team & Säljare',
  '/advent': 'Julkalendern',
  '/settings': 'Inställningar',
};

function isMac() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
}

function isTypingTarget(el: EventTarget | null) {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    me, data, reload, toast, motionMode, sound, setSound, setMotionMode,
    register, openRegister, closeRegister, paletteOpen, setPaletteOpen, helpOpen, setHelpOpen,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const rafMoveRef = useRef<number>(0);
  const { plus } = useQuickPlus();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (rafMoveRef.current) window.cancelAnimationFrame(rafMoveRef.current);
    };
  }, []);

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
  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const commands = useMemo(() => commandsFor(buildCommands(), me.role), [me.role]);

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
      case 'quick-plus': return void plus();
      case 'refresh': return void refresh();
      case 'copy-day': return void copyDayStandup();
      case 'copy-report': return void copyReport();
      case 'copy-weekly': return void copyWeekly();
      case 'toggle-sound': setSound(!sound); return toast(sound ? 'Ljudet är avstängt.' : 'Ljudet är påslaget.', 'info');
      case 'toggle-motion': {
        const next = motionMode === 'studio' ? 'quiet' : 'studio';
        setMotionMode(next);
        return toast(next === 'studio' ? 'Studio-läge: full rörelse.' : 'Tyst läge: minimal rörelse.', 'info');
      }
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
        setHelpOpen(false);
        setMenuOpen(false);
        return;
      }
      if (isTypingTarget(e.target) || mod || e.altKey) return;
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setHelpOpen(!helpOpen);
      } else if (e.key === 'n' || e.key === 'N') {
        if (isSeller) { e.preventDefault(); openRegister(); }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        void refresh();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSeller, openRegister, setPaletteOpen, setHelpOpen, paletteOpen, helpOpen]);

  return (
    <div ref={shellRef} className="app-shell" data-motion={motionMode} onPointerMove={onShellPointerMove}>
      <div className="shell-lantern" aria-hidden="true" />
      <aside className="sidebar" aria-label="Huvudnavigation">
        <div className="sidebar_brand">
          <BrandMark size={36} />
          <div>
            <div className="brand-name">LABEL <span className="lab">LAB</span></div>
            <div className="brand-sub">SALES PERFORMANCE</div>
          </div>
        </div>

        <nav className="nav-group" aria-label="Meny">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-item ${active(item.href) ? 'on' : ''}`}
              aria-current={active(item.href) ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <button className="side-kbd" onClick={() => setPaletteOpen(true)} aria-label="Sök eller hoppa till (Ctrl+K)">
          <Icon name="search" size={14} />
          <span>Sök…</span>
          <kbd className="kbd">{isMac() ? '⌘' : 'Ctrl'}</kbd><kbd className="kbd">K</kbd>
        </button>

        <div className="sidebar-user">
          <div className={`avatar ${isSeller ? '' : 'manager'}`}>{me.display_name.slice(0, 1)}</div>
          <div>
            <div className="u-name">{me.display_name}</div>
            <div className="u-role">{isSeller ? 'Säljare' : 'Chef'}</div>
          </div>
          <button className="u-logout" onClick={logout} title="Logga ut" aria-label="Logga ut">
            <Icon name="logout" size={15} />
          </button>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn mobile-only" aria-label="Meny" onClick={() => setMenuOpen(true)}>
              <Icon name="menu" />
            </button>
            <div className="mobile-brand">
              <BrandMark size={28} />
              <span className="brand-name" style={{ fontSize: 12 }}>LABEL <span className="lab">LAB</span></span>
            </div>
            <span className="topbar-title">{TITLES[pathname] || 'Label Lab'}</span>
            <span className="topbar-sep">·</span>
            <span className="topbar-date">
              <span className="topbar-live-dot" aria-hidden="true" />
              {dateLabel(todayISO())}
            </span>
          </div>
          <div className="topbar-right">
            <button className="icon-btn" onClick={() => setHelpOpen(true)} aria-label="Kortkommandon (?)" title="Kortkommandon (?)">
              <Icon name="keyboard" size={16} />
            </button>
            <button className="icon-btn" onClick={() => refresh()} aria-label="Uppdatera (R)" title="Uppdatera (R)">
              <Icon name="refresh" size={16} className={refreshing ? 'spin-icon' : ''} />
            </button>
            {isSeller && (
              <button className="btn btn-primary btn-sm" onClick={() => openRegister()}>
                <Icon name="plus" size={14} /> Registrera dag
              </button>
            )}
          </div>
        </header>

        <main className="page" id="main">{children}</main>
      </div>

      {register && (
        <RegisterDialog
          date={register.date}
          entry={register.entry}
          onClose={closeRegister}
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
            <div className="stack" style={{ gap: 4 }}>
              {NAV_ITEMS.map((item) => (
                <Link key={item.href} href={item.href} className={`nav-item ${active(item.href) ? 'on' : ''}`}>
                  <Icon name={item.icon} /> <span>{item.label}</span>
                </Link>
              ))}
            </div>
            <div className="divider" />
            <div className="sidebar-user" style={{ marginBottom: 8 }}>
              <div className={`avatar ${isSeller ? '' : 'manager'}`}>{me.display_name.slice(0, 1)}</div>
              <div>
                <div className="u-name">{me.display_name}</div>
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
          <span>Hem</span>
        </Link>
        <Link href="/month" className={`mobile-dock-item ${active('/month') ? 'on' : ''}`}>
          <Icon name="month" size={17} />
          <span>Månad</span>
        </Link>
        {isSeller ? (
          <button type="button" className="mobile-dock-item cta" onClick={() => openRegister()}>
            <Icon name="plus" size={18} />
            <span>Logga</span>
          </button>
        ) : (
          <Link href="/stats" className={`mobile-dock-item ${active('/stats') ? 'on' : ''}`}>
            <Icon name="stats" size={17} />
            <span>Statistik</span>
          </Link>
        )}
        <Link href="/team" className={`mobile-dock-item ${active('/team') ? 'on' : ''}`}>
          <Icon name="team" size={17} />
          <span>Team</span>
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
