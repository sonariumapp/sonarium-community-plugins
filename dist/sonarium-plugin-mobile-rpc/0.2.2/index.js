"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// submissions/sonarium-plugin-mobile-rpc/src/index.ts
var index_exports = {};
__export(index_exports, {
  DEFAULT_BUTTON_LABEL: () => DEFAULT_BUTTON_LABEL,
  DEFAULT_BUTTON_URL: () => DEFAULT_BUTTON_URL,
  FLUXER_STATUS_OFF: () => FLUXER_STATUS_OFF,
  ORP_MUSIC_TYPE: () => ORP_MUSIC_TYPE,
  ORP_SONARIUM_PROVIDER: () => ORP_SONARIUM_PROVIDER,
  PROVIDER_TOKEN_WARNING: () => PROVIDER_TOKEN_WARNING,
  RETRY_INTERVAL_MS: () => RETRY_INTERVAL_MS,
  SETTINGS: () => SETTINGS,
  SETTING_BUTTON2_LABEL: () => SETTING_BUTTON2_LABEL,
  SETTING_BUTTON2_URL: () => SETTING_BUTTON2_URL,
  SETTING_BUTTON_LABEL: () => SETTING_BUTTON_LABEL,
  SETTING_BUTTON_URL: () => SETTING_BUTTON_URL,
  SETTING_ENABLED: () => SETTING_ENABLED,
  SETTING_ENDPOINT: () => SETTING_ENDPOINT,
  SETTING_FLUXER_ENABLED: () => SETTING_FLUXER_ENABLED,
  SETTING_FLUXER_STATUS: () => SETTING_FLUXER_STATUS,
  SETTING_FLUXER_TOKEN: () => SETTING_FLUXER_TOKEN,
  SETTING_LINK_SERVICE: () => SETTING_LINK_SERVICE,
  SETTING_STATUS: () => SETTING_STATUS,
  SETTING_STOAT_ENABLED: () => SETTING_STOAT_ENABLED,
  SETTING_STOAT_STATUS: () => SETTING_STOAT_STATUS,
  SETTING_STOAT_TOKEN: () => SETTING_STOAT_TOKEN,
  STATUS_ACTIVE: () => STATUS_ACTIVE,
  STATUS_DISABLED: () => STATUS_DISABLED,
  STATUS_ERROR_PREFIX: () => STATUS_ERROR_PREFIX,
  STATUS_OFF: () => STATUS_OFF,
  STATUS_PAUSED: () => STATUS_PAUSED,
  STATUS_WAITING: () => STATUS_WAITING,
  STOAT_STATUS_OFF: () => STOAT_STATUS_OFF,
  createMobileRpcPlugin: () => createMobileRpcPlugin,
  default: () => index_default,
  toOrpMusicPresence: () => toOrpMusicPresence
});
module.exports = __toCommonJS(index_exports);

// submissions/sonarium-plugin-mobile-rpc/src/activity.ts
var MAX_PRESENCE_TEXT_LENGTH = 128;
var MAX_BUTTON_LABEL_LENGTH = 32;
var MAX_BUTTON_URL_LENGTH = 512;
var MAX_FIELD_URL_LENGTH = 256;
var MAX_PRESENCE_BUTTONS = 2;
var SEEK_TOLERANCE_SECONDS = 3;
var text = (value) => typeof value === "string" ? value.trim() : "";
var clampText = (value, max = MAX_PRESENCE_TEXT_LENGTH) => {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() : value;
};
var validHttpUrl = (value, maxLength) => {
  const candidate = text(value);
  if (!candidate) {
    return void 0;
  }
  if (maxLength !== void 0 && candidate.length > maxLength) {
    return void 0;
  }
  return /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(candidate) ? candidate : void 0;
};
var positiveSeconds = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return void 0;
  }
  const rounded = Math.floor(value);
  return rounded > 0 ? rounded : void 0;
};
var formatTrackArtists = (track) => {
  const names = (track?.artists ?? []).map((artist) => text(artist?.name)).filter((name) => name.length > 0);
  return names.join(", ");
};
var pickTrackArtworkUrl = (track) => {
  const items = track?.artwork?.items;
  if (!Array.isArray(items)) {
    return void 0;
  }
  for (const item of items) {
    const url = validHttpUrl(item?.url);
    if (url) {
      return url;
    }
  }
  return void 0;
};
var normalizePresenceButtons = (buttons) => {
  const result = [];
  if (!Array.isArray(buttons)) {
    return result;
  }
  for (const button of buttons) {
    if (result.length >= MAX_PRESENCE_BUTTONS) {
      break;
    }
    if (!button || typeof button !== "object") {
      continue;
    }
    const url = validHttpUrl(button.url, MAX_BUTTON_URL_LENGTH);
    if (!url) {
      continue;
    }
    const label = clampText(
      text(button.label) || "Sonarium",
      MAX_BUTTON_LABEL_LENGTH
    );
    if (!label) {
      continue;
    }
    result.push({ label, url });
  }
  return result;
};
var buildNowPlayingSnapshot = (input) => {
  const { track, playback } = input;
  if (!track) {
    return null;
  }
  const status = playback?.status;
  if (status !== "playing" && status !== "paused") {
    return null;
  }
  const isPlaying = status === "playing";
  const title = clampText(text(track.title) || "Unknown title");
  const artist = clampText(formatTrackArtists(track) || "Unknown artist");
  const album = clampText(text(track.album?.title));
  const durationFromPlayback = positiveSeconds(playback?.duration);
  const durationFromTrack = positiveSeconds(
    typeof track.durationMs === "number" ? track.durationMs / 1e3 : void 0
  );
  const durationSeconds = durationFromPlayback ?? durationFromTrack;
  const rawSeek = typeof playback?.seek === "number" && Number.isFinite(playback.seek) && playback.seek > 0 ? Math.floor(playback.seek) : 0;
  const positionSeconds = durationSeconds === void 0 ? rawSeek : Math.min(rawSeek, durationSeconds);
  const nowSeconds = typeof input.nowSeconds === "number" && Number.isFinite(input.nowSeconds) ? Math.floor(input.nowSeconds) : Math.floor(Date.now() / 1e3);
  const artworkUrl = pickTrackArtworkUrl(track);
  const trackUrl = validHttpUrl(input.trackUrl, MAX_FIELD_URL_LENGTH);
  const artistUrl = validHttpUrl(input.artistUrl, MAX_FIELD_URL_LENGTH);
  const albumUrl = validHttpUrl(input.albumUrl, MAX_FIELD_URL_LENGTH);
  const buttons = normalizePresenceButtons(input.buttons);
  return {
    title,
    artist,
    ...album ? { album } : {},
    ...artworkUrl ? { artworkUrl } : {},
    ...trackUrl ? { trackUrl } : {},
    ...artistUrl ? { artistUrl } : {},
    ...albumUrl ? { albumUrl } : {},
    ...buttons.length > 0 ? { buttons } : {},
    isPlaying,
    positionSeconds,
    ...durationSeconds !== void 0 ? { durationSeconds } : {},
    ...isPlaying ? { startedAt: nowSeconds - positionSeconds } : {}
  };
};
var sameButtons = (a, b) => {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) {
    return false;
  }
  return left.every(
    (button, index) => button.label === right[index]?.label && button.url === right[index]?.url
  );
};
var isSamePresence = (a, b, toleranceSeconds = SEEK_TOLERANCE_SECONDS) => {
  if (a.title !== b.title || a.artist !== b.artist || (a.album ?? "") !== (b.album ?? "") || (a.artworkUrl ?? "") !== (b.artworkUrl ?? "") || (a.trackUrl ?? "") !== (b.trackUrl ?? "") || (a.artistUrl ?? "") !== (b.artistUrl ?? "") || (a.albumUrl ?? "") !== (b.albumUrl ?? "") || !sameButtons(a.buttons, b.buttons) || a.isPlaying !== b.isPlaying || (a.durationSeconds ?? 0) !== (b.durationSeconds ?? 0)) {
    return false;
  }
  if (a.isPlaying) {
    if (a.startedAt !== void 0 && b.startedAt !== void 0) {
      return Math.abs(a.startedAt - b.startedAt) <= toleranceSeconds;
    }
    if (a.startedAt !== void 0 || b.startedAt !== void 0) {
      return false;
    }
  }
  return Math.abs((a.positionSeconds ?? 0) - (b.positionSeconds ?? 0)) <= toleranceSeconds;
};

