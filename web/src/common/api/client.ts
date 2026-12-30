import { ApiError, normalizeHttpError, normalizeNetworkError } from './errors';
import { getStoredSession } from './storage';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  skipAuth?: boolean;
  suppressUnauthorizedEvent?: boolean;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const fullPath = `${API_BASE}${normalizedPath}`;
  if (!query) {
    return fullPath;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();
  return qs ? `${fullPath}?${qs}` : fullPath;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }
  const text = await response.text();
  if (!text) {
    return undefined;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }
  return text;
}

async function executeFetch<T>(
  path: string,
  init: RequestInit,
  options: {
    query?: RequestOptions['query'];
    skipAuth?: boolean;
    suppressUnauthorizedEvent?: boolean;
  }
): Promise<T> {
  const headers = new Headers(init.headers);
  const session = options.skipAuth ? null : getStoredSession();
  if (session?.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw normalizeNetworkError(error);
  }

  const body = await parseResponseBody(response);

  if (!response.ok) {
    if (
      response.status === 401 &&
      !options.skipAuth &&
      !options.suppressUnauthorizedEvent &&
      session?.accessToken
    ) {
      onUnauthorized?.();
    }
    throw normalizeHttpError(response.status, body);
  }

  return body as T;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  let body: BodyInit | undefined;

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  try {
    return await executeFetch<T>(
      path,
      {
        method: options.method ?? 'GET',
        headers,
        body,
        signal: options.signal,
      },
      {
        query: options.query,
        skipAuth: options.skipAuth,
        suppressUnauthorizedEvent: options.suppressUnauthorizedEvent,
      }
    );
  } catch (error) {
    if (error instanceof ApiError || (error instanceof DOMException && error.name === 'AbortError')) {
      throw error;
    }
    throw normalizeNetworkError(error);
  }
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: Pick<RequestOptions, 'signal' | 'suppressUnauthorizedEvent'> = {}
): Promise<T> {
  return executeFetch<T>(
    path,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
      signal: options.signal,
    },
    {
      suppressUnauthorizedEvent: options.suppressUnauthorizedEvent,
    }
  );
}