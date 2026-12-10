import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ManagementReportsOverview } from '@rent/shared-types';
import { vi } from 'vitest';
import { AppProviders } from '../app/AppProviders.tsx';
import { reportsService } from '../services/reports.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { ManagementReportPage } from './ManagementReportPage.tsx';

const SAMPLE_MANAGEMENT_REPORT: ManagementReportsOverview = {
  generatedAt: '2026-12-06T08:00:00.000Z',
  asOfDate: '2026-12-06',
  collectedFromDate: '2026-12-01',
  collectedToDate: '2026-12-06',
  expectedMonth: '2026-12',
  selectedBuildingId: null,
  availableBuildings: [
    { id: 'b-1', code: 'NEGA', name: 'Nega City Mall' },
    { id: 'b-2', code: 'CMC', name: 'CMC Residence' },
  ],
  uncollected: {
    buildings: [
      {
        buildingId: 'b-1',
        buildingName: 'Nega City Mall',
        buildingCode: 'NEGA',
        unpaidCents: 2_586_589,
        underLitigationCents: 89_296_095,
        totalCents: 91_882_684,
        tenantCount: 2,
        litigationCount: 1,
        rows: [
          {
            leaseId: 'l-1',
            leaseNumber: 'LSE-2026-101',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: '509',
            tenantName: 'ETT Transport',
            tenantBrandName: null,
            areaSqm: 7.8,
            unitPricePerSqmWithVatCents: 110_838,
            overdueMonths: 3,
            monthlyRentBeforeVatCents: 749_736,
            monthlyRentWithVatCents: 862_196,
            daysOverdue: 28,
            isUnderLitigation: false,
            litigationSince: null,
            litigationNotes: null,
            unpaidCents: 2_586_589,
            underLitigationCents: 0,
            totalCents: 2_586_589,
          },
          {
            leaseId: 'l-2',
            leaseNumber: 'LSE-2025-002',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: '503',
            tenantName: 'Cenet Software',
            tenantBrandName: null,
            areaSqm: 64.66,
            unitPricePerSqmWithVatCents: 76_723,
            overdueMonths: 18,
            monthlyRentBeforeVatCents: 4_313_821,
            monthlyRentWithVatCents: 4_960_894,
            daysOverdue: 212,
            isUnderLitigation: true,
            litigationSince: '2026-09-01T00:00:00.000Z',
            litigationNotes: 'Legal action filed',
            unpaidCents: 0,
            underLitigationCents: 89_296_095,
            totalCents: 89_296_095,
          },
        ],
      },
    ],
    totalUnpaidCents: 2_586_589,
    totalUnderLitigationCents: 89_296_095,
    grandTotalCents: 91_882_684,
    overdueTenantCount: 2,
    litigationCount: 1,
    statusCounts: { all: 2, unpaid: 1, litigation: 1 },
  },
  collected: {
    buildings: [
      {
        buildingId: 'b-1',
        buildingName: 'Nega City Mall',
        buildingCode: 'NEGA',
        rentCollectedCents: 10_207_584,
        guaranteeCents: 3_000_000,
        totalCents: 13_207_584,
        entryCount: 2,
        rows: [
          {
            paymentId: 'pay-1',
            entryNumber: 'RCPT-2026-0010',
            leaseId: 'l-3',
            leaseNumber: 'LSE-2026-103',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: 'G-10',
            tenantName: 'Betelehem Tsegaye',
            tenantBrandName: null,
            rentCollectedCents: 10_207_584,
            guaranteeCents: 0,
            totalCents: 10_207_584,
            paidAt: '2026-12-03T10:00:00.000Z',
            depositDate: '2026-12-03T10:00:00.000Z',
            paymentMethod: 'BANK_TRANSFER',
            bankName: 'Commercial Bank of Ethiopia',
            bankOrMethodLabel: 'Commercial Bank of Ethiopia',
            referenceNumber: 'CS-01330-HO',
          },
          {
            paymentId: 'dep-1',
            entryNumber: 'DEP-2026-0001',
            leaseId: 'l-4',
            leaseNumber: 'LSE-2026-104',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: '204-A',
            tenantName: 'Dogali Technology',
            tenantBrandName: null,
            rentCollectedCents: 0,
            guaranteeCents: 3_000_000,
            totalCents: 3_000_000,
            paidAt: '2026-12-04T10:00:00.000Z',
            depositDate: '2026-12-04T10:00:00.000Z',
            paymentMethod: 'BANK_TRANSFER',
            bankName: 'Awash Bank',
            bankOrMethodLabel: 'Awash Bank',
            referenceNumber: 'DEP-1001',
          },
        ],
      },
    ],
    bankBreakdown: [
      {
        bankName: 'Commercial Bank of Ethiopia',
        paymentCount: 1,
        rentCollectedCents: 10_207_584,
        guaranteeCents: 0,
        totalCents: 10_207_584,
      },
      {
        bankName: 'Awash Bank',
        paymentCount: 1,
        rentCollectedCents: 0,
        guaranteeCents: 3_000_000,
        totalCents: 3_000_000,
      },
    ],
    totalRentCollectedCents: 10_207_584,
    totalGuaranteeCents: 3_000_000,
    grandTotalCents: 13_207_584,
    entryCount: 2,
  },
  expected: {
    buildings: [
      {
        buildingId: 'b-1',
        buildingName: 'Nega City Mall',
        buildingCode: 'NEGA',
        expectedTotalCents: 27_225_330,
        collectedCents: 10_207_584,
        remainingUncollectedCents: 17_017_746,
        collectionRatePercent: 37,
        tenantCount: 2,
        collectedCount: 1,
        rows: [
          {
            chargeId: 'chg-1',
            leaseId: 'l-5',
            leaseNumber: 'LSE-2026-105',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: 'G-05',
            tenantName: 'Ibex Printing',
            tenantBrandName: null,
            areaSqm: 23.21,
            contractStartDate: '2026-12-01T00:00:00.000Z',
            contractEndDate: '2027-12-01T00:00:00.000Z',
            lastPaymentStartDate: '2026-06-01T00:00:00.000Z',
            lastPaymentEndDate: '2026-11-30T00:00:00.000Z',
            cycleMonths: 6,
            monthlyRentBeforeVatCents: 3_945_700,
            expectedTotalCents: 27_225_330,
            collectedCents: 0,
            remainingUncollectedCents: 27_225_330,
            dueDate: '2026-12-01T00:00:00.000Z',
            status: 'OPEN',
            referenceNumber: null,
          },
          {
            chargeId: 'chg-2',
            leaseId: 'l-3',
            leaseNumber: 'LSE-2026-103',
            buildingId: 'b-1',
            buildingName: 'Nega City Mall',
            roomNumber: 'G-10',
            tenantName: 'Betelehem Tsegaye',
            tenantBrandName: null,
            areaSqm: 1,
            contractStartDate: '2026-08-08T00:00:00.000Z',
            contractEndDate: '2027-08-08T00:00:00.000Z',
            lastPaymentStartDate: '2026-08-08T00:00:00.000Z',
            lastPaymentEndDate: '2026-11-07T00:00:00.000Z',
            cycleMonths: 3,
            monthlyRentBeforeVatCents: 2_958_713,
            expectedTotalCents: 10_207_584,
            collectedCents: 10_207_584,
            remainingUncollectedCents: 0,
            dueDate: '2026-12-08T00:00:00.000Z',
            status: 'PAID',
            referenceNumber: 'CS-01330-HO',
          },
        ],
      },
    ],
    totalExpectedCents: 27_225_330,
    totalCollectedCents: 10_207_584,
    totalRemainingCents: 17_017_746,
    collectionRatePercent: 37,
    totalCount: 2,
    collectedCount: 1,
    statusCounts: { all: 2, pending: 1, collected: 1 },
  },
};

