// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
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

describe('Label Lab Radio — riktig kundsvarsdetektering via Chrome-tillägget', () => {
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
    delete document.documentElement.dataset.llCompanion;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  function postUnread(count: number) {
    act(() => {
      window.postMessage({ source: 'stilleaffe-companion', type: 'unread', count }, window.location.origin);
    });
  }

  it('tillägget upptäcks och riktigt kundsvar pausar — återställs först vid noll olästa', async () => {
    document.documentElement.dataset.llCompanion = '1';
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));
    fireEvent.click(view.getByRole('switch', { name: /Auto-paus vid flikbyte/ }));

    expect(view.container.textContent).toContain('HeroBase-tillägg: aktivt');

    // Första kundsvaret → paus med kundsvartext
    postUnread(1);
    await waitFor(() => expect(view.container.textContent).toContain('Kundsvar upptäckt — musiken pausad'));

    // Flera svar i rad → fortsatt paus, ingen återställning
    postUnread(3);
    expect(view.container.textContent).toContain('Kundsvar upptäckt — musiken pausad');
    expect(view.container.textContent).not.toContain('Musiken återställd');

    // Kvarvarande olästa → fortfarande pausad
    postUnread(1);
    expect(view.container.textContent).toContain('Kundsvar pausad'.slice(0, 8));
    expect(view.container.textContent).toContain('Kundsvar upptäckt — musiken pausad');

    // Först vid noll återställs musiken
    postUnread(0);
    await waitFor(() => expect(view.container.textContent).toContain('Musiken återställd'));
    expect(view.container.textContent).not.toContain('Kundsvar upptäckt');
  });

  it('flikbyte + kundsvar samtidigt: musiken återställs först när båda är klara', async () => {
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));
    fireEvent.click(view.getByRole('switch', { name: /Auto-paus vid flikbyte/ }));

    // Kundsvar kommer in, sedan lämnar jag fliken
    postUnread(1);
    await waitFor(() => expect(view.container.textContent).toContain('Kundsvar upptäckt — musiken pausad'));
    setVisibility('hidden');

    // Tillbaka i fliken men kundsvaret kvar → fortfarande pausad med kundsvartext
    setVisibility('visible');
    expect(view.container.textContent).toContain('Kundsvar upptäckt — musiken pausad');
    expect(view.container.textContent).not.toContain('Musiken återställd');

    // Kundsvaret klart → återställ
    postUnread(0);
    await waitFor(() => expect(view.container.textContent).toContain('Musiken återställd'));
  });

  it('utan auto-paus: tillägget syns men pausar aldrig', async () => {
    document.documentElement.dataset.llCompanion = '1';
    const view = render(<LabelLabRadio />);
    fireEvent.click(view.getByRole('button', { name: 'Expandera Label Lab Radio' }));
    expect(view.container.textContent).toContain('HeroBase-tillägg: aktivt');
    postUnread(5);
    await new Promise((r) => setTimeout(r, 10));
    expect(view.container.textContent).not.toContain('Kundsvar upptäckt');
    expect(view.container.textContent).not.toContain('Musiken pausad');
  });
});
