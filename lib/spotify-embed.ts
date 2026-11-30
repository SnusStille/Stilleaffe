export type SpotifyEmbedTarget = {
  type: 'playlist' | 'track' | 'album' | 'artist' | 'show' | 'episode';
  id: string;
  embedUrl: string;
  shareUrl: string;
};

export type CuratedSpotifyPlaylist = {
  id: string;
  name: string;
  tag: string;
  shareUrl: string;
  embedUrl: string;
  target: SpotifyEmbedTarget;
};

export type SpotifyUserProfile = {
  id: string;
  display_name: string;
  email?: string;
  product?: string;
};

export type SpotifyUserPlaylist = {
  id: string;
  name: string;
  tracksTotal: number;
  owner: string;
  imageUrl?: string;
  target: SpotifyEmbedTarget;
};

const VALID_TYPES = new Set(['playlist', 'track', 'album', 'artist', 'show', 'episode']);

function buildPlaylist(id: string, name: string, tag: string): CuratedSpotifyPlaylist {
  const shareUrl = `https://open.spotify.com/playlist/${id}`;
  const embedUrl = `https://open.spotify.com/embed/playlist/${id}?theme=0`;
  return {
    id,
    name,
    tag,
    shareUrl,
    embedUrl,
    target: {
      type: 'playlist',
      id,
      shareUrl,
      embedUrl,
    },
  };
}

export const LABEL_LAB_RADIO_PLAYLIST: CuratedSpotifyPlaylist = buildPlaylist(
  '3SvjoGoo8opOcxKzgijuyE',
  'Label Lab',
  'Officiell Label Lab Radio · Spotify',
);

export const LABEL_LAB_RADIO_SHARE_URL =
  'https://open.spotify.com/playlist/3SvjoGoo8opOcxKzgijuyE?si=cbf395e5996b4d8c';

export const CURATED_SPOTIFY_PLAYLISTS: readonly CuratedSpotifyPlaylist[] = [
  LABEL_LAB_RADIO_PLAYLIST,
  buildPlaylist('37i9dQZF1DXa8NOEUWPn9W', 'Housewerk', '100+ House-låtar · Spotify'),
];

export const HOUSE_SPOTIFY_PLAYLIST = CURATED_SPOTIFY_PLAYLISTS[1];

/**
 * Parses a standard Spotify share URL or spotify: URI into a safe official
 * Spotify Embed URL (`https://open.spotify.com/embed/...?theme=0`).
 * Returns null for any non-Spotify URL or malformed input.
 */
