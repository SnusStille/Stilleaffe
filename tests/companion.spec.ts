// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { isCompanionActive, listenCompanionEvents, parseCompanionMessage } from '@/lib/companion';

describe('Companion-brygga (Chrome-tillägg)', () => {
  it('validerar strikt: rätt source, kända typer, numerisk count', () => {
    expect(parseCompanionMessage(null)).toBeNull();
    expect(parseCompanionMessage({ type: 'unread', count: 2 })).toBeNull(); // fel source
    expect(parseCompanionMessage({ source: 'stilleaffe-companion', type: 'ping' })).toEqual({ type: 'ping' });
    expect(parseCompanionMessage({ source: 'stilleaffe-companion', type: 'unread', count: 3 })).toEqual({ type: 'unread', count: 3 });
    expect(parseCompanionMessage({ source: 'stilleaffe-companion', type: 'unread', count: -4 })).toEqual({ type: 'unread', count: 0 });
    expect(parseCompanionMessage({ source: 'stilleaffe-companion', type: 'unread', count: '2' })).toBeNull();
    expect(parseCompanionMessage({ source: 'stilleaffe-companion', type: 'evil' })).toBeNull();
  });

  it('isCompanionActive speglar tilläggets dataset-markering', () => {
    expect(isCompanionActive()).toBe(false);
    document.documentElement.dataset.llCompanion = '1';
    expect(isCompanionActive()).toBe(true);
    delete document.documentElement.dataset.llCompanion;
  });

  it('listenCompanionEvents vidarebefordrar endast giltiga meddelanden från samma fönster', () => {
    const cb = vi.fn();
    const off = listenCompanionEvents(cb);

    window.postMessage({ source: 'stilleaffe-companion', type: 'unread', count: 2 }, window.location.origin);
    window.postMessage({ source: 'annat', type: 'unread', count: 9 }, window.location.origin);

    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(cb).toHaveBeenCalledTimes(1);
        expect(cb).toHaveBeenCalledWith({ type: 'unread', count: 2 });
        off();
        resolve();
      }, 0);
    });
  });
});

describe('Chrome-tillägget (/extension) — filintegritet', () => {
  it('manifest.json är giltig MV3 utan extra behörigheter och matchar HeroBase + StilleAffe', async () => {
    const { readFileSync } = await import('node:fs');
    const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions ?? []).toEqual([]); // inga behörigheter — kravet
    expect(manifest.host_permissions ?? []).toEqual([]);
    const matches = manifest.content_scripts.flatMap((cs: { matches: string[] }) => cs.matches);
    expect(matches.some((m: string) => m.includes('herobase.com'))).toBe(true);
    expect(matches.some((m: string) => m.includes('vercel.app'))).toBe(true);
    expect(matches.some((m: string) => m.includes('localhost'))).toBe(true);
  });

  it('alla tilläggsskript är syntaktiskt giltig JS och läser aldrig formulär/känsligt', async () => {
    const { readFileSync } = await import('node:fs');
    const { execSync } = await import('node:child_process');
    for (const f of ['background.js', 'herobase-observer.js', 'stilleaffe-bridge.js']) {
      execSync(`node --check extension/${f}`); // kastar vid syntaxfel
      const code = readFileSync(`extension/${f}`, 'utf8');
      expect(code).not.toMatch(/querySelector(All)?\(['"](input|form|textarea)/i); // inga formulär
      expect(code).not.toMatch(/localStorage|sessionStorage|cookie/i); // inga sessioner
    }
    // Observatören skickar bara en siffra
    const observer = readFileSync('extension/herobase-observer.js', 'utf8');
    expect(observer).toContain('document.title');
  });
});
