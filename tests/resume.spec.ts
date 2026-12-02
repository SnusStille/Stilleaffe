import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '@/lib/command';
import { buildResumeCommand, isResumableHref, readPreviousHref, recordVisit } from '@/lib/resume';

function memStorage(): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get length() { return data.size; },
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => { data.set(k, String(v)); },
    removeItem: (k: string) => { data.delete(k); },
  } as Storage & { data: Map<string, string> };
}

describe('resume ("Fortsätt där du slutade")', () => {
  it('accepts only sidebar routes, never arbitrary URLs', () => {
    expect(isResumableHref('/month')).toBe(true);
    expect(isResumableHref('https://evil.example')).toBe(false);
    expect(isResumableHref('//evil.example')).toBe(false);
    expect(isResumableHref('/api/data')).toBe(false);
    expect(isResumableHref('/mission')).toBe(false);
    expect(isResumableHref(null)).toBe(false);
    expect(NAV_ITEMS.every((n) => isResumableHref(n.href) || n.href === '/mission')).toBe(true);
  });

  it('remembers the page left behind, so a full reload still offers it', () => {
    const s = memStorage();
    recordVisit(s, 'Stille', '/month');
    recordVisit(s, 'Stille', '/');          // "laddar om" — ny sida, ingen klientnavigering
    expect(readPreviousHref(s, 'stille')).toBe('/month');
    recordVisit(s, 'stille', '/');          // samma sida igen → föregående ändras inte
    expect(readPreviousHref(s, 'stille')).toBe('/month');
    recordVisit(s, 'stille', '/team');
    expect(readPreviousHref(s, 'stille')).toBe('/');
  });

  it('stores per user and never leaks another user\'s page', () => {
    const s = memStorage();
    recordVisit(s, 'stille', '/month');
    recordVisit(s, 'stille', '/');
    expect(readPreviousHref(s, 'affe')).toBeNull();
    expect(readPreviousHref(s, 'STILLE')).toBe('/month');
  });

  it('ignores tampered storage and refuses to record non-navigation paths', () => {
    const s = memStorage();
    s.setItem('stilleaffe.resume.v1:stille:previous', 'https://evil.example');
    expect(readPreviousHref(s, 'stille')).toBeNull();
    recordVisit(s, 'stille', '/api/data');
    expect([...s.data.keys()].length).toBe(1); // bara den skräp-nyckel vi själva satte
  });

  it('survives missing or throwing storage', () => {
    expect(readPreviousHref(null, 'stille')).toBeNull();
    expect(() => recordVisit(undefined, 'stille', '/month')).not.toThrow();
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
    expect(readPreviousHref(broken as unknown as Storage, 'stille')).toBeNull();
    expect(() => recordVisit(broken as unknown as Storage, 'stille', '/month')).not.toThrow();
  });

  it('builds a navigate command only when it points somewhere else', () => {
    const cmd = buildResumeCommand({ href: '/strategies', currentPath: '/' });
    expect(cmd).toMatchObject({ id: 'resume:last', action: { type: 'navigate', href: '/strategies' }, group: 'Navigera' });
    expect(cmd?.label).toContain('Fortsätt där du slutade');
    expect(buildResumeCommand({ href: '/strategies', currentPath: '/strategies' })).toBeNull();
    expect(buildResumeCommand({ href: null, currentPath: '/' })).toBeNull();
    expect(buildResumeCommand({ href: 'https://evil.example', currentPath: '/' })).toBeNull();
  });
});
