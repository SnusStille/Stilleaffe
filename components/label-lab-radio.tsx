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
  loadUri?: (uri: string) => void;
  destroy?: () => void;
  addListener?: (event: string, cb: (ev: { data?: { isPaused?: boolean; position?: number; duration?: number } }) => void) => void;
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

const KEY_MINIMIZED = 'll_radio_minimized_v1';
const KEY_DISMISSED = 'll_radio_dismissed_v1';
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

  const [minimized, setMinimized] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'fallback' | 'error'>('loading');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !canPersist()) return;
    try {
      const m = localStorage.getItem(KEY_MINIMIZED);
      if (m === '0') setMinimized(false);
      else if (m === '1') setMinimized(true);

      const d = localStorage.getItem(KEY_DISMISSED);
      if (d === '1') setDismissed(true);
    } catch {}
  }, []);

  const toggleMinimized = useCallback(() => {
    setMinimized((prev) => {
      const next = !prev;
      if (canPersist()) {
        try {
          localStorage.setItem(KEY_MINIMIZED, next ? '1' : '0');
        } catch {}
      }
      return next;
    });
  }, []);

  const setDismissedPersisted = useCallback((next: boolean) => {
    setDismissed(next);
    if (next) {
      try {
        controllerRef.current?.pause?.();
      } catch {}
      setIsPlaying(false);
    }
    if (canPersist()) {
      try {
        localStorage.setItem(KEY_DISMISSED, next ? '1' : '0');
      } catch {}
    }
  }, []);

  const attachController = useCallback((api: SpotifyIframeApi, el: HTMLElement) => {
    try {
      el.innerHTML = '';
      api.createController(
        el,
        {
          uri: SPOTIFY_URI,
          width: '100%',
          height: 352,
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
    if (hiddenRoute || dismissed) return;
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

    // If Spotify IFrame API doesn't initialize quickly (e.g. offline/ad-blocked), render official embed fallback gracefully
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
  }, [hiddenRoute, dismissed, attachController]);

  const handleTogglePlay = useCallback(() => {
    try {
      controllerRef.current?.togglePlay?.();
    } catch {}
  }, []);

  const handleRetry = useCallback(() => {
    setLoadState('loading');
    if (window.__llSpotifyIframeApi && mountRef.current) {
      attachController(window.__llSpotifyIframeApi, mountRef.current);
      return;
    }
    setLoadState('fallback');
  }, [attachController]);

  useEffect(() => {
    if (hiddenRoute || dismissed) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMinimized();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hiddenRoute, dismissed, toggleMinimized]);

  if (hiddenRoute) return null;

  if (dismissed) {
    return (
      <button
        type="button"
        className={`ll-radio-launcher ${inFocusMode ? 'in-focus' : ''}`}
        onClick={() => setDismissedPersisted(false)}
        aria-label="Öppna Label Lab Radio"
        title="Öppna Label Lab Radio (Spotify)"
      >
        <Icon name="radio" size={14} />
        <span>Label Lab Radio</span>
      </button>
    );
  }

  return (
    <aside
      className={`ll-radio-dock ${minimized ? 'is-minimized' : 'is-expanded'} ${isPlaying ? 'is-playing' : ''} ${inFocusMode ? 'in-focus' : ''} ${quiet ? 'is-quiet' : ''}`}
      aria-label="Label Lab Radio — Officiell Spotify-spellista"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      {/* Studio chrome header — sits strictly ABOVE Spotify embed, zero overlay on Spotify controls */}
      <div className="ll-radio-head">
        <div className="ll-radio-brand">
          <span className={`ll-radio-eq ${isPlaying ? 'on' : ''}`} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="ll-radio-title-row">
              <strong className="ll-radio-title">{LABEL_LAB_RADIO_PLAYLIST.name}</strong>
              <span className={`ll-radio-status ${isPlaying ? 'live' : ''}`}>
                <span className="ll-radio-status-dot" aria-hidden="true" />
                {isPlaying ? 'Spelar via Spotify' : 'Spotify Radio'}
              </span>
            </div>
            {!minimized && (
              <div className="ll-radio-sub">Officiell spellista · Kontrollera uppspelning via Spotify nedan</div>
            )}
          </div>
        </div>

        <div className="ll-radio-actions">
          {apiReady && (
            <button
              type="button"
              className="ll-radio-btn"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pausa Label Lab Radio' : 'Spela Label Lab Radio'}
              title={isPlaying ? 'Pausa via Spotify' : 'Spela via Spotify'}
            >
              <Icon name={isPlaying ? 'pause' : 'play'} size={13} />
            </button>
          )}
          <a
            href={LABEL_LAB_RADIO_SHARE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ll-radio-btn"
            aria-label="Öppna spellistan i Spotify"
            title="Öppna i Spotify"
          >
            <Icon name="external" size={13} />
            <span className="hide-mobile" style={{ fontSize: 11 }}>Spotify</span>
          </a>
          <button
            type="button"
            className="ll-radio-btn"
            onClick={toggleMinimized}
            aria-label={minimized ? 'Expandera musikspelare' : 'Minimera musikspelare'}
            title={minimized ? 'Expandera spellista' : 'Minimera spelare (fortsätter spela)'}
          >
            <Icon name={minimized ? 'chevron-up' : 'chevron-down'} size={14} />
          </button>
          <button
            type="button"
            className="ll-radio-btn"
            onClick={() => setDismissedPersisted(true)}
            aria-label="Dölj Label Lab Radio"
            title="Stäng musikpanel"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      </div>

      {/* Unobstructed Official Spotify Embed Frame — height animates cleanly without unmounting */}
      <div className="ll-radio-embed-shell" style={{ height: minimized ? 80 : 352 }}>
        <div
          ref={mountRef}
          className="ll-radio-api-host"
          style={{ display: loadState === 'ready' || loadState === 'loading' ? 'block' : 'none', height: '100%' }}
        />

        {loadState === 'fallback' && (
          <iframe
            title="Label Lab Radio Spotify-spelare"
            src={LABEL_LAB_RADIO_PLAYLIST.embedUrl}
            width="100%"
            height={minimized ? 80 : 352}
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            onError={() => setLoadState('error')}
            style={{ border: 0, display: 'block', borderRadius: '0 0 12px 12px' }}
          />
        )}

        {loadState === 'error' && (
          <div className="ll-radio-error">
            <span className="muted" style={{ fontSize: 12 }}>
              Spotify-spelaren kunde inte laddas i webbläsaren just nu.
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn-xs btn-ghost" onClick={handleRetry}>
                Försök igen
              </button>
              <a
                href={LABEL_LAB_RADIO_SHARE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-xs btn-primary"
              >
                Öppna i Spotify
              </a>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
