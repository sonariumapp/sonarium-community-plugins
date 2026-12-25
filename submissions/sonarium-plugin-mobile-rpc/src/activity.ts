export const MAX_PRESENCE_TEXT_LENGTH = 128;
export const MAX_LISTENING_SUMMARY_LENGTH = 64;
export const MAX_BUTTON_LABEL_LENGTH = 32;
export const MAX_BUTTON_URL_LENGTH = 512;
export const MAX_PRESENCE_BUTTONS = 2;
export const SEEK_TOLERANCE_SECONDS = 3;

export type PresenceArtist = { name?: string | null } | null | undefined;

export type PresenceArtwork = { url?: string | null } | null | undefined;

export type PresenceArtworkSet = {
  items?: ReadonlyArray<PresenceArtwork> | null;
} | null;

export type PresenceTrack = {
  title?: string | null;
  artists?: ReadonlyArray<PresenceArtist> | null;
  album?: {
    title?: string | null;
    artwork?: PresenceArtworkSet | null;
  } | null;
  artwork?: PresenceArtworkSet | null;
  durationMs?: number | null;
};

export type PlaybackSnapshot = {
  status?: string | null;
  seek?: number | null;
  duration?: number | null;
};

export type DiscordPresenceButton = {
  label: string;
  url: string;
};

export type DiscordPresenceListeningStats = {
  summary?: string;
  totalPlays?: number;
  artistPlays?: number;
};

/** Payload accepted by the host's api.DiscordPresence.setNowPlaying(). */
export type DiscordPresenceSnapshot = {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  trackUrl?: string;
  buttons?: DiscordPresenceButton[];
  listeningStats?: DiscordPresenceListeningStats;
  isPlaying: boolean;
  positionSeconds?: number;
  durationSeconds?: number;
  /** Unix seconds where track position 0 happened; only present while playing. */
  startedAt?: number;
};

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

const clampText = (value: string, max = MAX_PRESENCE_TEXT_LENGTH): string => {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('').trimEnd() : value;
};

const validHttpUrl = (value: unknown, maxLength?: number): string | undefined => {
  const candidate = text(value);
  if (!candidate) {
    return undefined;
  }
  if (maxLength !== undefined && candidate.length > maxLength) {
    return undefined;
  }
  return /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(candidate) ? candidate : undefined;
};

const positiveSeconds = (value: unknown): number | undefined => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  const rounded = Math.floor(value);
  return rounded > 0 ? rounded : undefined;
};

const nonNegativeInteger = (value: unknown): number | undefined => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.floor(value);
};

export const formatTrackArtists = (
  track: PresenceTrack | null | undefined,
): string => {
  const names = (track?.artists ?? [])
    .map((artist) => text(artist?.name))
    .filter((name) => name.length > 0);
  return names.join(', ');
};

/** First public http(s) track artwork URL, or undefined when unavailable/invalid. */
export const pickTrackArtworkUrl = (
  track: PresenceTrack | null | undefined,
): string | undefined => {
  const items = track?.artwork?.items;
  if (!Array.isArray(items)) {
    return undefined;
  }
  for (const item of items) {
    const url = validHttpUrl(item?.url);
    if (url) {
      return url;
    }
  }
  return undefined;
};

/** Filters/normalizes settings-provided buttons; invalid or empty URLs are omitted. */
export const normalizePresenceButtons = (
  buttons:
    | ReadonlyArray<{ label?: unknown; url?: unknown }>
    | null
    | undefined,
): DiscordPresenceButton[] => {
  const result: DiscordPresenceButton[] = [];
  if (!Array.isArray(buttons)) {
    return result;
  }
  for (const button of buttons) {
    if (result.length >= MAX_PRESENCE_BUTTONS) {
      break;
    }
    if (!button || typeof button !== 'object') {
      continue;
    }
    const url = validHttpUrl(button.url, MAX_BUTTON_URL_LENGTH);
    if (!url) {
      continue;
    }
    const label = clampText(
      text(button.label) || 'Sonarium',
      MAX_BUTTON_LABEL_LENGTH,
    );
    if (!label) {
      continue;
    }
    result.push({ label, url });
  }
  return result;
};

export const normalizeListeningStats = (
  stats: DiscordPresenceListeningStats | null | undefined,
): DiscordPresenceListeningStats | undefined => {
  if (!stats || typeof stats !== 'object') {
    return undefined;
  }
  const summary = clampText(
    text(stats.summary).replace(/\s+/g, ' '),
    MAX_LISTENING_SUMMARY_LENGTH,
  );
  const totalPlays = nonNegativeInteger(stats.totalPlays);
  const artistPlays = nonNegativeInteger(stats.artistPlays);
  if (!summary && totalPlays === undefined && artistPlays === undefined) {
    return undefined;
  }
  return {
    ...(summary ? { summary } : {}),
    ...(totalPlays !== undefined ? { totalPlays } : {}),
    ...(artistPlays !== undefined ? { artistPlays } : {}),
  };
};

/**
 * Extracts a compact single-line summary from api.History.getSummary():
 * the first non-empty line after its first colon, or the whole first line when
 * there is no colon. Clamped to Discord's 64-character state-line budget.
 */
