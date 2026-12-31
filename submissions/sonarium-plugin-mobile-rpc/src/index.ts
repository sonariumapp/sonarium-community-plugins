import type {
  NuclearPlugin,
  NuclearPluginAPI,
  PlaybackState,
  SettingDefinition,
  SettingValue,
} from '@nuclearplayer/plugin-sdk';

import {
  buildNowPlayingSnapshot,
  formatListeningSummary,
  isSamePresence,
  SEEK_TOLERANCE_SECONDS,
  type DiscordPresenceListeningStats,
  type DiscordPresenceSnapshot,
} from './activity';
import {
  describeDiscordEndpoint,
  discordHostStatusText,
  getDiscordPresenceHost,
  isDiscordPresenceOwnershipError,
  parseDiscordPresenceStatus,
  PLUGIN_ID,
  unavailableStatusText,
  type DiscordPresenceHost,
  type DiscordPresenceHostStatus,
} from './discord';
import {
  createFluxerProvider,
  createStoatProvider,
  type HttpFetch,
  type HttpResponseLike,
  type PresenceProvider,
} from './providers';
export { toOrpMusicPresence, ORP_MUSIC_TYPE, ORP_SONARIUM_PROVIDER } from './orp';
export type { OrpMusicPresence, OrpMusicPresenceOptions } from './orp';

export const SETTING_ENABLED = 'enabled';
export const SETTING_STATUS = 'status';
export const SETTING_ENDPOINT = 'endpoint';
export const SETTING_SHARE_STATS = 'shareStats';
export const SETTING_BUTTON_LABEL = 'buttonLabel';
export const SETTING_BUTTON_URL = 'buttonUrl';
export const SETTING_BUTTON2_LABEL = 'button2Label';
export const SETTING_BUTTON2_URL = 'button2Url';
export const SETTING_FLUXER_ENABLED = 'fluxerEnabled';
export const SETTING_FLUXER_TOKEN = 'fluxerToken';
export const SETTING_FLUXER_STATUS = 'fluxerStatus';
export const SETTING_STOAT_ENABLED = 'stoatEnabled';
export const SETTING_STOAT_TOKEN = 'stoatToken';
export const SETTING_STOAT_STATUS = 'stoatStatus';

export const DEFAULT_BUTTON_LABEL = 'Get Sonarium';
export const DEFAULT_BUTTON_URL = 'https://sonariumapp.github.io/';
export const FLUXER_STATUS_OFF =
  'Off — enable above and enter a Fluxer session token.';
export const STOAT_STATUS_OFF =
  'Off — enable above and enter a Stoat session token.';
export const PROVIDER_TOKEN_WARNING =
  'Uses a user session token with full account access. Stored in plugin settings as plaintext; never logged. A host vault is future work.';

export const STATUS_OFF =
  'Off — enable above to share listening activity on Discord.';
export const STATUS_DISABLED = 'Off — plugin is disabled.';
export const STATUS_WAITING = 'Ready — waiting for playback.';
export const STATUS_ACTIVE = 'Active — sharing playback on Discord.';
export const STATUS_PAUSED =
  'Paused — showing a fixed elapsed/remaining time.';
export const STATUS_ERROR_PREFIX = 'Error — ';
export const RETRY_INTERVAL_MS = 15_000;