// submissions/sonarium-plugin-mobile-rpc/src/discord.ts
var PLUGIN_ID = "sonarium-plugin-mobile-rpc";
var HOST_UNSUPPORTED_MESSAGE = "host build does not include Discord RPC support";
var getDiscordPresenceHost = (api) => {
  if (!api || typeof api !== "object" && typeof api !== "function") {
    return null;
  }
  const candidate = api.DiscordPresence;
  if (!candidate || typeof candidate !== "object" && typeof candidate !== "function") {
    return null;
  }
  const record = candidate;
  const getStatus = record.getStatus;
  const setNowPlaying = record.setNowPlaying;
  const clear = record.clear;
  if (typeof getStatus !== "function" || typeof setNowPlaying !== "function" || typeof clear !== "function") {
    return null;
  }
  return {
    getStatus: async () => getStatus.call(candidate),
    setNowPlaying: async (snapshot) => setNowPlaying.call(
      candidate,
      snapshot
    ),
    clear: async () => clear.call(candidate)
  };
};
var readText = (value) => {
  if (typeof value !== "string") {
    return void 0;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : void 0;
};
var readBoolean = (value) => typeof value === "boolean" ? value : void 0;
var parseDiscordPresenceStatus = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { available: false };
  }
  const record = raw;
  const status = {
    available: record.available === true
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
  if (connected !== void 0) {
    status.connected = connected;
  }
  const installed = readBoolean(record.installed);
  if (installed !== void 0) {
    status.installed = installed;
  }
  const signedIn = readBoolean(record.signedIn);
  if (signedIn !== void 0) {
    status.signedIn = signedIn;
  }
  const enabled = readBoolean(record.enabled);
  if (enabled !== void 0) {
    status.enabled = enabled;
  }
  const ownerPluginId = record.ownerPluginId;
  if (typeof ownerPluginId === "string" || ownerPluginId === null) {
    status.ownerPluginId = ownerPluginId;
  }
  const lastError = readText(record.lastError);
  if (lastError) {
    status.lastError = lastError;
  }
  return status;
};
var isDiscordPresenceOwnershipError = (error) => {
  if (!error || typeof error !== "object") {
    return false;
  }
  return error.code === "discord-presence-owned";
};
var unavailableStatusText = (status) => {
  const reason = status?.reason?.trim().replace(/[.]+$/, "");
  if (!reason || reason.toLowerCase().includes(HOST_UNSUPPORTED_MESSAGE.toLowerCase())) {
    return `Unavailable \u2014 ${HOST_UNSUPPORTED_MESSAGE}.`;
  }
  return `Unavailable \u2014 ${HOST_UNSUPPORTED_MESSAGE} (${reason}).`;
};
var appendReason = (text2, reason) => {
  const trimmed = reason?.trim().replace(/[.]+$/, "");
  if (!trimmed || text2.toLowerCase().includes(trimmed.toLowerCase())) {
    return text2;
  }
  return `${text2.replace(/[.]+$/, "")} (${trimmed}).`;
};
var discordHostStatusText = (status) => {
  if (!status || !status.available) {
    return null;
  }
  if (status.enabled === false) {
    return appendReason(
      "Unavailable \u2014 Discord Rich Presence is disabled in host",
      status.reason
    );
  }
  if (status.installed === false) {
    return appendReason("Unavailable \u2014 Discord app is not installed", status.reason);
  }
  if (status.signedIn === false) {
    return appendReason(
      "Unavailable \u2014 Discord app is not signed in",
      status.reason
    );
  }
  if (status.connected === false) {
    return appendReason("Connecting \u2014 waiting for Discord", status.reason);
  }
  return null;
};
var describeDiscordEndpoint = (hostPresent, status) => {
  if (!hostPresent) {
    return unavailableStatusText(null);
  }
  if (!status) {
    return "Checking host\u2026";
  }
  if (!status.available) {
    return unavailableStatusText(status);
  }
  const parts = [
    status.endpoint ?? "Discord Social SDK (host-managed)"
  ];
  if (status.applicationId) {
    parts.push(`app ${status.applicationId}`);
  }
  if (status.installed === false) {
    parts.push("Discord app not installed");
  }
  if (status.connected === true) {
    parts.push("connected");
  } else if (status.connected === false) {
    parts.push("not connected");
  }
  if (status.signedIn === true) {
    parts.push("signed in");
  } else if (status.signedIn === false) {
    parts.push("Discord app not signed in");
  }
  if (status.enabled === false) {
    parts.push("disabled in host");
  }
  if (status.ownerPluginId && status.ownerPluginId !== PLUGIN_ID) {
    parts.push(`owned by ${status.ownerPluginId}`);
  }
  if (status.reason) {
    parts.push(status.reason);
  }
  return parts.join(" \xB7 ");
};

