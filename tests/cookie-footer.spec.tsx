// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  CREATOR_LABEL,
  CREATOR_URL,
  PRIVACY_POLICY_URL,
  buildCookieConsent,
  parseCookieConsent,
  readStoredCookieConsent,
  saveStoredCookieConsent,
} from '@/lib/cookie-consent';
import { CookieProvider, SiteFooter } from '@/components/cookie-consent';
import { PlatinumAurora } from '@/components/platinum-backdrop';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('GDPR Cookie Consent storage & enforcement', () => {
  it('points to verified privacy policy and accurate Stilledev attribution', () => {
    expect(PRIVACY_POLICY_URL).toBe('https://www.stillebooking.se/integritetspolicy');
    expect(CREATOR_URL).toBe('https://stilledev.se/');
    expect(CREATOR_LABEL).toBe('Stilledev');
  });

  it('always locks strictly necessary cookies on and handles malformed storage safely', () => {
    expect(parseCookieConsent(null)).toBeNull();
    expect(parseCookieConsent('{bad json')).toBeNull();
    expect(parseCookieConsent(JSON.stringify({ version: 99, necessary: true }))).toBeNull();

    const forced = parseCookieConsent(
      JSON.stringify({
        version: 1,
        necessary: false,
        preferences: false,
        analytics: true,
        marketing: false,
        updatedAt: '2026-11-29T10:00:00Z',
      }),
    );
    expect(forced).toMatchObject({
      necessary: true,
      preferences: false,
      analytics: true,
      marketing: false,
    });
  });

  it('clears optional preference keys when preferences consent is rejected', () => {
    localStorage.setItem('ll_sound', '1');
    localStorage.setItem('ll_haptics', '0');
    localStorage.setItem('ll_motion', 'quiet');
    localStorage.setItem('ll_user', 'stille');

    const rejected = saveStoredCookieConsent(
      buildCookieConsent({ preferences: false, analytics: false, marketing: false }),
    );
    expect(rejected.preferences).toBe(false);
    expect(localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)).toBeTruthy();
    expect(localStorage.getItem('ll_sound')).toBeNull();
    expect(localStorage.getItem('ll_haptics')).toBeNull();
    expect(localStorage.getItem('ll_motion')).toBeNull();
    expect(localStorage.getItem('ll_user')).toBeNull();

    const persisted = readStoredCookieConsent();
    expect(persisted?.necessary).toBe(true);
    expect(persisted?.preferences).toBe(false);
  });
});

describe('<CookieProvider/>, <CookieBanner/>, <CookieSettingsModal/> & <SiteFooter/>', () => {
  it('shows first-visit cookie prompt, persists rejection, and never re-shows on reload', () => {
    const { unmount } = render(
      <CookieProvider>
        <div>App Content</div>
        <SiteFooter />
      </CookieProvider>,
    );

    expect(screen.getByRole('region', { name: 'Cookie-samtycke' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bara nödvändiga' }));
    expect(screen.queryByRole('region', { name: 'Cookie-samtycke' })).toBeNull();

    const stored = readStoredCookieConsent();
    expect(stored).toMatchObject({
      necessary: true,
      preferences: false,
      analytics: false,
      marketing: false,
    });

    unmount();

    render(
      <CookieProvider>
        <div>App Content Reloaded</div>
        <SiteFooter />
      </CookieProvider>,
    );
    expect(screen.queryByRole('region', { name: 'Cookie-samtycke' })).toBeNull();
  });

  it('renders centered footer links and lets user reopen & update Cookie-inställningar anytime', () => {
    saveStoredCookieConsent(buildCookieConsent({ preferences: false, analytics: false, marketing: false }));

    render(
      <CookieProvider>
        <SiteFooter />
      </CookieProvider>,
    );

    const policyLink = screen.getByRole('link', { name: 'Integritetspolicy' }) as HTMLAnchorElement;
    expect(policyLink.href).toBe('https://www.stillebooking.se/integritetspolicy');
    expect(policyLink.target).toBe('_blank');

    const creatorLink = screen.getByRole('link', { name: 'Stilledev' }) as HTMLAnchorElement;
    expect(creatorLink.href).toBe('https://stilledev.se/');
    expect(creatorLink.target).toBe('_blank');

    fireEvent.click(screen.getByRole('button', { name: 'Cookie-inställningar' }));
    const dialog = screen.getByRole('dialog', { name: 'Cookie-inställningar' });
    expect(dialog).toBeTruthy();

    const necessarySwitch = screen.getByRole('switch', { name: 'Nödvändiga cookies alltid aktiva' }) as HTMLButtonElement;
    expect(necessarySwitch.disabled).toBe(true);
    expect(necessarySwitch.getAttribute('aria-checked')).toBe('true');

    const analyticsSwitch = screen.getByRole('switch', { name: 'Aktivera analys- och prestandacookies' }) as HTMLButtonElement;
    expect(analyticsSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(analyticsSwitch);
    expect(analyticsSwitch.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Spara val' }));
    expect(screen.queryByRole('dialog', { name: 'Cookie-inställningar' })).toBeNull();

    const updated = readStoredCookieConsent();
    expect(updated?.analytics).toBe(true);
    expect(updated?.necessary).toBe(true);
  });

  it('<PlatinumAurora/> renders lightweight CSS atmosphere without heavy WebGL canvas', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    const { container } = render(<PlatinumAurora />);
    expect(container.querySelector('.platinum-aurora-canvas')).toBeTruthy();
    expect(container.querySelector('canvas')).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