export const formatListeningSummary = (raw: unknown): string | undefined => {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) {
    return undefined;
  }
  const colon = firstLine.indexOf(':');
  const afterColon = colon >= 0 ? firstLine.slice(colon + 1) : firstLine;
  const compact = afterColon
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[•·\-–—]\s*/, '')
    .replace(/[.;,]+$/, '')
    .trim();
  if (!compact) {
    return undefined;
  }
  return clampText(compact, MAX_LISTENING_SUMMARY_LENGTH);
};

/**
 * Maps a Sonarium track and playback state to the semantic presence payload.
 * Returns null when nothing should be shown (stopped or no current track).
 */
export const buildNowPlayingSnapshot = (input: {
  track?: PresenceTrack | null;
  playback?: PlaybackSnapshot | null;
  nowSeconds?: number;
  buttons?: ReadonlyArray<{ label?: unknown; url?: unknown }> | null;
  listeningStats?: DiscordPresenceListeningStats | null;
  trackUrl?: string;
}): DiscordPresenceSnapshot | null => {
  const { track, playback } = input;
  if (!track) {
    return null;
  }
  const status = playback?.status;
  if (status !== 'playing' && status !== 'paused') {
    return null;
  }
  const isPlaying = status === 'playing';
  const title = clampText(text(track.title) || 'Unknown title');
  const artist = clampText(formatTrackArtists(track) || 'Unknown artist');
  const album = clampText(text(track.album?.title));
  const durationFromPlayback = positiveSeconds(playback?.duration);
  const durationFromTrack = positiveSeconds(
    typeof track.durationMs === 'number' ? track.durationMs / 1000 : undefined,
  );
  const durationSeconds = durationFromPlayback ?? durationFromTrack;
  const rawSeek =
    typeof playback?.seek === 'number' &&
    Number.isFinite(playback.seek) &&
    playback.seek > 0
      ? Math.floor(playback.seek)
      : 0;
  const positionSeconds =
    durationSeconds === undefined
      ? rawSeek
      : Math.min(rawSeek, durationSeconds);
  const nowSeconds =
    typeof input.nowSeconds === 'number' && Number.isFinite(input.nowSeconds)
      ? Math.floor(input.nowSeconds)
      : Math.floor(Date.now() / 1000);

  const artworkUrl = pickTrackArtworkUrl(track);
  const trackUrl = validHttpUrl(input.trackUrl);
  const buttons = normalizePresenceButtons(input.buttons);
  const listeningStats = normalizeListeningStats(input.listeningStats);

  return {
    title,
    artist,
    ...(album ? { album } : {}),
    ...(artworkUrl ? { artworkUrl } : {}),
    ...(trackUrl ? { trackUrl } : {}),
    ...(buttons.length > 0 ? { buttons } : {}),
    ...(listeningStats ? { listeningStats } : {}),
    isPlaying,
    positionSeconds,
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    ...(isPlaying ? { startedAt: nowSeconds - positionSeconds } : {}),
  };
};

const sameButtons = (
  a: DiscordPresenceButton[] | undefined,
  b: DiscordPresenceButton[] | undefined,
): boolean => {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) {
    return false;
  }
  return left.every(
    (button, index) =>
      button.label === right[index]?.label && button.url === right[index]?.url,
  );
};

const sameListeningStats = (
  a: DiscordPresenceListeningStats | undefined,
  b: DiscordPresenceListeningStats | undefined,
): boolean =>
  (a?.summary ?? '') === (b?.summary ?? '') &&
  (a?.totalPlays ?? null) === (b?.totalPlays ?? null) &&
  (a?.artistPlays ?? null) === (b?.artistPlays ?? null);

/**
 * True when two snapshots describe the same Discord presence. Natural playback
 * ticks move the playhead but keep startedAt stable, so they do not count as a
 * change; seeks and position changes larger than the tolerance do.
 */
export const isSamePresence = (
  a: DiscordPresenceSnapshot,
  b: DiscordPresenceSnapshot,
  toleranceSeconds = SEEK_TOLERANCE_SECONDS,
): boolean => {
  if (
    a.title !== b.title ||
    a.artist !== b.artist ||
    (a.album ?? '') !== (b.album ?? '') ||
    (a.artworkUrl ?? '') !== (b.artworkUrl ?? '') ||
    (a.trackUrl ?? '') !== (b.trackUrl ?? '') ||
    !sameButtons(a.buttons, b.buttons) ||
    !sameListeningStats(a.listeningStats, b.listeningStats) ||
    a.isPlaying !== b.isPlaying ||
    (a.durationSeconds ?? 0) !== (b.durationSeconds ?? 0)
  ) {
    return false;
  }
  if (a.isPlaying) {
    if (a.startedAt !== undefined && b.startedAt !== undefined) {
      return Math.abs(a.startedAt - b.startedAt) <= toleranceSeconds;
    }
    if (a.startedAt !== undefined || b.startedAt !== undefined) {
      return false;
    }
  }
  return (
    Math.abs((a.positionSeconds ?? 0) - (b.positionSeconds ?? 0)) <=
    toleranceSeconds
  );
};
