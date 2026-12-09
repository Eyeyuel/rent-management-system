import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DetailedAccrualReport } from '@rent/shared-types';
import { vi } from 'vitest';
import { AppProviders } from '../app/AppProviders.tsx';
import { reportsService } from '../services/reports.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { DetailedAccrualReportPage } from './DetailedAccrualReportPage.tsx';

const SAMPLE_ACCRUAL_REPORT: DetailedAccrualReport = {
  generatedAt: '2026-12-06T08:00:00.000Z',
  asOfDate: '2026-12-04',
  selectedBuildingId: null,
  selectedFloor: null,
  litigationScope: 'all',
  minDaysOverdue: 0,
  includeServiceChargeInAccrual: false,
  capAccrualAtUnpaidTotal: true,
  calendarMode: 'ec',
  sortBy: 'daysOverdueDesc',
  availableBuildings: [{ id: 'b-1', code: 'NEGA', name: 'Nega City Mall' }],
  availableFloors: [1, 2],
  buildings: [
    {
      buildingId: 'b-1',
      buildingName: 'Nega City Mall',
      buildingCode: 'NEGA',
      rowCount: 1,
      litigationCount: 0,
      totalAreaSqm: 25,
      totalPricePerMonthCents: 3_194_749,
      totalServiceChargeCents: 0,
      totalAccrualCents: 212_983,
      totalNextInvoicesCents: 9_584_248,
      totalUnearnedCents: 9_371_265,
      rows: [
        {
          leaseId: 'l-1',
          leaseNumber: 'LSE-2026-110',
          buildingId: 'b-1',
          buildingName: 'Nega City Mall',
          buildingCode: 'NEGA',
          floor: 1,
          roomNumber: '110-c',
          tenantName: 'gashaw wondmu',
          tenantBrandName: null,
          sqmPriceCents: 127_790,
          areaSqm: 25,
          pricePerMonthCents: 3_194_749,
          monthlyRentBeforeVatCents: 2_778_043,
          vatEnabled: true,
          serviceChargeMonthlyCents: 0,
          contractStartDate: '2026-10-08T00:00:00.000Z',
          contractEndDate: '2027-10-07T00:00:00.000Z',
          daysOverdue: 2,
          accrualCents: 212_983,
          rawAccrualCents: 212_983,
          nextInvoiceMonths: 3,
          paymentDurationStart: '2026-12-02T00:00:00.000Z',
          paymentDurationEnd: '2027-03-01T00:00:00.000Z',
          nextInvoicesTotalCents: 9_584_248,
          unearnedBilledCents: 9_371_265,
          isUnderLitigation: false,
          litigationSince: null,
          litigationNotes: null,
        },
      ],
    },
  ],
  totals: {
    rowCount: 1,
    litigationCount: 0,
    totalAreaSqm: 25,
    totalPricePerMonthCents: 3_194_749,
    totalServiceChargeCents: 0,
    totalAccrualCents: 212_983,
    totalNextInvoicesCents: 9_584_248,
    totalUnearnedCents: 9_371_265,
  },
};

describe('DetailedAccrualReportPage', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAppStore.getState().setActiveBuildingId(null);
  });

  it('renders two-tier grouped accrual & Unpaid Billed Invoices columns, toggles calculation options, and triggers EN/AM/TI exports', async () => {
    const fetchSpy = vi
      .spyOn(reportsService, 'getDetailedAccrual')
      .mockResolvedValue(SAMPLE_ACCRUAL_REPORT);

    const excelSpy = vi.spyOn(reportsService, 'exportDetailedAccrualExcel').mockResolvedValue({
      filePath: '/tmp/detailed-accrual-en.xlsx',
      fileName: 'detailed-accrual-en.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: 1200,
    });
    const wordSpy = vi.spyOn(reportsService, 'exportDetailedAccrualWord').mockResolvedValue({
      filePath: '/tmp/detailed-accrual-am.docx',
      fileName: 'detailed-accrual-am.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 2400,
    });
    const pdfSpy = vi.spyOn(reportsService, 'exportDetailedAccrualPdfHtml').mockResolvedValue({
      html: '<html lang="ti"><body>Accrual</body></html>',
      defaultFileName: 'detailed-accrual-ti.pdf',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const user = userEvent.setup();
    render(
      <AppProviders queryClient={queryClient}>
        <DetailedAccrualReportPage />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('gashaw wondmu')).toBeInTheDocument();
    });

    expect(screen.getByText('Unpaid Billed Invoices')).toBeInTheDocument();
    expect(screen.getByText('110-c')).toBeInTheDocument();
    expect(screen.getByText('2 days')).toBeInTheDocument();

    // Toggle "Include Service Charge in Accrual"
    await user.click(screen.getByRole('switch', { name: /Include Service Charge in Accrual/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ includeServiceChargeInAccrual: true }),
      );
    });

    // Switch Calendar Format to G.C.
    await user.click(screen.getByRole('button', { name: 'G.C.' }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenLastCalledWith(expect.objectContaining({ calendarMode: 'gc' }));
    });

    // Export Excel (English)
    await user.click(screen.getByRole('button', { name: 'Export Excel' }));
    await user.click(await screen.findByRole('menuitem', { name: /English/i }));
    await waitFor(() => {
      expect(excelSpy).toHaveBeenCalledWith(
        expect.objectContaining({ includeServiceChargeInAccrual: true, calendarMode: 'gc' }),
        'en',
      );
    });
    expect(await screen.findByText('detailed-accrual-en.xlsx')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show in Folder' })).toBeInTheDocument();

    // Export Word (Amharic)
    await user.click(screen.getByRole('button', { name: 'Export Word' }));
    await user.click(await screen.findByRole('menuitem', { name: /አማርኛ/i }));
    await waitFor(() => {
      expect(wordSpy).toHaveBeenCalledWith(expect.any(Object), 'am');
    });

    // Export PDF (Tigrinya)
    await user.click(screen.getByRole('button', { name: 'Print PDF' }));
    await user.click(await screen.findByRole('menuitem', { name: /ትግርኛ/i }));
    await waitFor(() => {
      expect(pdfSpy).toHaveBeenCalledWith(expect.any(Object), 'ti');
    });
  });
});
