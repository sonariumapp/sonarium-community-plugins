import type {
  HttpAPI,
  MetadataProvider,
  NuclearPlugin,
  NuclearPluginAPI,
  SearchResults,
  Stream,
  StreamCandidate,
  StreamingProvider,
  Track,
} from '@nuclearplayer/plugin-sdk';

const STREAMING_PROVIDER_ID = 'archive-org-streaming';
const METADATA_PROVIDER_ID = 'archive-org-metadata';

const SEARCH_ENDPOINT = 'https://archive.org/advancedsearch.php';
const METADATA_ENDPOINT = 'https://archive.org/metadata/';
const DOWNLOAD_ENDPOINT = 'https://archive.org/download/';
const DETAILS_ENDPOINT = 'https://archive.org/details/';
const THUMBNAIL_ENDPOINT = 'https://archive.org/services/img/';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type ArchiveSearchDoc = {
  identifier?: unknown;
  title?: unknown;
  creator?: unknown;
  year?: unknown;
};

type ArchiveSearchResponse = {
  response?: {
    numFound?: number;
    docs?: ArchiveSearchDoc[];
  };
};

type ArchiveFile = {
  name?: unknown;
  format?: unknown;
  length?: unknown;
  bitrate?: unknown;
  size?: unknown;
  private?: unknown;
  source?: unknown;
};

type ArchiveItemMetadata = {
  files?: ArchiveFile[];
  is_dark?: boolean;
  metadata?: {
    title?: unknown;
    creator?: unknown;
    year?: unknown;
    runtime?: unknown;
    mediatype?: unknown;
    'access-restricted-item'?: unknown;
  };
};

type AudioDescription = {
  mimeType: string;
  container: string;
  codec: string;
  qualityLabel: string;
};

// The SDK exposes the host response shape at runtime even when its bundled
// declaration reuses the browser Response type.
type HostResponse = {
  status: number;
  body: string;
};

const asText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

const asCreatorList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map(asText).filter((name) => name.length > 0);
  }
  const single = asText(value);
  return single ? [single] : [];
};

const clampLimit = (limit?: number): number => {
  if (!Number.isFinite(limit) || !limit || limit < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.floor(limit), MAX_LIMIT);
};

const AUDIO_EXTENSIONS = new Set([
  'flac',
  'mp3',
  'm4a',
  'mp4',
  'aac',
  'ogg',
  'oga',
  'opus',
  'wav',
  'wave',
  'aiff',
  'aif',
  'alac',
  'ape',
  'wv',
]);

const hasAudioExtension = (name: string): boolean => {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  if (!match) {
    return true;
  }
  return AUDIO_EXTENSIONS.has(match[1].toLowerCase());
};

const isPrivateFile = (file: ArchiveFile): boolean => {
  const value = file.private;
  return value === true || value === 'true' || value === '1';
};

const quoteTerm = (value: string): string =>
  `"${value.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim()}"`;

const searchQueries = (title: string, artist?: string): string[] => {
  const titleTerm = quoteTerm(title);
  const artistTerm = artist ? quoteTerm(artist) : '';
  const audioOnly = '(mediatype:audio OR mediatype:etree)';
  const queries: string[] = [];

  if (artistTerm) {
    queries.push(
      `(title:(${titleTerm}) AND creator:(${artistTerm}) AND ${audioOnly})`,
    );
  }
  queries.push(`(title:(${titleTerm}) AND ${audioOnly})`);
  if (artistTerm) {
    queries.push(`(${titleTerm} AND ${artistTerm} AND ${audioOnly})`);
  }

  return [...new Set(queries)];
};

const buildSearchUrl = (query: string, limit: number): string => {
  const params = new URLSearchParams();
  params.set('q', query);
  for (const field of ['identifier', 'title', 'creator', 'year']) {
    params.append('fl[]', field);
  }
  params.set('rows', String(limit));
  params.set('page', '1');
  params.set('output', 'json');
  return `${SEARCH_ENDPOINT}?${params.toString().replace(/\+/g, '%20')}`;
};

const requestJson = async <T>(
  http: HttpAPI,
  url: string,
): Promise<T> => {
  const response = (await http['fetch'](url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })) as unknown as HostResponse;
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`archive.org responded with HTTP ${response.status}`);
  }
  return JSON.parse(response.body) as T;
};

const searchItems = async (
  http: HttpAPI,
  title: string,
  artist: string | undefined,
  limit?: number,
): Promise<ArchiveSearchDoc[]> => {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    return [];
  }
  const rows = clampLimit(limit);

  for (const query of searchQueries(title, artist)) {
    const url = buildSearchUrl(query, rows);
    const payload = await requestJson<ArchiveSearchResponse>(http, url);
    const docs = payload.response?.docs;
    if (Array.isArray(docs) && docs.length > 0) {
      return docs.filter((doc) => asText(doc.identifier));
    }
  }

  return [];
};

