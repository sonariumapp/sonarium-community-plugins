export type HttpRequestInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

export type HttpResponseLike = {
  ok?: boolean;
  status: number;
  json?: () => Promise<unknown>;
  text?: () => Promise<string>;
};

/** Narrow shape of the host's api.Http.fetch used by status providers. */
export type HttpFetch = (
  url: string,
  init?: HttpRequestInit,
) => Promise<HttpResponseLike>;

export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderError';
  }
}

const isSuccess = (response: HttpResponseLike): boolean => {
  if (typeof response.status === 'number') {
    return response.status >= 200 && response.status < 300;
  }
  return response.ok === true;
};

const safeHttpFailure = (label: string, status: number): ProviderError => {
  if (status === 401 || status === 403) {
    return new ProviderError(
      `${label} rejected the session token (HTTP ${status}).`,
    );
  }
  if (status === 429) {
    return new ProviderError(
      `${label} rate-limited the request (HTTP 429).`,
    );
  }
  return new ProviderError(`${label} request failed (HTTP ${status}).`);
};

const callHost = async (
  http: HttpFetch,
  label: string,
  url: string,
  init: HttpRequestInit,
): Promise<HttpResponseLike> => {
  let response: HttpResponseLike | undefined;
  try {
    response = await http(url, init);
  } catch {
    // Never include the underlying error text: it is not needed and could
    // contain request details.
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

/** Performs a request that only needs a successful status (e.g. PATCH). */
export const requestOk = async (
  http: HttpFetch,
  label: string,
  url: string,
  init: HttpRequestInit,
): Promise<void> => {
  await callHost(http, label, url, init);
};

/** Performs a request and parses its JSON body, never surfacing raw bodies. */
export const requestJson = async (
  http: HttpFetch,
  label: string,
  url: string,
  init: HttpRequestInit,
): Promise<unknown> => {
  const response = await callHost(http, label, url, init);
  try {
    if (typeof response.json === 'function') {
      return await response.json();
    }
    if (typeof response.text === 'function') {
      const text = await response.text();
      return text ? JSON.parse(text) : {};
    }
  } catch {
    throw new ProviderError(`${label} returned an invalid response.`);
  }
  throw new ProviderError(`${label} returned an invalid response.`);
};
