'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { AudioVisualizer } from '@/components/audio-visualizer';
import { DriveArtwork } from '@/components/drive-artwork';
import { Icon } from '@/components/icons';
import {
  MusicPlayerProvider,
  useMusicPlayer,
  useOptionalMusicPlayer,
} from '@/components/music-player-provider';
import {
  DRIVE_ALBUM,
  evaluateDynamicGain,
  formatAudioTime,
  type DriveTrack,
} from '@/lib/drive-album';
import {
  MOTIVATION_CATEGORIES,
  MOTIVATION_QUOTES,
  type MotivationCategory,
  type MotivationQuote,
} from '@/lib/motivation-quotes';
import { parseSpotifyEmbedUrl, type SpotifyEmbedTarget } from '@/lib/spotify-embed';

type LaneDirection = 'ltr' | 'rtl' | 'diag-ltr' | 'diag-rtl';
type LaneTier = 'lead' | 'mid' | 'whisper';

type LaneSpec = {
  id: number;
  topPct: number;
  direction: LaneDirection;
  durationSec: number;
  delaySec: number;
  tier: LaneTier;
  accentAqua: boolean;
  mobileHidden?: boolean;
};

const LANES: readonly LaneSpec[] = [
  { id: 0, topPct: 6, direction: 'ltr', durationSec: 28, delaySec: -4, tier: 'whisper', accentAqua: false },
  { id: 1, topPct: 17, direction: 'rtl', durationSec: 23, delaySec: -11, tier: 'lead', accentAqua: true },
  { id: 2, topPct: 29, direction: 'diag-ltr', durationSec: 31, delaySec: -17, tier: 'mid', accentAqua: false, mobileHidden: true },
  { id: 3, topPct: 41, direction: 'ltr', durationSec: 21, delaySec: -7, tier: 'lead', accentAqua: false },
  { id: 4, topPct: 53, direction: 'diag-rtl', durationSec: 26, delaySec: -14, tier: 'mid', accentAqua: true },
  { id: 5, topPct: 65, direction: 'rtl', durationSec: 33, delaySec: -20, tier: 'whisper', accentAqua: false, mobileHidden: true },
  { id: 6, topPct: 77, direction: 'ltr', durationSec: 24, delaySec: -9, tier: 'lead', accentAqua: true },
  { id: 7, topPct: 88, direction: 'rtl', durationSec: 29, delaySec: -15, tier: 'mid', accentAqua: false, mobileHidden: true },
];

const CALM_CATEGORIES = new Set<MotivationCategory>(['Disciplin', 'Självförtroende', 'Mentalitet']);
const BUILD_CATEGORIES = new Set<MotivationCategory>(['Målmedvetenhet', 'Prestation']);
const PEAK_CATEGORIES = new Set<MotivationCategory>(['Prestation', 'Försäljning']);
const SPOTIFY_STORAGE_KEY = 'll_motivation_spotify_url_v1';