const detailsUrl = (identifier: string): string =>
  `${DETAILS_ENDPOINT}${encodeURIComponent(identifier)}`;

const thumbnailUrl = (identifier: string): string =>
  `${THUMBNAIL_ENDPOINT}${encodeURIComponent(identifier)}`;

const encodePath = (name: string): string =>
  name
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

const downloadUrl = (identifier: string, name: string): string =>
  `${DOWNLOAD_ENDPOINT}${encodeURIComponent(identifier)}/${encodePath(name)}`;

const formatRank = (format: string): number => {
  const value = format.toLowerCase();
  if (value.includes('24-bit flac') || value.includes('24bit flac')) {
    return 0;
  }
  if (value.includes('flac')) {
    return 1;
  }
  if (value.includes('vbr mp3')) {
    return 2;
  }
  if (value.includes('mp3')) {
    return 3;
  }
  if (value.includes('alac')) {
    return 4;
  }
  if (value.includes('wave') || value.includes('wav')) {
    return 5;
  }
  if (value.includes('ogg') || value.includes('vorbis')) {
    return 6;
  }
  if (value.includes('opus')) {
    return 7;
  }
  if (
    value.includes('mpeg-4 audio') ||
    value.includes('mpeg4 audio') ||
    value.includes('aac') ||
    value.includes('m4a')
  ) {
    return 8;
  }
  return 99;
};

const describeAudio = (format: string, name: string): AudioDescription => {
  const value = format.toLowerCase();
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';

  if (value.includes('flac') || extension === 'flac') {
    return {
      mimeType: 'audio/flac',
      container: 'flac',
      codec: 'flac',
      qualityLabel: value.includes('24') ? '24-bit FLAC' : 'FLAC',
    };
  }
  if (value.includes('mp3') || extension === 'mp3') {
    return {
      mimeType: 'audio/mpeg',
      container: 'mp3',
      codec: 'mp3',
      qualityLabel: value.includes('vbr') ? 'VBR MP3' : 'MP3',
    };
  }
  if (value.includes('alac')) {
    return {
      mimeType: 'audio/mp4',
      container: 'm4a',
      codec: 'alac',
      qualityLabel: 'ALAC',
    };
  }
  if (value.includes('wave') || extension === 'wav') {
    return {
      mimeType: 'audio/wav',
      container: 'wav',
      codec: 'pcm',
      qualityLabel: 'WAV',
    };
  }
  if (value.includes('opus') || extension === 'opus') {
    return {
      mimeType: 'audio/ogg',
      container: 'ogg',
      codec: 'opus',
      qualityLabel: 'Opus',
    };
  }
  if (value.includes('ogg') || value.includes('vorbis') || extension === 'ogg') {
    return {
      mimeType: 'audio/ogg',
      container: 'ogg',
      codec: 'vorbis',
      qualityLabel: 'Ogg Vorbis',
    };
  }
  return {
    mimeType: 'audio/mp4',
    container: 'm4a',
    codec: 'aac',
    qualityLabel: 'AAC',
  };
};

const parseSeconds = (value: unknown): number | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }
  const text = String(value).trim();
  if (!text) {
    return undefined;
  }

  if (text.includes(':')) {
    const parts = text.split(':').map((part) => Number(part));
    if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) {
      return undefined;
    }
    const seconds = parts.reduce((total, part) => total * 60 + part, 0);
    return seconds;
  }

  const seconds = Number(text);
  return Number.isFinite(seconds) ? seconds : undefined;
};

const toDurationMs = (value: unknown): number | undefined => {
  const seconds = parseSeconds(value);
  return seconds === undefined ? undefined : Math.round(seconds * 1000);
};

const toNumber = (value: unknown): number | undefined => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};

const pickAudioFile = (
  files: ArchiveFile[],
  preferredName?: string,
): ArchiveFile | undefined => {
  const audioFiles = files
    .filter((file) => asText(file.name).length > 0)
    .filter((file) => hasAudioExtension(asText(file.name)))
    .filter((file) => !isPrivateFile(file))
    .filter((file) => formatRank(asText(file.format)) < 99);

  const preferred = preferredName
    ? audioFiles.find((file) => asText(file.name) === preferredName)
    : undefined;
  if (preferred) {
    return preferred;
  }

  return audioFiles.sort((left, right) => {
    const rank =
      formatRank(asText(left.format)) - formatRank(asText(right.format));
    if (rank !== 0) {
      return rank;
    }
    return asText(left.name).localeCompare(asText(right.name));
  })[0];
};