// submissions/sonarium-plugin-mobile-rpc/src/links.ts
var MAX_FIELD_URL_LENGTH2 = 256;
var PRESENCE_LINK_SERVICES = [
  "musicbrainz",
  "discogs",
  "off"
];
var normalizePresenceLinkService = (value) => {
  if (typeof value !== "string") {
    return "musicbrainz";
  }
  const normalized = value.trim().toLowerCase();
  return PRESENCE_LINK_SERVICES.includes(normalized) ? normalized : "musicbrainz";
};
var clean = (value) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
var fitUrl = (url) => url.length <= MAX_FIELD_URL_LENGTH2 ? url : void 0;
var quoted = (field, value) => `${field}:${JSON.stringify(value)}`;
var musicBrainzLinks = (artist, album, title) => {
  const artistUrl = artist ? fitUrl(
    `https://musicbrainz.org/search?query=${encodeURIComponent(
      quoted("artist", artist)
    )}&type=artist`
  ) : void 0;
  const albumQuery = album && artist ? `${quoted("release", album)} AND ${quoted("artist", artist)}` : album ? quoted("release", album) : "";
  const albumUrl = albumQuery ? fitUrl(
    `https://musicbrainz.org/search?query=${encodeURIComponent(
      albumQuery
    )}&type=release`
  ) : void 0;
  const recordingQuery = title && artist ? `${quoted("recording", title)} AND ${quoted("artist", artist)}` : title ? quoted("recording", title) : "";
  const recordingUrl = recordingQuery ? fitUrl(
    `https://musicbrainz.org/search?query=${encodeURIComponent(
      recordingQuery
    )}&type=recording`
  ) : void 0;
  const trackUrl = albumUrl ?? recordingUrl;
  return {
    ...artistUrl ? { artistUrl } : {},
    ...albumUrl ? { albumUrl } : {},
    ...trackUrl ? { trackUrl } : {}
  };
};
var discogsLinks = (artist, album, title) => {
  const artistUrl = artist ? fitUrl(
    `https://www.discogs.com/search/?q=${encodeURIComponent(artist)}&type=artist`
  ) : void 0;
  const albumQuery = album ? [artist, album].filter(Boolean).join(" ") : "";
  const albumUrl = albumQuery ? fitUrl(
    `https://www.discogs.com/search/?q=${encodeURIComponent(albumQuery)}&type=release`
  ) : void 0;
  const trackQuery = [artist, title].filter(Boolean).join(" ");
  const trackUrl = albumUrl ?? (trackQuery ? fitUrl(
    `https://www.discogs.com/search/?q=${encodeURIComponent(trackQuery)}&type=release`
  ) : void 0);
  return {
    ...artistUrl ? { artistUrl } : {},
    ...albumUrl ? { albumUrl } : {},
    ...trackUrl ? { trackUrl } : {}
  };
};
var buildPresenceLinks = (track, service) => {
  if (!track || service === "off") {
    return {};
  }
  const artist = clean(formatTrackArtists(track));
  const album = clean(track.album?.title);
  const title = clean(track.title);
  if (!artist && !album && !title) {
    return {};
  }
  return service === "discogs" ? discogsLinks(artist, album, title) : musicBrainzLinks(artist, album, title);
};

// submissions/sonarium-plugin-mobile-rpc/src/providers/format.ts
var MAX_CUSTOM_STATUS_LENGTH = 128;
var truncateUnicode = (value, max = MAX_CUSTOM_STATUS_LENGTH) => {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() : value;
};
var formatCustomStatusText = (snapshot) => {
  if (!snapshot) {
    return null;
  }
  const title = snapshot.title.replace(/\s+/g, " ").trim();
  const artist = snapshot.artist.replace(/\s+/g, " ").trim();
  if (!title && !artist) {
    return null;
  }
  const body = [title, artist].filter(Boolean).join(" \u2014 ");
  const prefix = snapshot.isPlaying ? "\u{1F3A7}" : "\u23F8";
  return truncateUnicode(`${prefix} ${body}`);
};

// submissions/sonarium-plugin-mobile-rpc/src/providers/http.ts
var ProviderError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ProviderError";
  }
};
var isSuccess = (response) => {
  if (typeof response.status === "number") {
    return response.status >= 200 && response.status < 300;
  }
  return response.ok === true;
};
var safeHttpFailure = (label, status) => {
  if (status === 401 || status === 403) {
    return new ProviderError(
      `${label} rejected the session token (HTTP ${status}).`
    );
  }
  if (status === 429) {
    return new ProviderError(
      `${label} rate-limited the request (HTTP 429).`
    );
  }
  return new ProviderError(`${label} request failed (HTTP ${status}).`);
};
var callHost = async (http, label, url, init) => {
  let response;
  try {
    response = await http(url, init);
  } catch {
    throw new ProviderError(`${label} request failed (network error).`);
  }
  if (!response) {
    throw new ProviderError(`${label} request failed.`);
  }
  if (!isSuccess(response)) {
    throw safeHttpFailure(label, response.status);
  }
  return response;
};
var requestOk = async (http, label, url, init) => {
  await callHost(http, label, url, init);
};
var requestJson = async (http, label, url, init) => {
  const response = await callHost(http, label, url, init);
  try {
    if (typeof response.json === "function") {
      return await response.json();
    }
    if (typeof response.text === "function") {
      const text2 = await response.text();
      return text2 ? JSON.parse(text2) : {};
    }
  } catch {
    throw new ProviderError(`${label} returned an invalid response.`);
  }
  throw new ProviderError(`${label} returned an invalid response.`);
};

