import { API_HEADERS } from '@rent/shared-config';
import { vi } from 'vitest';
import { useAppStore } from '../stores/app-store.ts';
import { ApiClientError, apiRequest, resetApiClientCache } from './api-client.ts';

describe('apiRequest', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetApiClientCache();
    useAppStore.getState().setSessionToken(null);
    useAppStore.getState().setLanguage('en');
    delete window.desktopApi;
  });

  it('reads desktopApi config and sends x-app-token, x-app-locale, and Bearer headers', async () => {
    window.desktopApi = {
      getBackendConfig: vi.fn().mockResolvedValue({
        apiBaseUrl: 'http://127.0.0.1:43210',
        apiToken: 'launch-secret',
      }),
      selectSavePath: vi.fn(),
      selectOpenPath: vi.fn(),
      selectDirectory: vi.fn(),
      openPath: vi.fn(),
      showItemInFolder: vi.fn(),
      saveExportedFile: vi.fn(),
      getExportPreferences: vi.fn(),
      updateExportPreferences: vi.fn(),
      openExportFolder: vi.fn(),
      exportPdfFromHtml: vi.fn(),
    };
    useAppStore.getState().setSessionToken('user-session-jwt');
    useAppStore.getState().setLanguage('am');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const data = await apiRequest<{ status: string }>('/health');
    expect(data).toEqual({ status: 'ok' });

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('http://127.0.0.1:43210/health');
    const headers = init?.headers as Headers;
    expect(headers.get(API_HEADERS.appToken)).toBe('launch-secret');
    expect(headers.get(API_HEADERS.locale)).toBe('am');
    expect(headers.get('Authorization')).toBe('Bearer user-session-jwt');
  });

  it('throws ApiClientError with parsed backend message on error responses', async () => {
    window.desktopApi = {
      getBackendConfig: vi.fn().mockResolvedValue({
        apiBaseUrl: 'http://127.0.0.1:43210',
        apiToken: 'launch-secret',
      }),
      selectSavePath: vi.fn(),
      selectOpenPath: vi.fn(),
      selectDirectory: vi.fn(),
      openPath: vi.fn(),
      showItemInFolder: vi.fn(),
      saveExportedFile: vi.fn(),
      getExportPreferences: vi.fn(),
      updateExportPreferences: vi.fn(),
      openExportFolder: vi.fn(),
      exportPdfFromHtml: vi.fn(),
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 401, message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/health')).rejects.toMatchObject({
      name: 'ApiClientError',
      statusCode: 401,
      message: 'Unauthorized',
    } satisfies Partial<ApiClientError>);
  });
});
