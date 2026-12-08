import type { AuthTokens } from '@/types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';

const ACCESS_KEY = 'repointel_access_token';
const REFRESH_KEY = 'repointel_refresh_token';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export const tokenStorage = {
  getAccess: (): string | null => sessionStorage.getItem(ACCESS_KEY),
  getRefresh: (): string | null => sessionStorage.getItem(REFRESH_KEY),
  setTokens: (access: string, refresh: string): void => {
    sessionStorage.setItem(ACCESS_KEY, access);
    sessionStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: (): void => {
    sessionStorage.removeItem(ACCESS_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
  },
};

export function getApiBaseUrl(): string {
  const trimmed = API_BASE_URL.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/api/v1') return '/api/v1';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.pathname === '' ||
        parsed.pathname === '/' ||
        /^\/api(?:\/v\d*)?\/?$/i.test(parsed.pathname)
      ) {
        return `${parsed.origin}/api/v1`;
      }
      const cleanedPath = parsed.pathname.replace(/\/api(?:\/v\d*)?\/?$/i, '');
      return `${parsed.origin}${cleanedPath}/api/v1`;
    } catch {
      // Fall through to simple normalization
    }
  }
  if (/\/api(?:\/v\d*)?$/i.test(trimmed)) {
    return trimmed.replace(/\/api(?:\/v\d*)?$/i, '/api/v1');
  }
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

let refreshPromise: Promise<boolean> | null = null;

export async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  const refresh = tokenStorage.getRefresh();
  if (!refresh) return false;

  refreshPromise = (async () => {
    try {
      const resp = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!resp.ok) {
        tokenStorage.clear();
        return false;
      }
      const data = (await resp.json()) as AuthTokens;
      tokenStorage.setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      tokenStorage.clear();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  skipAuth?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = tokenStorage.getAccess();
  if (token && !options.skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 401 && !options.skipAuth && tokenStorage.getRefresh()) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      const newToken = tokenStorage.getAccess();
      if (newToken) {
        headers.Authorization = `Bearer ${newToken}`;
      }
      response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { detail: text };
    }
  }

  if (!response.ok) {
    const rawDetail =
      parsed && typeof parsed === 'object' && 'detail' in parsed
        ? String((parsed as { detail: unknown }).detail).trim()
        : '';
    const detail =
      rawDetail ||
      (response.status >= 500
        ? `Backend server error (${response.status}). Make sure the FastAPI backend is running on port 8000.`
        : `Request failed with status ${response.status}`);
    throw new ApiError(response.status, detail);
  }

  return parsed as T;
}
