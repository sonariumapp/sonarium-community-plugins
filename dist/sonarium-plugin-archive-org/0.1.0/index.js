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

// submissions/sonarium-plugin-archive-org/index.ts
var index_exports = {};
__export(index_exports, {
  default: () => index_default
});
module.exports = __toCommonJS(index_exports);
var STREAMING_PROVIDER_ID = "archive-org-streaming";
var METADATA_PROVIDER_ID = "archive-org-metadata";
var SEARCH_ENDPOINT = "https://archive.org/advancedsearch.php";
var METADATA_ENDPOINT = "https://archive.org/metadata/";
var DOWNLOAD_ENDPOINT = "https://archive.org/download/";
var DETAILS_ENDPOINT = "https://archive.org/details/";
var THUMBNAIL_ENDPOINT = "https://archive.org/services/img/";
var DEFAULT_LIMIT = 20;
var MAX_LIMIT = 50;
var asText = (value) => typeof value === "string" ? value.trim() : "";
var asCreatorList = (value) => {
  if (Array.isArray(value)) {
    return value.map(asText).filter((name) => name.length > 0);
  }
  const single = asText(value);
  return single ? [single] : [];
};
var clampLimit = (limit) => {
  if (!Number.isFinite(limit) || !limit || limit < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.floor(limit), MAX_LIMIT);
};
var AUDIO_EXTENSIONS = /* @__PURE__ */ new Set([
  "flac",
  "mp3",
  "m4a",
  "mp4",
  "aac",
  "ogg",
  "oga",
  "opus",
  "wav",
  "wave",
  "aiff",
  "aif",
  "alac",
  "ape",
  "wv"
]);
var hasAudioExtension = (name) => {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  if (!match) {
    return true;
  }
  return AUDIO_EXTENSIONS.has(match[1].toLowerCase());
};
var isPrivateFile = (file) => {
  const value = file.private;
  return value === true || value === "true" || value === "1";
};
var quoteTerm = (value) => `"${value.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`;
var searchQueries = (title, artist) => {
  const titleTerm = quoteTerm(title);
  const artistTerm = artist ? quoteTerm(artist) : "";
  const audioOnly = "(mediatype:audio OR mediatype:etree)";
  const queries = [];
  if (artistTerm) {
    queries.push(
      `(title:(${titleTerm}) AND creator:(${artistTerm}) AND ${audioOnly})`
    );
  }
  queries.push(`(title:(${titleTerm}) AND ${audioOnly})`);
  if (artistTerm) {
    queries.push(`(${titleTerm} AND ${artistTerm} AND ${audioOnly})`);
  }
  return [...new Set(queries)];
};
var buildSearchUrl = (query, limit) => {
  const params = new URLSearchParams();
  params.set("q", query);
  for (const field of ["identifier", "title", "creator", "year"]) {
    params.append("fl[]", field);
  }
  params.set("rows", String(limit));
  params.set("page", "1");
  params.set("output", "json");
  return `${SEARCH_ENDPOINT}?${params.toString().replace(/\+/g, "%20")}`;
};
var requestJson = async (http, url) => {
  const response = await http["fetch"](url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`archive.org responded with HTTP ${response.status}`);
  }
  return JSON.parse(response.body);
};
var searchItems = async (http, title, artist, limit) => {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    return [];
  }
  const rows = clampLimit(limit);
  for (const query of searchQueries(title, artist)) {
    const url = buildSearchUrl(query, rows);
    const payload = await requestJson(http, url);
    const docs = payload.response?.docs;
    if (Array.isArray(docs) && docs.length > 0) {
      return docs.filter((doc) => asText(doc.identifier));
    }
  }
  return [];
};
var detailsUrl = (identifier) => `${DETAILS_ENDPOINT}${encodeURIComponent(identifier)}`;
var thumbnailUrl = (identifier) => `${THUMBNAIL_ENDPOINT}${encodeURIComponent(identifier)}`;
var encodePath = (name) => name.split("/").map((segment) => encodeURIComponent(segment)).join("/");
var downloadUrl = (identifier, name) => `${DOWNLOAD_ENDPOINT}${encodeURIComponent(identifier)}/${encodePath(name)}`;
var formatRank = (format) => {
  const value = format.toLowerCase();
  if (value.includes("24-bit flac") || value.includes("24bit flac")) {
    return 0;
  }
  if (value.includes("flac")) {
    return 1;
  }
  if (value.includes("vbr mp3")) {
    return 2;
  }
  if (value.includes("mp3")) {
    return 3;
  }
  if (value.includes("alac")) {
    return 4;
  }
  if (value.includes("wave") || value.includes("wav")) {
    return 5;
  }
  if (value.includes("ogg") || value.includes("vorbis")) {
    return 6;
  }
  if (value.includes("opus")) {
    return 7;
  }
  if (value.includes("mpeg-4 audio") || value.includes("mpeg4 audio") || value.includes("aac") || value.includes("m4a")) {
    return 8;
  }
  return 99;
};
var describeAudio = (format, name) => {
  const value = format.toLowerCase();
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (value.includes("flac") || extension === "flac") {
    return {
      mimeType: "audio/flac",
      container: "flac",
      codec: "flac",
      qualityLabel: value.includes("24") ? "24-bit FLAC" : "FLAC"
    };
  }
  if (value.includes("mp3") || extension === "mp3") {
    return {
      mimeType: "audio/mpeg",
      container: "mp3",
      codec: "mp3",
      qualityLabel: value.includes("vbr") ? "VBR MP3" : "MP3"
    };
  }
  if (value.includes("alac")) {
    return {
      mimeType: "audio/mp4",
      container: "m4a",
      codec: "alac",
      qualityLabel: "ALAC"
    };
  }
  if (value.includes("wave") || extension === "wav") {
    return {
      mimeType: "audio/wav",
      container: "wav",
      codec: "pcm",
      qualityLabel: "WAV"
    };
  }
  if (value.includes("opus") || extension === "opus") {
    return {
      mimeType: "audio/ogg",
      container: "ogg",
      codec: "opus",
      qualityLabel: "Opus"
    };
  }
  if (value.includes("ogg") || value.includes("vorbis") || extension === "ogg") {
    return {
      mimeType: "audio/ogg",
      container: "ogg",
      codec: "vorbis",
      qualityLabel: "Ogg Vorbis"
    };
  }
  return {
    mimeType: "audio/mp4",
    container: "m4a",
    codec: "aac",
    qualityLabel: "AAC"
  };
};
var parseSeconds = (value) => {
  if (value === void 0 || value === null) {
    return void 0;
  }
  const text = String(value).trim();
  if (!text) {
    return void 0;
  }
  if (text.includes(":")) {
    const parts = text.split(":").map((part) => Number(part));
    if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) {
      return void 0;
    }
    const seconds2 = parts.reduce((total, part) => total * 60 + part, 0);
    return seconds2;
  }
  const seconds = Number(text);
  return Number.isFinite(seconds) ? seconds : void 0;
};
var toDurationMs = (value) => {
  const seconds = parseSeconds(value);
  return seconds === void 0 ? void 0 : Math.round(seconds * 1e3);
};
var toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : void 0;
};
var pickAudioFile = (files, preferredName) => {
  const audioFiles = files.filter((file) => asText(file.name).length > 0).filter((file) => hasAudioExtension(asText(file.name))).filter((file) => !isPrivateFile(file)).filter((file) => formatRank(asText(file.format)) < 99);
  const preferred = preferredName ? audioFiles.find((file) => asText(file.name) === preferredName) : void 0;
  if (preferred) {
    return preferred;
  }
  return audioFiles.sort((left, right) => {
    const rank = formatRank(asText(left.format)) - formatRank(asText(right.format));
    if (rank !== 0) {
      return rank;
    }
    return asText(left.name).localeCompare(asText(right.name));
  })[0];
};
var loadItem = async (http, identifier) => {
  const payload = await requestJson(
    http,
    `${METADATA_ENDPOINT}${encodeURIComponent(identifier)}`
  );
  if (!payload || typeof payload !== "object") {
    throw new Error(`No metadata returned for archive.org item ${identifier}`);
  }
  if (payload.is_dark) {
    throw new Error(`archive.org item ${identifier} is not available`);
  }
  return payload;
};
var resolveStream = async (http, identifier) => {
  const item = await loadItem(http, identifier);
  const files = Array.isArray(item.files) ? item.files : [];
  const file = pickAudioFile(files);
  if (!file) {
    throw new Error(`archive.org item ${identifier} has no public audio files`);
  }
  const name = asText(file.name);
  const format = asText(file.format);
  const audio = describeAudio(format, name);
  const url = downloadUrl(identifier, name);
  const durationMs = toDurationMs(file.length) ?? toDurationMs(item.metadata?.runtime);
  return {
    url,
    protocol: "https",
    mimeType: audio.mimeType,
    codec: audio.codec,
    container: audio.container,
    qualityLabel: audio.qualityLabel,
    bitrateKbps: toNumber(file.bitrate),
    durationMs,
    contentLengthBytes: toNumber(file.size),
    source: {
      provider: STREAMING_PROVIDER_ID,
      id: identifier,
      url
    }
  };
};
var candidateForDoc = (doc) => {
  const identifier = asText(doc.identifier);
  const title = asText(doc.title) || identifier;
  return {
    id: identifier,
    title,
    thumbnail: thumbnailUrl(identifier),
    source: {
      provider: STREAMING_PROVIDER_ID,
      id: identifier,
      url: detailsUrl(identifier)
    },
    failed: false
  };
};
var itemYear = (doc) => asText(doc.year);
var trackForDoc = (doc) => {
  const identifier = asText(doc.identifier);
  const title = asText(doc.title) || identifier;
  const creators = asCreatorList(doc.creator);
  const artists = (creators.length > 0 ? creators : ["Unknown artist"]).map(
    (name) => ({
      name,
      roles: ["main"],
      source: {
        provider: METADATA_PROVIDER_ID,
        id: `artist:${name}`
      }
    })
  );
  return {
    title,
    artists,
    album: {
      title,
      artists,
      artwork: {
        items: [
          {
            url: thumbnailUrl(identifier),
            purpose: "thumbnail",
            source: { provider: METADATA_PROVIDER_ID, id: identifier }
          }
        ]
      },
      source: {
        provider: METADATA_PROVIDER_ID,
        id: identifier,
        url: detailsUrl(identifier)
      }
    },
    artwork: {
      items: [
        {
          url: thumbnailUrl(identifier),
          purpose: "thumbnail",
          source: { provider: METADATA_PROVIDER_ID, id: identifier }
        }
      ]
    },
    tags: ["archive.org", asText(itemYear(doc))].filter(
      (tag) => tag.length > 0
    ),
    source: {
      provider: METADATA_PROVIDER_ID,
      id: identifier,
      url: detailsUrl(identifier)
    },
    streamCandidates: [candidateForDoc(doc)]
  };
};
var createStreamingProvider = (api) => ({
  id: STREAMING_PROVIDER_ID,
  kind: "streaming",
  name: "Internet Archive",
  async searchForTrack(artist, title, album) {
    const docs = await searchItems(
      api.Http,
      title,
      artist,
      DEFAULT_LIMIT
    );
    return docs.map(candidateForDoc);
  },
  async searchForTrackV2(track) {
    const artist = track.artists?.[0]?.name;
    const docs = await searchItems(
      api.Http,
      track.title,
      artist,
      DEFAULT_LIMIT
    );
    return docs.map(candidateForDoc);
  },
  async getStreamUrl(candidateId) {
    return resolveStream(api.Http, candidateId);
  },
  async getStreamUrlV2(candidate) {
    return resolveStream(api.Http, candidate.id);
  }
});
var createMetadataProvider = (api) => ({
  id: METADATA_PROVIDER_ID,
  kind: "metadata",
  name: "Internet Archive",
  streamingProviderId: STREAMING_PROVIDER_ID,
  searchCapabilities: ["tracks", "unified"],
  async searchTracks(params) {
    const docs = await searchItems(api.Http, params.query, void 0, params.limit);
    return docs.map(trackForDoc);
  },
  async search(params) {
    if (params.types && !params.types.includes("tracks")) {
      return {};
    }
    const docs = await searchItems(api.Http, params.query, void 0, params.limit);
    return { tracks: docs.map(trackForDoc) };
  }
});
var plugin = {
  onEnable(api) {
    api.Providers.register(createStreamingProvider(api));
    api.Providers.register(createMetadataProvider(api));
    api.Logger.info("Internet Archive providers enabled");
  },
  onDisable(api) {
    api.Providers.unregister(STREAMING_PROVIDER_ID);
    api.Providers.unregister(METADATA_PROVIDER_ID);
    api.Logger.info("Internet Archive providers disabled");
  }
};
var index_default = plugin;
