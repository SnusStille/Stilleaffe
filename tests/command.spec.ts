import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, buildCommands, buildDynamicEntryCommands, commandsFor, fold, scoreCommand, searchCommands, type Command } from '@/lib/command';
import { DEFAULT_GOALS } from '@/lib/calc';

const c = (id: string, label: string, keywords = ''): Command => ({
  id,
  label,
  keywords,
  group: 'Navigera',
  icon: 'overview',
  action: { type: 'navigate', href: '/' },
});

describe('command palette search', () => {
  it('fold strips diacritics and punctuation', () => {
    expect(fold('Månadsresultat')).toBe('manadsresultat');
    expect(fold('  Åtgärder / Inställningar! ')).toBe('atgarder installningar');
    expect(fold('Julkalender')).toBe('julkalender');
  });

  it('ranks prefix matches above substring and fuzzy matches', () => {
    const m = c('m', 'Månad');
    const k = c('k', 'Statistik', 'månad');
    const f = c('f', 'Mina inställningar', 'm n a d');
    expect(scoreCommand('månad', m)).toBeGreaterThan(scoreCommand('månad', k));
    expect(scoreCommand('månad', k)).toBeGreaterThan(0);
    expect(scoreCommand('månad', f)).toBe(0);
    expect(scoreCommand('mnad', m)).toBeGreaterThan(0);
  });

  it('returns nothing for unrelated queries and keeps order for empty query', () => {
    const list = [c('a', 'Dashboard'), c('b', 'Teamöversikt'), c('c', 'Julkalender')];
    expect(searchCommands('zzzz', list)).toEqual([]);
    expect(searchCommands('', list).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('every token must match', () => {
    const list = [c('a', 'Kopiera månadsrapport', 'dela whatsapp'), c('b', 'Månad')];
    expect(searchCommands('kopiera månad', list).map((x) => x.id)).toEqual(['a']);
  });

  it('built-in commands cover the 5-group one-word navigation plus tool/analysis deep links and respect roles', () => {
    const all = buildCommands();
    const hrefs = all.filter((x) => x.action.type === 'navigate').map((x) => (x.action as { href: string }).href);
    expect(hrefs.sort()).toEqual([
      '/',
      '/advent',
      '/ai-coach',
      '/goals',
      '/history',
      '/month',
      '/month?view=analys',
      '/motivation',
      '/phrases',
      '/radar',
      '/settings',
      '/strategies',
      '/team',
      '/team/chat',
      '/team?view=analys',
      '/tools',
      '/tools?tool=impact',
      '/tools?tool=ops',
      '/tools?tool=planner',
      '/tools?tool=replay',
      '/tools?tool=simulator',
      '/tools?tool=twin',
    ]);
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    const seller = commandsFor(all, 'seller');
    const manager = commandsFor(all, 'manager');
    expect(seller.some((x) => x.action.type === 'register')).toBe(true);
    expect(seller.some((x) => x.id === 'nav:/tools?tool=twin')).toBe(false);
    expect(manager.some((x) => x.action.type === 'register')).toBe(false);
    expect(manager.some((x) => x.action.type === 'quick-plus')).toBe(false);
    expect(manager.some((x) => x.id === 'nav:/tools?tool=twin')).toBe(true);
  });

  it('search finds register, month goals, history, chat, calendar, heatmap, simulator, records, tools, and settings by synonym', () => {
    const all = commandsFor(buildCommands(), 'seller');
    expect(searchCommands('spara', all).some((x) => x.action.type === 'register')).toBe(true);
    expect(searchCommands('ljud', all).some((x) => x.action.type === 'toggle-sound')).toBe(true);
    expect(searchCommands('mål', all).some((x) => x.id === 'nav:/goals')).toBe(true);
    expect(searchCommands('mål', all).some((x) => x.id === 'nav:/month')).toBe(true);
    expect(searchCommands('historik', all).some((x) => x.id === 'nav:/history')).toBe(true);
    expect(searchCommands('chat', all).some((x) => x.id === 'nav:/team/chat')).toBe(true);
    expect(searchCommands('julkalender', all).some((x) => x.id === 'nav:/advent')).toBe(true);
    expect(searchCommands('lucka', all).some((x) => x.id === 'nav:/advent')).toBe(true);
    expect(searchCommands('heatmap', all).some((x) => x.id === 'nav:/month?view=analys')).toBe(true);
    expect(searchCommands('simulator', all).some((x) => x.id === 'nav:/tools?tool=simulator')).toBe(true);
    expect(searchCommands('dagsplanerare', all).some((x) => x.id === 'nav:/tools?tool=planner')).toBe(true);
    expect(searchCommands('verktyg', all).some((x) => x.id === 'nav:/tools')).toBe(true);
    expect(searchCommands('rekord', all).some((x) => x.id === 'nav:/team')).toBe(true);
    expect(searchCommands('veckobrev', all).some((x) => x.action.type === 'copy-weekly')).toBe(true);
    expect(searchCommands('avstämning', all).some((x) => x.action.type === 'copy-day')).toBe(true);
    expect(searchCommands('motivation', all).some((x) => x.id === 'nav:/motivation')).toBe(true);
  });

  it('organizes sidebar cleanly into ÖVERSIKT, PERSONLIGT, TEAM, VERKTYG, and KONTO with strict 1-word labels', () => {
    const bySection = (sec: 'ÖVERSIKT' | 'PERSONLIGT' | 'TEAM' | 'VERKTYG' | 'KONTO') =>
      NAV_ITEMS.filter((n) => n.section === sec).map((n) => n.href);
    expect(bySection('ÖVERSIKT')).toEqual(['/', '/radar', '/advent']);
    expect(bySection('PERSONLIGT')).toEqual(['/month', '/goals', '/history', '/motivation', '/ai-coach']);
    expect(bySection('TEAM')).toEqual(['/team', '/team/chat']);
    expect(bySection('VERKTYG')).toEqual(['/tools', '/strategies', '/phrases']);
    expect(bySection('KONTO')).toEqual(['/settings']);
    for (const item of NAV_ITEMS) {
      expect(item.label.trim().includes(' ')).toBe(false);
    }
  });

  it('buildDynamicEntryCommands searches personal entries for sellers and public team entries for managers without private notes', () => {
    const myEntries = [
      {
        id: 42,
        seller_username: 'stille',
        entry_date: '2026-11-18',
        sales: 5,
        tb_sek: 2100,
        hours: 7,
        note: 'Privat säljanteckning om ringpass',
        rating: 4,
        mood: 'great' as const,
        tags: ['kvalitet'],
        brandkollen_sales: 3,
        konsumentkollen_sales: 2,
        brandkollen_tb: 1200,
        konsumentkollen_tb: 900,
      },
    ];
    const teamMembers = [
      {
        username: 'stille',
        display_name: 'Stille',
        role: 'seller' as const,
        goals: DEFAULT_GOALS,
        entries: [
          {
            id: 42,
            seller_username: 'stille',
            entry_date: '2026-11-18',
            sales: 5,
            tb_sek: 2100,
            hours: 7,
            brandkollen_sales: 3,
            konsumentkollen_sales: 2,
            brandkollen_tb: 1200,
            konsumentkollen_tb: 900,
          },
        ],
      },
    ];

    const sellerCmds = buildDynamicEntryCommands({ role: 'seller', myEntries, teamMembers });
    expect(sellerCmds).toHaveLength(1);
    expect(sellerCmds[0].action.type).toBe('edit-entry');
    expect(searchCommands('ringpass', sellerCmds)).toHaveLength(1);

    const mgrCmds = buildDynamicEntryCommands({ role: 'manager', myEntries: [], teamMembers });
    expect(mgrCmds).toHaveLength(1);
    expect(mgrCmds[0].action).toEqual({ type: 'navigate', href: '/history' });
    expect(searchCommands('ringpass', mgrCmds)).toHaveLength(0);
    expect(searchCommands('stille 18 nov', mgrCmds)).toHaveLength(1);
  });
});
