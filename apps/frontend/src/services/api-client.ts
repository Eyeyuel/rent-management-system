import { API_HEADERS } from '@rent/shared-config';
import type { ApiErrorResponse, DesktopApi, DesktopBackendConfig } from '@rent/shared-types';
import { useAppStore } from '../stores/app-store.ts';

declare global {
  interface Window {
    desktopApi?: DesktopApi;
  }
}

let cachedBackendConfig: DesktopBackendConfig | null = null;

async function resolveBackendConfig(): Promise<DesktopBackendConfig> {
  if (cachedBackendConfig) {
    return cachedBackendConfig;
  }

  if (typeof window !== 'undefined' && window.desktopApi) {
    cachedBackendConfig = await window.desktopApi.getBackendConfig();
    return cachedBackendConfig;
  }

  cachedBackendConfig = {
    apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:3000',
    apiToken: import.meta.env.VITE_API_TOKEN ?? '',
  };
  return cachedBackendConfig;
}

export function resetApiClientCache(): void {
  cachedBackendConfig = null;
}

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly errors?: ApiErrorResponse['errors'];

  constructor(response: ApiErrorResponse) {
    super(response.message);
    this.name = 'ApiClientError';
    this.statusCode = response.statusCode;
    this.errors = response.errors;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { apiBaseUrl, apiToken } = await resolveBackendConfig();
  const { sessionToken, language } = useAppStore.getState();

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set(API_HEADERS.locale, language);
  if (apiToken) {
    headers.set(API_HEADERS.appToken, apiToken);
  }
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }

  const normalizedBase = apiBaseUrl.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const response = await fetch(`${normalizedBase}${normalizedPath}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorBody: ApiErrorResponse = {
      statusCode: response.status,
      message: response.statusText || 'Request failed',
    };
    try {
      const parsed = (await response.json()) as Partial<ApiErrorResponse>;
      if (typeof parsed.message === 'string') {
        errorBody = {
          statusCode: parsed.statusCode ?? response.status,
          message: parsed.message,
          errors: parsed.errors,
        };
      }
    } catch {
      // Keep default error body when response is not JSON
    }
    throw new ApiClientError(errorBody);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
