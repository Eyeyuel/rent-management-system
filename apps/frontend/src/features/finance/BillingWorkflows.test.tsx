import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MonthlyBillingPreviewLeaseRow, OverdueChargePromptRecord } from '@rent/shared-types';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { financeService } from '../../services/finance.service.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { UtilityTemplateDialog } from '../buildings/UtilityTemplateDialog.tsx';
import { GenerateChargesDialog } from './GenerateChargesDialog.tsx';
import { LateFeeDecisionDialog } from './LateFeeDecisionDialog.tsx';

describe('Billing, VAT, Utilities & Late-Fee UI Workflows', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('previews 15% VAT on base rent, per-m² auto-calculation, and submits overrides in GenerateChargesDialog', async () => {
    const previewData: MonthlyBillingPreviewLeaseRow[] = [
      {
        leaseId: 'l-1',
        leaseNumber: 'LSE-2026-101',
        roomNumber: '305',
        roomSizeSqm: 50,
        tenantName: 'Selamawit Tekle',
        alreadyGenerated: false,
        baseRentCents: 1_000_000, // 10,000 ETB
        vatEnabled: true,
        vatRateBps: 1500,
        vatCents: 150_000, // 1,500 ETB
        withholdingRateBps: 200,
        withholdingCents: 20_000, // 200 ETB
        utilities: [
          {
            leaseUtilityConfigId: 'u-fixed',
            name: 'Fiber Internet',
            lineType: 'SERVICE_FEE',
            billingMode: 'FIXED',
            fixedAmountCents: 150_000, // 1,500 ETB
            unitLabel: null,
            unitRateCents: 0,
            lastMeterReading: null,
          },
          {
            leaseUtilityConfigId: 'u-elec',
            name: 'Electricity',
            lineType: 'UTILITY',
            billingMode: 'PER_SQM',
            fixedAmountCents: 0,
            unitLabel: 'm²',
            unitRateCents: 2_000, // 20 ETB / m²
            lastMeterReading: null,
          },
        ],
      },
    ];

    vi.spyOn(financeService, 'previewCharges').mockResolvedValue(previewData);
    const generateSpy = vi
      .spyOn(financeService, 'generateCharges')
      .mockResolvedValue({ createdCount: 1, skippedCount: 0 });
    const onGenerated = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <GenerateChargesDialog
          open
          periodMonth="2026-12"
          buildingId="b-1"
          onClose={onClose}
          onGenerated={onGenerated}
        />
      </AppProviders>,
    );

    expect(await screen.findByText(/LSE-2026-101 — Selamawit Tekle/i)).toBeInTheDocument();
    expect(screen.getByText(/Fiber Internet/i)).toBeInTheDocument();
    expect(screen.getByText('50 m²')).toBeInTheDocument();

    // Initial auto-calculation: 10,000 Base + 1,500 VAT - 200 WHT + 1,500 Internet + (50 * 20 = 1,000) Electricity = 13,800.00
    expect(screen.getAllByText(/13,800\.00/).length).toBeGreaterThanOrEqual(2);

    const rateInput = screen.getByLabelText(/Price \/ m² \(ETB\)/i);
    await user.clear(rateInput);
    await user.type(rateInput, '-5');
    expect(screen.getByText(/Must be ≥ 0/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate Monthly Invoices/i })).toBeDisabled();

    await user.clear(rateInput);
    await user.type(rateInput, '18');

    // Override breakdown: 10,000 Base + 1,500 VAT - 200 WHT + 1,500 Internet + (50 * 18 = 900) Electricity = 13,700.00
    expect(screen.getByText(/Utilities & Fees/i)).toBeInTheDocument();
    expect(screen.getAllByText(/13,700\.00/).length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: /Generate Monthly Invoices/i }));

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith({
        periodMonth: '2026-12',
        buildingId: 'b-1',
        overrides: [
          {
            leaseId: 'l-1',
            items: [
              {
                leaseUtilityConfigId: 'u-elec',
                label: 'Electricity',
                lineType: 'UTILITY',
                unitRate: 18,
              },
            ],
          },
        ],
      });
    });
  });

  it('supports quick monthly rate override across leases and missing-area fallback amount in GenerateChargesDialog', async () => {
    const previewData: MonthlyBillingPreviewLeaseRow[] = [
      {
        leaseId: 'l-1',
        leaseNumber: 'LSE-2026-101',
        roomNumber: '101',
        roomSizeSqm: 40,
        tenantName: 'Selamawit Tekle',
        alreadyGenerated: false,
        baseRentCents: 500_000,
        vatEnabled: false,
        vatRateBps: 0,
        vatCents: 0,
        withholdingRateBps: 0,
        withholdingCents: 0,
        utilities: [
          {
            leaseUtilityConfigId: 'u-1',
            name: 'Electricity',
            lineType: 'UTILITY',
            billingMode: 'PER_SQM',
            fixedAmountCents: 0,
            unitLabel: 'm²',
            unitRateCents: 2_000,
            lastMeterReading: null,
          },
        ],
      },
      {
        leaseId: 'l-2',
        leaseNumber: 'LSE-2026-102',
        roomNumber: '102',
        roomSizeSqm: null,
        tenantName: 'Dawit Tesfaye',
        alreadyGenerated: false,
        baseRentCents: 400_000,
        vatEnabled: false,
        vatRateBps: 0,
        vatCents: 0,
        withholdingRateBps: 0,
        withholdingCents: 0,
        utilities: [
          {
            leaseUtilityConfigId: 'u-2',
            name: 'Electricity',
            lineType: 'UTILITY',
            billingMode: 'PER_SQM',
            fixedAmountCents: 0,
            unitLabel: 'm²',
            unitRateCents: 2_000,
            lastMeterReading: null,
          },
        ],
      },
    ];

    vi.spyOn(financeService, 'previewCharges').mockResolvedValue(previewData);
    const generateSpy = vi
      .spyOn(financeService, 'generateCharges')
      .mockResolvedValue({ createdCount: 2, skippedCount: 0 });
    const user = userEvent.setup();

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <GenerateChargesDialog
          open
          periodMonth="2026-12"
          buildingId="b-1"
          onClose={vi.fn()}
          onGenerated={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    expect(await screen.findByText(/Quick Monthly Rate Override/i)).toBeInTheDocument();
    expect(screen.getByText(/Room size \(m²\) not set/i)).toBeInTheDocument();

    const quickRateInput = screen.getByLabelText('Electricity');
    await user.clear(quickRateInput);
    await user.type(quickRateInput, '30');
    await user.click(screen.getByRole('button', { name: /Apply to all/i }));

    // Lease 1: 5,000 Base + (40 * 30 = 1,200) Electricity = 6,200.00
    expect(screen.getByText(/6,200\.00/)).toBeInTheDocument();

    // Lease 2 (missing m²): enter 450 ETB fallback
    const fallbackInput = screen.getByLabelText(/Monthly Amount \(ETB\)/i);
    await user.type(fallbackInput, '450');

    await user.click(screen.getByRole('button', { name: /Generate Monthly Invoices/i }));

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith({
        periodMonth: '2026-12',
        buildingId: 'b-1',
        overrides: [
          {
            leaseId: 'l-1',
            items: [
              {
                leaseUtilityConfigId: 'u-1',
                label: 'Electricity',
                lineType: 'UTILITY',
                unitRate: 30,
              },
            ],
          },
          {
            leaseId: 'l-2',
            items: [
              {
                leaseUtilityConfigId: 'u-2',
                label: 'Electricity',
                lineType: 'UTILITY',
                amount: 450,
              },
            ],
          },
        ],
      });
    });
  });

  it('requires manual Admin decision to apply a custom late fee or skip in LateFeeDecisionDialog', async () => {
    const prompt: OverdueChargePromptRecord = {
      chargeId: 'ch-1',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-101',
      buildingId: 'b-1',
      buildingName: 'Bole Tower A',
      roomNumber: '305',
      tenantName: 'Selamawit Tekle',
      tenantPhone: '+251911223344',
      periodMonth: '2026-11',
      dueDate: '2026-11-05T00:00:00.000Z',
      daysOverdue: 27,
      totalAmountCents: 1_000_000,
      paidCents: 0,
      outstandingCents: 1_000_000,
      lateFeeCents: 0,
      lateFeeDecision: 'PENDING',
    };

    const applySpy = vi.spyOn(financeService, 'applyLateFee').mockResolvedValue({} as never);
    const skipSpy = vi.spyOn(financeService, 'skipLateFee').mockResolvedValue({} as never);
    const onClose = vi.fn();

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LateFeeDecisionDialog prompt={prompt} onClose={onClose} />
      </AppProviders>,
    );

    expect(screen.getByText(/27 day\(s\) overdue/i)).toBeInTheDocument();

    const applyBtn = screen.getByRole('button', { name: /Apply Late Fee/i });
    expect(applyBtn).toBeDisabled();

    await user.type(screen.getByLabelText(/Late Fee Amount \(ETB\)/i), '350');
    await user.type(screen.getByLabelText(/Note \/ Reason/i), 'Admin approved overdue penalty');
    expect(applyBtn).toBeEnabled();

    await user.click(applyBtn);

    await waitFor(() => {
      expect(applySpy).toHaveBeenCalledWith('ch-1', {
        amount: 350,
        reason: 'Admin approved overdue penalty',
      });
    });
    expect(skipSpy).not.toHaveBeenCalled();
  });

  it('configures price per m² and active-lease sync when Per m² (Area-Based) is selected in UtilityTemplateDialog', async () => {
    const createSpy = vi.spyOn(buildingsService, 'createUtility').mockResolvedValue({
      id: 'util-1',
      buildingId: 'b-1',
      name: 'Electricity',
      lineType: 'UTILITY',
      billingMode: 'PER_SQM',
      defaultAmountCents: 0,
      unitLabel: 'm²',
      unitRateCents: 2_500,
      isActive: true,
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
    });

    const onClose = vi.fn();
    const onSaved = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <UtilityTemplateDialog
          open
          buildingId="b-1"
          editingUtility={null}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppProviders>,
    );

    expect(screen.getByLabelText(/Default Monthly Amount \(ETB\)/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Utility \/ Fee Name/i), 'Electricity');
    await user.click(screen.getByRole('combobox', { name: /Billing Method/i }));
    await user.click(screen.getByRole('option', { name: /Per m²/i }));

    expect(screen.queryByLabelText(/Default Monthly Amount \(ETB\)/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Room Size \(m²\) × Price per m²/i)).toBeInTheDocument();

    const priceInput = screen.getByLabelText(/Price per m² \(ETB\/m²\)/i);
    await user.clear(priceInput);
    await user.type(priceInput, '25');

    await user.click(
      screen.getByRole('switch', { name: /Apply to existing active leases in this building/i }),
    );

    await user.click(screen.getByRole('button', { name: /Save Utility Template/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        'b-1',
        expect.objectContaining({
          name: 'Electricity',
          billingMode: 'PER_SQM',
          unitLabel: 'm²',
          unitRate: 25,
          defaultAmount: 0,
          applyToActiveLeases: true,
        }),
      );
    });
  });
});
