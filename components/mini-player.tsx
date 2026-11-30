'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DriveArtwork } from './drive-artwork';
import { Icon } from './icons';
import { useOptionalMusicPlayer } from './music-player-provider';
import { formatAudioTime } from '@/lib/drive-album';

export function MiniMusicPlayer() {
  const pathname = usePathname();
  const player = useOptionalMusicPlayer();

  // På /motivation visas den fullstora studio-spelaren; visa bara kompakt spelarlist på andra sidor
  if (!player || pathname === '/motivation' || !player.hasInteracted || player.miniDismissed) {
    return null;
  }

  const {
    currentTrack,
    isPlaying,
    setMiniDismissed,
    currentTime,
    duration,
    volume,
    muted,
    phaseLabel,
    dynamicCurveEnabled,
    togglePlay,
    nextTrack,
    prevTrack,
    toggleMute,
    setVolume,
    seek,
  } = player;

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <aside className="ll-mini-player" aria-label="Aktiv musikspelare">
      <div
        className="ll-mini-progress-track"
        role="slider"
        aria-label="Spola i låten"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          seek(frac * duration);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seek(currentTime + 10);
          else if (e.key === 'ArrowLeft') seek(currentTime - 10);
        }}
      >
        <div className="ll-mini-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="ll-mini-player-inner">
        <Link href="/motivation" className="ll-mini-meta" title="Öppna Motivationsrummet">
          <DriveArtwork track={currentTrack} size={38} playing={isPlaying && !muted} />
          <div style={{ minWidth: 0 }}>
            <div className="ll-mini-title">
              {isPlaying && !muted && <span className="ll-eq-bars" aria-hidden="true"><i /><i /><i /></span>}
              <span>{currentTrack.title}</span>
            </div>
            <div className="ll-mini-sub">
              {dynamicCurveEnabled ? phaseLabel : 'THE DRIVE'} · {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
            </div>
          </div>
        </Link>

        <div className="ll-mini-controls">
          <button
            type="button"
            className="ll-mini-btn hide-mobile"
            onClick={() => void prevTrack()}
            aria-label="Föregående låt"
          >
            <Icon name="skip-back" size={14} />
          </button>
          <button
            type="button"
            className="ll-mini-play"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pausa musik' : 'Spela musik'}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} size={14} />
          </button>
          <button
            type="button"
            className="ll-mini-btn"
            onClick={() => void nextTrack()}
            aria-label="Nästa låt"
          >
            <Icon name="skip-forward" size={14} />
          </button>
        </div>

        <div className="ll-mini-right hide-mobile">
          <button
            type="button"
            className="ll-mini-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Slå på ljud' : 'Stäng av ljud (Mute)'}
            title={muted ? 'Slå på ljud' : 'Mute'}
          >
            <Icon name={muted || volume === 0 ? 'volume-x' : 'volume'} size={14} />
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={muted ? 0 : Math.round(volume * 100)}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
            className="ll-mini-vol"
            aria-label="Volym"
          />
          <Link href="/motivation" className="btn btn-xs btn-ghost">
            Motivation <Icon name="arrow-right" size={12} />
          </Link>
        </div>

        {!isPlaying && (
          <button
            type="button"
            className="ll-mini-btn"
            onClick={() => setMiniDismissed(true)}
            aria-label="Dölj minispelare"
            title="Dölj spelare"
          >
            <Icon name="x" size={13} />
          </button>
        )}
      </div>
    </aside>
  );
}
