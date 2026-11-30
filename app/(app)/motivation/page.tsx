'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '@/components/app-provider';
import { AudioVisualizer } from '@/components/audio-visualizer';
import { Icon } from '@/components/icons';
import { Badge, Modal } from '@/components/ui';
import {
  MOTIVATION_QUOTES,
  type MotivationQuote,
} from '@/lib/motivation-quotes';
import {
  LABEL_LAB_RADIO_PLAYLIST,
  LABEL_LAB_RADIO_SHARE_URL,
  RADIO_EVENT,
  SPOTIFY_PKCE_CLIENT_KEY,
  SPOTIFY_PKCE_VERIFIER_KEY,
  SPOTIFY_TOKEN_STORAGE_KEY,
  exchangeSpotifyPkceCode,
  fetchSpotifyUserLibrary,
  readRadioSession,
  setRadioSession,
  startSpotifyPkceAuth,
  type SpotifyEmbedTarget,
  type SpotifyUserPlaylist,
  type SpotifyUserProfile,
} from '@/lib/spotify-embed';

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
  { id: 0, topPct: 7, direction: 'ltr', durationSec: 28, delaySec: -4, tier: 'whisper', accentAqua: false },
  { id: 1, topPct: 18, direction: 'rtl', durationSec: 23, delaySec: -11, tier: 'lead', accentAqua: true },
  { id: 2, topPct: 30, direction: 'diag-ltr', durationSec: 31, delaySec: -17, tier: 'mid', accentAqua: false, mobileHidden: true },
  { id: 3, topPct: 42, direction: 'ltr', durationSec: 22, delaySec: -7, tier: 'lead', accentAqua: false },
  { id: 4, topPct: 54, direction: 'diag-rtl', durationSec: 26, delaySec: -14, tier: 'mid', accentAqua: true },
  { id: 5, topPct: 66, direction: 'rtl', durationSec: 33, delaySec: -20, tier: 'whisper', accentAqua: false, mobileHidden: true },
  { id: 6, topPct: 78, direction: 'ltr', durationSec: 24, delaySec: -9, tier: 'lead', accentAqua: true },
  { id: 7, topPct: 89, direction: 'rtl', durationSec: 29, delaySec: -15, tier: 'mid', accentAqua: false, mobileHidden: true },
];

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

