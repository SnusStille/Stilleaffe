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

  it('<PlatinumAurora/> renders route-aware 3D atmosphere with safe CSS fallback when WebGL is absent or quiet', () => {
    const { container, unmount } = render(<PlatinumAurora mode="radar" />);
    expect(container.querySelector('.platinum-aurora-canvas')).toBeTruthy();
    expect(container.querySelector('.studio-3d-host')).toBeTruthy();
    // In JSDOM without WebGL, safely falls back to CSS without throwing or creating stray canvases
    expect(container.querySelector('canvas')).toBeNull();
    unmount();

    const quietView = render(<PlatinumAurora active={false} />);
    expect(quietView.container.querySelector('.platinum-aurora-canvas')).toBeNull();
  });

  it('<StudioBackdrop3D/> maps routes to tailored 3D modes and mounts/unmounts WebGL cleanly in isolated host', async () => {
    vi.resetModules();
    vi.doMock('three', () => {
      const mkObj = () => ({
        rotation: { x: 0, y: 0, z: 0, set: () => {} },
        position: { x: 0, y: 0, z: 0, set: () => {}, copy: () => {} },
        scale: { setScalar: () => {} },
        visible: true,
        add: () => {},
      });
      class MockGeo {
        attributes = { position: { array: new Float32Array(300), count: 50, setZ: () => {}, needsUpdate: false } };
        setAttribute() {}
        setFromPoints() { return this; }
        dispose() {}
      }
      class MockMat { dispose() {} }
      class MockGroup {
        rotation = { x: 0, y: 0, z: 0, set: () => {} };
        position = { x: 0, y: 0, z: 0, set: () => {} };
        visible = true;
        add() {}
      }
      class MockScene extends MockGroup { fog = null; }
      class MockCamera {
        aspect = 1;
        position = { x: 0, y: 0, z: 0, set: () => {} };
        updateProjectionMatrix() {}
        lookAt() {}
      }
      class MockRenderer {
        domElement = document.createElement('canvas');
        setPixelRatio() {}
        setSize() {}
        setClearColor() {}
        render() {}
        dispose() {}
      }
      class MockVec3 {
        x = 0; y = 0; z = 0;
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        distanceTo() { return 1; }
      }
      return {
        Scene: MockScene,
        PerspectiveCamera: MockCamera,
        WebGLRenderer: MockRenderer,
        FogExp2: function FogExp2() {},
        Group: MockGroup,
        BufferGeometry: MockGeo,
        BufferAttribute: function BufferAttribute() {},
        PointsMaterial: MockMat,
        Points: function Points() { return mkObj(); },
        PlaneGeometry: MockGeo,
        MeshBasicMaterial: MockMat,
        Mesh: function Mesh() { return mkObj(); },
        IcosahedronGeometry: MockGeo,
        EdgesGeometry: MockGeo,
        LineBasicMaterial: MockMat,
        LineSegments: function LineSegments() { return mkObj(); },
        LineLoop: function LineLoop() { return mkObj(); },
        Line: function Line() { return mkObj(); },
        TorusGeometry: MockGeo,
        CircleGeometry: MockGeo,
        OctahedronGeometry: MockGeo,
        TorusKnotGeometry: MockGeo,
        DodecahedronGeometry: MockGeo,
        Vector3: MockVec3,
        DoubleSide: 2,
      };
    });

    const canvasProto = HTMLCanvasElement.prototype as any;
    const origGetContext = canvasProto.getContext;
    canvasProto.getContext = vi.fn(() => ({ getParameter: () => 1 }));

    try {
      const { StudioBackdrop3D, studioSceneModeForPath } = await import('@/components/three/studio-backdrop-3d');
      expect(studioSceneModeForPath('/')).toBe('overview');
      expect(studioSceneModeForPath('/radar')).toBe('radar');
      expect(studioSceneModeForPath('/month')).toBe('personal');
      expect(studioSceneModeForPath('/advent')).toBe('advent');
      expect(studioSceneModeForPath('/motivation')).toBe('motivation');
      expect(studioSceneModeForPath('/team/chat')).toBe('team');
      expect(studioSceneModeForPath('/tools')).toBe('tools');
      expect(studioSceneModeForPath('/settings')).toBe('settings');

      const view = render(<StudioBackdrop3D mode="radar" quiet={false} />);
      await vi.waitFor(() => expect(view.container.querySelector('canvas.studio-3d-canvas')).toBeTruthy());
      expect(() => view.unmount()).not.toThrow();
    } finally {
      canvasProto.getContext = origGetContext;
      vi.doUnmock('three');
      vi.resetModules();
    }
  });
});
