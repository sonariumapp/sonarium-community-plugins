import {
  createCustomStatusProvider,
  type PresenceProvider,
  type ProviderOptions,
} from './custom-status';
import { ProviderError, requestJson, requestOk } from './http';

export const STOAT_API_BASE = 'https://api.stoat.chat';
// Stoat documents 2 PATCH /users/@me requests per 10 seconds.
export const STOAT_MIN_PATCH_INTERVAL_MS = 5_000;

/**
 * Stoat (formerly Revolt) has no Rich Presence; only custom status text.
 * This provider sends `{ status: { text } }` (omitting `presence` so the
 * online status is unchanged) with the X-Session-Token header, and restores
 * the previous text or clears it with `{ remove: ["StatusText"] }`.
 */
export const createStoatProvider = (
  options: ProviderOptions,
): PresenceProvider =>
  createCustomStatusProvider<string | null>(
    {
      id: 'stoat',
      label: 'Stoat',
      minPatchIntervalMs: STOAT_MIN_PATCH_INTERVAL_MS,
      missingTokenMessage: 'enter a Stoat session token.',
      validateToken: () => undefined,
      fetchOriginal: async (token, http) => {
        const payload = await requestJson(
          http,
          'Stoat',
          `${STOAT_API_BASE}/users/@me`,
          {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              'X-Session-Token': token,
            },
          },
        );
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new ProviderError('Stoat returned an invalid response.');
        }
        const status = (payload as { status?: unknown }).status;
        if (
          status &&
          typeof status === 'object' &&
          !Array.isArray(status) &&
          typeof (status as { text?: unknown }).text === 'string'
        ) {
          const text = (status as { text: string }).text;
          return text.length > 0 ? text : null;
        }
        return null;
      },
      pushStatus: async (token, text, http) => {
        await requestOk(
          http,
          'Stoat',
          `${STOAT_API_BASE}/users/@me`,
          {
            method: 'PATCH',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              'X-Session-Token': token,
            },
            body: JSON.stringify({ status: { text } }),
          },
        );
      },
      restoreStatus: async (token, original, http) => {
        const body =
          typeof original === 'string' && original.length > 0
            ? JSON.stringify({ status: { text: original } })
            : JSON.stringify({ remove: ['StatusText'] });
        await requestOk(
          http,
          'Stoat',
          `${STOAT_API_BASE}/users/@me`,
          {
            method: 'PATCH',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              'X-Session-Token': token,
            },
            body,
          },
        );
      },
      texts: {
        starting: 'Checking Stoat session…',
        ready: 'Ready — waiting for playback.',
        active: 'Active — sharing custom status on Stoat.',
        off: 'Off — enable above and enter a Stoat session token.',
      },
    },
    options,
  );