export default function MotivationPage() {
  const { motionMode, reducedMotion, toast } = useApp();
  const prefersCalm = reducedMotion || motionMode === 'quiet';

  const [calmMode, setCalmMode] = useState<boolean>(prefersCalm);
  const [tabHidden, setTabHidden] = useState<boolean>(false);

  // Official Label Lab Radio Spotify playlist + optional personal account connection
  const [activeTitle, setActiveTitle] = useState<string>(LABEL_LAB_RADIO_PLAYLIST.name);
  const [activeSub, setActiveSub] = useState<string>(LABEL_LAB_RADIO_PLAYLIST.tag);
  const [spotifyTarget, setSpotifyTarget] = useState<SpotifyEmbedTarget>(LABEL_LAB_RADIO_PLAYLIST.target);
  const [radioDockActive, setRadioDockActive] = useState(false);
  const [studioPlaying, setStudioPlaying] = useState(false);
  const [studioApiReady, setStudioApiReady] = useState(false);
  const studioMountRef = useRef<HTMLDivElement | null>(null);
  const studioControllerRef = useRef<{ togglePlay?: () => void; pause?: () => void; destroy?: () => void; addListener?: (e: string, cb: (ev: any) => void) => void } | null>(null);

  useEffect(() => {
    const sync = () => setRadioDockActive(readRadioSession().active);
    sync();
    window.addEventListener(RADIO_EVENT, sync);
    return () => window.removeEventListener(RADIO_EVENT, sync);
  }, []);

  useEffect(() => {
    const host = studioMountRef.current;
    if (!host || typeof window === 'undefined') return;
    const uri = `spotify:${spotifyTarget.type}:${spotifyTarget.id}`;
    let cancelled = false;

    const attach = (api: any) => {
      if (cancelled || !studioMountRef.current) return;
      try {
        studioMountRef.current.innerHTML = '';
        api.createController(
          studioMountRef.current,
          { uri, width: '100%', height: 380, theme: 'dark' },
          (ctrl: any) => {
            studioControllerRef.current = ctrl;
            setStudioApiReady(true);
            ctrl.addListener?.('playback_update', (ev: any) => {
              if (typeof ev?.data?.isPaused === 'boolean') {
                const playing = !ev.data.isPaused;
                setStudioPlaying(playing);
                if (playing) {
                  setRadioSession({ active: true, uri, title: activeTitle });
                  setRadioDockActive(true);
                }
              }
            });
          },
        );
      } catch {
        setStudioApiReady(false);
      }
    };

    if (window.__llSpotifyIframeApi) {
      attach(window.__llSpotifyIframeApi);
    } else {
      const prev = window.onSpotifyIframeApiReady;
      window.onSpotifyIframeApiReady = (api) => {
        window.__llSpotifyIframeApi = api;
        try { prev?.(api); } catch {}
        attach(api);
      };
      if (!document.querySelector('script[data-ll-spotify-api="1"]')) {
        const s = document.createElement('script');
        s.src = 'https://open.spotify.com/embed/iframe-api/v1';
        s.async = true;
        s.dataset.llSpotifyApi = '1';
        document.head.appendChild(s);
      }
    }

    return () => {
      cancelled = true;
      try { studioControllerRef.current?.destroy?.(); } catch {}
      studioControllerRef.current = null;
      setStudioApiReady(false);
    };
  }, [spotifyTarget.id, spotifyTarget.type, activeTitle]);

  function startOrToggleMotivationRadio() {
    const uri = `spotify:${spotifyTarget.type}:${spotifyTarget.id}`;
    if (studioControllerRef.current?.togglePlay) {
      try {
        studioControllerRef.current.togglePlay();
      } catch {}
    }
    const nextActive = !radioDockActive || !studioPlaying;
    setRadioSession({ active: nextActive, uri, title: activeTitle });
    setRadioDockActive(nextActive);
    if (!studioApiReady) setStudioPlaying(nextActive);
    toast(
      nextActive
        ? 'Label Lab Radio är igång! Minispelaren visas nu nere i hörnet på alla sidor.'
        : 'Label Lab Radio pausad och dold på övriga sidor.',
      'info',
    );
  }

  const envClientId = (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || '').trim();
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [customClientId, setCustomClientId] = useState(envClientId);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyUserProfile | null>(null);
  const [userPlaylists, setUserPlaylists] = useState<SpotifyUserPlaylist[]>([]);
  const [connectingSpotify, setConnectingSpotify] = useState(false);

  useEffect(() => {
    try {
      const savedClientId = localStorage.getItem(SPOTIFY_PKCE_CLIENT_KEY);
      if (savedClientId && !envClientId) setCustomClientId(savedClientId);

      const rawSession = localStorage.getItem(SPOTIFY_TOKEN_STORAGE_KEY);
      if (rawSession) {
        const sess = JSON.parse(rawSession);
        if (sess?.accessToken && Number(sess.expiresAt || 0) > Date.now() + 30_000) {
          fetchSpotifyUserLibrary(sess.accessToken)
            .then(({ profile, playlists }) => {
              setSpotifyProfile(profile);
              setUserPlaylists(playlists);
            })
            .catch(() => {
              try { localStorage.removeItem(SPOTIFY_TOKEN_STORAGE_KEY); } catch {}
            });
        }
      }
    } catch {}
  }, [envClientId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const authErr = params.get('error');
    if (authErr) {
      toast('Spotify-inloggningen avbröts.', 'info');
      window.history.replaceState({}, '', '/motivation');
      return;
    }
    if (!code) return;

    const verifier = sessionStorage.getItem(SPOTIFY_PKCE_VERIFIER_KEY) || '';
    const clientId = sessionStorage.getItem(SPOTIFY_PKCE_CLIENT_KEY) || envClientId;
    if (!verifier || !clientId) return;

    setConnectingSpotify(true);
    const redirectUri = `${window.location.origin}/motivation`;
    exchangeSpotifyPkceCode(code, clientId, verifier, redirectUri)
      .then(({ accessToken, expiresAt, profile, playlists }) => {
        setSpotifyProfile(profile);
        setUserPlaylists(playlists);
        localStorage.setItem(
          SPOTIFY_TOKEN_STORAGE_KEY,
          JSON.stringify({ accessToken, expiresAt }),
        );
        toast(`Kopplad till Spotify som ${profile.display_name}!`);
      })
      .catch((err: any) => {
        toast(err?.message || 'Kunde inte koppla Spotify-kontot.', 'err');
      })
      .finally(() => {
        sessionStorage.removeItem(SPOTIFY_PKCE_VERIFIER_KEY);
        window.history.replaceState({}, '', '/motivation');
        setConnectingSpotify(false);
      });
  }, [envClientId, toast]);

  const deckRef = useRef<{ indices: number[]; cursor: number }>({ indices: [], cursor: 0 });

  const spotlightTextRef = useRef<string>(MOTIVATION_QUOTES[0].text);

  const drawNextQuote = useCallback((): MotivationQuote => {
    const len = MOTIVATION_QUOTES.length;
    if (deckRef.current.indices.length !== len || deckRef.current.cursor >= len) {
      deckRef.current = { indices: buildShuffledIndices(len), cursor: 0 };
    }
    let idx = deckRef.current.indices[deckRef.current.cursor++];
    let pick = MOTIVATION_QUOTES[idx] || MOTIVATION_QUOTES[0];
    if (pick.text === spotlightTextRef.current && len > 1) {
      if (deckRef.current.cursor >= len) {
        deckRef.current = { indices: buildShuffledIndices(len, 7), cursor: 0 };
      }
      idx = deckRef.current.indices[deckRef.current.cursor++];
      pick = MOTIVATION_QUOTES[idx] || MOTIVATION_QUOTES[1];
    }
    return pick;
  }, []);

  const [laneQuotes, setLaneQuotes] = useState<MotivationQuote[]>(() => {
    const startIdx = buildShuffledIndices(MOTIVATION_QUOTES.length, 3);
    return LANES.map((_, i) => MOTIVATION_QUOTES[startIdx[i % startIdx.length]]);
  });

  const [spotlight, setSpotlight] = useState<MotivationQuote>(() => MOTIVATION_QUOTES[0]);
  spotlightTextRef.current = spotlight.text;
  const [spotlightKey, setSpotlightKey] = useState<number>(1);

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

  const advanceLane = useCallback(
    (laneIndex: number) => {
      setLaneQuotes((prev) => {
        const next = [...prev];
        next[laneIndex] = drawNextQuote();
        return next;
      });
    },
    [drawNextQuote],
  );

  const focusQuote = useCallback((q: MotivationQuote) => {
    setSpotlight(q);
    setSpotlightKey((k) => k + 1);
  }, []);

  // Automatiskt citatflöde med mjuk övergång var 7:e sekund
  useEffect(() => {
    if (tabHidden) return;
    const timer = window.setInterval(() => {
      const next = drawNextQuote();
      setSpotlight(next);
      setSpotlightKey((k) => k + 1);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [tabHidden, drawNextQuote]);

  async function connectSpotifyOAuth(e: React.FormEvent) {
    e.preventDefault();
    const idToUse = (customClientId || envClientId).trim();
    if (!idToUse) {
      toast('Fyll i ditt Spotify Client ID från developer.spotify.com för OAuth-synk.', 'info');
      return;
    }
    try {
      localStorage.setItem(SPOTIFY_PKCE_CLIENT_KEY, idToUse);
    } catch {}
    try {
      await startSpotifyPkceAuth(idToUse, `${window.location.origin}/motivation`);
    } catch (err: any) {
      toast(err?.message || 'Kunde inte starta Spotify-anslutningen.', 'err');
    }
  }

  function disconnectSpotifyAccount() {
    setSpotifyProfile(null);
    setUserPlaylists([]);
    setSpotifyTarget(LABEL_LAB_RADIO_PLAYLIST.target);
    setActiveTitle(LABEL_LAB_RADIO_PLAYLIST.name);
    setActiveSub(LABEL_LAB_RADIO_PLAYLIST.tag);
    try { localStorage.removeItem(SPOTIFY_TOKEN_STORAGE_KEY); } catch {}
    toast('Spotify-kontot kopplades bort.');
  }

  return (
    <div className="ll-page mot-page">
      <header className="mot-header">
        <div>
          <span className="ll-kicker aqua">
            <span className="live-dot aqua" /> MOTIVATIONSRUMMET
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Din inställning avgör nästa steg.</h1>
        </div>

        <div className="mot-head-right">
          <button
            type="button"
            className={`btn btn-sm ${calmMode ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => setCalmMode((c) => !c)}
            aria-pressed={calmMode}
          >
            {calmMode ? 'Visa rörligt flöde' : 'Lugnt läge'}
          </button>
        </div>
      </header>

      {/* FULLBREDDS KINETISK CITAT-STAGE */}
      <section
        className={`mot-stage ${calmMode ? 'is-calm' : 'is-stream'} ${tabHidden ? 'is-paused' : ''}`}
        aria-label="Motiverande citat-stage"
      >
        <div className="mot-ambient" aria-hidden="true" />
        <AudioVisualizer reducedMotion={prefersCalm} accentHex="#55DDE0" />

        {!calmMode && (
          <div className="mot-lanes" aria-hidden="true">
            {LANES.map((lane, i) => {
              const q = laneQuotes[i] || MOTIVATION_QUOTES[i];
              return (
                <button
                  key={lane.id}
                  type="button"
                  tabIndex={-1}
                  className={`mot-lane dir-${lane.direction} tier-${lane.tier} ${lane.accentAqua ? 'aqua' : ''} ${lane.mobileHidden ? 'hide-mob' : ''}`}
                  style={{
                    top: `${lane.topPct}%`,
                    ['--mot-dur' as string]: `${lane.durationSec}s`,
                    ['--mot-delay' as string]: `${lane.delaySec}s`,
                  }}
                  onClick={() => focusQuote(q)}
                  onAnimationIteration={() => advanceLane(i)}
                >
                  <span className="mot-lane-quote">“{q.text}”</span>
                  <span className="mot-lane-cat">{q.category}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mot-stage-vignette" aria-hidden="true" />

        <div className="mot-spotlight">
          <motion.div
            key={spotlightKey}
            className="mot-spotlight-card"
            initial={prefersCalm ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.982, filter: 'blur(7px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: prefersCalm ? 0.18 : 0.78, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mot-spotlight-pill">
              <span className="live-dot aqua" />
              <span>{spotlight.category}</span>
              <span className="mot-pool-count num">
                · {MOTIVATION_QUOTES.length.toLocaleString('sv-SE')} citat
              </span>
            </div>

            <blockquote className="mot-spotlight-quote">
              “{spotlight.text}”
            </blockquote>

            <div className="mot-cycle-track" aria-hidden="true">
              <span key={`bar-${spotlightKey}`} className="mot-cycle-fill" />
            </div>
          </motion.div>
        </div>
      </section>

      {/* OFFICIAL LABEL LAB RADIO SPOTIFY STUDIO */}
      <section className="card mot-player-card" aria-label="Spotify Label Lab Radio">
        <div className="row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <span className="live-dot aqua" />
              <span className="ll-kicker aqua" style={{ margin: 0 }}>SPOTIFY · LABEL LAB RADIO</span>
              {spotifyProfile && (
                <Badge tone="mint">Kopplad: {spotifyProfile.display_name}</Badge>
              )}
            </div>
            <h2 className="mot-player-title" style={{ marginTop: 6 }}>{activeTitle}</h2>
            <p className="mot-player-desc">{activeSub}</p>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${radioDockActive ? 'on-aqua' : 'btn-primary'}`}
              onClick={startOrToggleMotivationRadio}
            >
              <Icon name={radioDockActive && studioPlaying ? 'pause' : 'play'} size={13} />
              {radioDockActive ? 'Radio aktiv i bakgrunden' : 'Spela Label Lab Radio'}
            </button>
            <a
              href={spotifyTarget.id === LABEL_LAB_RADIO_PLAYLIST.id ? LABEL_LAB_RADIO_SHARE_URL : spotifyTarget.shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm btn-ghost"
            >
              Öppna i Spotify <Icon name="arrow-right" size={13} />
            </a>
            {spotifyProfile ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={disconnectSpotifyAccount}>
                Koppla från ({spotifyProfile.display_name})
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setConnectModalOpen(true)}
                disabled={connectingSpotify}
              >
                <Icon name="user" size={13} />
                {connectingSpotify ? 'Kopplar Spotify…' : 'Koppla Spotify-konto'}
              </button>
            )}
          </div>
        </div>

        {userPlaylists.length > 0 && (
          <div className="mot-playlist-section">
            <div className="mot-playlist-grid">
              <button
                type="button"
                className={`mot-playlist-chip ${spotifyTarget.id === LABEL_LAB_RADIO_PLAYLIST.id ? 'on' : ''}`}
                onClick={() => {
                  setSpotifyTarget(LABEL_LAB_RADIO_PLAYLIST.target);
                  setActiveTitle(LABEL_LAB_RADIO_PLAYLIST.name);
                  setActiveSub(LABEL_LAB_RADIO_PLAYLIST.tag);
                  if (radioDockActive) {
                    setRadioSession({
                      active: true,
                      uri: `spotify:${LABEL_LAB_RADIO_PLAYLIST.target.type}:${LABEL_LAB_RADIO_PLAYLIST.target.id}`,
                      title: LABEL_LAB_RADIO_PLAYLIST.name,
                    });
                  }
                }}
              >
                <strong>{LABEL_LAB_RADIO_PLAYLIST.name}</strong>
                <span>{LABEL_LAB_RADIO_PLAYLIST.tag}</span>
              </button>
              {userPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  className={`mot-playlist-chip ${spotifyTarget.id === pl.id ? 'on' : ''}`}
                  onClick={() => {
                    setSpotifyTarget(pl.target);
                    setActiveTitle(pl.name);
                    setActiveSub(`${pl.owner} · ${pl.tracksTotal} låtar`);
                    if (radioDockActive) {
                      setRadioSession({
                        active: true,
                        uri: `spotify:${pl.target.type}:${pl.target.id}`,
                        title: pl.name,
                      });
                    }
                  }}
                >
                  <strong>{pl.name}</strong>
                  <span>{pl.tracksTotal} låtar</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mot-spotify-embed-wrap">
          <div
            ref={studioMountRef}
            style={{ display: studioApiReady ? 'block' : 'none', minHeight: studioApiReady ? 380 : 0, borderRadius: 12, overflow: 'hidden' }}
          />
          {!studioApiReady && (
            <iframe
              key={spotifyTarget.embedUrl}
              title="Spotify Musikspelare"
              src={spotifyTarget.embedUrl}
              width="100%"
              height={380}
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              style={{ borderRadius: 12, display: 'block' }}
            />
          )}
        </div>
      </section>

      <Modal
        open={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Koppla ditt Spotify-konto"
        width={520}
      >
        <div className="stack" style={{ gap: 16 }}>
          <div className="ll-info-box mint" style={{ lineHeight: 1.55 }}>
            <strong>Spela alla låtar i full längd:</strong>
            <div style={{ marginTop: 4 }}>
              Logga in på ditt Spotify-konto i webbläsaren så spelas hela Label Lab Radio-listan utan 30-sekundersförhandsgranskning.
            </div>
            <div style={{ marginTop: 10 }}>
              <a
                href="https://accounts.spotify.com"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-primary"
              >
                Logga in på Spotify <Icon name="arrow-right" size={13} />
              </a>
            </div>
          </div>

          <div className="divider" />

          <form onSubmit={connectSpotifyOAuth} className="stack" style={{ gap: 10 }}>
            <div>
              <span className="ll-kicker aqua">Valfritt · Hämta dina egna spellistor</span>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>
                Ange ditt <b>Spotify Client ID</b> (Redirect URI:{' '}
                <code>{typeof window !== 'undefined' ? `${window.location.origin}/motivation` : '/motivation'}</code>) för att synka egna listor.
              </p>
            </div>
            <div>
              <label className="label" htmlFor="spotify-client-id">Spotify Client ID</label>
              <input
                id="spotify-client-id"
                type="text"
                className="input"
                placeholder="t.ex. a1b2c3d4e5f6..."
                value={customClientId}
                onChange={(e) => setCustomClientId(e.target.value)}
              />
            </div>
            <div className="row-between" style={{ marginTop: 4 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConnectModalOpen(false)}>
                Stäng
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!customClientId.trim()}>
                <Icon name="check" size={14} /> Anslut med Spotify OAuth
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
