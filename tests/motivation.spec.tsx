// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MotivationPage from '@/app/(app)/motivation/page';
import { MOTIVATION_CATEGORIES, MOTIVATION_QUOTES } from '@/lib/motivation-quotes';

let mockReduced = false;
let mockMotionMode: 'studio' | 'quiet' = 'studio';
const mockToast = vi.fn();

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({
    motionMode: mockMotionMode,
    reducedMotion: mockReduced,
    toast: mockToast,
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

describe('MotivationPage UI (Real Spotify Music + Quote Stage)', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    mockReduced = false;
    mockMotionMode = 'studio';
    mockToast.mockClear();
  });

  it('renders clean intro, 8 floating lanes, pause/resume, and calm mode toggle', async () => {
    const view = render(<MotivationPage />);

    expect(view.container.textContent).toContain('Din inställning avgör nästa steg.');
    expect(view.container.querySelectorAll('.mot-lane').length).toBe(8);
    expect(view.container.querySelector('.mot-spotlight-quote')).toBeTruthy();

    const pauseBtn = view.getByRole('button', { name: /Pausa flöde/i });
    fireEvent.click(pauseBtn);
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-paused')).toBe(true);

    const resumeBtn = view.getByRole('button', { name: /Fortsätt flöde/i });
    fireEvent.click(resumeBtn);
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-paused')).toBe(false);

    const calmBtn = view.getByRole('button', { name: /Lugnt läge/i });
    fireEvent.click(calmBtn);
    await waitFor(() => {
      expect(view.container.querySelector('.mot-stage')?.classList.contains('is-calm')).toBe(true);
      expect(view.container.querySelectorAll('.mot-lane').length).toBe(0);
    });
  });

  it('respects prefers-reduced-motion / quiet mode by starting cleanly in Lugnt läge', () => {
    mockReduced = true;
    const view = render(<MotivationPage />);
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-calm')).toBe(true);
    expect(view.container.querySelectorAll('.mot-lane').length).toBe(0);
  });

  it('surfaces instant stream flash state and updates quote when clicking Nytt citat', async () => {
    const view = render(<MotivationPage />);
    const newBtn = view.getByRole('button', { name: /Nytt citat/i });
    fireEvent.click(newBtn);
    await waitFor(() => {
      expect(view.container.querySelector('.mot-stage')?.classList.contains('is-flashed')).toBe(true);
      expect(view.container.querySelector('.mot-spotlight-quote')?.textContent).toBeTruthy();
    });
  });

  it('filters by category and cycles quotes immediately on button click', () => {
    mockReduced = true;
    const view = render(<MotivationPage />);

    const salesTab = view.getByRole('tab', { name: 'Försäljning' });
    fireEvent.click(salesTab);
    expect(view.container.querySelector('.mot-spotlight-pill')?.textContent).toContain('Försäljning');

    const newBtn = view.getByRole('button', { name: /Nytt citat/i });
    const firstText = view.container.querySelector('.mot-spotlight-quote')?.textContent;
    fireEvent.click(newBtn);
    const secondText = view.container.querySelector('.mot-spotlight-quote')?.textContent;
    expect(secondText).toBeTruthy();
    expect(secondText).not.toEqual(firstText);
  });

  it('delivers official Label Lab Radio Spotify playlist with zero synthetic melody tracks and opens Spotify account connect modal', async () => {
    const view = render(<MotivationPage />);

    // Synthetic melody tracks and previous Housewerk default are removed completely from /motivation
    expect(view.container.textContent).not.toContain('CHICAGO NIGHTS');
    expect(view.container.textContent).not.toContain('RIVIERA FUNK');
    expect(view.container.textContent).not.toContain('Dynamisk kurva');
    expect(view.container.textContent).not.toContain('Beast Mode');
    expect(view.container.textContent).not.toContain('Housewerk');

    // Dedicated Label Lab Radio playlist loaded out of the box
    expect(view.container.textContent).toContain('LABEL LAB RADIO');
    expect(view.container.textContent).toContain('Officiell Label Lab Radio · Spotify');
    expect(view.container.querySelector('.mot-stage')?.classList.contains('is-stream')).toBe(true);
    const iframe = view.container.querySelector('iframe[title="Spotify Musikspelare"]') as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.src).toContain('open.spotify.com/embed/playlist/3SvjoGoo8opOcxKzgijuyE');

    // Opens "Koppla ditt Spotify-konto" modal cleanly
    fireEvent.click(view.getByRole('button', { name: /Koppla Spotify-konto/i }));
    await waitFor(() => {
      expect(document.body.textContent).toContain('Spotify Client ID');
      expect(document.body.textContent).toContain('Logga in på Spotify');
    });
  });
});
