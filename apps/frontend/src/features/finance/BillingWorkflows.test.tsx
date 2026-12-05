import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  BuildingRecord,
  LeaseRecord,
  RentChargeRecord,
  RoomRecord,
  TenantRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { buildingsService } from '../../services/buildings.service.ts';
import { financeService } from '../../services/finance.service.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { UtilityTemplateDialog } from '../buildings/UtilityTemplateDialog.tsx';
import { LeaseFormDialog } from '../tenants/LeaseFormDialog.tsx';
import { PaymentRemindersBell } from './PaymentRemindersBell.tsx';
import { RecordPaymentDialog } from './RecordPaymentDialog.tsx';

describe('Billing, Custom Payment Cycles, Utilities & Payment Reminder Workflows', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('previews multi-month lease invoice schedule (3-mo cycle + VAT + PER_SQM utilities) and submits move-in paid option in LeaseFormDialog', async () => {
    const building: BuildingRecord = {
      id: 'b-1',
      name: 'Bole Tower A',
      code: 'BLD-A',
      address: 'Bole Road',
      totalFloors: 5,
      defaultVatEnabled: true,
      defaultWithholdingRateBps: 200,
      notes: null,
      roomCount: 1,
      occupiedRoomCount: 0,
      vacantRoomCount: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const vacantRooms: RoomRecord[] = [
      {
        id: 'r-1',
        buildingId: 'b-1',
        buildingName: 'Bole Tower A',
        buildingCode: 'BLD-A',
        roomNumber: '305',
        floor: 3,
        roomType: 'Office',
        sizeSqm: 50,
        monthlyRateCents: 1_000_000, // 10,000 ETB / mo
        status: 'VACANT',
        notes: null,
        activeTenantName: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const tenants: TenantRecord[] = [
      {
        id: 't-1',
        buildingId: 'b-1',
        buildingName: 'Bole Tower A',
        fullName: 'Selamawit Tekle',
        amharicName: null,
        brandName: null,
        tinNumber: '00998877',
        contactPerson: null,
        phone: '+251911223344',
        secondaryPhone: null,
        email: null,
        idNumber: null,
        emergencyContact: null,
        notes: null,
        isActive: true,
        activeLeaseCount: 0,
        documentCount: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([
      {
        id: 'u-net',
        buildingId: 'b-1',
        name: 'Fiber Internet',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmountCents: 150_000, // 1,500 ETB / mo
        unitLabel: null,
        unitRateCents: 0,
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'u-elec',
        buildingId: 'b-1',
        name: 'Electricity',
        lineType: 'UTILITY',
        billingMode: 'PER_SQM',
        defaultAmountCents: 0,
        unitLabel: 'm²',
        unitRateCents: 2_000, // 20 ETB/m² -> 1,000 ETB / mo
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const createLeaseSpy = vi
      .spyOn(tenantsLeasesService, 'createLease')
      .mockResolvedValue({} as LeaseRecord);

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LeaseFormDialog
          open
          vacantRooms={vacantRooms}
          tenants={tenants}
          buildings={[building]}
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    await user.click(screen.getByRole('combobox', { name: /Vacant Room/i }));
    await user.click(await screen.findByText(/BLD-A · #305/i));

    await user.click(screen.getByRole('combobox', { name: /Tenant/i }));
    await user.click(await screen.findByText(/Selamawit Tekle/i));

    // Set 6-month term + 3-month payment cycle -> 2 invoices
    await user.click(screen.getByRole('button', { name: '6M' }));
    await user.click(screen.getByRole('button', { name: '3 mo' }));

    // Per 3-mo invoice: 30,000 Base + 4,500 VAT - 600 WHT + 4,500 Internet + 3,000 Elec = 41,400.00 ETB (x2 = 82,800.00)
    expect(await screen.findByText(/Scheduled Invoices Preview \(2\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/41,400\.00/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Term Total:.*82,800\.00/i)).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: /Mark 1st invoice as paid now/i }));
    await user.click(screen.getByRole('button', { name: 'Create Lease' }));

    await waitFor(() => {
      expect(createLeaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: 'r-1',
          tenantId: 't-1',
          paymentFrequencyMonths: 3,
          markFirstInvoicePaid: true,
          initialPaymentMethod: 'CASH',
        }),
      );
    });
  });

  it('displays 10-day upcoming payment reminders for real invoices and empty state in PaymentRemindersBell', async () => {
    const reminders: UpcomingPaymentReminderRecord[] = [
      {
        id: 'charge:ch-1',
        chargeId: 'ch-1',
        leaseId: 'l-1',
        leaseNumber: 'LSE-2026-101',
        buildingId: 'b-1',
        buildingName: 'Bole Tower A',
        roomId: 'r-1',
        roomNumber: '305',
        tenantId: 't-1',
        tenantName: 'Selamawit Tekle',
        tenantPhone: '+251911223344',
        periodMonth: '2026-12',
        periodStartDate: '2026-12-04T12:00:00.000Z',
        periodEndDate: '2027-03-04T12:00:00.000Z',
        cycleMonths: 3,
        dueDate: '2026-12-04T12:00:00.000Z',
        billingDay: 4,
        daysUntilDue: 0,
        urgency: 'DUE_TODAY',
        expectedAmountCents: 3_000_000,
        paidCents: 0,
        outstandingCents: 3_000_000,
        chargeStatus: 'OPEN',
      },
      {
        id: 'charge:ch-2',
        chargeId: 'ch-2',
        leaseId: 'l-2',
        leaseNumber: 'LSE-2026-102',
        buildingId: 'b-1',
        buildingName: 'Bole Tower A',
        roomId: 'r-2',
        roomNumber: '204',
        tenantId: 't-2',
        tenantName: 'Dawit Bekele',
        tenantPhone: '+251911556677',
        periodMonth: '2026-12',
        periodStartDate: '2026-12-07T12:00:00.000Z',
        periodEndDate: '2027-01-07T12:00:00.000Z',
        cycleMonths: 1,
        dueDate: '2026-12-07T12:00:00.000Z',
        billingDay: 7,
        daysUntilDue: 3,
        urgency: 'DUE_SOON',
        expectedAmountCents: 800_000,
        paidCents: 0,
        outstandingCents: 800_000,
        chargeStatus: 'OPEN',
      },
    ];

    const listSpy = vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue(reminders);
    const user = userEvent.setup();

    function LocationProbe() {
      const loc = useLocation();
      return (
        <div data-testid="location-probe" data-pathname={loc.pathname}>
          {JSON.stringify(loc.state)}
        </div>
      );
    }

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PaymentRemindersBell />
        <LocationProbe />
      </AppProviders>,
    );

    const bellBtn = screen.getByRole('button', { name: /Upcoming payment notifications/i });
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(undefined, 10);
      expect(screen.getByText('2')).toBeInTheDocument();
    });

    await user.click(bellBtn);

    expect(await screen.findByText('Upcoming Payments (Next 10 Days)')).toBeInTheDocument();
    expect(screen.getByText('Selamawit Tekle')).toBeInTheDocument();
    expect(screen.getByText('Due today')).toBeInTheDocument();
    expect(screen.getByText('Dawit Bekele')).toBeInTheDocument();
    expect(screen.getByText('In 3 days')).toBeInTheDocument();
    expect(screen.getByText(/3 mo/i)).toBeInTheDocument();

    const collectBtns = screen.getAllByRole('button', { name: /^Collect$/i });
    expect(collectBtns).toHaveLength(2);

    await user.click(collectBtns[0]!);
    await waitFor(() => {
      const probe = screen.getByTestId('location-probe');
      expect(probe.getAttribute('data-pathname')).toBe('/payments');
      expect(probe.textContent).toContain('"chargeId":"ch-1"');
    });

    await user.click(screen.getByRole('button', { name: /Upcoming payment notifications/i }));
    await user.click(await screen.findByRole('button', { name: /Open Billing & Finance/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe').getAttribute('data-pathname')).toBe('/payments');
    });

    cleanup();
    vi.restoreAllMocks();
    vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([]);

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PaymentRemindersBell />
      </AppProviders>,
    );

    await user.click(screen.getByRole('button', { name: /Upcoming payment notifications/i }));
    expect(
      await screen.findByText(/All clear — no tenant payments due in the next 10 days/i),
    ).toBeInTheDocument();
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

  it('shows full breakdown + TIN, enforces full payment, switches Bank Transfer/Cheque fields, and submits settlement metadata in RecordPaymentDialog', async () => {
    const charges: RentChargeRecord[] = [
      {
        id: 'ch-paid',
        leaseId: 'l-paid',
        leaseNumber: 'LSE-2026-099',
        roomNumber: '101',
        buildingName: 'Bole Tower A',
        tenantName: 'Paid Tenant',
        tenantBrandName: null,
        tenantTinNumber: '000111222',
        periodMonth: '2026-11',
        periodStartDate: '2026-11-01T12:00:00.000Z',
        periodEndDate: '2026-12-01T12:00:00.000Z',
        cycleMonths: 1,
        dueDate: '2026-11-05T12:00:00.000Z',
        baseRentCents: 500_000,
        utilitiesTotalCents: 0,
        vatRateBps: 0,
        vatCents: 0,
        withholdingRateBps: 0,
        withholdingCents: 0,
        amountCents: 500_000,
        paidCents: 500_000,
        outstandingCents: 0,
        status: 'PAID',
        lineItems: [],
        notes: null,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        id: 'ch-open',
        leaseId: 'l-open',
        leaseNumber: 'LSE-2026-205',
        roomNumber: '205',
        buildingName: 'Bole Tower A',
        tenantName: 'Dawit Bekele',
        tenantBrandName: 'Dawit Trading PLC',
        tenantTinNumber: '0044556677',
        periodMonth: '2026-12',
        periodStartDate: '2026-12-01T12:00:00.000Z',
        periodEndDate: '2027-01-01T12:00:00.000Z',
        cycleMonths: 1,
        dueDate: '2026-12-10T12:00:00.000Z',
        baseRentCents: 1_000_000,
        utilitiesTotalCents: 150_000,
        vatRateBps: 1500,
        vatCents: 150_000,
        withholdingRateBps: 200,
        withholdingCents: 20_000,
        amountCents: 1_280_000,
        paidCents: 0,
        outstandingCents: 1_280_000,
        status: 'OPEN',
        lineItems: [],
        notes: null,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const recordSpy = vi.spyOn(financeService, 'recordPayment').mockResolvedValue({} as never);
    const onClose = vi.fn();
    const onSaved = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RecordPaymentDialog
          open
          charges={charges}
          initialPreset={null}
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppProviders>,
    );

    const invoiceInput = screen.getByLabelText(/Unpaid Invoice/i);
    await user.click(invoiceInput);
    expect(screen.queryByText(/Paid Tenant/i)).not.toBeInTheDocument();

    await user.type(invoiceInput, 'Dawit');
    await user.click(await screen.findByText(/Dawit Bekele · Room 205/i));

    // Left-column Financial Breakdown + Company / TIN summary
    expect(screen.getByText('Dawit Trading PLC')).toBeInTheDocument();
    expect(screen.getByText(/TIN: 0044556677/i)).toBeInTheDocument();
    expect(screen.getByText('Base Rent')).toBeInTheDocument();
    expect(screen.getByText('Utilities & Service Fees')).toBeInTheDocument();
    expect(screen.getByText('VAT (15%)')).toBeInTheDocument();
    expect(screen.getByText('Withholding (-2%)')).toBeInTheDocument();
    expect(screen.getByText(/Full invoice payment only/i)).toBeInTheDocument();

    // Cash mode initially: Bank and Cheque fields are hidden
    expect(screen.queryByLabelText(/^Bank$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cheque Number/i)).not.toBeInTheDocument();

    // Switch to Check -> Cheque Number + Bank + Deposit Date appear
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByLabelText(/^Bank$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Cheque Number/i)).toBeInTheDocument();
    expect(screen.getByText(/Date of Deposit/i)).toBeInTheDocument();

    // Switch to Bank Transfer -> Cheque Number hides, Credit Reference stays
    await user.click(screen.getByRole('button', { name: 'Bank Transfer' }));
    expect(screen.queryByLabelText(/Cheque Number/i)).not.toBeInTheDocument();
    const bankInput = screen.getByLabelText(/^Bank$/i);
    await user.click(bankInput);
    await user.type(bankInput, 'Abyssinia');
    await user.click(await screen.findByRole('option', { name: 'Bank of Abyssinia' }));

    await user.type(screen.getByLabelText(/Bank \/ Credit Reference #/i), 'FT-55001');
    await user.type(screen.getByLabelText(/Remark \/ Notes/i), 'Paid at Bole branch');

    await user.click(screen.getByRole('button', { name: /Post Payment/i }));

    await waitFor(() => {
      expect(recordSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          leaseId: 'l-open',
          chargeId: 'ch-open',
          amount: 12800,
          paymentMethod: 'BANK_TRANSFER',
          bankName: 'Bank of Abyssinia',
          chequeNumber: undefined,
          referenceNumber: 'FT-55001',
          reason: 'Paid at Bole branch',
        }),
      );
    });
  });
});
