import type { DiscordPresenceSnapshot } from './activity';

export const PLUGIN_ID = 'sonarium-plugin-mobile-rpc';
export const DISCORD_PRESENCE_PERMISSION = 'discord-presence';
export const HOST_UNSUPPORTED_MESSAGE =
  'host build does not include Discord RPC support';

export type DiscordPresenceHostStatus = {
  available: boolean;
  reason?: string;
  endpoint?: string;
  applicationId?: string;
  connected?: boolean;
  installed?: boolean;
  signedIn?: boolean;
  enabled?: boolean;
  ownerPluginId?: string | null;
  lastError?: string;
};

/** Narrow local shape for the host capability that the SDK does not ship yet. */
export type DiscordPresenceHost = {
  getStatus: () => Promise<unknown>;
  setNowPlaying: (snapshot: DiscordPresenceSnapshot) => Promise<unknown>;
  clear: () => Promise<unknown>;
};

/**
 * Returns the host capability when all three methods exist, otherwise null.
 * An older host build simply has no api.DiscordPresence object.
 */
export const getDiscordPresenceHost = (
  api: unknown,
): DiscordPresenceHost | null => {
  if (!api || (typeof api !== 'object' && typeof api !== 'function')) {
    return null;
  }
  const candidate = (api as { DiscordPresence?: unknown }).DiscordPresence;
  if (
    !candidate ||
    (typeof candidate !== 'object' && typeof candidate !== 'function')
  ) {
    return null;
  }
  const record = candidate as Record<string, unknown>;
  const getStatus = record.getStatus;
  const setNowPlaying = record.setNowPlaying;
  const clear = record.clear;
  if (
    typeof getStatus !== 'function' ||
    typeof setNowPlaying !== 'function' ||
    typeof clear !== 'function'
  ) {
    return null;
  }
  return {
    getStatus: async () => (getStatus as () => unknown).call(candidate),
    setNowPlaying: async (snapshot) =>
      (setNowPlaying as (value: DiscordPresenceSnapshot) => unknown).call(
        candidate,
        snapshot,
      ),
    clear: async () => (clear as () => unknown).call(candidate),
  };
};

const readText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const readBoolean = (value: unknown): boolean | undefined =>
  typeof value === 'boolean' ? value : undefined;

export const parseDiscordPresenceStatus = (
  raw: unknown,
): DiscordPresenceHostStatus => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { available: false };
  }
  const record = raw as Record<string, unknown>;
  const status: DiscordPresenceHostStatus = {
    available: record.available === true,
  };
  const reason = readText(record.reason);
  if (reason) {
    status.reason = reason;
  }
  const endpoint = readText(record.endpoint);
  if (endpoint) {
    status.endpoint = endpoint;
  }
  const applicationId = readText(record.applicationId);
  if (applicationId) {
    status.applicationId = applicationId;
  }
  const connected = readBoolean(record.connected);
  if (connected !== undefined) {
    status.connected = connected;
  }
  const installed = readBoolean(record.installed);
  if (installed !== undefined) {
    status.installed = installed;
  }
  const signedIn = readBoolean(record.signedIn);
  if (signedIn !== undefined) {
    status.signedIn = signedIn;
  }
  const enabled = readBoolean(record.enabled);
  if (enabled !== undefined) {
    status.enabled = enabled;
  }
  const ownerPluginId = record.ownerPluginId;
  if (typeof ownerPluginId === 'string' || ownerPluginId === null) {
    status.ownerPluginId = ownerPluginId;
  }
  const lastError = readText(record.lastError);
  if (lastError) {
    status.lastError = lastError;
  }
  return status;
};

/** True for the legacy single-owner rejection code; treated as informational. */
export const isDiscordPresenceOwnershipError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }
  return (
    (error as { code?: unknown }).code === 'discord-presence-owned'
  );
};

export const unavailableStatusText = (
  status: DiscordPresenceHostStatus | null,
): string => {
  const reason = status?.reason?.trim().replace(/[.]+$/, '');
  if (
    !reason ||
    reason.toLowerCase().includes(HOST_UNSUPPORTED_MESSAGE.toLowerCase())
  ) {
    return `Unavailable — ${HOST_UNSUPPORTED_MESSAGE}.`;
  }
  return `Unavailable — ${HOST_UNSUPPORTED_MESSAGE} (${reason}).`;
};

const appendReason = (text: string, reason: string | undefined): string => {
  const trimmed = reason?.trim().replace(/[.]+$/, '');
  if (!trimmed || text.toLowerCase().includes(trimmed.toLowerCase())) {
    return text;
  }
  return `${text.replace(/[.]+$/, '')} (${trimmed}).`;
};

/**
 * Human-readable host readiness line when the bridge exists but Discord is
 * not usable yet. Returns null when the host reports a ready session.
 */
export const discordHostStatusText = (
  status: DiscordPresenceHostStatus | null,
): string | null => {
  if (!status || !status.available) {
    return null;
  }
  if (status.enabled === false) {
    return appendReason(
      'Unavailable — Discord Rich Presence is disabled in host',
      status.reason,
    );
  }
  if (status.installed === false) {
    return appendReason('Unavailable — Discord app is not installed', status.reason);
  }
  if (status.signedIn === false) {
    return appendReason(
      'Unavailable — Discord app is not signed in',
      status.reason,
    );
  }
  if (status.connected === false) {
    return appendReason('Connecting — waiting for Discord', status.reason);
  }
  return null;
};

export const describeDiscordEndpoint = (
  hostPresent: boolean,
  status: DiscordPresenceHostStatus | null,
): string => {
  if (!hostPresent) {
    return unavailableStatusText(null);
  }
  if (!status) {
    return 'Checking host…';
  }
  if (!status.available) {
    return unavailableStatusText(status);
  }
  const parts: string[] = [
    status.endpoint ?? 'Discord Social SDK (host-managed)',
  ];
  if (status.applicationId) {
    parts.push(`app ${status.applicationId}`);
  }
  if (status.installed === false) {
    parts.push('Discord app not installed');
  }
  if (status.connected === true) {
    parts.push('connected');
  } else if (status.connected === false) {
    parts.push('not connected');
  }
  if (status.signedIn === true) {
    parts.push('signed in');
  } else if (status.signedIn === false) {
    parts.push('Discord app not signed in');
  }
  if (status.enabled === false) {
    parts.push('disabled in host');
  }
  if (status.ownerPluginId && status.ownerPluginId !== PLUGIN_ID) {
    parts.push(`owned by ${status.ownerPluginId}`);
  }
  if (status.reason) {
    parts.push(status.reason);
  }
  return parts.join(' · ');
};
