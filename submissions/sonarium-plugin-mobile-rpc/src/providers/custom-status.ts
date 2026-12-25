import type { DiscordPresenceSnapshot } from '../activity';
import { formatCustomStatusText } from './format';
import { ProviderError, type HttpFetch } from './http';

export type ProviderLogger = {
  debug?(message: string): void;
  info?(message: string): void;
  warn?(message: string): void;
  error?(message: string): void;
};

export type ProviderTimers = {
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
};

export type ProviderOptions = ProviderTimers & {
  http: HttpFetch;
  logger?: ProviderLogger;
  onStatus?: (status: string) => void;
};

/** Generic status provider abstraction. Future providers (e.g. ORP) plug in here. */
export interface PresenceProvider {
  readonly id: string;
  readonly label: string;
  start(token: string): Promise<void>;
  setPresence(snapshot: DiscordPresenceSnapshot | null): void;
  stop(): Promise<void>;
  getStatusText(): string;
}

export type CustomStatusAdapter<Original> = {
  id: string;
  label: string;
  minPatchIntervalMs: number;
  missingTokenMessage: string;
  validateToken(token: string): string | undefined;
  fetchOriginal(token: string, http: HttpFetch): Promise<Original>;
  pushStatus(
    token: string,
    text: string,
    http: HttpFetch,
  ): Promise<void>;
  restoreStatus(
    token: string,
    original: Original,
    http: HttpFetch,
  ): Promise<void>;
  texts: {
    starting: string;
    ready: string;
    active: string;
    off: string;
  };
};

const safeErrorMessage = (error: unknown): string => {
  if (error instanceof ProviderError && error.message) {
    return error.message;
  }
  return 'request failed.';
};

/**
 * Shared custom-status runtime:
 * - validates the token and snapshots the current status once per session;
 * - formats snapshots as plain custom-status text (<=128 Unicode chars);
 * - coalesces updates to the latest desired text and throttles PATCH calls
 *   per provider (minPatchIntervalMs), keeping one in-flight request;
 * - restores the exact original status on playback stop, provider disable,
 *   plugin disable/unload (best-effort in-memory snapshot);
 * - never logs or returns tokens or response bodies.
 */
export function createCustomStatusProvider<Original>(
  adapter: CustomStatusAdapter<Original>,
  options: ProviderOptions,
): PresenceProvider {
  const now = options.now ?? (() => Date.now());
  const setTimer =
    options.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ??
    ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const http = options.http;
  const logger = options.logger;
  const onStatus = options.onStatus ?? (() => undefined);

  const log = (level: keyof ProviderLogger, message: string): void => {
    try {
      const fn = logger?.[level];
      if (typeof fn === 'function') {
        fn(`[${adapter.id}] ${message}`);
      }
    } catch {
      // Logging must never break status updates.
    }
  };

  let statusText = adapter.texts.off;
  let token = '';
  let running = false;
  let ready = false;
  let original: Original | undefined;
  let originalLoaded = false;
  let desired: string | null | undefined = undefined;
  /** undefined = not written by us; string = our text; null = restored original. */
  let applied: string | null | undefined = undefined;
  let failedTarget: string | null | undefined = undefined;
  let generation = 0;
  let timer: unknown = null;
  let timerPending = false;
  let inFlight: Promise<void> | null = null;
  let lastPatchAt = Number.NEGATIVE_INFINITY;

  const emit = (text: string): void => {
    if (statusText === text) {
      return;
    }
    statusText = text;
    try {
      onStatus(text);
    } catch {
      // Status callback errors are not fatal.
    }
  };

  const emitError = (message: string): void => {
    const text = `Error — ${message}`;
    if (text !== statusText) {
      log('warn', message);
    }
    emit(text);
  };

  const resetTimer = (): void => {
    if (timerPending) {
      try {
        clearTimer(timer);
      } catch {
        // Best-effort timer cleanup.
      }
      timer = null;
      timerPending = false;
    }
  };

  const needsPatch = (target: string | null): boolean => {
    if (target === null) {
      return typeof applied === 'string';
    }
    if (target === applied) {
      return false;
    }
    if (failedTarget !== undefined && target === failedTarget) {
      return false;
    }
    return true;
  };

  const schedule = (gen: number): void => {
    if (!running || !ready || gen !== generation || !token) {
      return;
    }
    if (timerPending || inFlight || desired === undefined) {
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
      lastPatchAt + adapter.minPatchIntervalMs - now(),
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

  const flush = async (gen: number): Promise<void> => {
    if (!running || !ready || gen !== generation || inFlight || !token) {
      return;
    }
    if (desired === undefined) {
      return;
    }
    const target = desired;
    if (!needsPatch(target)) {
      return;
    }
    const actionToken = token;
    const actionOriginal = original as Original;
    const action = (async () => {
      // Yield once so inFlight is assigned before any synchronous throw.
      await Promise.resolve();
      try {
        if (target === null) {
          await adapter.restoreStatus(actionToken, actionOriginal, http);
        } else {
          await adapter.pushStatus(actionToken, target, http);
        }
        lastPatchAt = now();
        applied = target;
        failedTarget = undefined;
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
          if (
            running &&
            ready &&
            desired !== undefined &&
            needsPatch(desired)
          ) {
            schedule(gen);
          }
        }
      }
    })();
    inFlight = action;
    await action;
  };

  const start = async (nextToken: string): Promise<void> => {
    if (running || ready || inFlight || typeof applied === 'string' || token) {
      await stop();
    }
    const gen = ++generation;
    token = nextToken.trim();
    running = false;
    ready = false;
    original = undefined;
    originalLoaded = false;
    desired = undefined;
    applied = undefined;
    failedTarget = undefined;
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
      if (desired !== undefined && needsPatch(desired)) {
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

  const setPresence = (snapshot: DiscordPresenceSnapshot | null): void => {
    desired = formatCustomStatusText(snapshot);
    if (!running || !ready) {
      return;
    }
    if (desired !== failedTarget && failedTarget !== undefined) {
      failedTarget = undefined;
    }
    if (desired === null && (applied === undefined || applied === null)) {
      if (!inFlight && !timerPending) {
        emit(adapter.texts.ready);
      }
      return;
    }
    if (failedTarget !== undefined && desired === failedTarget) {
      return;
    }
    schedule(generation);
  };

  const stop = async (): Promise<void> => {
    if (!running && !ready && !inFlight && typeof applied !== 'string' && !token) {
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
        // flush never rejects, but stay defensive.
      }
    }
    inFlight = null;

    const shouldRestore = originalLoaded && typeof applied === 'string';
    let restoreError: string | undefined;
    if (shouldRestore) {
      try {
        await adapter.restoreStatus(
          stopToken,
          original as Original,
          http,
        );
        applied = null;
      } catch (error) {
        restoreError = safeErrorMessage(error);
      }
    }

    token = '';
    original = undefined;
    originalLoaded = false;
    desired = undefined;
    applied = undefined;
    failedTarget = undefined;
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
    getStatusText: () => statusText,
  };
}
