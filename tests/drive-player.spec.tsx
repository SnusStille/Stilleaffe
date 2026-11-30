// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MusicPlayerProvider, useMusicPlayer } from '@/components/music-player-provider';
import { MiniMusicPlayer } from '@/components/mini-player';
import { PageTransition } from '@/components/page-transition';

let mockPathname = '/motivation';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function PlayerHarness() {
  const player = useMusicPlayer();
  return (
    <div>
      <div data-testid="track">{player.currentTrack.id}</div>
      <div data-testid="playing">{String(player.isPlaying)}</div>
      <div data-testid="muted">{String(player.muted)}</div>
      <button type="button" onClick={() => void player.play()}>Starta</button>
      <button type="button" onClick={() => void player.selectTrack('riviera-funk', true)}>Spela Riviera Funk</button>
      <button type="button" onClick={player.toggleMute}>Växla Mute</button>
      <button type="button" onClick={() => player.setVolume(0.4)}>Sätt Volym 40</button>
      <MiniMusicPlayer />
    </div>
  );
}

describe('Single-instance persistent MusicPlayer, MiniPlayer & PageTransition', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    mockPathname = '/motivation';
  });

  it('never autoplays on mount, creates a single Audio instance, keeps playback across navigation, and honors persistent mute', async () => {
    const playSpy = vi.fn(async () => {});
    const pauseSpy = vi.fn();
    let audioInstances = 0;

    class MockAudio {
      src = '';
      preload = '';
      crossOrigin: string | null = null;
      currentTime = 0;
      duration = 129.5;
      volume = 1;
      listeners = new Map<string, Set<() => void>>();
      constructor(src?: string) {
        audioInstances += 1;
        this.src = src || '';
      }
      addEventListener(ev: string, fn: () => void) {
        if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
        this.listeners.get(ev)!.add(fn);
      }
      removeEventListener(ev: string, fn: () => void) {
        this.listeners.get(ev)?.delete(fn);
      }
      play = playSpy;
      pause = pauseSpy;
    }

    vi.stubGlobal('Audio', MockAudio as unknown as typeof Audio);

    const view = render(
      <MusicPlayerProvider>
        <PageTransition motionMode="studio">
          <PlayerHarness />
        </PageTransition>
      </MusicPlayerProvider>,
    );

    // 1. Endast EN Audio-instans och ingen autoplay innan interaktion
    expect(audioInstances).toBe(1);
    expect(playSpy).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Aktiv musikspelare')).toBeNull();

    // 2. Användaren klickar Spela -> nu spelas låt, fortfarande inte dubbla instanser
    await act(async () => {
      fireEvent.click(screen.getByText('Starta'));
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(audioInstances).toBe(1);

    // 3. Mute stängs på -> förblir mutat även vid spårbyte tills användaren själv slår på ljudet
    fireEvent.click(screen.getByText('Växla Mute'));
    expect(screen.getByTestId('muted').textContent).toBe('true');
    await act(async () => {
      fireEvent.click(screen.getByText('Spela Riviera Funk'));
    });
    expect(screen.getByTestId('track').textContent).toBe('riviera-funk');
    expect(screen.getByTestId('muted').textContent).toBe('true');
    expect(audioInstances).toBe(1);

    // 4. Navigering bort från /motivation till / visar MiniMusicPlayer utan att skapa ny Audio-instans
    mockPathname = '/';
    view.rerender(
      <MusicPlayerProvider>
        <PageTransition motionMode="studio">
          <PlayerHarness />
        </PageTransition>
      </MusicPlayerProvider>,
    );
    expect(screen.getByLabelText('Aktiv musikspelare')).toBeTruthy();
    expect(screen.getByLabelText('Aktiv musikspelare').textContent).toContain('RIVIERA FUNK');
    expect(audioInstances).toBe(1);
  });
});
