// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabelLabRadio } from '@/components/label-lab-radio';
import { setRadioSession } from '@/lib/spotify-embed';

const mockToast = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({
    motionMode: 'studio' as const,
    reducedMotion: false,
    toast: mockToast,
  }),
}));

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('Label Lab Radio — automatisk musikhantering (auto-paus vid flikbyte)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    setRadioSession({ active: true });
  });

  afterEach(() => {
    cleanup();
    setRadioSession({ active: false });
    window.localStorage.clear();
    window.sessionStorage.clear();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('visar dockan, öppnar inställningarna och sparar auto-paus + auto-återuppta lokalt', () => {
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));

    const autoRow = view.getByRole('switch', { name: /Auto-paus vid flikbyte/ });
    expect(autoRow.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(autoRow);
    expect(autoRow.getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem('ll_radio_autopause_v1')).toBe('1');

    // Undervalet visas först när auto-paus är på
    const resumeRow = view.getByRole('switch', { name: /Återuppta när jag är tillbaka/ });
    expect(resumeRow.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(resumeRow);
    expect(window.localStorage.getItem('ll_radio_autoresume_v1')).toBe('0');

    // Ärlig notering om varför volymsänkning inte erbjuds
    expect(view.container.textContent).toContain('saknar volymstyrning');

    // Stäng av igen — lagring följer med
    fireEvent.click(autoRow);
    expect(window.localStorage.getItem('ll_radio_autopause_v1')).toBe('0');
  });

  it('pausar vid flikbyte, visar diskret status och återställer vid återkomst', () => {
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));
    fireEvent.click(view.getByRole('switch', { name: /Auto-paus vid flikbyte/ }));

    // Lämnar fliken → musiken markeras som pausad
    setVisibility('hidden');
    expect(view.container.textContent).toContain('Musiken pausad — du lämnade fliken');

    // Ytterligare dold-signal ändrar inget (idempotent duck)
    setVisibility('hidden');
    expect(view.container.textContent).toContain('Musiken pausad — du lämnade fliken');

    // Tillbaka i fliken → auto-återuppta + kort statusblipp
    setVisibility('visible');
    expect(view.container.textContent).not.toContain('Musiken pausad — du lämnade fliken');
    expect(view.container.textContent).toContain('Musiken återställd');
  });

  it('utan auto-paus händer inget vid flikbyte', () => {
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));
    setVisibility('hidden');
    setVisibility('visible');
    expect(view.container.textContent).not.toContain('Musiken pausad');
    expect(view.container.textContent).not.toContain('Musiken återställd');
  });
});