export function parseSpotifyEmbedUrl(raw: string): SpotifyEmbedTarget | null {
  const input = String(raw || '').trim();
  if (!input) return null;

  // spotify:playlist:37i9dQZF1DX...
  const uriMatch = input.match(/^spotify:(playlist|track|album|artist|show|episode):([a-zA-Z0-9]{10,40})$/i);
  if (uriMatch) {
    const type = uriMatch[1].toLowerCase() as SpotifyEmbedTarget['type'];
    const id = uriMatch[2];
    return {
      type,
      id,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?theme=0`,
      shareUrl: `https://open.spotify.com/${type}/${id}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (!/^(open|play)\.spotify\.com$/i.test(parsed.hostname)) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  // Strip optional locale prefix like /intl-sv/... or /embed/...
  let idx = 0;
  if (segments[idx] && (/^intl-[a-z-]+$/i.test(segments[idx]) || segments[idx].toLowerCase() === 'embed')) {
    idx++;
  }
  const typeRaw = (segments[idx] || '').toLowerCase();
  const idRaw = segments[idx + 1] || '';

  if (!VALID_TYPES.has(typeRaw) || !/^[a-zA-Z0-9]{10,40}$/.test(idRaw)) {
    return null;
  }

  const type = typeRaw as SpotifyEmbedTarget['type'];
  return {
    type,
    id: idRaw,
    embedUrl: `https://open.spotify.com/embed/${type}/${idRaw}?theme=0`,
    shareUrl: `https://open.spotify.com/${type}/${idRaw}`,
  };
}

export const SPOTIFY_PKCE_VERIFIER_KEY = 'll_spotify_pkce_verifier';
export const SPOTIFY_PKCE_CLIENT_KEY = 'll_spotify_pkce_client_id';
export const SPOTIFY_TOKEN_STORAGE_KEY = 'll_spotify_oauth_session_v1';

export const RADIO_ACTIVE_KEY = 'll_radio_active_v1';
export const RADIO_URI_KEY = 'll_radio_uri_v1';
export const RADIO_TITLE_KEY = 'll_radio_title_v1';
export const RADIO_EVENT = 'll-radio-activation';

export type LabelLabRadioSession = {
  active: boolean;
  uri: string;
  title: string;
};

export function readRadioSession(): LabelLabRadioSession {
  const defaultUri = `spotify:playlist:${LABEL_LAB_RADIO_PLAYLIST.id}`;
  if (typeof window === 'undefined') {
    return { active: false, uri: defaultUri, title: LABEL_LAB_RADIO_PLAYLIST.name };
  }
  try {
    const active =
      window.sessionStorage.getItem(RADIO_ACTIVE_KEY) === '1' ||
      window.localStorage.getItem(RADIO_ACTIVE_KEY) === '1';
    const uri =
      window.sessionStorage.getItem(RADIO_URI_KEY) ||
      window.localStorage.getItem(RADIO_URI_KEY) ||
      defaultUri;
    const title =
      window.sessionStorage.getItem(RADIO_TITLE_KEY) ||
      window.localStorage.getItem(RADIO_TITLE_KEY) ||
      LABEL_LAB_RADIO_PLAYLIST.name;
    return { active, uri, title };
  } catch {
    return { active: false, uri: defaultUri, title: LABEL_LAB_RADIO_PLAYLIST.name };
  }
}

export type SpotifyEmbedController = {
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

export type SpotifyIframeApi = {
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

export function setRadioSession(opts: { active: boolean; uri?: string; title?: string }): void {
  if (typeof window === 'undefined') return;
  const defaultUri = `spotify:playlist:${LABEL_LAB_RADIO_PLAYLIST.id}`;
  const uri = opts.uri || defaultUri;
  const title = opts.title || LABEL_LAB_RADIO_PLAYLIST.name;
  try {
    if (opts.active) {
      window.sessionStorage.setItem(RADIO_ACTIVE_KEY, '1');
      window.localStorage.setItem(RADIO_ACTIVE_KEY, '1');
      window.sessionStorage.setItem(RADIO_URI_KEY, uri);
      window.localStorage.setItem(RADIO_URI_KEY, uri);
      window.sessionStorage.setItem(RADIO_TITLE_KEY, title);
      window.localStorage.setItem(RADIO_TITLE_KEY, title);
    } else {
      window.sessionStorage.removeItem(RADIO_ACTIVE_KEY);
      window.localStorage.removeItem(RADIO_ACTIVE_KEY);
    }
  } catch {}
  window.dispatchEvent(
    new CustomEvent(RADIO_EVENT, { detail: { active: opts.active, uri, title } }),
  );
}

function randomVerifier(length = 64): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

async function sha256Base64Url(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  const arr = new Uint8Array(digest);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function startSpotifyPkceAuth(clientId: string, redirectUri: string): Promise<void> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Ange ett giltigt Spotify Client ID.');
  if (typeof window === 'undefined' || !crypto?.subtle) {
    throw new Error('Web Crypto krävs för säker Spotify-inloggning.');
  }
  const verifier = randomVerifier(64);
  const challenge = await sha256Base64Url(verifier);
  sessionStorage.setItem(SPOTIFY_PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(SPOTIFY_PKCE_CLIENT_KEY, cleanId);

  const params = new URLSearchParams({
    client_id: cleanId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: 'user-read-private playlist-read-private playlist-read-collaborative',
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export async function exchangeSpotifyPkceCode(
  code: string,
  clientId: string,
  verifier: string,
  redirectUri: string,
): Promise<{
  accessToken: string;
  expiresAt: number;
  profile: SpotifyUserProfile;
  playlists: SpotifyUserPlaylist[];
}> {
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error_description || tokenJson?.error || 'Kunde inte slutföra Spotify-inloggningen.');
  }

  const accessToken = String(tokenJson.access_token);
  const expiresAt = Date.now() + Number(tokenJson.expires_in || 3600) * 1000;
  const loaded = await fetchSpotifyUserLibrary(accessToken);
  return { accessToken, expiresAt, ...loaded };
}

export async function fetchSpotifyUserLibrary(accessToken: string): Promise<{
  profile: SpotifyUserProfile;
  playlists: SpotifyUserPlaylist[];
}> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const [meRes, plRes] = await Promise.all([
    fetch('https://api.spotify.com/v1/me', { headers }),
    fetch('https://api.spotify.com/v1/me/playlists?limit=24', { headers }),
  ]);

  if (!meRes.ok) throw new Error('Spotify-sessionen har gått ut — anslut igen.');
  const meJson = await meRes.json();
  const profile: SpotifyUserProfile = {
    id: String(meJson.id || ''),
    display_name: String(meJson.display_name || meJson.id || 'Spotify-användare'),
    email: typeof meJson.email === 'string' ? meJson.email : undefined,
    product: typeof meJson.product === 'string' ? meJson.product : undefined,
  };

  const playlists: SpotifyUserPlaylist[] = [];
  if (plRes.ok) {
    const plJson = await plRes.json();
    for (const item of plJson?.items || []) {
      if (!item?.id || !item?.name) continue;
      const target = parseSpotifyEmbedUrl(`https://open.spotify.com/playlist/${item.id}`);
      if (!target) continue;
      playlists.push({
        id: String(item.id),
        name: String(item.name),
        tracksTotal: Number(item?.tracks?.total || 0),
        owner: String(item?.owner?.display_name || 'Spotify'),
        imageUrl: Array.isArray(item?.images) && item.images[0]?.url ? String(item.images[0].url) : undefined,
        target,
      });
    }
  }

  return { profile, playlists };
}
