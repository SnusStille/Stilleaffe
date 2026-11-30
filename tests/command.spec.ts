import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, buildCommands, commandsFor, fold, scoreCommand, searchCommands, type Command } from '@/lib/command';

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
    expect(fold('Julkalendern')).toBe('julkalendern');
  });

  it('ranks prefix matches above substring and fuzzy matches', () => {
    const m = c('m', 'Månad');
    const k = c('k', 'Statistik', 'månad');
    const f = c('f', 'Inställningar', 'm n a d');
    expect(scoreCommand('månad', m)).toBeGreaterThan(scoreCommand('månad', k));
    expect(scoreCommand('månad', k)).toBeGreaterThan(0);
    expect(scoreCommand('månad', f)).toBe(0);
    expect(scoreCommand('mnad', m)).toBeGreaterThan(0);
  });

  it('returns nothing for unrelated queries and keeps order for empty query', () => {
    const list = [c('a', 'Dashboard'), c('b', 'Team'), c('c', 'Julkalendern')];
    expect(searchCommands('zzzz', list)).toEqual([]);
    expect(searchCommands('', list).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('every token must match', () => {
    const list = [c('a', 'Kopiera månadsrapport', 'dela whatsapp'), c('b', 'Månad')];
    expect(searchCommands('kopiera månad', list).map((x) => x.id)).toEqual(['a']);
  });

  it('built-in commands cover the Platinum PERSONLIGT & TEAM navigation and respect roles', () => {
    const all = buildCommands();
    const hrefs = all.filter((x) => x.action.type === 'navigate').map((x) => (x.action as { href: string }).href);
    expect(hrefs.sort()).toEqual([
      '/',
      '/advent',
      '/ai-coach',
      '/history',
      '/month',
      '/settings',
      '/stats',
      '/team',
      '/team/chat',
      '/team/stats',
    ]);
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    const seller = commandsFor(all, 'seller');
    const manager = commandsFor(all, 'manager');
    expect(seller.some((x) => x.action.type === 'register')).toBe(true);
    expect(manager.some((x) => x.action.type === 'register')).toBe(false);
    expect(manager.some((x) => x.action.type === 'quick-plus')).toBe(false);
  });

  it('search finds register, month goals, history, ai coach, chat, calendar, heatmap, simulator, records, and settings by synonym', () => {
    const all = commandsFor(buildCommands(), 'seller');
    expect(searchCommands('spara', all).some((x) => x.action.type === 'register')).toBe(true);
    expect(searchCommands('ljud', all).some((x) => x.action.type === 'toggle-sound')).toBe(true);
    expect(searchCommands('mål', all).some((x) => x.id === 'nav:/month')).toBe(true);
    expect(searchCommands('historik', all).some((x) => x.id === 'nav:/history')).toBe(true);
    expect(searchCommands('ai coach', all).some((x) => x.id === 'nav:/ai-coach')).toBe(true);
    expect(searchCommands('chat', all).some((x) => x.id === 'nav:/team/chat')).toBe(true);
    expect(searchCommands('julkalender', all).some((x) => x.id === 'nav:/advent')).toBe(true);
    expect(searchCommands('heatmap', all).some((x) => x.id === 'nav:/stats')).toBe(true);
    expect(searchCommands('simulator', all).some((x) => x.id === 'nav:/stats')).toBe(true);
    expect(searchCommands('rekord', all).some((x) => x.id === 'nav:/team')).toBe(true);
    expect(searchCommands('veckobrev', all).some((x) => x.action.type === 'copy-weekly')).toBe(true);
    expect(searchCommands('avstämning', all).some((x) => x.action.type === 'copy-day')).toBe(true);
  });

  it('places AI Coach and Julkalendern under KONTO and keeps PERSONLIGT/TEAM strictly focused', () => {
    const bySection = (sec: 'PERSONLIGT' | 'TEAM' | 'KONTO') =>
      NAV_ITEMS.filter((n) => n.section === sec).map((n) => n.href);
    expect(bySection('PERSONLIGT')).toEqual(['/', '/month', '/stats', '/history']);
    expect(bySection('TEAM')).toEqual(['/team', '/team/stats', '/team/chat']);
    expect(bySection('KONTO')).toEqual(['/ai-coach', '/advent', '/settings']);
  });
});
