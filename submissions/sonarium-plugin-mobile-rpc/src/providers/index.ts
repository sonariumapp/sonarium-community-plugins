export {
  createFluxerProvider,
  FLUXER_DISCOVERY_URL,
  FLUXER_FALLBACK_API_BASE,
} from './fluxer';
export {
  createStoatProvider,
  STOAT_API_BASE,
  STOAT_MIN_PATCH_INTERVAL_MS,
} from './stoat';
export {
  formatCustomStatusText,
  MAX_CUSTOM_STATUS_LENGTH,
  truncateUnicode,
} from './format';
export {
  createCustomStatusProvider,
  type CustomStatusAdapter,
  type PresenceProvider,
  type ProviderLogger,
  type ProviderOptions,
  type ProviderTimers,
} from './custom-status';
export {
  ProviderError,
  requestJson,
  requestOk,
  type HttpFetch,
  type HttpRequestInit,
  type HttpResponseLike,
} from './http';
