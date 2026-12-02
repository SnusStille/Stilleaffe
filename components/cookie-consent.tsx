'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Icon } from './icons';
import {
  buildCookieConsent,
  CREATOR_LABEL,
  CREATOR_URL,
  DEFAULT_COOKIE_CONSENT,
  PRIVACY_POLICY_URL,
  readStoredCookieConsent,
  saveStoredCookieConsent,
  type CookieConsentState,
} from '@/lib/cookie-consent';

type CookieCtx = {
  consent: CookieConsentState;
  hasDecided: boolean;
  bannerOpen: boolean;
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  acceptAll: () => void;
  acceptNecessaryOnly: () => void;
  savePreferences: (next: { preferences: boolean; analytics: boolean; marketing: boolean }) => void;
};

const CookieContext = createContext<CookieCtx | null>(null);

export function CookieProvider({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [consent, setConsent] = useState<CookieConsentState>(DEFAULT_COOKIE_CONSENT);
  const [hasDecided, setHasDecided] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const stored = readStoredCookieConsent();
    if (stored) {
      setConsent(stored);
      setHasDecided(true);
    } else {
      setConsent(DEFAULT_COOKIE_CONSENT);
      setHasDecided(false);
    }
    setMounted(true);
  }, []);

  const acceptAll = useCallback(() => {
    const saved = saveStoredCookieConsent(
      buildCookieConsent({ preferences: true, analytics: true, marketing: true }),
    );
    setConsent(saved);
    setHasDecided(true);
    setSettingsOpen(false);
  }, []);

  const acceptNecessaryOnly = useCallback(() => {
    const saved = saveStoredCookieConsent(
      buildCookieConsent({ preferences: false, analytics: false, marketing: false }),
    );
    setConsent(saved);
    setHasDecided(true);
    setSettingsOpen(false);
  }, []);

  const savePreferences = useCallback(
    (next: { preferences: boolean; analytics: boolean; marketing: boolean }) => {
      const saved = saveStoredCookieConsent(buildCookieConsent(next));
      setConsent(saved);
      setHasDecided(true);
      setSettingsOpen(false);
    },
    [],
  );

  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const bannerOpen = mounted && !hasDecided && !settingsOpen;

  return (
    <CookieContext.Provider
      value={{
        consent,
        hasDecided,
        bannerOpen,
        settingsOpen,
        openSettings,
        closeSettings,
        acceptAll,
        acceptNecessaryOnly,
        savePreferences,
      }}
    >
      {children}
      {bannerOpen && (
        <CookieBanner
          onAcceptAll={acceptAll}
          onNecessaryOnly={acceptNecessaryOnly}
          onCustomize={openSettings}
        />
      )}
      {settingsOpen && (
        <CookieSettingsModal
          initial={consent}
          onClose={closeSettings}
          onAcceptAll={acceptAll}
          onNecessaryOnly={acceptNecessaryOnly}
          onSave={savePreferences}
        />
      )}
    </CookieContext.Provider>
  );
}

const FALLBACK_COOKIE_CTX: CookieCtx = {
  consent: DEFAULT_COOKIE_CONSENT,
  hasDecided: true,
  bannerOpen: false,
  settingsOpen: false,
  openSettings: () => {},
  closeSettings: () => {},
  acceptAll: () => {},
  acceptNecessaryOnly: () => {},
  savePreferences: () => {},
};

export function useCookieConsent() {
  const ctx = useContext(CookieContext);
  return ctx ?? FALLBACK_COOKIE_CTX;
}

function CookieBanner({
  onAcceptAll,
  onNecessaryOnly,
  onCustomize,
}: {
  onAcceptAll: () => void;
  onNecessaryOnly: () => void;
  onCustomize: () => void;
}) {
  return (
    <aside className="cookie-banner" role="region" aria-label="Cookie-samtycke">
      <div className="cookie-banner-copy">
        <div className="cookie-banner-title">
          <Icon name="shield" size={14} />
          <span>Vi värnar om din integritet</span>
        </div>
        <p className="cookie-banner-text">
          StilleAffe använder nödvändiga cookies för säker inloggning. Valfria preferenser, analys och tredjepartstjänster aktiveras endast med ditt samtycke.{' '}
          <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer" className="cookie-link">
            Läs integritetspolicy
          </a>
        </p>
      </div>
      <div className="cookie-banner-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCustomize}>
          Anpassa
        </button>
        <button type="button" className="btn btn-sm" onClick={onNecessaryOnly}>
          Bara nödvändiga
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onAcceptAll}>
          Godkänn alla
        </button>
      </div>
    </aside>
  );
}

function CookieSwitch({
  id,
  checked,
  disabled,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`switch ${checked ? 'on' : ''}${disabled ? ' is-locked' : ''}`}
      onClick={() => !disabled && onChange?.(!checked)}
    >
      <span />
    </button>
  );
}

