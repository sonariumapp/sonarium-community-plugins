import type { DiscordPresenceSnapshot } from '../activity';

/** Maximum custom-status length accepted by Fluxer and Stoat. */
export const MAX_CUSTOM_STATUS_LENGTH = 128;

/** Code-point safe truncation so emoji are never split in half. */
export const truncateUnicode = (
  value: string,
  max = MAX_CUSTOM_STATUS_LENGTH,
): string => {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('').trimEnd() : value;
};

/**
 * Formats a Sonarium presence snapshot as a plain custom status.
 * Custom statuses cannot carry artwork, buttons, links, timers or stats.
 */
export const formatCustomStatusText = (
  snapshot: DiscordPresenceSnapshot | null | undefined,
): string | null => {
  if (!snapshot) {
    return null;
  }
  const title = snapshot.title.replace(/\s+/g, ' ').trim();
  const artist = snapshot.artist.replace(/\s+/g, ' ').trim();
  if (!title && !artist) {
    return null;
  }
  const body = [title, artist].filter(Boolean).join(' — ');
  const prefix = snapshot.isPlaying ? '🎧' : '⏸';
  return truncateUnicode(`${prefix} ${body}`);
};
