'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import { useApp } from './app-provider';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import { isCompanionActive, listenCompanionEvents } from '@/lib/companion';
import {
  LABEL_LAB_RADIO_PLAYLIST,
  LABEL_LAB_RADIO_SHARE_URL,
  RADIO_ACTIVE_KEY,
  RADIO_EVENT,
  parseSpotifyEmbedUrl,
  readRadioSession,
  setRadioSession,
  type SpotifyEmbedController,
  type SpotifyIframeApi,
} from '@/lib/spotify-embed';

const KEY_OPEN = 'll_radio_open_v2';
const KEY_AUTOPAUSE = 'll_radio_autopause_v1';
const KEY_AUTORESUME = 'll_radio_autoresume_v1';
const DEFAULT_SPOTIFY_URI = `spotify:playlist:${LABEL_LAB_RADIO_PLAYLIST.id}`;

function canPersist(): boolean {
  const c = readStoredCookieConsent();
  return c === null || c.preferences;
}

export function LabelLabRadio({ inFocusMode = false }: { inFocusMode?: boolean }) {
  const pathname = usePathname();
  const { motionMode, reducedMotion } = useApp();
  const quiet = motionMode === 'quiet' || reducedMotion;

  // Keep a single Spotify embed in the app: /motivation owns its dedicated Spotify studio iframe.
  const hiddenRoute = pathname === '/motivation';

  const [radioActive, setRadioActive] = useState(false);
  const [spotifyUri, setSpotifyUri] = useState(DEFAULT_SPOTIFY_URI);
  const [radioTitle, setRadioTitle] = useState(LABEL_LAB_RADIO_PLAYLIST.name);
  const [open, setOpen] = useState(false);
  const [showSpotifyBar, setShowSpotifyBar] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'fallback' | 'error'>('loading');

  // Auto-paus vid flikbyte — StilleAffe kan inte se HeroBase, men kan känna av
  // när användaren lämnar StilleAffe-fliken (t.ex. för att ta ett kundsvar).
  const [autoPause, setAutoPause] = useState(false);
  const [autoResume, setAutoResume] = useState(true);
  const [ducked, setDucked] = useState(false);
  const [duckSource, setDuckSource] = useState<'tab' | 'companion' | null>(null);
  const [companionActive, setCompanionActive] = useState(false);
  const [resumedFlash, setResumedFlash] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const isPlayingRef = useRef(false);
  const duckSourcesRef = useRef(new Set<'tab' | 'companion'>());
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  isPlayingRef.current = isPlaying;

  // Kort statusblipp "Musiken återställd" efter automatisk återupptagning
  const flashResumed = useCallback(() => {
    setResumedFlash(true);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => setResumedFlash(false), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  // Sync visibility strictly from whether the user has started music on /motivation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const sess = readRadioSession();
      setRadioActive(sess.active);
      setSpotifyUri(sess.uri);
      setRadioTitle(sess.title);
      if (sess.active) setIsPlaying(true);
      else setIsPlaying(false);
    };
    sync();

    const onCustom = () => sync();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === RADIO_ACTIVE_KEY) sync();
    };
    window.addEventListener(RADIO_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RADIO_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !canPersist()) return;
    try {
      const saved = localStorage.getItem(KEY_OPEN);
      if (saved === '1') setOpen(true);
      if (localStorage.getItem(KEY_AUTOPAUSE) === '1') setAutoPause(true);
      if (localStorage.getItem(KEY_AUTORESUME) === '0') setAutoResume(false);
    } catch {}
  }, []);

  const toggleAutoPause = useCallback(() => {
    setAutoPause((prev) => {
      const next = !prev;
      if (canPersist()) {
        try {
          localStorage.setItem(KEY_AUTOPAUSE, next ? '1' : '0');
        } catch {}
      }
      if (!next) {
        setDucked(false);
        setDuckSource(null);
        duckSourcesRef.current.clear();
      }
      return next;
    });
  }, []);

  const toggleAutoResume = useCallback(() => {
    setAutoResume((prev) => {
      const next = !prev;
      if (canPersist()) {
        try {
          localStorage.setItem(KEY_AUTORESUME, next ? '1' : '0');
        } catch {}
      }
      return next;
    });
  }, []);

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      if (canPersist()) {
        try {
          localStorage.setItem(KEY_OPEN, next ? '1' : '0');
        } catch {}
      }
      return next;
    });
  }, []);

  const attachController = useCallback((api: SpotifyIframeApi, el: HTMLElement, uri: string) => {
    try {
      el.innerHTML = '';
      api.createController(
        el,
        {
          uri,
          width: '100%',
          height: 80,
          theme: 'dark',
        },
        (ctrl) => {
          controllerRef.current = ctrl;
          setApiReady(true);
          setLoadState('ready');
          ctrl.addListener?.('ready', () => {
            setLoadState('ready');
          });
          ctrl.addListener?.('playback_update', (ev) => {
            if (typeof ev?.data?.isPaused === 'boolean') {
              setIsPlaying(!ev.data.isPaused);
            }
          });
        },
      );
    } catch {
      setLoadState('fallback');
    }
  }, []);

  const shouldMount = radioActive && !hiddenRoute;

  useEffect(() => {
    if (!shouldMount) return;
    const host = mountRef.current;
    if (!host || typeof window === 'undefined') return;

    let cancelled = false;
    let fallbackTimer: number | null = null;

    if (window.__llSpotifyIframeApi) {
      attachController(window.__llSpotifyIframeApi, host, spotifyUri);
      return () => {
        try {
          controllerRef.current?.destroy?.();
        } catch {}
        controllerRef.current = null;
        setApiReady(false);
      };
    }

    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api: SpotifyIframeApi) => {
      window.__llSpotifyIframeApi = api;
      try {
        prevReady?.(api);
      } catch {}
      if (!cancelled && mountRef.current) {
        attachController(api, mountRef.current, spotifyUri);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-ll-spotify-api="1"]');
    if (!existingScript) {
      const s = document.createElement('script');
      s.src = 'https://open.spotify.com/embed/iframe-api/v1';
      s.async = true;
      s.dataset.llSpotifyApi = '1';
      s.onerror = () => {
        if (!cancelled) setLoadState('fallback');
      };
      document.head.appendChild(s);
    }

    fallbackTimer = window.setTimeout(() => {
      if (!cancelled && !controllerRef.current) {
        setLoadState((cur) => (cur === 'loading' ? 'fallback' : cur));
      }
    }, 3500);

    return () => {
      cancelled = true;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      try {
        controllerRef.current?.destroy?.();
      } catch {}
      controllerRef.current = null;
      setApiReady(false);
    };
  }, [shouldMount, spotifyUri, attachController]);

  const handlePlayPause = useCallback(() => {
    if (controllerRef.current?.togglePlay) {
      try {
        controllerRef.current.togglePlay();
        return;
      } catch {}
    }
    setShowSpotifyBar(true);
  }, []);

  const handleNext = useCallback(() => {
    const ctrl = controllerRef.current;
    if (ctrl && typeof ctrl.next === 'function') {
      try {
        ctrl.next();
        return;
      } catch {}
    }
    setShowSpotifyBar((v) => !v);
  }, []);

  const handleStop = useCallback(() => {
    try {
      controllerRef.current?.pause?.();
      controllerRef.current?.seek?.(0);
    } catch {}
    setIsPlaying(false);
    setDucked(false);
    setDuckSource(null);
    duckSourcesRef.current.clear();
    setShowSpotifyBar(false);
    setOpen(false);
    setRadioSession({ active: false });
  }, []);

  /* ---- Automatisk musikhantering -------------------------------------------
   * Två signaler kan pausa musiken, båda går via samma kö av duck-källor:
   *
   * 1. 'companion' — RIKTIG kundsvarsdetektering via Chrome-tillägget i
   *    /extension: HeroBase-flikens oläst-räknare skickas hit. Räknare > 0
   *    pausar, räknare = 0 återställer. Flera samtidiga kundsvar kan därför
   *    aldrig återställa musiken för tidigt — det är nivån, inte enstaka
   *    händelser, som styr.
   *
   * 2. 'tab' — reservläge utan tillägg: vi kan aldrig se VAD som händer i
   *    HeroBase (webbläsaren isolerar andra flikar), men vi kan känna av att
   *    användaren lämnar StilleAffe-fliken.
   *
   * Musiken återställs först när ALLA källor är rensade.
   * ----------------------------------------------------------------------- */
  const duckWith = useCallback((source: 'tab' | 'companion') => {
    const sources = duckSourcesRef.current;
    if (!isPlayingRef.current) return;
    if (sources.size === 0) {
      try {
        controllerRef.current?.pause?.();
      } catch {}
    }
    sources.add(source);
    setDucked(true);
    // Tilläggets signal (riktigt kundsvar) visas främst i statusen
    setDuckSource(sources.has('companion') ? 'companion' : 'tab');
  }, []);

  const unduckWith = useCallback(
    (source: 'tab' | 'companion') => {
      const sources = duckSourcesRef.current;
      if (!sources.has(source)) return;
      sources.delete(source);
      if (sources.size > 0) {
        setDuckSource(sources.has('companion') ? 'companion' : 'tab');
        return; // annan källa aktiv — återställ inte ännu
      }
      setDucked(false);
      setDuckSource(null);
      if (!autoResume) return;
      try {
        controllerRef.current?.resume?.();
        flashResumed();
      } catch {}
    },
    [autoResume, flashResumed],
  );

  // Reservläge: flikbyte/fokusförlust
  useEffect(() => {
    if (!shouldMount || !autoPause || typeof window === 'undefined') return;

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') duckWith('tab');
      else unduckWith('tab');
    };
    const onBlur = () => duckWith('tab');
    const onFocus = () => {
      if (document.visibilityState === 'visible') unduckWith('tab');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [shouldMount, autoPause, duckWith, unduckWith]);

  // Riktig kundsvarsdetektering: Chrome-tillägget (/extension)
  useEffect(() => {
    if (!shouldMount || typeof window === 'undefined') return;
    if (isCompanionActive()) setCompanionActive(true);
    return listenCompanionEvents((ev) => {
      if (ev.type === 'ping') {
        setCompanionActive(true);
        return;
      }
      if (!autoPause) return;
      if (ev.count > 0) duckWith('companion');
      else unduckWith('companion');
    });
  }, [shouldMount, autoPause, duckWith, unduckWith]);

  useEffect(() => {
    if (!shouldMount) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleOpen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shouldMount, toggleOpen]);

  // Only render Label Lab Radio when the user has started music on /motivation
  if (!shouldMount) return null;

  const targetMeta = parseSpotifyEmbedUrl(spotifyUri);
  const embedSrc = targetMeta?.embedUrl || LABEL_LAB_RADIO_PLAYLIST.embedUrl;
  const shareHref = targetMeta?.shareUrl || LABEL_LAB_RADIO_SHARE_URL;
  const needsCompactSpotifyVisible = open && (loadState === 'fallback' || showSpotifyBar || !apiReady);

  return (
    <aside
      className={`ll-radio-dock ${open ? 'is-expanded' : 'is-pill'} ${isPlaying ? 'is-playing' : ''} ${inFocusMode ? 'in-focus' : ''} ${quiet ? 'is-quiet' : ''}`}
      aria-label="Label Lab Radio"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      {open && (
        <div className="ll-radio-mini-menu" role="region" aria-label="Label Lab Radio kontroller">
          <div className="ll-radio-mini-top">
            <span className="ll-radio-mini-title">
              <span className={`ll-radio-eq ${isPlaying ? 'on' : ''}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <strong>{radioTitle || 'Label Lab Radio'}</strong>
            </span>
            <div className="row" style={{ gap: 4 }}>
              <a
                href={shareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ll-radio-icon-btn"
                aria-label="Öppna spellistan i Spotify"
                title="Öppna i Spotify"
              >
                <Icon name="external" size={12} />
              </a>
              <button
                type="button"
                className="ll-radio-icon-btn"
                onClick={toggleOpen}
                aria-label="Minimera Label Lab Radio"
                title="Minimera"
              >
                <Icon name="x" size={12} />
              </button>
            </div>
          </div>

          <div className="ll-radio-mini-controls">
            <button
              type="button"
              className={`ll-radio-ctrl ${isPlaying ? 'active' : 'primary'}`}
              onClick={handlePlayPause}
              aria-label={isPlaying ? 'Pausa' : 'Spela'}
              title={isPlaying ? 'Pausa' : 'Spela'}
            >
              <Icon name={isPlaying ? 'pause' : 'play'} size={13} />
              <span>{isPlaying ? 'Pausa' : 'Spela'}</span>
            </button>

            <button
              type="button"
              className="ll-radio-ctrl"
              onClick={handleNext}
              aria-label="Nästa låt"
              title="Nästa låt"
            >
              <Icon name="skip-forward" size={13} />
              <span>Nästa</span>
            </button>

            <button
              type="button"
              className="ll-radio-ctrl"
              onClick={handleStop}
              aria-label="Stoppa"
              title="Stoppa och stäng radio"
            >
              <Icon name="square" size={12} />
              <span>Stopp</span>
            </button>
          </div>

          {ducked && (
            <div className="ll-radio-duck-status" role="status">
              <span className="live-dot gold" aria-hidden="true" />
              {duckSource === 'companion'
                ? 'Kundsvar upptäckt — musiken pausad'
                : 'Musiken pausad — du lämnade fliken'}
            </div>
          )}
          {!ducked && resumedFlash && (
            <div className="ll-radio-duck-status resumed" role="status">
              <span className="live-dot aqua" aria-hidden="true" />
              Musiken återställd
            </div>
          )}

          <div className="ll-radio-auto" aria-label="Automatisk musikhantering">
            <button
              type="button"
              className={`ll-radio-auto-row${autoPause ? ' on' : ''}`}
              onClick={toggleAutoPause}
              role="switch"
              aria-checked={autoPause}
              title="Pausa musiken automatiskt när du lämnar StilleAffe-fliken (t.ex. vid kundsvar i HeroBase)"
            >
              <span className="ll-radio-auto-label">
                <Icon name="zap" size={11} />
                Auto-paus vid flikbyte
              </span>
              <span className="ll-radio-auto-toggle" aria-hidden="true" />
            </button>
            {autoPause && (
              <button
                type="button"
                className={`ll-radio-auto-row${autoResume ? ' on' : ''}`}
                onClick={toggleAutoResume}
                role="switch"
                aria-checked={autoResume}
                title="Återuppta musiken automatiskt när du är tillbaka i fliken"
              >
                <span className="ll-radio-auto-label">
                  <Icon name="play" size={11} />
                  Återuppta när jag är tillbaka
                </span>
                <span className="ll-radio-auto-toggle" aria-hidden="true" />
              </button>
            )}
            <p className={`ll-radio-companion${companionActive ? ' on' : ''}`}>
              <Icon name={companionActive ? 'check-circle' : 'info'} size={11} />
              {companionActive
                ? 'HeroBase-tillägg: aktivt — riktig kundsvarsdetektering'
                : 'Reservläge: flikbyte. Installera Chrome-tillägget (extension/) för riktig kundsvarsdetektering.'}
            </p>
            {autoPause && (
              <p className="ll-radio-auto-note">
                Paus används som läge — Spotifys inbäddade spelare saknar volymstyrning, så
                &quot;sänk volymen&quot; kräver Spotify Premium med Web Playback SDK eller en
                HeroBase-integration.
              </p>
            )}
          </div>
        </div>
      )}

      <div
        className={needsCompactSpotifyVisible ? 'll-radio-embed-compact' : 'll-radio-embed-hidden'}
        aria-hidden={!needsCompactSpotifyVisible}
      >
        <div
          ref={mountRef}
          className="ll-radio-api-host"
          style={{ display: loadState === 'ready' || loadState === 'loading' ? 'block' : 'none', height: 80 }}
        />

        {loadState === 'fallback' && (
          <iframe
            title="Label Lab Radio Spotify-spelare"
            src={embedSrc}
            width="100%"
            height={80}
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            onError={() => setLoadState('error')}
            style={{ border: 0, display: 'block', borderRadius: 10 }}
          />
        )}

        {loadState === 'error' && open && (
          <div className="ll-radio-error">
            <a
              href={shareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-xs btn-primary"
            >
              Öppna i Spotify
            </a>
          </div>
        )}
      </div>

      {!open && (
        <button
          type="button"
          className={`ll-radio-launcher ${isPlaying ? 'is-playing' : ''}`}
          onClick={toggleOpen}
          aria-label="Expandera Label Lab Radio"
          aria-expanded={open}
          title="Label Lab Radio"
        >
          <span className={`ll-radio-eq ${isPlaying ? 'on' : ''}`} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>Label Lab Radio</span>
        </button>
      )}
    </aside>
  );
}
