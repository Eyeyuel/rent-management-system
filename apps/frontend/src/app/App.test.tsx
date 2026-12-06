import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from './AppProviders.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { SystemHealthPage } from '../pages/SystemHealthPage.tsx';
import { resetApiClientCache } from '../services/api-client.ts';
import { healthService } from '../services/health.service.ts';
import { reportsService } from '../services/reports.service.ts';

describe('Frontend Foundation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetApiClientCache();
  });

  it('renders AppShell and live SystemHealthPage data', async () => {
    vi.spyOn(healthService, 'getHealth').mockResolvedValue({
      status: 'ok',
      timestamp: '2026-11-30T10:00:00.000Z',
      uptimeSeconds: 12,
      database: 'not_configured',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <AppProviders queryClient={queryClient}>
        <AppShell>
          <SystemHealthPage />
        </AppShell>
      </AppProviders>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'System Status' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API: OK')).toBeInTheDocument();
    });
    expect(screen.getByText('DB: not_configured')).toBeInTheDocument();
  });

  it('cycles theme preference and updates meta color-scheme', async () => {
    vi.spyOn(healthService, 'getHealth').mockResolvedValue({
      status: 'ok',
      timestamp: '2026-11-30T10:00:00.000Z',
      uptimeSeconds: 1,
      database: 'not_configured',
    });

    const meta = document.createElement('meta');
    meta.name = 'color-scheme';
    meta.content = 'light dark';
    document.head.appendChild(meta);

    try {
      const user = userEvent.setup();
      render(
        <AppProviders>
          <AppShell>
            <SystemHealthPage />
          </AppShell>
        </AppProviders>,
      );

      const toggleBtn = screen.getByRole('button', {
        name: /Theme: System/i,
      });
      await user.click(toggleBtn);
      expect(meta.getAttribute('content')).toBe('light');

      await user.click(screen.getByRole('button', { name: /Theme: Light/i }));
      expect(meta.getAttribute('content')).toBe('dark');
    } finally {
      meta.remove();
    }
  });

  it('exports sample Excel and PDF documents and invokes local file open', async () => {
    vi.spyOn(healthService, 'getHealth').mockResolvedValue({
      status: 'ok',
      timestamp: '2026-11-30T10:00:00.000Z',
      uptimeSeconds: 5,
      database: 'connected',
    });
    vi.spyOn(reportsService, 'exportSampleExcel').mockResolvedValue({
      filePath: '/tmp/exports/sample.xlsx',
      fileName: 'sample.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: 4096,
    });
    vi.spyOn(reportsService, 'inspectSampleExcel').mockResolvedValue({
      fileName: 'sample.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sheetNames: ['System Summary'],
      rowCount: 5,
    });
    vi.spyOn(reportsService, 'getSamplePdfHtml').mockResolvedValue({
      html: '<html><body>Sample PDF</body></html>',
      defaultFileName: 'sample-statement.pdf',
    });

    const mockExportPdf = vi.fn().mockResolvedValue({
      filePath: '/tmp/documents/sample-statement.pdf',
      fileName: 'sample-statement.pdf',
      sizeBytes: 2048,
    });
    const mockSaveExportedFile = vi.fn().mockResolvedValue({
      filePath: '/tmp/documents/sample.xlsx',
      fileName: 'sample.xlsx',
      sizeBytes: 4096,
    });
    const mockOpenPath = vi.fn().mockResolvedValue('');
    const mockShowInFolder = vi.fn().mockResolvedValue(undefined);
    window.desktopApi = {
      getBackendConfig: vi
        .fn()
        .mockResolvedValue({ apiBaseUrl: 'http://127.0.0.1:3000', apiToken: '' }),
      selectSavePath: vi.fn().mockResolvedValue(null),
      selectOpenPath: vi.fn().mockResolvedValue(null),
      selectDirectory: vi.fn().mockResolvedValue(null),
      openPath: mockOpenPath,
      showItemInFolder: mockShowInFolder,
      saveExportedFile: mockSaveExportedFile,
      getExportPreferences: vi.fn(),
      updateExportPreferences: vi.fn(),
      openExportFolder: vi.fn(),
      exportPdfFromHtml: mockExportPdf,
    };

    try {
      const user = userEvent.setup();
      render(
        <AppProviders>
          <AppShell>
            <SystemHealthPage />
          </AppShell>
        </AppProviders>,
      );

      await user.click(screen.getByRole('button', { name: /Export Sample Excel/i }));
      await waitFor(() => {
        expect(mockSaveExportedFile).toHaveBeenCalledWith({
          sourcePath: '/tmp/exports/sample.xlsx',
          defaultFileName: 'sample.xlsx',
          kind: 'excel',
          title: 'Save Excel Workbook',
        });
      });
      await waitFor(() => {
        expect(screen.getByText(/Saved: sample.xlsx/i)).toBeInTheDocument();
      });
      expect(
        screen.getByText(/Excel Inspection: sheets \[System Summary\], rows: 5/i),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Export Sample PDF/i }));
      await waitFor(() => {
        expect(mockExportPdf).toHaveBeenCalledWith({
          html: '<html><body>Sample PDF</body></html>',
          fileName: 'sample-statement.pdf',
          title: 'Save PDF Document',
        });
      });

      await user.click(screen.getByRole('button', { name: /Open Last File/i }));
      expect(mockOpenPath).toHaveBeenCalledWith('/tmp/documents/sample-statement.pdf');

      await user.click(screen.getAllByRole('button', { name: /Show in Folder/i })[0]!);
      expect(mockShowInFolder).toHaveBeenCalledWith('/tmp/documents/sample-statement.pdf');
    } finally {
      delete window.desktopApi;
    }
  });

  it('expands the Reports & Exports sidebar dropdown to show Reports Overview and Detailed Accrual', async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <AppShell>
          <SystemHealthPage />
        </AppShell>
      </AppProviders>,
    );

    const reportsMenuBtn = screen.getByRole('button', { name: /Reports & Exports/i });
    expect(reportsMenuBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(reportsMenuBtn);

    expect(reportsMenuBtn).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('link', { name: /Reports Overview/i })).toHaveAttribute(
      'href',
      '#/reports',
    );
    expect(screen.getByRole('link', { name: /Detailed Accrual/i })).toHaveAttribute(
      'href',
      '#/reports/accrual',
    );
  });
});