export const SETTINGS: SettingDefinition[] = [
  {
    id: SETTING_ENABLED,
    title: 'Share listening activity on Discord',
    description:
      'Shows the track playing in Sonarium as Discord Rich Presence. Off by default; requires a Sonarium Android build with host Discord RPC support.',
    category: 'plugins',
    kind: 'boolean',
    default: false,
    widget: { type: 'toggle' },
  },
  {
    id: SETTING_STATUS,
    title: 'Discord Rich Presence status',
    description:
      'Read-only. What the plugin last told the host and whether Discord accepted it.',
    category: 'plugins',
    kind: 'string',
    default: STATUS_OFF,
    widget: { type: 'info' },
  },
  {
    id: SETTING_ENDPOINT,
    title: 'Discord Rich Presence endpoint',
    description:
      'Read-only. Host-reported Discord bridge endpoint, connection state and application id.',
    category: 'plugins',
    kind: 'string',
    default: 'Checking host…',
    widget: { type: 'info' },
  },
  {
    id: SETTING_SHARE_STATS,
    title: 'Share listening stats',
    description:
      'Adds a short summary from Sonarium History to the Discord presence when available. Errors are ignored silently.',
    category: 'plugins',
    kind: 'boolean',
    default: true,
    widget: { type: 'toggle' },
  },
  {
    id: SETTING_BUTTON_LABEL,
    title: 'Presence button label',
    description:
      'Label for the first link button on Discord presence (max 32 characters). Ignored when the URL is empty.',
    category: 'plugins',
    kind: 'string',
    default: DEFAULT_BUTTON_LABEL,
    maxLength: 32,
    widget: { type: 'text', placeholder: DEFAULT_BUTTON_LABEL },
  },
  {
    id: SETTING_BUTTON_URL,
    title: 'Presence button URL',
    description:
      'HTTPS link for the first Discord presence button. Leave empty to hide the button.',
    category: 'plugins',
    kind: 'string',
    default: DEFAULT_BUTTON_URL,
    maxLength: 512,
    widget: { type: 'text', placeholder: DEFAULT_BUTTON_URL },
  },
  {
    id: SETTING_BUTTON2_LABEL,
    title: 'Second presence button label',
    description:
      'Optional label for a second Discord presence button (max 32 characters).',
    category: 'plugins',
    kind: 'string',
    default: '',
    maxLength: 32,
    widget: { type: 'text', placeholder: 'Second button label (optional)' },
  },
  {
    id: SETTING_BUTTON2_URL,
    title: 'Second presence button URL',
    description:
      'Optional HTTPS link for a second Discord presence button. Leave empty to hide the button.',
    category: 'plugins',
    kind: 'string',
    default: '',
    maxLength: 512,
    widget: { type: 'text', placeholder: 'https://… (optional)' },
  },
  {
    id: SETTING_FLUXER_ENABLED,
    title: 'Share custom status on Fluxer',
    description:
      'Updates your Fluxer custom status from Sonarium playback. This is a custom status, not Rich Presence. Off by default.',
    category: 'plugins',
    kind: 'boolean',
    default: false,
    widget: { type: 'toggle' },
  },
  {
    id: SETTING_FLUXER_TOKEN,
    title: 'Fluxer session token',
    description: `Fluxer user session token (starts with flx_). ${PROVIDER_TOKEN_WARNING}`,
    category: 'plugins',
    kind: 'string',
    default: '',
    widget: { type: 'password', placeholder: 'flx_…' },
  },
  {
    id: SETTING_FLUXER_STATUS,
    title: 'Fluxer custom status',
    description:
      'Read-only. Fluxer custom-status state and last safe error (never shows the token).',
    category: 'plugins',
    kind: 'string',
    default: FLUXER_STATUS_OFF,
    widget: { type: 'info' },
  },
  {
    id: SETTING_STOAT_ENABLED,
    title: 'Share custom status on Stoat',
    description:
      'Updates your Stoat custom status from Sonarium playback. This is a custom status, not Rich Presence. Off by default.',
    category: 'plugins',
    kind: 'boolean',
    default: false,
    widget: { type: 'toggle' },
  },
  {
    id: SETTING_STOAT_TOKEN,
    title: 'Stoat session token',
    description: `Stoat user session token. ${PROVIDER_TOKEN_WARNING}`,
    category: 'plugins',
    kind: 'string',
    default: '',
    widget: { type: 'password', placeholder: 'Session token' },
  },
  {
    id: SETTING_STOAT_STATUS,
    title: 'Stoat custom status',
    description:
      'Read-only. Stoat custom-status state and last safe error (never shows the token).',
    category: 'plugins',
    kind: 'string',
    default: STOAT_STATUS_OFF,
    widget: { type: 'info' },
  },
];

type Phase = 'off' | 'waiting' | 'active' | 'paused' | 'error';
type Subscription = () => void;
type InfoSettingId = typeof SETTING_STATUS | typeof SETTING_ENDPOINT;

export type MobileRpcOptions = {
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
};

type ProviderId = 'fluxer' | 'stoat';
type ProviderSlot = {
  provider: PresenceProvider | null;
  token: string;
  generation: number;
};

const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (
    error &&
    typeof error === 'object' &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return String(error);
};

