export type SpotifyEmbedTarget = {
  type: 'playlist' | 'track' | 'album' | 'artist' | 'show' | 'episode';
  id: string;
  embedUrl: string;
  shareUrl: string;
};

const VALID_TYPES = new Set(['playlist', 'track', 'album', 'artist', 'show', 'episode']);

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
