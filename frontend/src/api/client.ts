import type { FieldError } from './types';

/** Base URL of the API. Empty in development, where Vite proxies /api to the backend. */
const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

const TOKEN_KEY = 'ticketnest.token';

/** An error response from the API (or a network failure, with status 0). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: FieldError[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Where the JWT lives between page loads. */
export const tokenStorage = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
};

let unauthorizedHandler: (() => void) | undefined;

/** Registers what to do when a logged-in request comes back 401 (e.g. the token expired). */
export function setUnauthorizedHandler(handler: (() => void) | undefined): void {
  unauthorizedHandler = handler;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return `${API_BASE_URL}/api${path}${search ? `?${search}` : ''}`;
}

/**
 * Sends a request with the stored bearer token and returns the successful response.
 * Throws an ApiError for network failures and error responses (whose body is the API's JSON error).
 */
async function send(path: string, options: RequestOptions, accept: string): Promise<Response> {
  const token = tokenStorage.get();
  const headers: Record<string, string> = { Accept: accept };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Please check your connection.');
  }

  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler?.();
    const error = (await response.json().catch(() => undefined))?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? `Request failed (${response.status})`,
      error?.details,
    );
  }
  return response;
}

/** Calls the API and returns the parsed JSON body, or throws an ApiError. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options, 'application/json');
  if (response.status === 204) return undefined as T;
  return (await response.json().catch(() => undefined)) as T;
}

/** Fetches a file the API generates (such as a CSV export) with the user's token, or throws an ApiError. */
export async function apiDownload(path: string, accept = '*/*'): Promise<Blob> {
  const response = await send(path, {}, accept);
  return response.blob();
}
