import { formatTrackArtists, type PresenceTrack } from './activity';

export const MAX_FIELD_URL_LENGTH = 256;

export const PRESENCE_LINK_SERVICES = [
  'musicbrainz',
  'discogs',
  'off',
] as const;

export type PresenceLinkService = (typeof PRESENCE_LINK_SERVICES)[number];

export type PresenceLinks = {
  artistUrl?: string;
  albumUrl?: string;
  trackUrl?: string;
};

export const normalizePresenceLinkService = (
  value: unknown,
): PresenceLinkService => {
  if (typeof value !== 'string') {
    return 'musicbrainz';
  }
  const normalized = value.trim().toLowerCase();
  return (PRESENCE_LINK_SERVICES as readonly string[]).includes(normalized)
    ? (normalized as PresenceLinkService)
    : 'musicbrainz';
};

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

const fitUrl = (url: string): string | undefined =>
  url.length <= MAX_FIELD_URL_LENGTH ? url : undefined;

const quoted = (field: string, value: string): string =>
  `${field}:${JSON.stringify(value)}`;

const musicBrainzLinks = (
  artist: string,
  album: string,
  title: string,
): PresenceLinks => {
  const artistUrl = artist
    ? fitUrl(
        `https://musicbrainz.org/search?query=${encodeURIComponent(
          quoted('artist', artist),
        )}&type=artist`,
      )
    : undefined;
  const albumQuery =
    album && artist
      ? `${quoted('release', album)} AND ${quoted('artist', artist)}`
      : album
        ? quoted('release', album)
        : '';
  const albumUrl = albumQuery
    ? fitUrl(
        `https://musicbrainz.org/search?query=${encodeURIComponent(
          albumQuery,
        )}&type=release`,
      )
    : undefined;
  const recordingQuery =
    title && artist
      ? `${quoted('recording', title)} AND ${quoted('artist', artist)}`
      : title
        ? quoted('recording', title)
        : '';
  const recordingUrl = recordingQuery
    ? fitUrl(
        `https://musicbrainz.org/search?query=${encodeURIComponent(
          recordingQuery,
        )}&type=recording`,
      )
    : undefined;
  const trackUrl = albumUrl ?? recordingUrl;
  return {
    ...(artistUrl ? { artistUrl } : {}),
    ...(albumUrl ? { albumUrl } : {}),
    ...(trackUrl ? { trackUrl } : {}),
  };
};

const discogsLinks = (
  artist: string,
  album: string,
  title: string,
): PresenceLinks => {
  const artistUrl = artist
    ? fitUrl(
        `https://www.discogs.com/search/?q=${encodeURIComponent(artist)}&type=artist`,
      )
    : undefined;
  const albumQuery = album ? [artist, album].filter(Boolean).join(' ') : '';
  const albumUrl = albumQuery
    ? fitUrl(
        `https://www.discogs.com/search/?q=${encodeURIComponent(albumQuery)}&type=release`,
      )
    : undefined;
  const trackQuery = [artist, title].filter(Boolean).join(' ');
  const trackUrl =
    albumUrl ??
    (trackQuery
      ? fitUrl(
          `https://www.discogs.com/search/?q=${encodeURIComponent(trackQuery)}&type=release`,
        )
      : undefined);
  return {
    ...(artistUrl ? { artistUrl } : {}),
    ...(albumUrl ? { albumUrl } : {}),
    ...(trackUrl ? { trackUrl } : {}),
  };
};

/**
 * Builds clickable Discord field/search links from track metadata without any
 * network lookup. The song line and album line point to the same release
 * search page when an album is known; the artist line points to the artist
 * search page. Links are plain browser URLs opened only when clicked.
 */
export const buildPresenceLinks = (
  track: PresenceTrack | null | undefined,
  service: PresenceLinkService,
): PresenceLinks => {
  if (!track || service === 'off') {
    return {};
  }
  const artist = clean(formatTrackArtists(track));
  const album = clean(track.album?.title);
  const title = clean(track.title);
  if (!artist && !album && !title) {
    return {};
  }
  return service === 'discogs'
    ? discogsLinks(artist, album, title)
    : musicBrainzLinks(artist, album, title);
};