const loadItem = async (
  http: HttpAPI,
  identifier: string,
): Promise<ArchiveItemMetadata> => {
  const payload = await requestJson<ArchiveItemMetadata>(
    http,
    `${METADATA_ENDPOINT}${encodeURIComponent(identifier)}`,
  );
  if (!payload || typeof payload !== 'object') {
    throw new Error(`No metadata returned for archive.org item ${identifier}`);
  }
  if (payload.is_dark) {
    throw new Error(`archive.org item ${identifier} is not available`);
  }
  return payload;
};

const resolveStream = async (
  http: HttpAPI,
  identifier: string,
): Promise<Stream> => {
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
  const durationMs =
    toDurationMs(file.length) ?? toDurationMs(item.metadata?.runtime);

  return {
    url,
    protocol: 'https',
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
      url,
    },
  };
};

const candidateForDoc = (doc: ArchiveSearchDoc): StreamCandidate => {
  const identifier = asText(doc.identifier);
  const title = asText(doc.title) || identifier;

  return {
    id: identifier,
    title,
    thumbnail: thumbnailUrl(identifier),
    source: {
      provider: STREAMING_PROVIDER_ID,
      id: identifier,
      url: detailsUrl(identifier),
    },
    failed: false,
  };
};

const itemYear = (doc: ArchiveSearchDoc): string => asText(doc.year);

const trackForDoc = (doc: ArchiveSearchDoc): Track => {
  const identifier = asText(doc.identifier);
  const title = asText(doc.title) || identifier;
  const creators = asCreatorList(doc.creator);
  const artists = (creators.length > 0 ? creators : ['Unknown artist']).map(
    (name) => ({
      name,
      roles: ['main'],
      source: {
        provider: METADATA_PROVIDER_ID,
        id: `artist:${name}`,
      },
    }),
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
            purpose: 'thumbnail',
            source: { provider: METADATA_PROVIDER_ID, id: identifier },
          },
        ],
      },
      source: {
        provider: METADATA_PROVIDER_ID,
        id: identifier,
        url: detailsUrl(identifier),
      },
    },
    artwork: {
      items: [
        {
          url: thumbnailUrl(identifier),
          purpose: 'thumbnail',
          source: { provider: METADATA_PROVIDER_ID, id: identifier },
        },
      ],
    },
    tags: ['archive.org', asText(itemYear(doc))].filter(
      (tag) => tag.length > 0,
    ),
    source: {
      provider: METADATA_PROVIDER_ID,
      id: identifier,
      url: detailsUrl(identifier),
    },
    streamCandidates: [candidateForDoc(doc)],
  };
};

const createStreamingProvider = (api: NuclearPluginAPI): StreamingProvider => ({
  id: STREAMING_PROVIDER_ID,
  kind: 'streaming',
  name: 'Internet Archive',
  async searchForTrack(artist, title, album) {
    const docs = await searchItems(
      api.Http,
      title,
      artist,
      DEFAULT_LIMIT,
    );
    return docs.map(candidateForDoc);
  },
  async searchForTrackV2(track: Track) {
    const artist = track.artists?.[0]?.name;
    const docs = await searchItems(
      api.Http,
      track.title,
      artist,
      DEFAULT_LIMIT,
    );
    return docs.map(candidateForDoc);
  },
  async getStreamUrl(candidateId) {
    return resolveStream(api.Http, candidateId);
  },
  async getStreamUrlV2(candidate) {
    return resolveStream(api.Http, candidate.id);
  },
});

const createMetadataProvider = (api: NuclearPluginAPI): MetadataProvider => ({
  id: METADATA_PROVIDER_ID,
  kind: 'metadata',
  name: 'Internet Archive',
  streamingProviderId: STREAMING_PROVIDER_ID,
  searchCapabilities: ['tracks', 'unified'],
  async searchTracks(params) {
    const docs = await searchItems(api.Http, params.query, undefined, params.limit);
    return docs.map(trackForDoc);
  },
  async search(params): Promise<SearchResults> {
    if (params.types && !params.types.includes('tracks')) {
      return {};
    }
    const docs = await searchItems(api.Http, params.query, undefined, params.limit);
    return { tracks: docs.map(trackForDoc) };
  },
});

const plugin: NuclearPlugin = {
  onEnable(api: NuclearPluginAPI) {
    api.Providers.register(createStreamingProvider(api));
    api.Providers.register(createMetadataProvider(api));
    api.Logger.info('Internet Archive providers enabled');
  },

  onDisable(api: NuclearPluginAPI) {
    api.Providers.unregister(STREAMING_PROVIDER_ID);
    api.Providers.unregister(METADATA_PROVIDER_ID);
    api.Logger.info('Internet Archive providers disabled');
  },
};

export default plugin;
