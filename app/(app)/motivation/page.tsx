'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { AudioVisualizer } from '@/components/audio-visualizer';
import { Icon } from '@/components/icons';
import { Badge, Modal } from '@/components/ui';
import {
  MOTIVATION_CATEGORIES,
  MOTIVATION_QUOTES,
  type MotivationCategory,
  type MotivationQuote,
} from '@/lib/motivation-quotes';
import {
  CURATED_SPOTIFY_PLAYLISTS,
  SPOTIFY_PKCE_CLIENT_KEY,
  SPOTIFY_PKCE_VERIFIER_KEY,
  SPOTIFY_TOKEN_STORAGE_KEY,
  exchangeSpotifyPkceCode,
  fetchSpotifyUserLibrary,
  parseSpotifyEmbedUrl,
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

type SavedSpotifyItem = {
  id: string;
  label: string;
  target: SpotifyEmbedTarget;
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

const SPOTIFY_STORAGE_KEY = 'll_motivation_spotify_url_v1';
const SPOTIFY_SAVED_LIST_KEY = 'll_motivation_spotify_saved_v1';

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

function readSavedSpotifyList(): SavedSpotifyItem[] {
  try {
    const raw = localStorage.getItem(SPOTIFY_SAVED_LIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.id === 'string' && typeof x.label === 'string' && x.target?.embedUrl)
      .slice(0, 12);
  } catch {
    return [];
  }
}

export default function MotivationPage() {
  const { motionMode, reducedMotion, toast } = useApp();
  const prefersCalm = reducedMotion || motionMode === 'quiet';

  const [categoryFilter, setCategoryFilter] = useState<'Alla' | MotivationCategory>('Alla');
  const [calmMode, setCalmMode] = useState<boolean>(prefersCalm);
  const [paused, setPaused] = useState<boolean>(false);
  const [tabHidden, setTabHidden] = useState<boolean>(false);
  const [laneEpoch, setLaneEpoch] = useState<number>(0);

  // Spotify real music state (always starts with a verified real curated Spotify playlist)
  const [activeTitle, setActiveTitle] = useState<string>(CURATED_SPOTIFY_PLAYLISTS[0].name);
  const [activeSub, setActiveSub] = useState<string>(CURATED_SPOTIFY_PLAYLISTS[0].tag);
  const [spotifyTarget, setSpotifyTarget] = useState<SpotifyEmbedTarget>(CURATED_SPOTIFY_PLAYLISTS[0].target);
  const [spotifyInput, setSpotifyInput] = useState<string>('');
  const [spotifyError, setSpotifyError] = useState<string>('');
  const [savedLinks, setSavedLinks] = useState<SavedSpotifyItem[]>([]);

  // Optional Spotify Account PKCE Connect state
  const envClientId = (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || '').trim();
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [customClientId, setCustomClientId] = useState(envClientId);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyUserProfile | null>(null);
  const [userPlaylists, setUserPlaylists] = useState<SpotifyUserPlaylist[]>([]);
  const [connectingSpotify, setConnectingSpotify] = useState(false);

  useEffect(() => {
    setSavedLinks(readSavedSpotifyList());
    try {
      const savedUrl = localStorage.getItem(SPOTIFY_STORAGE_KEY);
      if (savedUrl) {
        const parsed = parseSpotifyEmbedUrl(savedUrl);
        if (parsed) {
          const curated = CURATED_SPOTIFY_PLAYLISTS.find((c) => c.id === parsed.id);
          setSpotifyTarget(parsed);
          setActiveTitle(curated ? curated.name : 'Egen Spotify-länk');
          setActiveSub(curated ? curated.tag : `${parsed.type} · Din sparade spellista`);
        }
      }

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

  // Handle Spotify PKCE OAuth redirect callback (?code=...)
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
        if (playlists[0]) {
          setSpotifyTarget(playlists[0].target);
          setActiveTitle(playlists[0].name);
          setActiveSub(`Din Spotify-spellista · ${playlists[0].tracksTotal} låtar`);
        }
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

  const pool = useMemo<readonly MotivationQuote[]>(() => {
    if (categoryFilter !== 'Alla') {
      return MOTIVATION_QUOTES.filter((q) => q.category === categoryFilter);
    }
    return MOTIVATION_QUOTES;
  }, [categoryFilter]);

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
    const timer = window.setInterval(() => {
      setSpotlight(drawNextQuote(pool));
      setSpotlightKey((k) => k + 1);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [calmMode, paused, tabHidden, drawNextQuote, pool]);

  function selectTarget(target: SpotifyEmbedTarget, title: string, sub: string) {
    setSpotifyTarget(target);
    setActiveTitle(title);
    setActiveSub(sub);
    setSpotifyError('');
    try {
      localStorage.setItem(SPOTIFY_STORAGE_KEY, target.shareUrl);
    } catch {}
  }

  function applySpotifyLink(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseSpotifyEmbedUrl(spotifyInput);
    if (!parsed) {
      setSpotifyError('Klistra in en giltig Spotify-länk till spellista, album, artist eller låt (open.spotify.com/...).');
      return;
    }
    const label = `${parsed.type === 'track' ? 'Låt' : parsed.type === 'album' ? 'Album' : 'Spellista'} · ${parsed.id.slice(0, 8)}`;
    selectTarget(parsed, label, 'Din inklistrade Spotify-länk');
    setSavedLinks((prev) => {
      const next: SavedSpotifyItem[] = [
        { id: parsed.id, label, target: parsed },
        ...prev.filter((x) => x.id !== parsed.id),
      ].slice(0, 8);
      try { localStorage.setItem(SPOTIFY_SAVED_LIST_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    setSpotifyInput('');
    toast('Spotify-spellistan laddades.');
  }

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
    try { localStorage.removeItem(SPOTIFY_TOKEN_STORAGE_KEY); } catch {}
    toast('Spotify-kontot kopplades bort.');
  }

  const effectivePaused = paused || tabHidden;

  return (
    <div className="ll-page mot-page">
      <header className="mot-header">
        <div>
          <span className="ll-kicker aqua">
            <span className="live-dot aqua" /> MOTIVATIONSRUMMET · RIKTIG MUSIK VIA SPOTIFY
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Din inställning avgör nästa steg.</h1>
        </div>

        <div className="mot-head-right">
          <div className="mot-cat-chips" role="tablist" aria-label="Filtrera citatkategori">
            {(['Alla', ...MOTIVATION_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat}
                className={`mot-cat-chip ${categoryFilter === cat ? 'on' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* FULLBREDDS KINETISK CITAT-STAGE */}
      <section
        className={`mot-stage ${calmMode ? 'is-calm' : ''} ${effectivePaused ? 'is-paused' : ''} ${streamFlash ? 'is-flashed' : ''}`}
        aria-label="Motiverande citat-stage"
      >
        <AudioVisualizer reducedMotion={prefersCalm} accentHex="#55DDE0" />

        {!calmMode && (
          <div className="mot-lanes" aria-hidden="true">
            {LANES.map((lane, i) => {
              const q = laneQuotes[i] || MOTIVATION_QUOTES[i];
              return (
                <div
                  key={`${lane.id}-${laneEpoch}`}
                  className={`mot-lane dir-${lane.direction} tier-${lane.tier} ${lane.accentAqua ? 'aqua' : ''} ${lane.mobileHidden ? 'hide-mob' : ''}`}
                  style={{
                    top: `${lane.topPct}%`,
                    ['--mot-dur' as string]: `${lane.durationSec}s`,
                    ['--mot-delay' as string]: `${lane.delaySec}s`,
                  }}
                  onAnimationIteration={() => advanceLane(i)}
                >
                  <span className="mot-lane-quote">“{q.text}”</span>
                  <span className="mot-lane-cat">{q.category}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="mot-stage-vignette" aria-hidden="true" />

        <div key={spotlightKey} className="mot-spotlight">
          <div className="mot-spotlight-pill">
            <span className="live-dot aqua" />
            <span>{spotlight.category}</span>
            <span className="mot-pool-count num">
              · {pool.length.toLocaleString('sv-SE')} citat i urval
            </span>
          </div>

          <blockquote className="mot-spotlight-quote">
            “{spotlight.text}”
          </blockquote>
        </div>
      </section>

      {/* CITATKONTROLLER */}
      <div className="mot-controls-bar">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={showNewQuote}>
            <Icon name="sparkles" size={14} /> Nytt citat
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
          >
            <Icon name={paused ? 'play' : 'pause'} size={14} />
            {paused ? 'Fortsätt flöde' : 'Pausa flöde'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${calmMode ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => setCalmMode((c) => !c)}
            aria-pressed={calmMode}
          >
            {calmMode ? 'Visa rörligt flöde' : 'Lugnt läge'}
          </button>
        </div>

        <span className="mot-pool-note">
          {prefersCalm ? 'Reducerad rörelse aktiv i systemet' : `Spelar nu: ${activeTitle}`}
        </span>
      </div>

      {/* SPOTIFY STUDIO — Riktiga låtar, kuraterade listor & personligt Spotify-konto */}
      <section className="card mot-player-card" aria-label="Spotify Musikstudio">
        <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', paddingBottom: 10, borderBottom: '1px solid var(--bd)' }}>
          <div>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <span className="live-dot aqua" />
              <span className="ll-kicker aqua" style={{ margin: 0 }}>SPOTIFY · RIKTIGA LÅTAR &amp; SPELLISTOR</span>
              {spotifyProfile && (
                <Badge tone="mint">Kopplad: {spotifyProfile.display_name}</Badge>
              )}
            </div>
            <h2 className="mot-player-title" style={{ marginTop: 6 }}>{activeTitle}</h2>
            <p className="mot-player-desc">{activeSub}</p>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <a
              href={spotifyTarget.shareUrl}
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
                className="btn btn-sm btn-primary"
                onClick={() => setConnectModalOpen(true)}
                disabled={connectingSpotify}
              >
                <Icon name="user" size={13} />
                {connectingSpotify ? 'Kopplar Spotify…' : 'Koppla ditt Spotify-konto'}
              </button>
            )}
          </div>
        </div>

        {/* 1-klick kuraterade riktiga Spotify-spellistor */}
        <div className="mot-playlist-section">
          <span className="ll-kicker" style={{ marginBottom: 8 }}>Färdiga spellistor (riktiga låtar)</span>
          <div className="mot-playlist-grid">
            {CURATED_SPOTIFY_PLAYLISTS.map((pl) => {
              const isSelected = spotifyTarget.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  className={`mot-playlist-chip ${isSelected ? 'on' : ''}`}
                  onClick={() => selectTarget(pl.target, pl.name, pl.tag)}
                >
                  <strong>{pl.name}</strong>
                  <span>{pl.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Användarens egna spellistor om Spotify OAuth är kopplat */}
        {userPlaylists.length > 0 && (
          <div className="mot-playlist-section">
            <span className="ll-kicker aqua" style={{ marginBottom: 8 }}>
              Dina Spotify-spellistor ({userPlaylists.length})
            </span>
            <div className="mot-playlist-grid">
              {userPlaylists.map((pl) => {
                const isSelected = spotifyTarget.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className={`mot-playlist-chip ${isSelected ? 'on' : ''}`}
                    onClick={() => selectTarget(pl.target, pl.name, `${pl.owner} · ${pl.tracksTotal} låtar`)}
                  >
                    <strong>{pl.name}</strong>
                    <span>{pl.tracksTotal} låtar</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sparade egna länkar */}
        {savedLinks.length > 0 && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: 12 }}>Dina sparade:</span>
            {savedLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cc-preset-btn ${spotifyTarget.id === item.id ? 'on' : ''}`}
                onClick={() => selectTarget(item.target, item.label, 'Sparad Spotify-länk')}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Klistra in egen Spotify-länk */}
        <form className="mot-spotify-form" onSubmit={applySpotifyLink}>
          <input
            type="url"
            className="input"
            value={spotifyInput}
            onChange={(e) => {
              setSpotifyInput(e.target.value);
              if (spotifyError) setSpotifyError('');
            }}
            placeholder="Klistra in valfri Spotify-länk (spellista, album, artist eller låt)…"
            aria-label="Spotify spellista eller låtlänk"
          />
          <button type="submit" className="btn btn-sm btn-primary">
            Ladda Spotify-länk
          </button>
        </form>

        {spotifyError && (
          <div className="auth-alert" role="alert">
            <Icon name="alert-circle" size={15} />
            <span>{spotifyError}</span>
          </div>
        )}

        {/* Live officiell Spotify-spelare */}
        <div className="mot-spotify-embed-wrap">
          <iframe
            key={spotifyTarget.embedUrl}
            title="Spotify Musikspelare"
            src={spotifyTarget.embedUrl}
            width="100%"
            height={spotifyTarget.type === 'track' ? 152 : 380}
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            style={{ borderRadius: 12, display: 'block' }}
          />
        </div>

        <div className="row-between" style={{ gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--mu)' }}>
          <span>
            Inloggad i Spotify i webbläsaren? Då spelas alla låtar i <b>full längd</b> direkt här.
          </span>
          <a
            href="https://accounts.spotify.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--aqua-2)', textDecoration: 'underline', textUnderlineOffset: 3 }}
          >
            Logga in på Spotify i webbläsaren →
          </a>
        </div>
      </section>

      {/* Modal: Koppla ditt Spotify-konto */}
      <Modal
        open={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Koppla ditt Spotify-konto"
        width={540}
      >
        <div className="stack" style={{ gap: 16 }}>
          <div className="ll-info-box mint" style={{ lineHeight: 1.55 }}>
            <strong>Snabbast sättet för full uppspelning:</strong>
            <div style={{ marginTop: 4 }}>
              Logga in på Spotify i samma webbläsare — då spelar alla låtar i Spotify-spelaren ovan i full längd automatiskt utan extra API-konfiguration.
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
              <span className="ll-kicker aqua">Valfritt · Hämta dina egna spellistor via OAuth</span>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>
                Vill du se alla dina privata &amp; sparade Spotify-spellistor direkt som knappar här? Ange ditt{' '}
                <b>Spotify Client ID</b> (Redirect URI:{' '}
                <code>{typeof window !== 'undefined' ? `${window.location.origin}/motivation` : '/motivation'}</code>).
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