function CookieSettingsModal({
  initial,
  onClose,
  onAcceptAll,
  onNecessaryOnly,
  onSave,
}: {
  initial: CookieConsentState;
  onClose: () => void;
  onAcceptAll: () => void;
  onNecessaryOnly: () => void;
  onSave: (next: { preferences: boolean; analytics: boolean; marketing: boolean }) => void;
}) {
  const [preferences, setPreferences] = useState(initial.preferences);
  const [analytics, setAnalytics] = useState(initial.analytics);
  const [marketing, setMarketing] = useState(initial.marketing);

  useEffect(() => {
    setPreferences(initial.preferences);
    setAnalytics(initial.analytics);
    setMarketing(initial.marketing);
  }, [initial]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal cookie-modal" role="dialog" aria-modal="true" aria-label="Cookie-inställningar" style={{ width: 'min(580px, 100%)' }}>
        <div className="modal-head">
          <div>
            <div className="ll-kicker aqua">GDPR · INTEGRITET &amp; SAMTYCKE</div>
            <h3 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
              Cookie-inställningar
            </h3>
          </div>
          <button type="button" className="modal-x" onClick={onClose} aria-label="Stäng cookie-inställningar">
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 16 }}>
            Välj vilka cookies och lokal lagring som får användas. Nödvändiga cookies krävs för säker autentisering och kan inte stängas av. Läs mer i vår{' '}
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer" className="cookie-link">
              integritetspolicy
            </a>
            .
          </p>

          <div className="cookie-categories">
            <div className="cookie-cat">
              <div className="cookie-cat-info">
                <div className="cookie-cat-head">
                  <strong>Nödvändiga cookies</strong>
                  <span className="badge mint">Alltid aktiv</span>
                </div>
                <p>Krävs för krypterad sessionscookie (ll_session), inloggning och säkerhetsskydd.</p>
              </div>
              <CookieSwitch id="ck-necessary" checked disabled label="Nödvändiga cookies alltid aktiva" />
            </div>

            <div className="cookie-cat">
              <div className="cookie-cat-info">
                <div className="cookie-cat-head">
                  <label htmlFor="ck-preferences"><strong>Funktion &amp; preferenser</strong></label>
                </div>
                <p>Sparar dina val för rörelseläge, ljud, haptik och kom-ihåg av användarnamn lokalt.</p>
              </div>
              <CookieSwitch
                id="ck-preferences"
                checked={preferences}
                onChange={setPreferences}
                label="Aktivera funktions- och preferenslagring"
              />
            </div>

            <div className="cookie-cat">
              <div className="cookie-cat-info">
                <div className="cookie-cat-head">
                  <label htmlFor="ck-analytics"><strong>Analys &amp; prestanda</strong></label>
                </div>
                <p>Anonymiserad prestandamätning för att förbättra laddningstider och arbetsflöden. Av som standard.</p>
              </div>
              <CookieSwitch
                id="ck-analytics"
                checked={analytics}
                onChange={setAnalytics}
                label="Aktivera analys- och prestandacookies"
              />
            </div>

            <div className="cookie-cat">
              <div className="cookie-cat-info">
                <div className="cookie-cat-head">
                  <label htmlFor="ck-marketing"><strong>Marknadsföring &amp; tredjepartstjänster</strong></label>
                </div>
                <p>Externa tredjepartsresurser och marknadsföringscookies. Blockeras helt när detta är avstängt.</p>
              </div>
              <CookieSwitch
                id="ck-marketing"
                checked={marketing}
                onChange={setMarketing}
                label="Aktivera marknadsföring och tredjepartscookies"
              />
            </div>
          </div>

          <div className="cookie-modal-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onNecessaryOnly}>
              Bara nödvändiga
            </button>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSave({ preferences, analytics, marketing })}
              >
                Spara val
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={onAcceptAll}>
                Godkänn alla
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SiteFooter({ compact = false }: { compact?: boolean }) {
  const { openSettings } = useCookieConsent();
  return (
    <footer className={`site-footer${compact ? ' compact' : ''}`} aria-label="Sidfot">
      <nav className="site-footer-nav" aria-label="Juridik och attribution">
        <a
          href={PRIVACY_POLICY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="site-footer-link"
        >
          Integritetspolicy
        </a>
        <span className="site-footer-sep" aria-hidden="true">·</span>
        <button
          type="button"
          className="site-footer-link site-footer-btn"
          onClick={openSettings}
        >
          Cookie-inställningar
        </button>
        <span className="site-footer-sep" aria-hidden="true">·</span>
        <span className="site-footer-credit">
          Skapad av{' '}
          <a
            href={CREATOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="site-footer-link strong-link"
          >
            {CREATOR_LABEL}
          </a>
        </span>
      </nav>
    </footer>
  );
}
