export type CookieConsentState = {
  version: 1;
  updatedAt: string;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
};

export const COOKIE_CONSENT_STORAGE_KEY = 'll_cookie_consent_v1';
export const PRIVACY_POLICY_URL = 'https://www.stillebooking.se/integritetspolicy';
export const CREATOR_URL = 'https://stilledev.se/';
export const CREATOR_LABEL = 'Stilledev';

export const DEFAULT_COOKIE_CONSENT: CookieConsentState = {
  version: 1,
  updatedAt: '',
  necessary: true,
  preferences: false,
  analytics: false,
  marketing: false,
};

export function parseCookieConsent(raw: string | null | undefined): CookieConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== 1) return null;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      necessary: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
    };
  } catch {
    return null;
  }
}

export function buildCookieConsent(input: {
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt?: string;
}): CookieConsentState {
  return {
    version: 1,
    updatedAt: input.updatedAt || new Date().toISOString(),
    necessary: true,
    preferences: Boolean(input.preferences),
    analytics: Boolean(input.analytics),
    marketing: Boolean(input.marketing),
  };
}

export function readStoredCookieConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseCookieConsent(window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStoredCookieConsent(state: CookieConsentState): CookieConsentState {
  const normalized: CookieConsentState = {
    version: 1,
    updatedAt: state.updatedAt || new Date().toISOString(),
    necessary: true,
    preferences: Boolean(state.preferences),
    analytics: Boolean(state.analytics),
    marketing: Boolean(state.marketing),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(normalized));
      if (!normalized.preferences) {
        // Rensa frivilliga funktions-/bekvämlighetsnycklar om användaren nekar preferens-lagring
        window.localStorage.removeItem('ll_sound');
        window.localStorage.removeItem('ll_haptics');
        window.localStorage.removeItem('ll_motion');
        window.localStorage.removeItem('ll_user');
      }
      window.dispatchEvent(new CustomEvent('ll-cookie-consent-changed', { detail: normalized }));
    } catch {}
  }
  return normalized;
}
