// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let mockQuiet = false;

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({
    motionMode: mockQuiet ? 'quiet' : 'studio',
    reducedMotion: mockQuiet,
  }),
}));

import { DailyPulse } from '@/components/daily-pulse';

beforeEach(() => {
  mockQuiet = false;
});

afterEach(() => {
  cleanup();
});

describe('DailyPulse rendering', () => {
  it('renderar en åtkomlig wrapper med svensk aria-label', () => {
    const { container } = render(
      <DailyPulse hourly={{ '10': { sales: 2 } }} total={2} target={10} nowHour={12} />,
    );
    const wrap = container.querySelector('.daily-pulse-wrap[role="img"]');
    expect(wrap).toBeTruthy();
    expect(wrap?.getAttribute('aria-label')).toContain('Dagens puls: 2 av 10 avtal');
    expect(wrap?.getAttribute('aria-label')).toContain('Under plan');
  });

  it('visar pulserande slutpunkt när data finns och motion är på', () => {
    const { container } = render(
      <DailyPulse hourly={{ '10': { sales: 2 } }} total={2} target={10} nowHour={12} />,
    );
    expect(container.querySelector('.daily-pulse-dot')).toBeTruthy();
    expect(container.querySelector('.daily-pulse-ring')).toBeTruthy();
  });

  it('visar aldrig pulsring i Tyst-läge eller reduced-motion', () => {
    mockQuiet = true;
    const { container } = render(
      <DailyPulse hourly={{ '10': { sales: 2 } }} total={2} target={10} nowHour={12} />,
    );
    expect(container.querySelector('.daily-pulse-dot')).toBeTruthy();
    expect(container.querySelector('.daily-pulse-ring')).toBeNull();
  });

  it('ritar planlinje men ingen datakurva när inget är registrerat', () => {
    const { container } = render(
      <DailyPulse hourly={{}} total={0} target={10} nowHour={12} />,
    );
    const paths = container.querySelectorAll('path');
    expect(paths.length).toBe(1); // enbart planlinjen
    expect(container.querySelector('.daily-pulse-dot')).toBeNull();
    expect(container.querySelector('.daily-pulse-ring')).toBeNull();
  });

  it('märker "Före plan" när totalen ligger före förväntan', () => {
    const { container } = render(
      <DailyPulse hourly={{ '09': { sales: 8 } }} total={8} target={10} nowHour={10} />,
    );
    expect(container.querySelector('.daily-pulse-wrap')?.getAttribute('aria-label')).toContain('Före plan');
  });

  it('renderar tidsmarkörer 08 / 14 / 21 och "nu"-etikett', () => {
    const { container } = render(
      <DailyPulse hourly={{}} total={0} target={10} nowHour={12} />,
    );
    const ticks = [...container.querySelectorAll('.daily-pulse-ticks span')].map((t) => t.textContent);
    expect(ticks).toEqual(['08', '14', '21']);
    expect(container.querySelector('.daily-pulse-now')?.textContent).toBe('nu');
  });
});