// submissions/sonarium-plugin-mobile-rpc/src/providers/custom-status.ts
var safeErrorMessage = (error) => {
  if (error instanceof ProviderError && error.message) {
    return error.message;
  }
  return "request failed.";
};
function createCustomStatusProvider(adapter, options) {
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  const http = options.http;
  const logger = options.logger;
  const onStatus = options.onStatus ?? (() => void 0);
  const log = (level, message) => {
    try {
      const fn = logger?.[level];
      if (typeof fn === "function") {
        fn(`[${adapter.id}] ${message}`);
      }
    } catch {
    }
  };
  let statusText = adapter.texts.off;
  let token = "";
  let running = false;
  let ready = false;
  let original;
  let originalLoaded = false;
  let desired = void 0;
  let applied = void 0;
  let failedTarget = void 0;
  let generation = 0;
  let timer = null;
  let timerPending = false;
  let inFlight = null;
  let lastPatchAt = Number.NEGATIVE_INFINITY;
  const emit = (text2) => {
    if (statusText === text2) {
      return;
    }
    statusText = text2;
    try {
      onStatus(text2);
    } catch {
    }
  };
  const emitError = (message) => {
    const text2 = `Error \u2014 ${message}`;
    if (text2 !== statusText) {
      log("warn", message);
    }
    emit(text2);
  };
  const resetTimer = () => {
    if (timerPending) {
      try {
        clearTimer(timer);
      } catch {
      }
      timer = null;
      timerPending = false;
    }
  };
  const needsPatch = (target) => {
    if (target === null) {
      return typeof applied === "string";
    }
    if (target === applied) {
      return false;
    }
    if (failedTarget !== void 0 && target === failedTarget) {
      return false;
    }
    return true;
  };
  const schedule = (gen) => {
    if (!running || !ready || gen !== generation || !token) {
      return;
    }
    if (timerPending || inFlight || desired === void 0) {
      return;
    }
    const target = desired;
    if (!needsPatch(target)) {
      if (target === null && !failedTarget) {
        emit(adapter.texts.ready);
      }
      return;
    }
    const wait = Math.max(
      0,
      lastPatchAt + adapter.minPatchIntervalMs - now()
    );
    if (wait > 0) {
      timerPending = true;
      timer = setTimer(() => {
        timer = null;
        timerPending = false;
        if (gen !== generation) {
          return;
        }
        void flush(gen);
      }, wait);
      return;
    }
    void flush(gen);
  };
  const flush = async (gen) => {
    if (!running || !ready || gen !== generation || inFlight || !token) {
      return;
    }
    if (desired === void 0) {
      return;
    }
    const target = desired;
    if (!needsPatch(target)) {
      return;
    }
    const actionToken = token;
    const actionOriginal = original;
    const action = (async () => {
      await Promise.resolve();
      try {
        if (target === null) {
          await adapter.restoreStatus(actionToken, actionOriginal, http);
        } else {
          await adapter.pushStatus(actionToken, target, http);
        }
        lastPatchAt = now();
        applied = target;
        failedTarget = void 0;
        if (gen !== generation) {
          return;
        }
        emit(target === null ? adapter.texts.ready : adapter.texts.active);
      } catch (error) {
        if (gen !== generation) {
          return;
        }
        failedTarget = target;
        emitError(safeErrorMessage(error));
      } finally {
        if (gen === generation) {
          inFlight = null;
          if (running && ready && desired !== void 0 && needsPatch(desired)) {
            schedule(gen);
          }
        }
      }
    })();
    inFlight = action;
    await action;
  };
  const start = async (nextToken) => {
    if (running || ready || inFlight || typeof applied === "string" || token) {
      await stop();
    }
    const gen = ++generation;
    token = nextToken.trim();
    running = false;
    ready = false;
    original = void 0;
    originalLoaded = false;
    desired = void 0;
    applied = void 0;
    failedTarget = void 0;
    lastPatchAt = Number.NEGATIVE_INFINITY;
    resetTimer();
    inFlight = null;
    if (!token) {
      emitError(adapter.missingTokenMessage);
      return;
    }
    const validation = adapter.validateToken(token);
    if (validation) {
      emitError(validation);
      return;
    }
    running = true;
    emit(adapter.texts.starting);
    try {
      const value = await adapter.fetchOriginal(token, http);
      if (gen !== generation || !running) {
        return;
      }
      original = value;
      originalLoaded = true;
      ready = true;
      emit(adapter.texts.ready);
      if (desired !== void 0 && needsPatch(desired)) {
        schedule(gen);
      }
    } catch (error) {
      if (gen !== generation) {
        return;
      }
      running = false;
      ready = false;
      emitError(safeErrorMessage(error));
    }
  };
  const setPresence = (snapshot) => {
    desired = formatCustomStatusText(snapshot);
    if (!running || !ready) {
      return;
    }
    if (desired !== failedTarget && failedTarget !== void 0) {
      failedTarget = void 0;
    }
    if (desired === null && (applied === void 0 || applied === null)) {
      if (!inFlight && !timerPending) {
        emit(adapter.texts.ready);
      }
      return;
    }
    if (failedTarget !== void 0 && desired === failedTarget) {
      return;
    }
    schedule(generation);
  };
  const stop = async () => {
    if (!running && !ready && !inFlight && typeof applied !== "string" && !token) {
      return;
    }
    const stopToken = token;
    generation += 1;
    running = false;
    ready = false;
    resetTimer();
    const pending = inFlight;
    if (pending) {
      try {
        await pending;
      } catch {
      }
    }
    inFlight = null;
    const shouldRestore = originalLoaded && typeof applied === "string";
    let restoreError;
    if (shouldRestore) {
      try {
        await adapter.restoreStatus(
          stopToken,
          original,
          http
        );
        applied = null;
      } catch (error) {
        restoreError = safeErrorMessage(error);
      }
    }
    token = "";
    original = void 0;
    originalLoaded = false;
    desired = void 0;
    applied = void 0;
    failedTarget = void 0;
    lastPatchAt = Number.NEGATIVE_INFINITY;
    if (restoreError) {
      emitError(restoreError);
    } else {
      emit(adapter.texts.off);
    }
  };
  return {
    id: adapter.id,
    label: adapter.label,
    start,
    setPresence,
    stop,
    getStatusText: () => statusText
  };
}

// submissions/sonarium-plugin-mobile-rpc/src/providers/fluxer.ts
var FLUXER_DISCOVERY_URL = "https://fluxer.com/.well-known/fluxer";
var FLUXER_FALLBACK_API_BASE = "https://fluxer.com/api";
var cloneJson = (value) => {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
};
var normalizeCustomStatus = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return cloneJson(value);
};
var validHttpBase = (value) => {
  if (typeof value !== "string") {
    return void 0;
  }
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed || !/^https?:\/\/[^\s/?#]+[^\s]*$/i.test(trimmed)) {
    return void 0;
  }
  return trimmed;
};
var createFluxerProvider = (options) => {
  let apiBase = null;
  const resolveApiBase = async (http) => {
    if (apiBase) {
      return apiBase;
    }
    try {
      const payload = await requestJson(http, "Fluxer", FLUXER_DISCOVERY_URL, {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      const endpoints = payload && typeof payload === "object" && !Array.isArray(payload) ? payload.endpoints : void 0;
      const candidate = validHttpBase(endpoints?.api_public);
      if (candidate) {
        apiBase = candidate;
        return candidate;
      }
    } catch {
    }
    apiBase = FLUXER_FALLBACK_API_BASE;
    return apiBase;
  };
  const headers = (token, withBody = false) => ({
    Accept: "application/json",
    Authorization: token,
    ...withBody ? { "Content-Type": "application/json" } : {}
  });
  return createCustomStatusProvider(
    {
      id: "fluxer",
      label: "Fluxer",
      // 20 settings updates per 10 seconds; coalescing is handled by runtime.
      minPatchIntervalMs: 0,
      missingTokenMessage: "enter a Fluxer user session token.",
      validateToken: (token) => token.startsWith("flx_") ? void 0 : "Fluxer user session token must start with flx_.",
      fetchOriginal: async (token, http) => {
        const base = await resolveApiBase(http);
        const payload = await requestJson(
          http,
          "Fluxer",
          `${base}/v1/users/@me/settings`,
          { method: "GET", headers: headers(token) }
        );
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw new ProviderError("Fluxer returned an invalid response.");
        }
        const custom = payload.custom_status;
        return normalizeCustomStatus(custom);
      },
      pushStatus: async (token, text2, http) => {
        const base = await resolveApiBase(http);
        await requestOk(
          http,
          "Fluxer",
          `${base}/v1/users/@me/settings`,
          {
            method: "PATCH",
            headers: headers(token, true),
            body: JSON.stringify({
              custom_status: { text: text2 }
            })
          }
        );
      },
      restoreStatus: async (token, original, http) => {
        const base = await resolveApiBase(http);
        const status = original && typeof original === "object" && !Array.isArray(original) ? original : null;
        await requestOk(
          http,
          "Fluxer",
          `${base}/v1/users/@me/settings`,
          {
            method: "PATCH",
            headers: headers(token, true),
            body: JSON.stringify({ custom_status: status })
          }
        );
      },
      texts: {
        starting: "Checking Fluxer session\u2026",
        ready: "Ready \u2014 waiting for playback.",
        active: "Active \u2014 sharing custom status on Fluxer.",
        off: "Off \u2014 enable above and enter a Fluxer session token."
      }
    },
    options
  );
};

// submissions/sonarium-plugin-mobile-rpc/src/providers/stoat.ts
var STOAT_API_BASE = "https://api.stoat.chat";
var STOAT_MIN_PATCH_INTERVAL_MS = 5e3;
var createStoatProvider = (options) => createCustomStatusProvider(
  {
    id: "stoat",
    label: "Stoat",
    minPatchIntervalMs: STOAT_MIN_PATCH_INTERVAL_MS,
    missingTokenMessage: "enter a Stoat session token.",
    validateToken: () => void 0,
    fetchOriginal: async (token, http) => {
      const payload = await requestJson(
        http,
        "Stoat",
        `${STOAT_API_BASE}/users/@me`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            "X-Session-Token": token
          }
        }
      );
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new ProviderError("Stoat returned an invalid response.");
      }
      const status = payload.status;
      if (status && typeof status === "object" && !Array.isArray(status) && typeof status.text === "string") {
        const text2 = status.text;
        return text2.length > 0 ? text2 : null;
      }
      return null;
    },
    pushStatus: async (token, text2, http) => {
      await requestOk(
        http,
        "Stoat",
        `${STOAT_API_BASE}/users/@me`,
        {
          method: "PATCH",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Session-Token": token
          },
          body: JSON.stringify({ status: { text: text2 } })
        }
      );
    },
    restoreStatus: async (token, original, http) => {
      const body = typeof original === "string" && original.length > 0 ? JSON.stringify({ status: { text: original } }) : JSON.stringify({ remove: ["StatusText"] });
      await requestOk(
        http,
        "Stoat",
        `${STOAT_API_BASE}/users/@me`,
        {
          method: "PATCH",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Session-Token": token
          },
          body
        }
      );
    },
    texts: {
      starting: "Checking Stoat session\u2026",
      ready: "Ready \u2014 waiting for playback.",
      active: "Active \u2014 sharing custom status on Stoat.",
      off: "Off \u2014 enable above and enter a Stoat session token."
    }
  },
  options
);

