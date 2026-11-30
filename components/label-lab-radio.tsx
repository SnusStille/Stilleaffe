'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import { useApp } from './app-provider';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import { LABEL_LAB_RADIO_PLAYLIST, LABEL_LAB_RADIO_SHARE_URL } from '@/lib/spotify-embed';

type SpotifyEmbedController = {
  togglePlay?: () => void;
  pause?: () => void;
  resume?: () => void;
  restart?: () => void;
  seek?: (seconds: number) => void;
  next?: () => void;
  loadUri?: (uri: string) => void;
  destroy?: () => void;
  addListener?: (
    event: string,
    cb: (ev: { data?: { isPaused?: boolean; position?: number; duration?: number } }) => void,
  ) => void;
};

type SpotifyIframeApi = {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number; theme?: string },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
};

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __llSpotifyIframeApi?: SpotifyIframeApi;
  }
}

const KEY_OPEN = 'll_radio_open_v2';
const SPOTIFY_URI = `spotify:playlist:${LABEL_LAB_RADIO_PLAYLIST.id}`;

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

  const [open, setOpen] = useState(false);
  const [showSpotifyBar, setShowSpotifyBar] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'fallback' | 'error'>('loading');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !canPersist()) return;
    try {
      const saved = localStorage.getItem(KEY_OPEN);
      if (saved === '1') setOpen(true);
    } catch {}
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

  const attachController = useCallback((api: SpotifyIframeApi, el: HTMLElement) => {
    try {
      el.innerHTML = '';
      api.createController(
        el,
        {
          uri: SPOTIFY_URI,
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

  useEffect(() => {
    if (hiddenRoute) return;
    const host = mountRef.current;
    if (!host || typeof window === 'undefined') return;

    let cancelled = false;
    let fallbackTimer: number | null = null;

    if (window.__llSpotifyIframeApi) {
      attachController(window.__llSpotifyIframeApi, host);
      return;
    }

    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api: SpotifyIframeApi) => {
      window.__llSpotifyIframeApi = api;
      try {
        prevReady?.(api);
      } catch {}
      if (!cancelled && mountRef.current) {
        attachController(api, mountRef.current);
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
  }, [hiddenRoute, attachController]);

  const handlePlayPause = useCallback(() => {
    if (controllerRef.current?.togglePlay) {
      try {
        controllerRef.current.togglePlay();
      } catch {}
    } else {
      setShowSpotifyBar(true);
    }
  }, []);

  const handleNext = useCallback(() => {
    const ctrl = controllerRef.current;
    if (ctrl && typeof ctrl.next === 'function') {
      try {
        ctrl.next();
        return;
      } catch {}
    }
    // Spotify's public IFrame API exposes track skipping via its compact player bar when not natively exposed
    setShowSpotifyBar((v) => !v);
  }, []);

  const handleStop = useCallback(() => {
    try {
      controllerRef.current?.pause?.();
      controllerRef.current?.seek?.(0);
    } catch {}
    setIsPlaying(false);
    setShowSpotifyBar(false);
  }, []);

  useEffect(() => {
    if (hiddenRoute) return;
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
  }, [hiddenRoute, toggleOpen]);

  if (hiddenRoute) return null;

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
              <strong>Label Lab Radio</strong>
            </span>
            <div className="row" style={{ gap: 4 }}>
              <a
                href={LABEL_LAB_RADIO_SHARE_URL}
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
                title="Stäng meny"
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
              title="Stoppa"
            >
              <Icon name="square" size={12} />
              <span>Stopp</span>
            </button>
          </div>
        </div>
      )}

      {/* Official Spotify Embed — silently kept alive off-layout when closed, or compact 80px bar only when needed */}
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
            src={LABEL_LAB_RADIO_PLAYLIST.embedUrl}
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
              href={LABEL_LAB_RADIO_SHARE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-xs btn-primary"
            >
              Öppna i Spotify
            </a>
          </div>
        )}
      </div>

      {/* Default compact pill bottom-right */}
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
