import type { DiscordPresenceSnapshot } from './activity';

/**
 * Compatibility mapping for the abandoned 2019/2021 OpenRichPresence (`ORP`)
 * `orp:music` GraphQL prototype. There is no active public ORP transport,
 * authentication or client standard; this is a pure helper for a future
 * local/bridge integration, not a network call from the worker plugin.
 *
 * See docs/OPEN_RICH_PRESENCE.md for the status of ORP.
 */

export const ORP_MUSIC_TYPE = 'orp:music';
export const ORP_SONARIUM_PROVIDER = 'orp:music:sonarium';

export type OrpMusicPresence = {
  type: typeof ORP_MUSIC_TYPE;
  provider: string;
  track: {
    name: string;
    length: number;
    url?: string;
  };
  artist: {
    name: string;
    url?: string;
  };
  artists: Array<{
    name: string;
    url?: string;
  }>;
  status: 'PLAYING' | 'PAUSED';
};

export type OrpMusicPresenceOptions = {
  provider?: string;
  trackUrl?: string;
  artistUrl?: string;
};

const validHttpsUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const candidate = value.trim();
  if (!candidate) {
    return undefined;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname) {
      return candidate;
    }
  } catch {
    // Invalid URL: omit it rather than emitting a broken ORP link.
  }
  return undefined;
};

const wholeSeconds = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
};

/**
 * Maps a Sonarium snapshot to the old ORP `MusicPresence` JSON shape:
 * title -> track.name, durationSeconds -> track.length (whole seconds),
 * isPlaying -> status PLAYING/PAUSED, provider 'orp:music:sonarium'.
 * Track/artist URLs are emitted only when they are valid HTTPS URLs.
 * Returns null for a null snapshot (nothing playing).
 */
export const toOrpMusicPresence = (
  snapshot: DiscordPresenceSnapshot | null | undefined,
  options: OrpMusicPresenceOptions = {},
): OrpMusicPresence | null => {
  if (!snapshot) {
    return null;
  }
  const trackUrl = validHttpsUrl(options.trackUrl ?? snapshot.trackUrl);
  const artistUrl = validHttpsUrl(
    options.artistUrl ??
      (snapshot as DiscordPresenceSnapshot & { artistUrl?: string })
        .artistUrl,
  );
  const artist = {
    name: snapshot.artist,
    ...(artistUrl ? { url: artistUrl } : {}),
  };
  const track = {
    name: snapshot.title,
    length: wholeSeconds(snapshot.durationSeconds),
    ...(trackUrl ? { url: trackUrl } : {}),
  };
  return {
    type: ORP_MUSIC_TYPE,
    provider: options.provider?.trim() || ORP_SONARIUM_PROVIDER,
    track,
    artist,
    artists: [artist],
    status: snapshot.isPlaying ? 'PLAYING' : 'PAUSED',
  };
};