// submissions/sonarium-plugin-mobile-rpc/src/orp.ts
var ORP_MUSIC_TYPE = "orp:music";
var ORP_SONARIUM_PROVIDER = "orp:music:sonarium";
var validHttpsUrl = (value) => {
  if (typeof value !== "string") {
    return void 0;
  }
  const candidate = value.trim();
  if (!candidate) {
    return void 0;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:" && parsed.hostname) {
      return candidate;
    }
  } catch {
  }
  return void 0;
};
var wholeSeconds = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
};
var toOrpMusicPresence = (snapshot, options = {}) => {
  if (!snapshot) {
    return null;
  }
  const trackUrl = validHttpsUrl(options.trackUrl ?? snapshot.trackUrl);
  const artistUrl = validHttpsUrl(
    options.artistUrl ?? snapshot.artistUrl
  );
  const artist = {
    name: snapshot.artist,
    ...artistUrl ? { url: artistUrl } : {}
  };
  const track = {
    name: snapshot.title,
    length: wholeSeconds(snapshot.durationSeconds),
    ...trackUrl ? { url: trackUrl } : {}
  };
  return {
    type: ORP_MUSIC_TYPE,
    provider: options.provider?.trim() || ORP_SONARIUM_PROVIDER,
    track,
    artist,
    artists: [artist],
    status: snapshot.isPlaying ? "PLAYING" : "PAUSED"
  };
};

