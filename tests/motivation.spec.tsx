// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MotivationPage from '@/app/(app)/motivation/page';
import { MOTIVATION_CATEGORIES, MOTIVATION_QUOTES } from '@/lib/motivation-quotes';

let mockReduced = false;
let mockMotionMode: 'studio' | 'quiet' = 'studio';

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({
    motionMode: mockMotionMode,
    reducedMotion: mockReduced,
  }),
}));

describe('MOTIVATION_QUOTES dataset', () => {
  it('contains exactly 1000 genuinely distinct Swedish sentences across all 6 categories', () => {
    expect(MOTIVATION_QUOTES).toHaveLength(1000);
    expect(MOTIVATION_CATEGORIES).toEqual([
      'Disciplin',
      'Självförtroende',
      'Prestation',
      'Försäljning',
      'Mentalitet',
      'Målmedvetenhet',
    ]);

    const normalized = new Set(MOTIVATION_QUOTES.map((q) => q.text.trim().toLowerCase()));
    expect(normalized.size).toBe(1000);

    for (const cat of MOTIVATION_CATEGORIES) {
      const subset = MOTIVATION_QUOTES.filter((q) => q.category === cat);
      expect(subset.length).toBeGreaterThanOrEqual(160);
    }

    for (const q of MOTIVATION_QUOTES) {
      expect(q.text.length).toBeGreaterThanOrEqual(12);
      expect(q.text.length).toBeLessThanOrEqual(80);
    }
  });
});

describe('MotivationPage UI', () => {
  afterEach(() => {
    cleanup();
    mockReduced = false;
    mockMotionMode = 'studio';
  });

  it('renders clean intro, floating lanes (not 1000 DOM nodes), pause/resume, and calm mode toggle', async () => {
    const view = render(<MotivationPage />);

    expect(view.container.textContent).toContain('Din inställning avgör nästa steg.');
    expect(view.container.querySelectorAll('.mot-lane').length).toBe(8);
    expect(view.container.querySelectorAll('.mot-pill').length).toBe(8);

    const pauseBtn = view.getByRole('button', { name: /Pausa rörelse/i });
    fireEvent.click(pauseBtn);
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-paused')).toBe(true);

    const resumeBtn = view.getByRole('button', { name: /Starta igen/i });
    fireEvent.click(resumeBtn);
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-paused')).toBe(false);

    const calmBtn = view.getByRole('button', { name: /Lugnt läge/i });
    fireEvent.click(calmBtn);
    await waitFor(() => {
      expect(view.container.querySelector('.mot-calm-quote')).toBeTruthy();
      expect(view.container.querySelectorAll('.mot-lane').length).toBe(0);
    });
  });

  it('respects prefers-reduced-motion / quiet mode by starting cleanly in Lugnt läge', () => {
    mockReduced = true;
    const view = render(<MotivationPage />);
    expect(view.container.querySelector('.mot-calm-quote')).toBeTruthy();
    expect(view.container.querySelectorAll('.mot-lane').length).toBe(0);
  });

  it('surfaces instant stream flash card when clicking Ny mening in stream mode', async () => {
    const view = render(<MotivationPage />);
    const newBtn = view.getByRole('button', { name: /Ny mening/i });
    fireEvent.click(newBtn);
    await waitFor(() => {
      expect(view.container.querySelector('.mot-flash-card')).toBeTruthy();
      expect(view.container.querySelector('.mot-flash-quote')?.textContent).toBeTruthy();
    });
  });

  it('filters by category and surfaces new quotes immediately on button click', () => {
    mockReduced = true;
    const view = render(<MotivationPage />);

    const salesChip = view.getByRole('button', { name: 'Försäljning' });
    fireEvent.click(salesChip);
    expect(view.container.querySelector('.mot-calm-cat')?.textContent).toBe('Försäljning');

    const newBtn = view.getByRole('button', { name: /Ny mening/i });
    const firstText = view.container.querySelector('.mot-calm-quote')?.textContent;
    fireEvent.click(newBtn);
    const secondText = view.container.querySelector('.mot-calm-quote')?.textContent;
    expect(secondText).toBeTruthy();
    expect(secondText).not.toEqual(firstText);
  });

  it('renders clean compact classic house player with track switcher and without cluttered bottom tracklist', async () => {
    const view = render(<MotivationPage />);
    expect(view.container.querySelector('.mot-library-card')).toBeNull();
    expect(view.container.textContent).not.toContain('ORIGINALALBUM · 8 INSTRUMENTALER');
    expect(view.container.textContent).toContain('CHICAGO NIGHTS');

    const trackSelect = view.getByLabelText(/Byt house-låt/i) as HTMLSelectElement;
    expect(trackSelect.querySelectorAll('option').length).toBe(5);
    fireEvent.change(trackSelect, { target: { value: 'riviera-funk' } });
    expect(view.container.textContent).toContain('RIVIERA FUNK');

    const dynBtn = view.getByRole('button', { name: /Dynamisk kurva: På/i });
    fireEvent.click(dynBtn);
    expect(view.getByRole('button', { name: /Dynamisk kurva: Av/i })).toBeTruthy();

    const volSlider = view.getByLabelText(/Manuell volym/i) as HTMLInputElement;
    fireEvent.change(volSlider, { target: { value: '62' } });
    expect(view.container.textContent).toContain('62%');
  });
});
