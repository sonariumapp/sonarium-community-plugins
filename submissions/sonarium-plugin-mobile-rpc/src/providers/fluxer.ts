import {
  createCustomStatusProvider,
  type PresenceProvider,
  type ProviderOptions,
} from './custom-status';
import { ProviderError, requestJson, requestOk, type HttpFetch } from './http';

export const FLUXER_DISCOVERY_URL = 'https://fluxer.com/.well-known/fluxer';
export const FLUXER_FALLBACK_API_BASE = 'https://fluxer.com/api';

type FluxerCustomStatus = {
  text?: string | null;
  emoji_id?: string | null;
  emoji_name?: string | null;
  expires_at?: string | null;
};

const cloneJson = (value: unknown): unknown => {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
};

const normalizeCustomStatus = (value: unknown): unknown => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return cloneJson(value);
};

const validHttpBase = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed || !/^https?:\/\/[^\s/?#]+[^\s]*$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
};

/**
 * Fluxer has no Rich Presence/activity API; only an account-wide custom
 * status. This provider updates `custom_status.text` and leaves the online
 * `status` untouched, restoring the exact original `custom_status` snapshot
 * (or null) when playback stops / the provider is disabled.
 */
export const createFluxerProvider = (
  options: ProviderOptions,
): PresenceProvider => {
  let apiBase: string | null = null;

  const resolveApiBase = async (http: HttpFetch): Promise<string> => {
    if (apiBase) {
      return apiBase;
    }
    try {
      const payload = await requestJson(http, 'Fluxer', FLUXER_DISCOVERY_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const endpoints =
        payload && typeof payload === 'object' && !Array.isArray(payload)
          ? (payload as { endpoints?: { api_public?: unknown } }).endpoints
          : undefined;
      const candidate = validHttpBase(endpoints?.api_public);
      if (candidate) {
        apiBase = candidate;
        return candidate;
      }
    } catch {
      // Discovery is best-effort; fall back to the public Fluxer API base.
    }
    apiBase = FLUXER_FALLBACK_API_BASE;
    return apiBase;
  };

  const headers = (token: string, withBody = false) => ({
    Accept: 'application/json',
    Authorization: token,
    ...(withBody ? { 'Content-Type': 'application/json' } : {}),
  });

  return createCustomStatusProvider<unknown>(
    {
      id: 'fluxer',
      label: 'Fluxer',
      // 20 settings updates per 10 seconds; coalescing is handled by runtime.
      minPatchIntervalMs: 0,
      missingTokenMessage: 'enter a Fluxer user session token.',
      validateToken: (token) =>
        token.startsWith('flx_')
          ? undefined
          : 'Fluxer user session token must start with flx_.',
      fetchOriginal: async (token, http) => {
        const base = await resolveApiBase(http);
        const payload = await requestJson(
          http,
          'Fluxer',
          `${base}/v1/users/@me/settings`,
          { method: 'GET', headers: headers(token) },
        );
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new ProviderError('Fluxer returned an invalid response.');
        }
        const custom = (payload as { custom_status?: unknown }).custom_status;
        return normalizeCustomStatus(custom);
      },
      pushStatus: async (token, text, http) => {
        const base = await resolveApiBase(http);
        await requestOk(
          http,
          'Fluxer',
          `${base}/v1/users/@me/settings`,
          {
            method: 'PATCH',
            headers: headers(token, true),
            body: JSON.stringify({
              custom_status: { text },
            }),
          },
        );
      },
      restoreStatus: async (token, original, http) => {
        const base = await resolveApiBase(http);
        const status =
          original && typeof original === 'object' && !Array.isArray(original)
            ? (original as FluxerCustomStatus)
            : null;
        await requestOk(
          http,
          'Fluxer',
          `${base}/v1/users/@me/settings`,
          {
            method: 'PATCH',
            headers: headers(token, true),
            body: JSON.stringify({ custom_status: status }),
          },
        );
      },
      texts: {
        starting: 'Checking Fluxer session…',
        ready: 'Ready — waiting for playback.',
        active: 'Active — sharing custom status on Fluxer.',
        off: 'Off — enable above and enter a Fluxer session token.',
      },
    },
    options,
  );
};