// submissions/sonarium-plugin-mobile-rpc/src/index.ts
var SETTING_ENABLED = "enabled";
var SETTING_STATUS = "status";
var SETTING_ENDPOINT = "endpoint";
var SETTING_BUTTON_LABEL = "buttonLabel";
var SETTING_BUTTON_URL = "buttonUrl";
var SETTING_BUTTON2_LABEL = "button2Label";
var SETTING_BUTTON2_URL = "button2Url";
var SETTING_LINK_SERVICE = "linkService";
var SETTING_FLUXER_ENABLED = "fluxerEnabled";
var SETTING_FLUXER_TOKEN = "fluxerToken";
var SETTING_FLUXER_STATUS = "fluxerStatus";
var SETTING_STOAT_ENABLED = "stoatEnabled";
var SETTING_STOAT_TOKEN = "stoatToken";
var SETTING_STOAT_STATUS = "stoatStatus";
var DEFAULT_BUTTON_LABEL = "Get Sonarium";
var DEFAULT_BUTTON_URL = "https://sonariumapp.github.io/";
var FLUXER_STATUS_OFF = "Off \u2014 enable above and enter a Fluxer session token.";
var STOAT_STATUS_OFF = "Off \u2014 enable above and enter a Stoat session token.";
var PROVIDER_TOKEN_WARNING = "Uses a user session token with full account access. Stored in plugin settings as plaintext; never logged. A host vault is future work.";
var STATUS_OFF = "Off \u2014 enable above to share listening activity on Discord.";
var STATUS_DISABLED = "Off \u2014 plugin is disabled.";
var STATUS_WAITING = "Ready \u2014 waiting for playback.";
var STATUS_ACTIVE = "Active \u2014 sharing playback on Discord.";
var STATUS_PAUSED = "Paused \u2014 showing a fixed elapsed/remaining time.";
var STATUS_ERROR_PREFIX = "Error \u2014 ";
var RETRY_INTERVAL_MS = 15e3;
var SETTINGS = [
  {
    id: SETTING_ENABLED,
    title: "Share listening activity on Discord",
    description: "Shows the track playing in Sonarium as Discord Rich Presence. Off by default; requires a Sonarium Android build with host Discord RPC support.",
    category: "plugins",
    kind: "boolean",
    default: false,
    widget: { type: "toggle" }
  },
  {
    id: SETTING_STATUS,
    title: "Discord Rich Presence status",
    description: "Read-only. What the plugin last told the host and whether Discord accepted it.",
    category: "plugins",
    kind: "string",
    default: STATUS_OFF,
    widget: { type: "info" }
  },
  {
    id: SETTING_ENDPOINT,
    title: "Discord Rich Presence endpoint",
    description: "Read-only. Host-reported Discord bridge endpoint, connection state and application id.",
    category: "plugins",
    kind: "string",
    default: "Checking host\u2026",
    widget: { type: "info" }
  },
  {
    id: SETTING_BUTTON_LABEL,
    title: "Presence button label",
    description: "Label for the first link button on Discord presence (max 32 characters). Ignored when the URL is empty.",
    category: "plugins",
    kind: "string",
    default: DEFAULT_BUTTON_LABEL,
    maxLength: 32,
    widget: { type: "text", placeholder: DEFAULT_BUTTON_LABEL }
  },
  {
    id: SETTING_BUTTON_URL,
    title: "Presence button URL",
    description: "HTTPS link for the first Discord presence button. Leave empty to hide the button.",
    category: "plugins",
    kind: "string",
    default: DEFAULT_BUTTON_URL,
    maxLength: 512,
    widget: { type: "text", placeholder: DEFAULT_BUTTON_URL }
  },
  {
    id: SETTING_BUTTON2_LABEL,
    title: "Second presence button label",
    description: "Optional label for a second Discord presence button (max 32 characters).",
    category: "plugins",
    kind: "string",
    default: "",
    maxLength: 32,
    widget: { type: "text", placeholder: "Second button label (optional)" }
  },
  {
    id: SETTING_BUTTON2_URL,
    title: "Second presence button URL",
    description: "Optional HTTPS link for a second Discord presence button. Leave empty to hide the button.",
    category: "plugins",
    kind: "string",
    default: "",
    maxLength: 512,
    widget: { type: "text", placeholder: "https://\u2026 (optional)" }
  },
  {
    id: SETTING_LINK_SERVICE,
    title: "Link track pages on Discord",
    description: "Makes the song title and album artwork/text open the same album search page and the artist line open the artist search page. MusicBrainz or Discogs search URLs are built from track metadata with no API key or extra network request; links open in your browser when clicked.",
    category: "plugins",
    kind: "enum",
    options: PRESENCE_LINK_SERVICES.map((value) => ({
      value,
      label: value === "musicbrainz" ? "MusicBrainz" : value === "discogs" ? "Discogs" : "Off"
    })),
    default: "musicbrainz",
    widget: { type: "select" }
  },
  {
    id: SETTING_FLUXER_ENABLED,
    title: "Share custom status on Fluxer",
    description: "Updates your Fluxer custom status from Sonarium playback. This is a custom status, not Rich Presence. Off by default.",
    category: "plugins",
    kind: "boolean",
    default: false,
    widget: { type: "toggle" }
  },
  {
    id: SETTING_FLUXER_TOKEN,
    title: "Fluxer session token",
    description: `Fluxer user session token (starts with flx_). ${PROVIDER_TOKEN_WARNING}`,
    category: "plugins",
    kind: "string",
    default: "",
    widget: { type: "password", placeholder: "flx_\u2026" }
  },
  {
    id: SETTING_FLUXER_STATUS,
    title: "Fluxer custom status",
    description: "Read-only. Fluxer custom-status state and last safe error (never shows the token).",
    category: "plugins",
    kind: "string",
    default: FLUXER_STATUS_OFF,
    widget: { type: "info" }
  },
  {
    id: SETTING_STOAT_ENABLED,
    title: "Share custom status on Stoat",
    description: "Updates your Stoat custom status from Sonarium playback. This is a custom status, not Rich Presence. Off by default.",
    category: "plugins",
    kind: "boolean",
    default: false,
    widget: { type: "toggle" }
  },
  {
    id: SETTING_STOAT_TOKEN,
    title: "Stoat session token",
    description: `Stoat user session token. ${PROVIDER_TOKEN_WARNING}`,
    category: "plugins",
    kind: "string",
    default: "",
    widget: { type: "password", placeholder: "Session token" }
  },
  {
    id: SETTING_STOAT_STATUS,
    title: "Stoat custom status",
    description: "Read-only. Stoat custom-status state and last safe error (never shows the token).",
    category: "plugins",
    kind: "string",
    default: STOAT_STATUS_OFF,
    widget: { type: "info" }
  }
];
var errorMessage = (error) => {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (error && typeof error === "object" && typeof error.message === "string") {
    return error.message;
  }
  return String(error);
};
var createMobileRpcPlugin = (options = {}) => {
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  const providerTimers = {
    now,
    setTimer,
    clearTimer
  };
  let api = null;
  let host = null;
  let hostPresent = false;
  let hostAvailable = false;
  let hostStatus = null;
  let active = false;
  let settingOn = false;
  let sharingStarted = false;
  let phase = "off";
  let lastError = "";
  let linkService = "musicbrainz";
  let buttonLabel = DEFAULT_BUTTON_LABEL;
  let buttonUrl = DEFAULT_BUTTON_URL;
  let button2Label = "";
  let button2Url = "";
  let fluxerEnabled = false;
  let fluxerToken = "";
  let stoatEnabled = false;
  let stoatToken = "";
  const providerSlots = {
    fluxer: { provider: null, token: "", generation: 0 },
    stoat: { provider: null, token: "", generation: 0 }
  };
  let lastPresenceSnapshot = null;
  let lifecycle = 0;
  let presenceWritten = false;
  let lastSent = null;
  let lastAttempt = null;
  let lastAttemptAt = 0;
  let retryTimer = null;
  let retryTimerPending = false;
  let observedPlayback = null;
  let settingUnsubs = [];
  let watcherUnsubs = [];
  let syncRunning = null;
  let syncRequested = false;
  let publishChain = Promise.resolve();
  const diagnostics = {
    [SETTING_STATUS]: null,
    [SETTING_ENDPOINT]: null
  };
  const log = (level, message) => {
    try {
      api?.Logger?.[level]?.(`[${PLUGIN_ID}] ${message}`);
    } catch {
    }
  };
  const resetConfigSettings = () => {
    linkService = "musicbrainz";
    buttonLabel = DEFAULT_BUTTON_LABEL;
    buttonUrl = DEFAULT_BUTTON_URL;
    button2Label = "";
    button2Url = "";
    fluxerEnabled = false;
    fluxerToken = "";
    stoatEnabled = false;
    stoatToken = "";
  };
  const providerEnabled = (id) => id === "fluxer" ? fluxerEnabled : stoatEnabled;
  const providerTokenValue = (id) => id === "fluxer" ? fluxerToken : stoatToken;
  const providerOffStatus = (id) => id === "fluxer" ? FLUXER_STATUS_OFF : STOAT_STATUS_OFF;
  const providerStatusSettingId = (id) => id === "fluxer" ? SETTING_FLUXER_STATUS : SETTING_STOAT_STATUS;
  const providersWanted = () => fluxerEnabled && fluxerToken.trim().length > 0 || stoatEnabled && stoatToken.trim().length > 0;
  const getHttpFetch = () => {
    const currentApi = api;
    if (!currentApi) {
      return null;
    }
    const http = currentApi.Http;
    if (!http || typeof http.fetch !== "function") {
      return null;
    }
    const fetchFn = http.fetch;
    return (url, init) => fetchFn.call(http, url, init);
  };
  const setProviderStatus = async (id, text2) => {
    const currentApi = api;
    if (!active || !currentApi) {
      return;
    }
    try {
      await currentApi.Settings.set(providerStatusSettingId(id), text2);
    } catch (error) {
      log(
        "debug",
        `could not write the ${id} status setting: ${errorMessage(error)}`
      );
    }
  };
  const createProvider = (id) => {
    const http = getHttpFetch();
    if (!http) {
      return null;
    }
    const providerOptions = {
      http,
      ...providerTimers,
      logger: {
        debug: (message) => log("debug", message),
        info: (message) => log("info", message),
        warn: (message) => log("warn", message),
        error: (message) => log("warn", message)
      },
      onStatus: (text2) => {
        if (active) {
          void setProviderStatus(id, text2);
        }
      }
    };
    return id === "fluxer" ? createFluxerProvider(providerOptions) : createStoatProvider(providerOptions);
  };
  const readStringSetting = async (currentApi, id, fallback) => {
    try {
      const value = await currentApi.Settings.get(id);
      return typeof value === "string" ? value : fallback;
    } catch (error) {
      log("debug", `could not read the ${id} setting: ${errorMessage(error)}`);
      return fallback;
    }
  };
  const readBooleanSetting = async (currentApi, id, fallback) => {
    try {
      const value = await currentApi.Settings.get(id);
      return typeof value === "boolean" ? value : fallback;
    } catch (error) {
      log("debug", `could not read the ${id} setting: ${errorMessage(error)}`);
      return fallback;
    }
  };
  const currentButtons = () => [
    { label: buttonLabel, url: buttonUrl },
    { label: button2Label, url: button2Url }
  ];
  const computeStatusText = () => {
    if (!hostPresent) {
      return unavailableStatusText(null);
    }
    if (!hostAvailable) {
      return unavailableStatusText(hostStatus);
    }
    const hostText = discordHostStatusText(hostStatus);
    if (hostText && phase !== "active" && phase !== "paused") {
      return hostText;
    }
    if (phase === "error" && lastError) {
      return `${STATUS_ERROR_PREFIX}${lastError}`;
    }
    if (!settingOn) {
      return STATUS_OFF;
    }
    switch (phase) {
      case "active":
        return STATUS_ACTIVE;
      case "paused":
        return STATUS_PAUSED;
      case "waiting":
      case "off":
      default:
        return STATUS_WAITING;
    }
  };
  const publishDiagnostics = (force = false) => {
    publishChain = publishChain.then(async () => {
      const currentApi = api;
      if (!active || !currentApi) {
        return;
      }
      const entries = [
        [SETTING_STATUS, computeStatusText()],
        [SETTING_ENDPOINT, describeDiscordEndpoint(hostPresent, hostStatus)]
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
            "debug",
            `could not write the ${id} diagnostic: ${errorMessage(error)}`
          );
        }
      }
    }).catch(() => void 0);
    return publishChain;
  };
  const clearRetryTimer = () => {
    if (retryTimerPending) {
      try {
        clearTimer(retryTimer);
      } catch {
      }
      retryTimer = null;
      retryTimerPending = false;
    }
  };
  const scheduleRetryTimer = () => {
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
  const readHostStatus = async () => {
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
  const needsPlaybackWatchers = () => active && (settingOn && host !== null && hostAvailable || providersWanted());
  const unsubscribeWatchers = () => {
    const unsubs = watcherUnsubs;
    watcherUnsubs = [];
    for (const unsubscribe of unsubs) {
      try {
        unsubscribe();
      } catch {
      }
    }
  };
  const ensureWatchers = async () => {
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
          })
        );
        watcherUnsubs.push(
          currentApi.Queue.subscribeToCurrentItem(() => {
            if (active && needsPlaybackWatchers()) {
              void requestSync();
            }
          })
        );
      } catch (error) {
        log(
          "warn",
          `could not subscribe to playback and queue state: ${errorMessage(error)}`
        );
        unsubscribeWatchers();
        return false;
      }
    }
    return true;
  };
  const unsubscribeAll = () => {
    const unsubs = [];
    unsubs.push(...settingUnsubs);
    settingUnsubs = [];
    unsubs.push(...watcherUnsubs);
    watcherUnsubs = [];
    for (const unsubscribe of unsubs) {
      try {
        unsubscribe();
      } catch {
      }
    }
  };
  const waitForSync = async () => {
    while (syncRunning) {
      try {
        await syncRunning;
      } catch {
      }
    }
  };
  const playbackChanged = (state) => {
    const nowMs = now();
    const seek = typeof state.seek === "number" && Number.isFinite(state.seek) ? state.seek : 0;
    const duration = typeof state.duration === "number" && Number.isFinite(state.duration) && state.duration > 0 ? Math.floor(state.duration) : 0;
    const previous = observedPlayback;
    const status = String(state.status);
    observedPlayback = {
      status,
      durationSeconds: duration,
      seek,
      atMs: nowMs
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
    const elapsedSeconds = state.status === "playing" ? Math.max(0, (nowMs - previous.atMs) / 1e3) : 0;
    const expectedSeek = previous.seek + elapsedSeconds;
    return Math.abs(seek - expectedSeek) > SEEK_TOLERANCE_SECONDS;
  };
  const setError = async (error) => {
    if (isDiscordPresenceOwnershipError(error)) {
      phase = "waiting";
      await publishDiagnostics();
      return;
    }
    const message = errorMessage(error) || "Discord presence update failed.";
    if (message !== lastError) {
      lastError = message;
      log("warn", `Discord presence update failed: ${message}`);
    }
    phase = "error";
    await publishDiagnostics();
  };
  const clearPresence = async (run) => {
    const currentHost = host;
    if (!currentHost || !hostAvailable || !presenceWritten) {
      if (run === lifecycle && lastSent === null && phase !== "waiting") {
        phase = "waiting";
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
      lastError = "";
      phase = "waiting";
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
        lastError = "";
        phase = "waiting";
        await publishDiagnostics();
        return;
      }
      await setError(error);
    }
  };
  const notifyProviders = (snapshot) => {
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
  const syncOnce = async () => {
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
    let currentItem;
    let playback;
    try {
      [currentItem, playback] = await Promise.all([
        currentApi.Queue.getCurrentItem(),
        currentApi.Playback.getState()
      ]);
    } catch (error) {
      if (run !== lifecycle) {
        return;
      }
      if (discordActive) {
        await setError(error);
      } else {
        log(
          "warn",
          `could not read playback for custom status: ${errorMessage(error)}`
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
    const nowSeconds = Math.floor(now() / 1e3);
    const baseSnapshot = buildNowPlayingSnapshot({
      track: currentItem?.track,
      playback,
      nowSeconds
    });
    if (!baseSnapshot) {
      notifyProviders(null);
      if (discordNow) {
        await clearPresence(run);
      }
      return;
    }
    const links = buildPresenceLinks(currentItem?.track, linkService);
    if (run !== lifecycle || !active) {
      return;
    }
    const snapshot = buildNowPlayingSnapshot({
      track: currentItem?.track,
      playback,
      nowSeconds,
      buttons: currentButtons(),
      ...links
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
      const nextPhase = lastSent.isPlaying ? "active" : "paused";
      if (phase !== nextPhase) {
        phase = nextPhase;
        await publishDiagnostics();
      }
      return;
    }
    const nowMs = now();
    if (lastAttempt && isSamePresence(snapshot, lastAttempt) && nowMs - lastAttemptAt < RETRY_INTERVAL_MS) {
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
      lastError = "";
      phase = snapshot.isPlaying ? "active" : "paused";
      await publishDiagnostics();
    } catch (error) {
      if (run !== lifecycle) {
        return;
      }
      if (isDiscordPresenceOwnershipError(error)) {
        log(
          "info",
          "Discord presence is currently owned by another plugin; will retry."
        );
        await readHostStatus();
        if (run !== lifecycle || !active || !settingOn) {
          return;
        }
        phase = "waiting";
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
  const requestSync = () => {
    syncRequested = true;
    if (!syncRunning) {
      syncRunning = (async () => {
        try {
          while (syncRequested) {
            syncRequested = false;
            try {
              await syncOnce();
            } catch (error) {
              log("warn", `presence sync failed: ${errorMessage(error)}`);
            }
          }
        } finally {
          syncRunning = null;
        }
      })();
    }
    return syncRunning;
  };
  const refreshWatcherState = async () => {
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
  const detachProvider = (id) => {
    const slot = providerSlots[id];
    slot.generation += 1;
    const provider = slot.provider;
    slot.provider = null;
    slot.token = "";
    return provider;
  };
  const restartProvider = async (id, refreshWatchers = true) => {
    const slot = providerSlots[id];
    const generation = ++slot.generation;
    const oldProvider = slot.provider;
    slot.provider = null;
    slot.token = "";
    if (oldProvider) {
      try {
        await oldProvider.stop();
      } catch {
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
        id === "fluxer" ? "Error \u2014 enter a Fluxer user session token." : "Error \u2014 enter a Stoat session token."
      );
      if (refreshWatchers) {
        await refreshWatcherState();
      }
      return;
    }
    const provider = createProvider(id);
    if (!provider) {
      await setProviderStatus(id, "Error \u2014 host does not expose api.Http.");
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
  const startSharing = async (refreshStatus) => {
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
    lastError = "";
    phase = "waiting";
    clearRetryTimer();
    if (!await ensureWatchers()) {
      await publishDiagnostics();
      return;
    }
    await requestSync();
    await publishDiagnostics();
  };
  const stopSharing = async () => {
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
          await setError(error);
          return;
        }
      }
    }
    presenceWritten = false;
    lastSent = null;
    lastAttempt = null;
    lastError = "";
    phase = "waiting";
    if (keepWatchers) {
      await refreshWatcherState();
    } else {
      unsubscribeWatchers();
      observedPlayback = null;
    }
    await publishDiagnostics();
  };
  const onSettingChanged = async (value) => {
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
  const applyConfigSetting = (id, value) => {
    if (id === SETTING_LINK_SERVICE) {
      linkService = normalizePresenceLinkService(value);
    } else if (id === SETTING_BUTTON_LABEL) {
      buttonLabel = typeof value === "string" ? value : "";
    } else if (id === SETTING_BUTTON_URL) {
      buttonUrl = typeof value === "string" ? value : "";
    } else if (id === SETTING_BUTTON2_LABEL) {
      button2Label = typeof value === "string" ? value : "";
    } else if (id === SETTING_BUTTON2_URL) {
      button2Url = typeof value === "string" ? value : "";
    }
    if (active && needsPlaybackWatchers()) {
      void requestSync();
    }
  };
  const applyProviderSetting = (id, key, value) => {
    if (id === "fluxer") {
      if (key === "enabled") {
        fluxerEnabled = value === true;
      } else {
        fluxerToken = typeof value === "string" ? value : "";
      }
    } else if (key === "enabled") {
      stoatEnabled = value === true;
    } else {
      stoatToken = typeof value === "string" ? value : "";
    }
    void restartProvider(id).catch(() => {
      log("warn", `could not update the ${id} custom status provider.`);
    });
  };
  const cleanup = async () => {
    clearRetryTimer();
    if (!api && !active) {
      return;
    }
    const currentApi = api;
    const wasActive = active;
    const wasSharing = sharingStarted || presenceWritten;
    const currentHost = host;
    const couldClear = currentHost !== null && hostAvailable;
    const providers = [];
    for (const id of ["fluxer", "stoat"]) {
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
    await publishChain;
    await waitForSync();
    if (wasSharing && couldClear && currentHost) {
      try {
        await currentHost.clear();
      } catch (error) {
        if (!isDiscordPresenceOwnershipError(error)) {
          log(
            "warn",
            `could not clear Discord presence while disabling: ${errorMessage(error)}`
          );
        }
      }
    }
    for (const provider of providers) {
      try {
        await provider.stop();
      } catch {
      }
    }
    if (currentApi && wasActive) {
      try {
        if (diagnostics[SETTING_STATUS] !== STATUS_DISABLED) {
          diagnostics[SETTING_STATUS] = STATUS_DISABLED;
          await currentApi.Settings.set(SETTING_STATUS, STATUS_DISABLED);
        }
      } catch {
      }
      for (const settingId of [SETTING_FLUXER_STATUS, SETTING_STOAT_STATUS]) {
        try {
          await currentApi.Settings.set(settingId, STATUS_DISABLED);
        } catch {
        }
      }
      log("info", "Sonarium Mobile RPC plugin disabled");
    }
    api = null;
    host = null;
    hostPresent = false;
    hostAvailable = false;
    hostStatus = null;
    settingOn = false;
    phase = "off";
    lastError = "";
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
  const onEnable = async (nextApi) => {
    clearRetryTimer();
    api = nextApi;
    active = true;
    settingOn = false;
    sharingStarted = false;
    phase = "off";
    lastError = "";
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
    for (const id of ["fluxer", "stoat"]) {
      providerSlots[id].generation += 1;
      providerSlots[id].provider = null;
      providerSlots[id].token = "";
    }
    resetConfigSettings();
    diagnostics[SETTING_STATUS] = null;
    diagnostics[SETTING_ENDPOINT] = null;
    try {
      await nextApi.Settings.register(SETTINGS);
    } catch (error) {
      log("warn", `could not register settings: ${errorMessage(error)}`);
    }
    await readHostStatus();
    let enabled = false;
    try {
      enabled = await nextApi.Settings.get(SETTING_ENABLED) === true;
    } catch (error) {
      log("warn", `could not read the enabled setting: ${errorMessage(error)}`);
    }
    if (!active) {
      return;
    }
    settingOn = enabled;
    linkService = normalizePresenceLinkService(
      await readStringSetting(nextApi, SETTING_LINK_SERVICE, "musicbrainz")
    );
    buttonLabel = await readStringSetting(
      nextApi,
      SETTING_BUTTON_LABEL,
      DEFAULT_BUTTON_LABEL
    );
    buttonUrl = await readStringSetting(
      nextApi,
      SETTING_BUTTON_URL,
      DEFAULT_BUTTON_URL
    );
    button2Label = await readStringSetting(
      nextApi,
      SETTING_BUTTON2_LABEL,
      ""
    );
    button2Url = await readStringSetting(nextApi, SETTING_BUTTON2_URL, "");
    fluxerEnabled = await readBooleanSetting(
      nextApi,
      SETTING_FLUXER_ENABLED,
      false
    );
    fluxerToken = await readStringSetting(nextApi, SETTING_FLUXER_TOKEN, "");
    stoatEnabled = await readBooleanSetting(
      nextApi,
      SETTING_STOAT_ENABLED,
      false
    );
    stoatToken = await readStringSetting(nextApi, SETTING_STOAT_TOKEN, "");
    if (!active) {
      return;
    }
    const subscribeSetting = (id, listener) => {
      try {
        settingUnsubs.push(
          nextApi.Settings.subscribe(
            id,
            (value) => listener(value)
          )
        );
      } catch (error) {
        log("warn", `could not watch the ${id} setting: ${errorMessage(error)}`);
      }
    };
    subscribeSetting(SETTING_ENABLED, (value) => {
      void onSettingChanged(value).catch(
        (error) => log(
          "warn",
          `could not apply the enabled setting: ${errorMessage(error)}`
        )
      );
    });
    for (const id of [
      SETTING_LINK_SERVICE,
      SETTING_BUTTON_LABEL,
      SETTING_BUTTON_URL,
      SETTING_BUTTON2_LABEL,
      SETTING_BUTTON2_URL
    ]) {
      subscribeSetting(id, (value) => applyConfigSetting(id, value));
    }
    subscribeSetting(
      SETTING_FLUXER_ENABLED,
      (value) => applyProviderSetting("fluxer", "enabled", value)
    );
    subscribeSetting(
      SETTING_FLUXER_TOKEN,
      (value) => applyProviderSetting("fluxer", "token", value)
    );
    subscribeSetting(
      SETTING_STOAT_ENABLED,
      (value) => applyProviderSetting("stoat", "enabled", value)
    );
    subscribeSetting(
      SETTING_STOAT_TOKEN,
      (value) => applyProviderSetting("stoat", "token", value)
    );
    await restartProvider("fluxer", false);
    await restartProvider("stoat", false);
    if (!active) {
      return;
    }
    if (settingOn) {
      await startSharing(false);
    } else {
      await publishDiagnostics(true);
      await refreshWatcherState();
    }
    log("info", "Sonarium Mobile RPC plugin enabled");
  };
  return {
    onEnable,
    onDisable: cleanup,
    onUnload: cleanup
  };
};
var plugin = createMobileRpcPlugin();
var index_default = plugin;