export const createMobileRpcPlugin = (
  options: MobileRpcOptions = {},
): NuclearPlugin => {
  const now = options.now ?? (() => Date.now());
  const setTimer =
    options.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ??
    ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const providerTimers = {
    now,
    setTimer,
    clearTimer,
  };

  let api: NuclearPluginAPI | null = null;
  let host: DiscordPresenceHost | null = null;
  let hostPresent = false;
  let hostAvailable = false;
  let hostStatus: DiscordPresenceHostStatus | null = null;

  let active = false;
  let settingOn = false;
  let sharingStarted = false;
  let phase: Phase = 'off';
  let lastError = '';
  let shareStatsOn = true;
  let buttonLabel = DEFAULT_BUTTON_LABEL;
  let buttonUrl = DEFAULT_BUTTON_URL;
  let button2Label = '';
  let button2Url = '';
  let fluxerEnabled = false;
  let fluxerToken = '';
  let stoatEnabled = false;
  let stoatToken = '';
  const providerSlots: Record<ProviderId, ProviderSlot> = {
    fluxer: { provider: null, token: '', generation: 0 },
    stoat: { provider: null, token: '', generation: 0 },
  };
  let lastPresenceSnapshot: DiscordPresenceSnapshot | null = null;

  // Incremented on every lifecycle transition and every set, clear or state
  // update that invalidates an in-flight sync.
  let lifecycle = 0;
  let presenceWritten = false;
  let lastSent: DiscordPresenceSnapshot | null = null;
  let lastAttempt: DiscordPresenceSnapshot | null = null;
  let lastAttemptAt = 0;
  let retryTimer: unknown = null;
  let retryTimerPending = false;

  let observedPlayback: {
    status: string;
    durationSeconds: number;
    seek: number;
    atMs: number;
  } | null = null;

  let settingUnsubs: Subscription[] = [];
  let watcherUnsubs: Subscription[] = [];
  let syncRunning: Promise<void> | null = null;
  let syncRequested = false;
  let publishChain: Promise<void> = Promise.resolve();
  const diagnostics: Record<InfoSettingId, string | null> = {
    [SETTING_STATUS]: null,
    [SETTING_ENDPOINT]: null,
  };

  const log = (
    level: 'debug' | 'info' | 'warn',
    message: string,
  ): void => {
    try {
      api?.Logger?.[level]?.(`[${PLUGIN_ID}] ${message}`);
    } catch {
      // Logging must never break presence updates.
    }
  };

  const resetConfigSettings = (): void => {
    shareStatsOn = true;
    buttonLabel = DEFAULT_BUTTON_LABEL;
    buttonUrl = DEFAULT_BUTTON_URL;
    button2Label = '';
    button2Url = '';
    fluxerEnabled = false;
    fluxerToken = '';
    stoatEnabled = false;
    stoatToken = '';
  };

  const providerEnabled = (id: ProviderId): boolean =>
    id === 'fluxer' ? fluxerEnabled : stoatEnabled;
  const providerTokenValue = (id: ProviderId): string =>
    id === 'fluxer' ? fluxerToken : stoatToken;
  const providerOffStatus = (id: ProviderId): string =>
    id === 'fluxer' ? FLUXER_STATUS_OFF : STOAT_STATUS_OFF;
  const providerStatusSettingId = (id: ProviderId): string =>
    id === 'fluxer' ? SETTING_FLUXER_STATUS : SETTING_STOAT_STATUS;

  const providersWanted = (): boolean =>
    (fluxerEnabled && fluxerToken.trim().length > 0) ||
    (stoatEnabled && stoatToken.trim().length > 0);

  const getHttpFetch = (): HttpFetch | null => {
    const currentApi = api;
    if (!currentApi) {
      return null;
    }
    const http = (
      currentApi as unknown as {
        Http?: { fetch?: unknown };
      }
    ).Http;
    if (!http || typeof http.fetch !== 'function') {
      return null;
    }
    const fetchFn = http.fetch as HttpFetch;
    return (url, init) =>
      fetchFn.call(http, url, init) as Promise<HttpResponseLike>;
  };

  const setProviderStatus = async (
    id: ProviderId,
    text: string,
  ): Promise<void> => {
    const currentApi = api;
    if (!active || !currentApi) {
      return;
    }
    try {
      await currentApi.Settings.set(providerStatusSettingId(id), text);
    } catch (error) {
      log(
        'debug',
        `could not write the ${id} status setting: ${errorMessage(error)}`,
      );
    }
  };

  const createProvider = (id: ProviderId): PresenceProvider | null => {
    const http = getHttpFetch();
    if (!http) {
      return null;
    }
    const providerOptions = {
      http,
      ...providerTimers,
      logger: {
        debug: (message: string) => log('debug', message),
        info: (message: string) => log('info', message),
        warn: (message: string) => log('warn', message),
        error: (message: string) => log('warn', message),
      },
      onStatus: (text: string) => {
        if (active) {
          void setProviderStatus(id, text);
        }
      },
    };
    return id === 'fluxer'
      ? createFluxerProvider(providerOptions)
      : createStoatProvider(providerOptions);
  };

  const readStringSetting = async (
    currentApi: NuclearPluginAPI,
    id: string,
    fallback: string,
  ): Promise<string> => {
    try {
      const value = await currentApi.Settings.get<SettingValue>(id);
      return typeof value === 'string' ? value : fallback;
    } catch (error) {
      log('debug', `could not read the ${id} setting: ${errorMessage(error)}`);
      return fallback;
    }
  };

  const readBooleanSetting = async (
    currentApi: NuclearPluginAPI,
    id: string,
    fallback: boolean,
  ): Promise<boolean> => {
    try {
      const value = await currentApi.Settings.get<SettingValue>(id);
      return typeof value === 'boolean' ? value : fallback;
    } catch (error) {
      log('debug', `could not read the ${id} setting: ${errorMessage(error)}`);
      return fallback;
    }
  };

  const currentButtons = (): Array<{ label: string; url: string }> => [
    { label: buttonLabel, url: buttonUrl },
    { label: button2Label, url: button2Url },
  ];

  type HistorySummaryHost = {
    getSummary?: (period: string, limit?: number) => Promise<unknown>;
  };

  /**
   * Reads and compacts the History summary for presence stats. Every error,
   * missing API or empty result is treated as "no stats" and never affects the
   * status line or retry logic.
   */
  const readListeningStats = async (
    currentApi: NuclearPluginAPI,
  ): Promise<DiscordPresenceListeningStats | undefined> => {
    if (!shareStatsOn) {
      return undefined;
    }
    try {
      const history = (
        currentApi as unknown as { History?: HistorySummaryHost }
      ).History;
      if (!history || typeof history.getSummary !== 'function') {
        return undefined;
      }
      const raw = await history.getSummary('all', 1);
      const summary = formatListeningSummary(raw);
      return summary ? { summary } : undefined;
    } catch {
      return undefined;
    }
  };

  const computeStatusText = (): string => {
    if (!hostPresent) {
      return unavailableStatusText(null);
    }
    if (!hostAvailable) {
      return unavailableStatusText(hostStatus);
    }
    const hostText = discordHostStatusText(hostStatus);
    if (hostText && phase !== 'active' && phase !== 'paused') {
      return hostText;
    }
    if (phase === 'error' && lastError) {
      return `${STATUS_ERROR_PREFIX}${lastError}`;
    }
    if (!settingOn) {
      return STATUS_OFF;
    }
    switch (phase) {
      case 'active':
        return STATUS_ACTIVE;
      case 'paused':
        return STATUS_PAUSED;
      case 'waiting':
      case 'off':
      default:
        return STATUS_WAITING;
    }
  };

  const publishDiagnostics = (force = false): Promise<void> => {
    publishChain = publishChain
      .then(async () => {
        const currentApi = api;
        if (!active || !currentApi) {
          return;
        }
        const entries: Array<[InfoSettingId, string]> = [
          [SETTING_STATUS, computeStatusText()],
          [SETTING_ENDPOINT, describeDiscordEndpoint(hostPresent, hostStatus)],
        ];
        for (const [id, value] of entries) {
          if (!force && diagnostics[id] === value) {
            continue;
          }
          diagnostics[id] = value;
          try {
            await currentApi.Settings.set(id, value);
          } catch (error) {
            log(
              'debug',
              `could not write the ${id} diagnostic: ${errorMessage(error)}`,
            );
          }
        }
      })
      .catch(() => undefined);
    return publishChain;
  };

  const clearRetryTimer = (): void => {
    if (retryTimerPending) {
      try {
        clearTimer(retryTimer);
      } catch {
        // Best-effort timer cleanup.
      }
      retryTimer = null;
      retryTimerPending = false;
    }
  };

  const scheduleRetryTimer = (): void => {
    if (retryTimerPending || !active || !settingOn || !host || !hostAvailable) {
      return;
    }
    if (!lastAttempt) {
      return;
    }
    const delay = Math.max(0, lastAttemptAt + RETRY_INTERVAL_MS - now());
    retryTimerPending = true;
    retryTimer = setTimer(() => {
      retryTimer = null;
      retryTimerPending = false;
      if (!active || !settingOn || !host || !hostAvailable || !lastAttempt) {
        return;
      }
      void requestSync();
    }, delay);
  };

  const readHostStatus = async (): Promise<void> => {
    const currentApi = api;
    host = getDiscordPresenceHost(currentApi);
    hostPresent = host !== null;
    if (!host) {
      hostStatus = null;
      hostAvailable = false;
      return;
    }
    try {
      hostStatus = parseDiscordPresenceStatus(await host.getStatus());
      hostAvailable = hostStatus.available;
    } catch (error) {
      hostStatus = { available: false, reason: errorMessage(error) };
      hostAvailable = false;
    }
  };

  const needsPlaybackWatchers = (): boolean =>
    active &&
    ((settingOn && host !== null && hostAvailable) || providersWanted());

  const unsubscribeWatchers = (): void => {
    const unsubs = watcherUnsubs;
    watcherUnsubs = [];
    for (const unsubscribe of unsubs) {
      try {
        unsubscribe();
      } catch {
        // Best-effort cleanup.
      }
    }
  };

  const ensureWatchers = async (): Promise<boolean> => {
    const currentApi = api;
    if (!active || !currentApi || !needsPlaybackWatchers()) {
      return false;
    }
    if (watcherUnsubs.length === 0) {
      try {
        watcherUnsubs.push(
          currentApi.Playback.subscribe((state) => {
            if (active && needsPlaybackWatchers() && playbackChanged(state)) {
              void requestSync();
            }
          }),
        );
        watcherUnsubs.push(
          currentApi.Queue.subscribeToCurrentItem(() => {
            if (active && needsPlaybackWatchers()) {
              void requestSync();
            }
          }),
        );
      } catch (error) {
        log(
          'warn',
          `could not subscribe to playback and queue state: ${errorMessage(error)}`,
        );
        unsubscribeWatchers();
        return false;
      }
    }
    return true;
  };

  const unsubscribeAll = (): void => {
    const unsubs: Subscription[] = [];
    unsubs.push(...settingUnsubs);
    settingUnsubs = [];
    unsubs.push(...watcherUnsubs);
    watcherUnsubs = [];
    for (const unsubscribe of unsubs) {
      try {
        unsubscribe();
      } catch {
        // Best-effort cleanup.
      }
    }
  };

  const waitForSync = async (): Promise<void> => {
    while (syncRunning) {
      try {
        await syncRunning;
      } catch {
        // requestSync never rejects; this is defensive.
      }
    }
  };

  /**
   * Host playback subscriptions fire on every seek/position update. Only
   * forward real transitions (status, duration, seek jumps) to the RPC path.
   */
  const playbackChanged = (state: PlaybackState): boolean => {
    const nowMs = now();
    const seek =
      typeof state.seek === 'number' && Number.isFinite(state.seek)
        ? state.seek
        : 0;
    const duration =
      typeof state.duration === 'number' &&
      Number.isFinite(state.duration) &&
      state.duration > 0
        ? Math.floor(state.duration)
        : 0;
    const previous = observedPlayback;
    const status = String(state.status);
    observedPlayback = {
      status,
      durationSeconds: duration,
      seek,
      atMs: nowMs,
    };
    if (!previous) {
      return true;
    }
    if (previous.status !== status) {
      return true;
    }
    if (previous.durationSeconds !== duration) {
      return true;
    }
    const elapsedSeconds =
      state.status === 'playing'
        ? Math.max(0, (nowMs - previous.atMs) / 1000)
        : 0;
    const expectedSeek = previous.seek + elapsedSeconds;
    return Math.abs(seek - expectedSeek) > SEEK_TOLERANCE_SECONDS;
  };

  const setError = async (error: unknown): Promise<void> => {
    if (isDiscordPresenceOwnershipError(error)) {
      // Legacy hosts rejected a second writer; the current host is
      // last-writer-wins. Never surface this as a user-facing error.
      phase = 'waiting';
      await publishDiagnostics();
      return;
    }
    const message = errorMessage(error) || 'Discord presence update failed.';
    if (message !== lastError) {
      lastError = message;
      log('warn', `Discord presence update failed: ${message}`);
    }
    phase = 'error';
    await publishDiagnostics();
  };

  const clearPresence = async (run: number): Promise<void> => {
    const currentHost = host;
    if (!currentHost || !hostAvailable || !presenceWritten) {
      if (run === lifecycle && lastSent === null && phase !== 'waiting') {
        phase = 'waiting';
        await publishDiagnostics();
      }
      return;
    }
    try {
      await currentHost.clear();
      if (run !== lifecycle) {
        return;
      }
      clearRetryTimer();
      presenceWritten = false;
      lastSent = null;
      lastAttempt = null;
      lastError = '';
      phase = 'waiting';
      await publishDiagnostics();
    } catch (error) {
      if (run !== lifecycle) {
        return;
      }
      if (isDiscordPresenceOwnershipError(error)) {
        clearRetryTimer();
        presenceWritten = false;
        lastSent = null;
        lastAttempt = null;
        lastError = '';
        phase = 'waiting';
        await publishDiagnostics();
        return;
      }
      await setError(error);
    }
  };

  const notifyProviders = (snapshot: DiscordPresenceSnapshot | null): void => {
    lastPresenceSnapshot = snapshot;
    const fluxer = providerSlots.fluxer.provider;
    if (fluxer) {
      fluxer.setPresence(snapshot);
    }
    const stoat = providerSlots.stoat.provider;
    if (stoat) {
      stoat.setPresence(snapshot);
    }
  };

  const syncOnce = async (): Promise<void> => {
    const currentApi = api;
    if (!active || !currentApi) {
      return;
    }
    const discordActive = settingOn && host !== null && hostAvailable;
    const providersActive = providersWanted();
    if (!discordActive && !providersActive) {
      return;
    }
    const run = lifecycle;

    let currentItem: Awaited<ReturnType<typeof currentApi.Queue.getCurrentItem>>;
    let playback: PlaybackState;
    try {
      [currentItem, playback] = await Promise.all([
        currentApi.Queue.getCurrentItem(),
        currentApi.Playback.getState(),
      ]);
    } catch (error) {
      if (run !== lifecycle) {
        return;
      }
      if (discordActive) {
        await setError(error);
      } else {
        log(
          'warn',
          `could not read playback for custom status: ${errorMessage(error)}`,
        );
      }
      return;
    }
    if (run !== lifecycle || !active) {
      return;
    }

    const discordNow = settingOn && host !== null && hostAvailable;
    const providersNow = providersWanted();
    if (!discordNow && !providersNow) {
      return;
    }

    const nowSeconds = Math.floor(now() / 1000);
    const baseSnapshot = buildNowPlayingSnapshot({
      track: currentItem?.track,
      playback,
      nowSeconds,
    });
    if (!baseSnapshot) {
      notifyProviders(null);
      if (discordNow) {
        await clearPresence(run);
      }
      return;
    }
    const listeningStats = discordNow
      ? await readListeningStats(currentApi)
      : undefined;
    if (run !== lifecycle || !active) {
      return;
    }
    const snapshot = buildNowPlayingSnapshot({
      track: currentItem?.track,
      playback,
      nowSeconds,
      buttons: currentButtons(),
      listeningStats,
    });
    if (!snapshot) {
      notifyProviders(null);
      if (discordNow) {
        await clearPresence(run);
      }
      return;
    }
    notifyProviders(snapshot);

    if (!discordNow) {
      return;
    }
    const currentHost = host;
    if (!currentHost) {
      return;
    }
    if (lastSent && isSamePresence(snapshot, lastSent)) {
      const nextPhase = lastSent.isPlaying ? 'active' : 'paused';
      if (phase !== nextPhase) {
        phase = nextPhase;
        await publishDiagnostics();
      }
      return;
    }
    const nowMs = now();
    if (
      lastAttempt &&
      isSamePresence(snapshot, lastAttempt) &&
      nowMs - lastAttemptAt < RETRY_INTERVAL_MS
    ) {
      scheduleRetryTimer();
      return;
    }
    clearRetryTimer();
    lastAttempt = snapshot;
    lastAttemptAt = nowMs;
    try {
      await currentHost.setNowPlaying(snapshot);
      if (run !== lifecycle) {
        return;
      }
      clearRetryTimer();
      if (hostStatus && hostStatus.connected === false) {
        hostStatus = { ...hostStatus, connected: true };
      }
      lastSent = snapshot;
      lastAttempt = null;
      presenceWritten = true;
      lastError = '';
      phase = snapshot.isPlaying ? 'active' : 'paused';
      await publishDiagnostics();
    } catch (error) {
      if (run !== lifecycle) {
        return;
      }
      if (isDiscordPresenceOwnershipError(error)) {
        log(
          'info',
          'Discord presence is currently owned by another plugin; will retry.',
        );
        await readHostStatus();
        if (run !== lifecycle || !active || !settingOn) {
          return;
        }
        phase = 'waiting';
        await publishDiagnostics();
        if (run === lifecycle) {
          scheduleRetryTimer();
        }
        return;
      }
      await setError(error);
      if (run === lifecycle && active && settingOn) {
        scheduleRetryTimer();
      }
    }
  };

  /**
   * Coalesces playback/queue updates into one sync pass at a time. A single
   * pass reads the current item and playback state, then sends at most one
   * host call.
   */
  const requestSync = (): Promise<void> => {
    syncRequested = true;
    if (!syncRunning) {
      syncRunning = (async () => {
        try {
          while (syncRequested) {
            syncRequested = false;
            try {
              await syncOnce();
            } catch (error) {
              log('warn', `presence sync failed: ${errorMessage(error)}`);
            }
          }
        } finally {
          syncRunning = null;
        }
      })();
    }
    return syncRunning;
  };

  const refreshWatcherState = async (): Promise<void> => {
    if (!active || !api) {
      return;
    }
    if (!needsPlaybackWatchers()) {
      unsubscribeWatchers();
      observedPlayback = null;
      return;
    }
    if (await ensureWatchers()) {
      await requestSync();
    }
  };

  const detachProvider = (id: ProviderId): PresenceProvider | null => {
    const slot = providerSlots[id];
    slot.generation += 1;
    const provider = slot.provider;
    slot.provider = null;
    slot.token = '';
    return provider;
  };

  const restartProvider = async (
    id: ProviderId,
    refreshWatchers = true,
  ): Promise<void> => {
    const slot = providerSlots[id];
    const generation = ++slot.generation;
    const oldProvider = slot.provider;
    slot.provider = null;
    slot.token = '';
    if (oldProvider) {
      try {
        await oldProvider.stop();
      } catch {
        // Provider stop is best-effort and must not break settings changes.
      }
    }
    if (generation !== slot.generation || !active) {
      return;
    }

    const enabled = providerEnabled(id);
    const token = providerTokenValue(id).trim();
    if (!enabled) {
      await setProviderStatus(id, providerOffStatus(id));
      if (refreshWatchers) {
        await refreshWatcherState();
      }
      return;
    }
    if (!token) {
      await setProviderStatus(
        id,
        id === 'fluxer'
          ? 'Error — enter a Fluxer user session token.'
          : 'Error — enter a Stoat session token.',
      );
      if (refreshWatchers) {
        await refreshWatcherState();
      }
      return;
    }
    const provider = createProvider(id);
    if (!provider) {
      await setProviderStatus(id, 'Error — host does not expose api.Http.');
      if (refreshWatchers) {
        await refreshWatcherState();
      }
      return;
    }
    slot.provider = provider;
    slot.token = token;
    await provider.start(token);
    if (generation !== slot.generation || !active || slot.provider !== provider) {
      return;
    }
    provider.setPresence(lastPresenceSnapshot);
    if (refreshWatchers) {
      await refreshWatcherState();
    }
  };

  const startSharing = async (refreshStatus: boolean): Promise<void> => {
    if (!active || !api) {
      return;
    }
    if (refreshStatus) {
      await readHostStatus();
    }
    if (!active || !settingOn) {
      await publishDiagnostics();
      await refreshWatcherState();
      return;
    }
    if (!host || !hostAvailable) {
      await publishDiagnostics();
      await refreshWatcherState();
      return;
    }

    lifecycle += 1;
    sharingStarted = true;
    observedPlayback = null;
    lastError = '';
    phase = 'waiting';
    clearRetryTimer();

    if (!(await ensureWatchers())) {
      await publishDiagnostics();
      return;
    }
    await requestSync();
    await publishDiagnostics();
  };

  const stopSharing = async (): Promise<void> => {
    const wasSharing = sharingStarted;
    sharingStarted = false;
    lifecycle += 1;
    syncRequested = false;
    clearRetryTimer();
    const keepWatchers = providersWanted();
    if (!keepWatchers) {
      unsubscribeWatchers();
      observedPlayback = null;
    }
    await waitForSync();

    const currentHost = host;
    if (wasSharing && currentHost && hostAvailable) {
      try {
        await currentHost.clear();
      } catch (error) {
        if (!isDiscordPresenceOwnershipError(error)) {
          // Keep presenceWritten so onDisable/onUnload retries the clear.
          await setError(error);
          return;
        }
      }
    }
    presenceWritten = false;
    lastSent = null;
    lastAttempt = null;
    lastError = '';
    phase = 'waiting';
    if (keepWatchers) {
      await refreshWatcherState();
    } else {
      unsubscribeWatchers();
      observedPlayback = null;
    }
    await publishDiagnostics();
  };

  const onSettingChanged = async (value: unknown): Promise<void> => {
    const next = value === true;
    if (!active || next === settingOn) {
      return;
    }
    settingOn = next;
    if (settingOn) {
      await startSharing(true);
    } else {
      await stopSharing();
    }
  };

  const applyConfigSetting = (id: string, value: unknown): void => {
    if (id === SETTING_SHARE_STATS) {
      shareStatsOn = value === true;
    } else if (id === SETTING_BUTTON_LABEL) {
      buttonLabel = typeof value === 'string' ? value : '';
    } else if (id === SETTING_BUTTON_URL) {
      buttonUrl = typeof value === 'string' ? value : '';
    } else if (id === SETTING_BUTTON2_LABEL) {
      button2Label = typeof value === 'string' ? value : '';
    } else if (id === SETTING_BUTTON2_URL) {
      button2Url = typeof value === 'string' ? value : '';
    }
    if (active && needsPlaybackWatchers()) {
      void requestSync();
    }
  };

  const applyProviderSetting = (
    id: ProviderId,
    key: 'enabled' | 'token',
    value: unknown,
  ): void => {
    if (id === 'fluxer') {
      if (key === 'enabled') {
        fluxerEnabled = value === true;
      } else {
        fluxerToken = typeof value === 'string' ? value : '';
      }
    } else if (key === 'enabled') {
      stoatEnabled = value === true;
    } else {
      stoatToken = typeof value === 'string' ? value : '';
    }
    void restartProvider(id).catch(() => {
      log('warn', `could not update the ${id} custom status provider.`);
    });
  };

  const cleanup = async (): Promise<void> => {
    clearRetryTimer();
    if (!api && !active) {
      return;
    }
    const currentApi = api;
    const wasActive = active;
    const wasSharing = sharingStarted || presenceWritten;
    const currentHost = host;
    const couldClear = currentHost !== null && hostAvailable;
    const providers: PresenceProvider[] = [];
    for (const id of ['fluxer', 'stoat'] as const) {
      const provider = detachProvider(id);
      if (provider) {
        providers.push(provider);
      }
    }

    active = false;
    sharingStarted = false;
    lifecycle += 1;
    syncRequested = false;
    unsubscribeAll();
    observedPlayback = null;

    // Let queued diagnostics stop (they check active) and let an in-flight
    // setNowPlaying finish before clearing so it cannot land after the clear.
    await publishChain;
    await waitForSync();

    if (wasSharing && couldClear && currentHost) {
      try {
        await currentHost.clear();
      } catch (error) {
        if (!isDiscordPresenceOwnershipError(error)) {
          log(
            'warn',
            `could not clear Discord presence while disabling: ${errorMessage(error)}`,
          );
        }
      }
    }

    for (const provider of providers) {
      try {
        await provider.stop();
      } catch {
        // Restore is best-effort; provider stop catches request errors itself.
      }
    }

    if (currentApi && wasActive) {
      try {
        if (diagnostics[SETTING_STATUS] !== STATUS_DISABLED) {
          diagnostics[SETTING_STATUS] = STATUS_DISABLED;
          await currentApi.Settings.set(SETTING_STATUS, STATUS_DISABLED);
        }
      } catch {
        // The plugin is going away; a stale diagnostic is harmless.
      }
      for (const settingId of [SETTING_FLUXER_STATUS, SETTING_STOAT_STATUS]) {
        try {
          await currentApi.Settings.set(settingId, STATUS_DISABLED);
        } catch {
          // Best-effort diagnostic on shutdown.
        }
      }
      log('info', 'Sonarium Mobile RPC plugin disabled');
    }

    api = null;
    host = null;
    hostPresent = false;
    hostAvailable = false;
    hostStatus = null;
    settingOn = false;
    phase = 'off';
    lastError = '';
    presenceWritten = false;
    lastSent = null;
    lastAttempt = null;
    lastAttemptAt = 0;
    settingUnsubs = [];
    watcherUnsubs = [];
    lastPresenceSnapshot = null;
    resetConfigSettings();
    diagnostics[SETTING_STATUS] = null;
    diagnostics[SETTING_ENDPOINT] = null;
  };

  const onEnable = async (nextApi: NuclearPluginAPI): Promise<void> => {
    clearRetryTimer();
    api = nextApi;
    active = true;
    settingOn = false;
    sharingStarted = false;
    phase = 'off';
    lastError = '';
    lifecycle += 1;
    presenceWritten = false;
    lastSent = null;
    lastAttempt = null;
    lastAttemptAt = 0;
    observedPlayback = null;
    syncRequested = false;
    host = null;
    hostPresent = false;
    hostAvailable = false;
    hostStatus = null;
    lastPresenceSnapshot = null;
    for (const id of ['fluxer', 'stoat'] as const) {
      providerSlots[id].generation += 1;
      providerSlots[id].provider = null;
      providerSlots[id].token = '';
    }
    resetConfigSettings();
    diagnostics[SETTING_STATUS] = null;
    diagnostics[SETTING_ENDPOINT] = null;

    try {
      await nextApi.Settings.register(SETTINGS);
    } catch (error) {
      log('warn', `could not register settings: ${errorMessage(error)}`);
    }

    await readHostStatus();

    let enabled = false;
    try {
      enabled = (await nextApi.Settings.get<boolean>(SETTING_ENABLED)) === true;
    } catch (error) {
      log('warn', `could not read the enabled setting: ${errorMessage(error)}`);
    }
    if (!active) {
      return;
    }
    settingOn = enabled;
    shareStatsOn = await readBooleanSetting(nextApi, SETTING_SHARE_STATS, true);
    buttonLabel = await readStringSetting(
      nextApi,
      SETTING_BUTTON_LABEL,
      DEFAULT_BUTTON_LABEL,
    );
    buttonUrl = await readStringSetting(
      nextApi,
      SETTING_BUTTON_URL,
      DEFAULT_BUTTON_URL,
    );
    button2Label = await readStringSetting(
      nextApi,
      SETTING_BUTTON2_LABEL,
      '',
    );
    button2Url = await readStringSetting(nextApi, SETTING_BUTTON2_URL, '');
    fluxerEnabled = await readBooleanSetting(
      nextApi,
      SETTING_FLUXER_ENABLED,
      false,
    );
    fluxerToken = await readStringSetting(nextApi, SETTING_FLUXER_TOKEN, '');
    stoatEnabled = await readBooleanSetting(
      nextApi,
      SETTING_STOAT_ENABLED,
      false,
    );
    stoatToken = await readStringSetting(nextApi, SETTING_STOAT_TOKEN, '');
    if (!active) {
      return;
    }

    const subscribeSetting = (
      id: string,
      listener: (value: unknown) => void,
    ): void => {
      try {
        settingUnsubs.push(
          nextApi.Settings.subscribe<SettingValue>(id, (value) =>
            listener(value),
          ),
        );
      } catch (error) {
        log('warn', `could not watch the ${id} setting: ${errorMessage(error)}`);
      }
    };

    subscribeSetting(SETTING_ENABLED, (value) => {
      void onSettingChanged(value).catch((error) =>
        log(
          'warn',
          `could not apply the enabled setting: ${errorMessage(error)}`,
        ),
      );
    });
    for (const id of [
      SETTING_SHARE_STATS,
      SETTING_BUTTON_LABEL,
      SETTING_BUTTON_URL,
      SETTING_BUTTON2_LABEL,
      SETTING_BUTTON2_URL,
    ]) {
      subscribeSetting(id, (value) => applyConfigSetting(id, value));
    }
    subscribeSetting(SETTING_FLUXER_ENABLED, (value) =>
      applyProviderSetting('fluxer', 'enabled', value),
    );
    subscribeSetting(SETTING_FLUXER_TOKEN, (value) =>
      applyProviderSetting('fluxer', 'token', value),
    );
    subscribeSetting(SETTING_STOAT_ENABLED, (value) =>
      applyProviderSetting('stoat', 'enabled', value),
    );
    subscribeSetting(SETTING_STOAT_TOKEN, (value) =>
      applyProviderSetting('stoat', 'token', value),
    );

    await restartProvider('fluxer', false);
    await restartProvider('stoat', false);
    if (!active) {
      return;
    }
    if (settingOn) {
      await startSharing(false);
    } else {
      await publishDiagnostics(true);
      await refreshWatcherState();
    }
    log('info', 'Sonarium Mobile RPC plugin enabled');
  };

  return {
    onEnable,
    onDisable: cleanup,
    onUnload: cleanup,
  };
};

const plugin: NuclearPlugin = createMobileRpcPlugin();

export default plugin;