describe('ManagementReportPage (/report)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
    delete window.desktopApi;
  });

  it('renders all 3 management report tabs and triggers EN/AM/TI Excel, Word, and PDF exports', async () => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u-admin',
      username: 'admin',
      fullName: 'System Admin',
      role: 'ADMIN',
      isActive: true,
    });

    vi.spyOn(reportsService, 'getManagementReports').mockResolvedValue(SAMPLE_MANAGEMENT_REPORT);
    const excelSpy = vi.spyOn(reportsService, 'exportManagementExcel').mockResolvedValue({
      filePath: '/tmp/uncollected.xlsx',
      fileName: 'uncollected.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: 2048,
    });
    const wordSpy = vi.spyOn(reportsService, 'exportManagementWord').mockResolvedValue({
      filePath: '/tmp/collected.docx',
      fileName: 'collected.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 3072,
    });
    const pdfSpy = vi.spyOn(reportsService, 'exportManagementPdfHtml').mockResolvedValue({
      html: '<html><body>Expected</body></html>',
      defaultFileName: 'expected.pdf',
    });

    const saveExportedSpy = vi.fn().mockResolvedValue({
      filePath: '/home/admin/Documents/uncollected.xlsx',
      fileName: 'uncollected.xlsx',
      sizeBytes: 2048,
    });
    window.desktopApi = {
      getBackendConfig: vi
        .fn()
        .mockResolvedValue({ apiBaseUrl: 'http://127.0.0.1:3000', apiToken: '' }),
      selectSavePath: vi.fn().mockResolvedValue(null),
      selectOpenPath: vi.fn().mockResolvedValue(null),
      selectDirectory: vi.fn().mockResolvedValue(null),
      openPath: vi.fn().mockResolvedValue(''),
      showItemInFolder: vi.fn().mockResolvedValue(undefined),
      saveExportedFile: saveExportedSpy,
      getExportPreferences: vi.fn(),
      updateExportPreferences: vi.fn(),
      openExportFolder: vi.fn(),
      exportPdfFromHtml: vi.fn().mockResolvedValue(null),
    };

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ManagementReportPage />
      </AppProviders>,
    );

    // Tab 1: Uncollected / Accrual (1 building -> PortfolioShareStrip intentionally hidden)
    expect(await screen.findByText('ETT Transport')).toBeInTheDocument();
    expect(screen.getByText('Cenet Software')).toBeInTheDocument();
    expect(screen.getByText('Independent Scope · 2 Buildings')).toBeInTheDocument();
    expect(screen.queryByText(/Portfolio Uncollected Share/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unpaid Only (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Under Litigation (1)' })).toBeInTheDocument();

    // Collapsible building toggle
    const toggleBtn = screen.getByRole('button', { name: /Toggle Nega City Mall/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    // Export Excel in English
    await user.click(screen.getByRole('button', { name: /Export Excel/i }));
    await user.click(await screen.findByRole('menuitem', { name: /English/i }));
    await waitFor(() => {
      expect(excelSpy).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'uncollected-accrual' }),
        'en',
      );
      expect(saveExportedSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          sourcePath: '/tmp/uncollected.xlsx',
          kind: 'excel',
        }),
      );
    });
    expect(await screen.findByText(/Saved in: \/home\/admin\/Documents/i)).toBeInTheDocument();

    // Tab 2: Rent Collected + Channel Split + Deposited Bank Summary
    await user.click(screen.getByRole('tab', { name: /Rent Collected/i }));
    expect(await screen.findByText('Deposited Bank Summary')).toBeInTheDocument();
    expect(screen.getByText(/Channel & Bank Split/i)).toBeInTheDocument();
    expect(screen.getByText('Total Collected')).toBeInTheDocument();
    expect(screen.getByText('Payment Entries')).toBeInTheDocument();
    expect(screen.getAllByText('Commercial Bank of Ethiopia').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Awash Bank').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Betelehem Tsegaye')).toBeInTheDocument();
    expect(screen.getAllByText('Rent Payment').length).toBeGreaterThanOrEqual(1);

    // Export Word in Amharic
    await user.click(screen.getByRole('button', { name: /Export Word/i }));
    await user.click(await screen.findByRole('menuitem', { name: /አማርኛ/i }));
    await waitFor(() => {
      expect(wordSpy).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'rent-collected' }),
        'am',
      );
    });

    // Tab 3: Expected vs. Collected + Progress Strip
    await user.click(screen.getByRole('tab', { name: /Expected vs\. Collected/i }));
    expect(await screen.findByText('Ibex Printing')).toBeInTheDocument();
    expect(screen.getByText('2026-06-01 → 2026-11-30')).toBeInTheDocument();
    expect(screen.getByText('37%')).toBeInTheDocument();
    expect(screen.getByText(/Portfolio Collection Progress · 37% Settled/i)).toBeInTheDocument();
    expect(screen.getByText('Monthly target: 100%')).toBeInTheDocument();

    // Export PDF in Tigrinya
    await user.click(screen.getByRole('button', { name: /Print PDF/i }));
    await user.click(await screen.findByRole('menuitem', { name: /ትግርኛ/i }));
    await waitFor(() => {
      expect(pdfSpy).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'expected-vs-collected' }),
        'ti',
      );
    });
  });

  it('groups >5 buildings into Top 5 + Other in Portfolio Uncollected Share and supports Expand/Collapse All', async () => {
    const manyBuildings = Array.from({ length: 7 }, (_, idx) => ({
      id: `b-${idx + 1}`,
      code: `BLD-${idx + 1}`,
      name: `Tower ${idx + 1}`,
    }));
    const uncollectedGroups = manyBuildings.map((b, idx) => {
      const amount = (7 - idx) * 100_000;
      return {
        buildingId: b.id,
        buildingName: b.name,
        buildingCode: b.code,
        unpaidCents: amount,
        underLitigationCents: 0,
        totalCents: amount,
        tenantCount: 1,
        litigationCount: 0,
        rows: [
          {
            leaseId: `lease-${idx + 1}`,
            leaseNumber: `LSE-2026-00${idx + 1}`,
            buildingId: b.id,
            buildingName: b.name,
            roomNumber: `${idx + 1}01`,
            tenantName: `Tenant ${idx + 1}`,
            tenantBrandName: null,
            areaSqm: 50,
            unitPricePerSqmWithVatCents: 2_300,
            overdueMonths: 1,
            monthlyRentBeforeVatCents: amount,
            monthlyRentWithVatCents: amount,
            daysOverdue: 10 + idx,
            isUnderLitigation: false,
            litigationSince: null,
            litigationNotes: null,
            unpaidCents: amount,
            underLitigationCents: 0,
            totalCents: amount,
          },
        ],
      };
    });

    const multiReport: ManagementReportsOverview = {
      ...SAMPLE_MANAGEMENT_REPORT,
      availableBuildings: manyBuildings,
      uncollected: {
        buildings: uncollectedGroups,
        totalUnpaidCents: 2_800_000,
        totalUnderLitigationCents: 0,
        grandTotalCents: 2_800_000,
        overdueTenantCount: 7,
        litigationCount: 0,
        statusCounts: { all: 7, unpaid: 7, litigation: 0 },
      },
    };

    vi.spyOn(reportsService, 'getManagementReports').mockResolvedValue(multiReport);
    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ManagementReportPage />
      </AppProviders>,
    );

    expect(await screen.findByText(/Portfolio Uncollected Share/i)).toBeInTheDocument();
    expect(screen.getByText(/Tower 1 ·/)).toBeInTheDocument();
    expect(screen.getByText(/Tower 5 ·/)).toBeInTheDocument();
    expect(screen.queryByText(/Tower 6 ·/)).not.toBeInTheDocument();
    expect(screen.getByText(/Other \(2 buildings\)/i)).toBeInTheDocument();

    // >4 buildings: first 2 expanded by default, 3rd+ collapsed
    expect(screen.getByRole('button', { name: 'Toggle Tower 1' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Toggle Tower 2' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Toggle Tower 3' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await user.click(screen.getByRole('button', { name: /Expand All/i }));
    expect(screen.getByRole('button', { name: 'Toggle Tower 3' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: /Collapse All/i }));
    expect(screen.getByRole('button', { name: 'Toggle Tower 1' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