function buildShuffledIndices(count: number, seedOffset = 0): number[] {
  const arr = Array.from({ length: count }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const r = Math.floor(((Math.random() + ((i + seedOffset) % 7) * 0.03) % 1) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[r];
    arr[r] = tmp;
  }
  return arr;
}

function buildDynamicCurveSvgPath(track: DriveTrack, dynamicEnabled: boolean): string {
  const pts: string[] = [];
  const samples = 48;
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * track.durationSec;
    const g = evaluateDynamicGain(track, t, dynamicEnabled);
    const x = (i / samples) * 100;
    const y = 24 - ((g - 0.35) / 0.65) * 20;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${Math.max(2, Math.min(24, y)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function MotivationStudioContent() {
  const { motionMode, reducedMotion, toast } = useApp();
  const prefersCalm = reducedMotion || motionMode === 'quiet';
  const player = useMusicPlayer();

  const [categoryFilter, setCategoryFilter] = useState<'Alla' | MotivationCategory>('Alla');
  const [calmMode, setCalmMode] = useState<boolean>(prefersCalm);
  const [paused, setPaused] = useState<boolean>(false);
  const [tabHidden, setTabHidden] = useState<boolean>(false);
  const [laneEpoch, setLaneEpoch] = useState<number>(0);

  // Audio source mode: Classic House (local legal tracks + dynamic gain curve) vs Spotify Official Embed
  const [audioSource, setAudioSource] = useState<'house' | 'spotify'>('house');
  const [spotifyInput, setSpotifyInput] = useState<string>('');
  const [spotifyTarget, setSpotifyTarget] = useState<SpotifyEmbedTarget | null>(null);
  const [spotifyError, setSpotifyError] = useState<string>('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SPOTIFY_STORAGE_KEY);
      if (saved) {
        const parsed = parseSpotifyEmbedUrl(saved);
        if (parsed) {
          setSpotifyInput(parsed.shareUrl);
          setSpotifyTarget(parsed);
        }
      }
    } catch {}
  }, []);

  const energyBand: 'calm' | 'build' | 'peak' = useMemo(() => {
    if (!player.isPlaying) return 'build';
    if (player.dynamicMultiplier >= 0.9) return 'peak';
    if (player.dynamicMultiplier < 0.7) return 'calm';
    return 'build';
  }, [player.isPlaying, player.dynamicMultiplier]);

  const pool = useMemo<readonly MotivationQuote[]>(() => {
    if (categoryFilter !== 'Alla') {
      return MOTIVATION_QUOTES.filter((q) => q.category === categoryFilter);
    }
    if (!player.isPlaying) return MOTIVATION_QUOTES;
    const allowed =
      energyBand === 'calm' ? CALM_CATEGORIES : energyBand === 'peak' ? PEAK_CATEGORIES : BUILD_CATEGORIES;
    const filtered = MOTIVATION_QUOTES.filter((q) => allowed.has(q.category));
    return filtered.length > 0 ? filtered : MOTIVATION_QUOTES;
  }, [categoryFilter, player.isPlaying, energyBand]);

  const deckRef = useRef<{ indices: number[]; cursor: number }>({ indices: [], cursor: 0 });

  const drawNextQuote = useCallback(
    (src: readonly MotivationQuote[]): MotivationQuote => {
      const len = src.length;
      if (len === 0) return MOTIVATION_QUOTES[0];
      if (deckRef.current.indices.length !== len || deckRef.current.cursor >= len) {
        deckRef.current = { indices: buildShuffledIndices(len), cursor: 0 };
      }
      const idx = deckRef.current.indices[deckRef.current.cursor++];
      return src[idx] || src[0];
    },
    [],
  );

  const [laneQuotes, setLaneQuotes] = useState<MotivationQuote[]>(() => {
    const startIdx = buildShuffledIndices(MOTIVATION_QUOTES.length, 3);
    return LANES.map((_, i) => MOTIVATION_QUOTES[startIdx[i % startIdx.length]]);
  });

  const [spotlight, setSpotlight] = useState<MotivationQuote>(() => MOTIVATION_QUOTES[0]);
  const [spotlightKey, setSpotlightKey] = useState<number>(1);
  const [streamFlash, setStreamFlash] = useState<boolean>(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (prefersCalm) setCalmMode(true);
  }, [prefersCalm]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setTabHidden(Boolean(document.hidden));
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const filterKey = categoryFilter;
  useEffect(() => {
    const basePool =
      filterKey === 'Alla' ? MOTIVATION_QUOTES : MOTIVATION_QUOTES.filter((q) => q.category === filterKey);
    deckRef.current = { indices: buildShuffledIndices(basePool.length), cursor: 0 };
    setLaneQuotes(LANES.map(() => drawNextQuote(basePool)));
    setSpotlight(drawNextQuote(basePool));
    setSpotlightKey((k) => k + 1);
    setLaneEpoch((e) => e + 1);
  }, [filterKey, drawNextQuote]);

  const advanceLane = useCallback(
    (laneIndex: number) => {
      setLaneQuotes((prev) => {
        const next = [...prev];
        next[laneIndex] = drawNextQuote(pool);
        return next;
      });
    },
    [drawNextQuote, pool],
  );

  const showNewQuote = useCallback(() => {
    const fresh = drawNextQuote(pool);
    setSpotlight(fresh);
    setSpotlightKey((k) => k + 1);
    if (!calmMode) {
      setLaneQuotes((prev) =>
        prev.map((q, idx) => (idx === 1 || idx === 3 ? drawNextQuote(pool) : q)),
      );
      setStreamFlash(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setStreamFlash(false), 4500);
    }
  }, [calmMode, drawNextQuote, pool]);

  useEffect(() => {
    if (!calmMode || paused || tabHidden) return;
    const intervalMs = energyBand === 'peak' && player.isPlaying ? 6500 : 8000;
    const timer = window.setInterval(() => {
      setSpotlight(drawNextQuote(pool));
      setSpotlightKey((k) => k + 1);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [calmMode, paused, tabHidden, drawNextQuote, pool, energyBand, player.isPlaying]);

  function switchSource(mode: 'house' | 'spotify') {
    setAudioSource(mode);
    // Avoid overlapping audio streams; never alter Spotify's stream with custom gain curves
    if (mode === 'spotify' && player.isPlaying) {
      player.pause();
    }
  }

  function applySpotifyLink(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseSpotifyEmbedUrl(spotifyInput);
    if (!parsed) {
      setSpotifyError('Klistra in en giltig Spotify-länk till en spellista, ett album eller en låt (open.spotify.com/...).');
      return;
    }
    setSpotifyError('');
    setSpotifyTarget(parsed);
    try {
      localStorage.setItem(SPOTIFY_STORAGE_KEY, parsed.shareUrl);
    } catch {}
    toast('Spotify-spelaren uppdaterades.');
  }

  function clearSpotifyLink() {
    setSpotifyTarget(null);
    setSpotifyInput('');
    setSpotifyError('');
    try {
      localStorage.removeItem(SPOTIFY_STORAGE_KEY);
    } catch {}
  }

  const effectivePaused = paused || tabHidden;
  const progressPct =
    player.duration > 0 ? Math.min(100, Math.max(0, (player.currentTime / player.duration) * 100)) : 0;
  const curveSvgPath = useMemo(
    () => buildDynamicCurveSvgPath(player.currentTrack, player.dynamicCurveEnabled),
    [player.currentTrack, player.dynamicCurveEnabled],
  );

  const manualVolPct = Math.round(player.volume * 100);
  const effectiveVolPct = Math.round(player.effectiveGain * 100);
  const curvePct = Math.round(player.dynamicMultiplier * 100);

  return (
    <div className="ll-page mot-page">
      <header className="mot-header">
        <div>
          <span className="ll-kicker aqua">
            <span className="live-dot aqua" /> MOTIVATIONSRUMMET · {DRIVE_ALBUM.title}
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Din inställning avgör nästa steg.</h1>
        </div>

        <div className="mot-filter-row" role="group" aria-label="Välj fokusområde">
          <button
            type="button"
            className={`mot-chip ${categoryFilter === 'Alla' ? 'on' : ''}`}
            onClick={() => setCategoryFilter('Alla')}
          >
            Alla
          </button>
          {MOTIVATION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`mot-chip ${categoryFilter === cat ? 'on' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      {/* VISUELL STÄMNINGSYTA */}
      <section
        className={`mot-stage ${calmMode ? 'is-calm' : 'is-stream'} ${effectivePaused ? 'is-paused' : ''}`}
        data-energy={player.isPlaying ? energyBand : 'idle'}
        aria-label="Motiverande flöde"
        aria-live={calmMode ? 'polite' : 'off'}
      >
        <div className="mot-ambient" aria-hidden="true" />
        <AudioVisualizer reducedMotion={prefersCalm} accentHex={player.currentTrack.accentHex} />

        {calmMode ? (
          <div className="mot-calm-center">
            <div key={spotlightKey} className="mot-calm-card">
              <span className="mot-calm-cat">{spotlight.category}</span>
              <blockquote className="mot-calm-quote">“{spotlight.text}”</blockquote>
            </div>
          </div>
        ) : (
          <div className="mot-lanes" key={laneEpoch}>
            {LANES.map((lane, idx) => {
              const quote = laneQuotes[idx] || MOTIVATION_QUOTES[idx];
              const speedMultiplier = player.isPlaying && energyBand === 'peak' ? 0.88 : 1;
              return (
                <div
                  key={`${lane.id}-${laneEpoch}`}
                  className={[
                    'mot-lane',
                    `dir-${lane.direction}`,
                    `tier-${lane.tier}`,
                    lane.accentAqua ? 'has-aqua' : '',
                    lane.mobileHidden ? 'mot-hide-sm' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    top: `${lane.topPct}%`,
                    animationDuration: `${(lane.durationSec * speedMultiplier).toFixed(1)}s`,
                    animationDelay: `${lane.delaySec}s`,
                  }}
                  onAnimationIteration={() => advanceLane(idx)}
                >
                  <button
                    type="button"
                    className="mot-pill"
                    onClick={() => {
                      setSpotlight(quote);
                      setSpotlightKey((k) => k + 1);
                      setCalmMode(true);
                    }}
                    title={`${quote.category} — klicka för att fokusera på denna mening`}
                  >
                    <span className="mot-pill-text">{quote.text}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {!calmMode && streamFlash && (
          <div className="mot-flash-overlay" key={`flash-${spotlightKey}`}>
            <button
              type="button"
              className="mot-flash-card"
              onClick={() => {
                setStreamFlash(false);
                setCalmMode(true);
              }}
              title="Klicka för att visa i lugnt fokusläge"
            >
              <span className="mot-calm-cat">{spotlight.category}</span>
              <span className="mot-flash-quote">“{spotlight.text}”</span>
            </button>
          </div>
        )}
      </section>

      {/* KONTROLLER FÖR MOTIVATIONSTEXT */}
      <div className="mot-controls" aria-label="Kontroller för motivationstext">
        <div className="mot-controls-group">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
          >
            <Icon name={paused ? 'play' : 'pause'} size={14} />
            {calmMode
              ? paused
                ? 'Återuppta växling'
                : 'Stanna vid denna'
              : paused
                ? 'Starta igen'
                : 'Pausa rörelse'}
          </button>

          <button type="button" className="btn btn-sm btn-primary" onClick={showNewQuote}>
            <Icon name="sparkles" size={14} /> Ny mening
          </button>

          <button
            type="button"
            className={`btn btn-sm ${calmMode ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => {
              setStreamFlash(false);
              setCalmMode((c) => !c);
            }}
            aria-pressed={calmMode}
          >
            {calmMode ? 'Visa rörligt flöde' : 'Lugnt läge'}
          </button>
        </div>

        <span className="mot-pool-note">
          {audioSource === 'spotify'
            ? 'Spotify Embed · Officiell spelare'
            : player.isPlaying
              ? `Synkad med ${player.currentTrack.title} · ${player.phaseLabel}`
              : prefersCalm
                ? 'Reducerad rörelse aktiv i systemet'
                : 'Välj Classic House eller Spotify nedan'}
        </span>
      </div>

      {/* STUDIO-SPELARE: CLASSIC HOUSE | SPOTIFY EMBED */}
      <section className="card mot-player-card" aria-label="Musikspelare">
        <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', paddingBottom: 4, borderBottom: '1px solid var(--bd)' }}>
          <div className="segmented" role="tablist" aria-label="Välj musikkälla">
            <button
              type="button"
              role="tab"
              aria-selected={audioSource === 'house'}
              className={audioSource === 'house' ? 'on' : ''}
              onClick={() => switchSource('house')}
            >
              Classic House
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={audioSource === 'spotify'}
              className={audioSource === 'spotify' ? 'on' : ''}
              onClick={() => switchSource('spotify')}
            >
              Spotify
            </button>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            {audioSource === 'house'
              ? `${player.tracks.length} egna house-spår · 125–128 BPM`
              : 'Officiell Spotify Embed'}
          </span>
        </div>

        {audioSource === 'house' ? (
          <>
            <div className="mot-player-top">
              <div className="mot-player-now">
                <DriveArtwork track={player.currentTrack} size={68} playing={player.isPlaying && !player.muted} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="ll-kicker aqua">
                      SPÅR {String(player.currentTrack.number).padStart(2, '0')}/{String(player.tracks.length).padStart(2, '0')} · {player.currentTrack.genre}
                    </span>
                    <span className="badge aqua">{player.currentTrack.bpm} BPM</span>
                    <span className="badge">{player.currentTrack.musicalKey}</span>
                  </div>
                  <h2 className="mot-player-title">{player.currentTrack.title}</h2>
                  <p className="mot-player-desc">{player.currentTrack.subtitle}</p>
                </div>
              </div>

              <div className="mot-player-status-box">
                <label className="mot-track-picker-wrap">
                  <span className="sr-only">Byt house-låt</span>
                  <select
                    className="mot-track-select"
                    aria-label="Byt house-låt"
                    value={player.currentTrack.id}
                    onChange={(e) => void player.selectTrack(e.target.value, true)}
                  >
                    {player.tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {String(t.number).padStart(2, '0')} · {t.title} ({t.bpm} BPM)
                      </option>
                    ))}
                  </select>
                </label>
                <div className="mot-phase-pill">
                  <span className={`live-dot ${player.isPlaying ? 'aqua' : ''}`} />
                  <span>{player.phaseLabel}</span>
                </div>
                <div className="mot-gain-meta num">
                  {player.muted
                    ? 'Ljudet är mutat'
                    : player.dynamicCurveEnabled
                      ? `Dynamisk kurva ${curvePct}% · Utgång ${effectiveVolPct}% (max ${manualVolPct}%)`
                      : `Jämn volym · ${manualVolPct}%`}
                </div>
              </div>
            </div>

            <div className="mot-scrubber-wrap">
              <svg className="mot-curve-svg" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
                <path d={curveSvgPath} fill="none" stroke="rgba(85, 221, 224, 0.34)" strokeWidth="1.2" />
              </svg>
              <div
                className="mot-scrubber-track"
                role="slider"
                aria-label="Spelposition i låten"
                aria-valuemin={0}
                aria-valuemax={Math.round(player.duration)}
                aria-valuenow={Math.round(player.currentTime)}
                tabIndex={0}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                  player.seek(frac * player.duration);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') player.seek(player.currentTime + 10);
                  else if (e.key === 'ArrowLeft') player.seek(player.currentTime - 10);
                }}
              >
                <div className="mot-scrubber-fill" style={{ width: `${progressPct}%` }} />
                <div className="mot-scrubber-thumb" style={{ left: `${progressPct}%` }} />
              </div>
              <div className="row-between num" style={{ fontSize: 11.5, color: 'var(--mu)', marginTop: 6 }}>
                <span>{formatAudioTime(player.currentTime)}</span>
                <span>{formatAudioTime(player.duration)}</span>
              </div>
            </div>

            {player.audioError && (
              <div className="auth-alert" role="alert">
                <Icon name="alert-circle" size={15} />
                <span>{player.audioError}</span>
              </div>
            )}

            <div className="mot-player-bar">
              <div className="mot-transport">
                <button
                  type="button"
                  className={`icon-btn ${player.shuffle ? 'on-aqua' : ''}`}
                  onClick={() => player.setShuffle(!player.shuffle)}
                  aria-pressed={player.shuffle}
                  aria-label="Blanda låtar (Shuffle)"
                >
                  <Icon name="shuffle" size={15} />
                </button>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void player.prevTrack()}
                  aria-label="Föregående låt"
                >
                  <Icon name="skip-back" size={16} />
                </button>

                <button
                  type="button"
                  className="mot-play-hero"
                  onClick={() => void player.togglePlay()}
                  aria-label={player.isPlaying ? 'Pausa musik' : 'Spela musik'}
                >
                  <Icon name={player.isPlaying ? 'pause' : 'play'} size={18} />
                </button>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void player.nextTrack()}
                  aria-label="Nästa låt"
                >
                  <Icon name="skip-forward" size={16} />
                </button>

                <button
                  type="button"
                  className={`icon-btn mot-repeat-btn ${player.repeatMode !== 'off' ? 'on-aqua' : ''}`}
                  onClick={player.cycleRepeat}
                  aria-label={`Repetera: ${player.repeatMode}`}
                >
                  <Icon name="repeat" size={15} />
                  {player.repeatMode === 'one' && <span className="mot-repeat-one">1</span>}
                </button>
              </div>

              <div className="mot-sound-controls">
                <button
                  type="button"
                  className={`btn btn-xs ${player.dynamicCurveEnabled ? 'on-aqua' : 'btn-ghost'}`}
                  onClick={() => player.setDynamicCurveEnabled(!player.dynamicCurveEnabled)}
                  aria-pressed={player.dynamicCurveEnabled}
                >
                  <Icon name="activity" size={13} />
                  Dynamisk kurva: {player.dynamicCurveEnabled ? 'På' : 'Av'}
                </button>

                <div className="mot-volume-wrap">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={player.toggleMute}
                    aria-label={player.muted ? 'Slå på ljud' : 'Mute'}
                  >
                    <Icon name={player.muted || player.volume === 0 ? 'volume-x' : 'volume'} size={16} />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={player.muted ? 0 : manualVolPct}
                    onChange={(e) => player.setVolume(Number(e.target.value) / 100)}
                    className="mot-vol-slider"
                    aria-label="Manuell volym 0 till 100 procent"
                  />
                  <span className="mot-vol-pct num">{player.muted ? 'Mute' : `${manualVolPct}%`}</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="mot-spotify-panel">
            <form className="mot-spotify-form" onSubmit={applySpotifyLink}>
              <input
                type="url"
                className="input"
                value={spotifyInput}
                onChange={(e) => {
                  setSpotifyInput(e.target.value);
                  if (spotifyError) setSpotifyError('');
                }}
                placeholder="Klistra in valfri Spotify-länk (spellista, album eller låt)…"
                aria-label="Spotify spellista eller låtlänk"
              />
              <button type="submit" className="btn btn-sm btn-primary">
                Ladda Spotify
              </button>
              {spotifyTarget && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={clearSpotifyLink}>
                  Rensa
                </button>
              )}
            </form>

            {spotifyError && (
              <div className="auth-alert" role="alert">
                <Icon name="alert-circle" size={15} />
                <span>{spotifyError}</span>
              </div>
            )}

            {spotifyTarget ? (
              <div className="mot-spotify-embed-wrap">
                <iframe
                  title="Spotify Embed Player"
                  src={spotifyTarget.embedUrl}
                  width="100%"
                  height={spotifyTarget.type === 'track' ? 152 : 352}
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  style={{ borderRadius: 12 }}
                />
              </div>
            ) : (
              <div className="mot-spotify-empty">
                <strong style={{ fontSize: 14 }}>Spela din egen Spotify-spellista direkt här</strong>
                <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>
                  Öppna valfri Progressive House- eller träningsspellista i Spotify → <b>Dela</b> →{' '}
                  <b>Kopiera länk</b> och klistra in ovan. Inloggade Spotify-användare får full uppspelning via
                  Spotifys officiella spelare.
                </p>
              </div>
            )}

            <p className="muted" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5 }}>
              Spelas via Spotifys officiella Embed utan att Label Lab ändrar volymkurva eller ljudström.
              Anpassad in-app styrning via Spotify Web Playback SDK kräver Spotify Premium samt godkännande
              från Spotify för kommersiellt bruk (och högst 5 användare i Developer Mode).
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function MotivationPage() {
  const existingPlayer = useOptionalMusicPlayer();
  if (existingPlayer) return <MotivationStudioContent />;
  return (
    <MusicPlayerProvider>
      <MotivationStudioContent />
    </MusicPlayerProvider>
  );
}
