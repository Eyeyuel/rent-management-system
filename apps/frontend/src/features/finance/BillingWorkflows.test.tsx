import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  BuildingRecord,
  LeaseRecord,
  PaymentEntryRecord,
  RentChargeRecord,
  RoomRecord,
  TenantRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { FinancePage } from '../../pages/FinancePage.tsx';
import { buildingsService } from '../../services/buildings.service.ts';
import { financeService } from '../../services/finance.service.ts';
import { reportsService } from '../../services/reports.service.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { BuildingUtilitiesCard } from '../buildings/BuildingUtilitiesCard.tsx';
import { UtilityTemplateDialog } from '../buildings/UtilityTemplateDialog.tsx';
import { LeaseFormDialog } from '../tenants/LeaseFormDialog.tsx';
import { ChargeDetailsDrawer } from './ChargeDetailsDrawer.tsx';
import { PaymentDetailsDrawer } from './PaymentDetailsDrawer.tsx';
import { PaymentRemindersBell } from './PaymentRemindersBell.tsx';
import { RecordPaymentDialog } from './RecordPaymentDialog.tsx';

describe('Billing, Custom Payment Cycles, Utilities & Payment Reminder Workflows', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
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

    // Switching move-in payment method to Bank Transfer enforces required Bank + Reference fields
    await user.click(screen.getByLabelText(/Initial Payment Method/i));
    await user.click(await screen.findByRole('option', { name: 'Bank Transfer' }));
    await user.click(screen.getByRole('button', { name: 'Create Lease' }));
    expect(await screen.findByText('Bank name is required')).toBeInTheDocument();
    expect(screen.getByText('Payment reference is required')).toBeInTheDocument();
    expect(createLeaseSpy).not.toHaveBeenCalled();

    const moveInBankInput = screen.getByLabelText(/^Bank\s*\*?$/i);
    await user.type(moveInBankInput, 'Awash Bank');
    await user.type(screen.getByLabelText(/Bank \/ Credit Reference #/i), 'FT-INIT-01');
    await user.click(screen.getByRole('button', { name: 'Create Lease' }));

    await waitFor(() => {
      expect(createLeaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          roomId: 'r-1',
          tenantId: 't-1',
          paymentFrequencyMonths: 3,
          markFirstInvoicePaid: true,
          initialPaymentMethod: 'BANK_TRANSFER',
          initialBankName: 'Awash Bank',
          initialPaymentReference: 'FT-INIT-01',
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
    const fullCharge: RentChargeRecord = {
      id: 'ch-1',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-101',
      roomNumber: '305',
      buildingName: 'Bole Tower A',
      tenantName: 'Selamawit Tekle',
      tenantBrandName: 'Selam Trading PLC',
      tenantTinNumber: '00998877',
      periodMonth: '2026-12',
      periodStartDate: '2026-12-04T12:00:00.000Z',
      periodEndDate: '2027-03-04T12:00:00.000Z',
      cycleMonths: 3,
      dueDate: '2026-12-04T12:00:00.000Z',
      baseRentCents: 2_600_000,
      utilitiesTotalCents: 150_000,
      vatRateBps: 1500,
      vatCents: 390_000,
      withholdingRateBps: 0,
      withholdingCents: 0,
      amountCents: 3_140_000,
      paidCents: 0,
      outstandingCents: 3_140_000,
      status: 'OPEN',
      lineItems: [
        {
          id: 'li-1',
          chargeId: 'ch-1',
          leaseUtilityConfigId: null,
          lineType: 'BASE_RENT',
          label: '3-Month Office Rent',
          quantity: 3,
          previousReading: null,
          currentReading: null,
          unitRateCents: 866_667,
          amountCents: 2_600_000,
          notes: '3 months',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          id: 'li-2',
          chargeId: 'ch-1',
          leaseUtilityConfigId: 'u-1',
          lineType: 'UTILITY',
          label: 'Shared Water',
          quantity: null,
          previousReading: null,
          currentReading: null,
          unitRateCents: null,
          amountCents: 150_000,
          notes: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      notes: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    let currentCharge: RentChargeRecord = fullCharge;
    const getChargeSpy = vi
      .spyOn(financeService, 'getCharge')
      .mockImplementation(async () => currentCharge);
    const getInvoiceHtmlSpy = vi.spyOn(financeService, 'getInvoiceHtml').mockResolvedValue({
      html: '<html><body>Invoice</body></html>',
      defaultFileName: 'Paid-Invoice_Selamawit-Tekle_Rm305_2026-12_ti.pdf',
    });
    const createdReceipt: PaymentEntryRecord = {
      id: 'pay-1',
      entryNumber: 'RCPT-2026-0001',
      entryType: 'PAYMENT',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-101',
      roomNumber: '305',
      buildingName: 'Bole Tower A',
      tenantName: 'Selamawit Tekle',
      tenantBrandName: 'Selam Trading PLC',
      tenantTinNumber: '00998877',
      chargeId: 'ch-1',
      chargePeriodMonth: '2026-12',
      relatedEntryId: null,
      relatedEntryNumber: null,
      amountCents: fullCharge.amountCents,
      paymentMethod: 'CASH',
      bankName: null,
      chequeNumber: null,
      referenceNumber: null,
      paidAt: '2026-12-04T12:00:00.000Z',
      depositDate: null,
      reason: null,
      recordedByUsername: 'admin',
      isReversed: false,
      createdAt: '2026-12-04T12:00:00.000Z',
    };
    const recordPaymentSpy = vi
      .spyOn(financeService, 'recordPayment')
      .mockImplementation(async () => {
        currentCharge = {
          ...fullCharge,
          paidCents: fullCharge.amountCents,
          outstandingCents: 0,
          status: 'PAID',
        };
        return createdReceipt;
      });
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [fullCharge],
      total: 1,
      page: 1,
      pageSize: 100,
    });
    const getLeaseSpy = vi.spyOn(tenantsLeasesService, 'getLease').mockResolvedValue({
      id: 'l-1',
      leaseNumber: 'LSE-2026-101',
      roomId: 'r-1',
      roomNumber: '305',
      roomSizeSqm: 50,
      buildingId: 'b-1',
      buildingName: 'Bole Tower A',
      tenantId: 't-1',
      tenantName: 'Selamawit Tekle',
      tenantPhone: '+251911223344',
      startDate: '2026-12-04T00:00:00.000Z',
      endDate: '2027-12-04T00:00:00.000Z',
      initialEndDate: '2027-12-04T00:00:00.000Z',
      monthlyRentCents: 1_000_000,
      initialMonthlyRentCents: 1_000_000,
      depositCents: 1_000_000,
      billingDay: 4,
      paymentFrequencyMonths: 3,
      vatEnabled: true,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [],
      status: 'ACTIVE',
      notes: null,
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 3_140_000,
      totalPaidCents: 0,
      balanceCents: 3_140_000,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    useAppStore.getState().setAuthSession('tok', {
      id: 'u-admin',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });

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

    const detailsBtns = screen.getAllByRole('button', { name: /^Details$/i });
    const collectBtns = screen.getAllByRole('button', { name: /^Collect$/i });
    expect(detailsBtns).toHaveLength(2);
    expect(collectBtns).toHaveLength(2);

    // 1. Clicking Details opens ChargeDetailsDrawer in-place without leaving the current route
    await user.click(detailsBtns[0]!);
    expect(await screen.findByText(/Invoice Details — 2026-12/i)).toBeInTheDocument();
    expect(getChargeSpy).toHaveBeenCalledWith('ch-1');
    expect(screen.getByText('Shared Water')).toBeInTheDocument();
    expect(screen.getByText(/Add Utility \/ Service Fee Line/i)).toBeInTheDocument();
    expect(screen.getByTestId('location-probe').getAttribute('data-pathname')).toBe('/');

    // 2. Clicking View Lease inside Invoice Details transitions in-place to LeaseDetailsDrawer with Back to Invoice
    await user.click(await screen.findByRole('button', { name: /View Lease/i }));
    expect(await screen.findByText(/Lease LSE-2026-101 — Details & History/i)).toBeInTheDocument();
    expect(getLeaseSpy).toHaveBeenCalledWith('l-1');

    // 2b. Clicking Back to Invoice returns directly to ChargeDetailsDrawer instead of closing the drawer stack
    await user.click(await screen.findByRole('button', { name: /Back to Invoice/i }));
    expect(await screen.findByText(/Invoice Details — 2026-12/i)).toBeInTheDocument();
    expect(screen.queryByText(/Lease LSE-2026-101 — Details & History/i)).not.toBeInTheDocument();

    // 2c. Clicking Collect Payment keeps Invoice Details open underneath RecordPaymentDialog even after Cancel
    await user.click(await screen.findByRole('button', { name: /Collect Payment/i }));
    expect(await screen.findByRole('dialog', { name: /Record Rent Payment/i })).toBeInTheDocument();
    expect(screen.getByText(/Invoice Details — 2026-12/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Record Rent Payment/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Invoice Details — 2026-12/i)).toBeInTheDocument();

    // Close Invoice drawer via X before testing Collect directly from Bell
    await user.click(screen.getByRole('button', { name: /Close panel/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Invoice Details — 2026-12/i)).not.toBeInTheDocument();
    });

    // 3. Clicking Collect from Bell opens RecordPaymentDialog, and submitting opens Paid Invoice Details with confirmation & Print Receipt
    await user.click(
      await screen.findByRole('button', { name: /Upcoming payment notifications/i }),
    );
    const collectBtnsAfter = await screen.findAllByRole('button', { name: /^Collect$/i });
    await user.click(collectBtnsAfter[0]!);

    expect(await screen.findByRole('dialog', { name: /Record Rent Payment/i })).toBeInTheDocument();
    expect(screen.getByText('Selam Trading PLC')).toBeInTheDocument();
    expect(screen.getByText(/TIN: 00998877/i)).toBeInTheDocument();
    expect(screen.getByText('VAT (15%)')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe').getAttribute('data-pathname')).toBe('/');

    await user.type(screen.getByLabelText(/Payment Reference \/ Receipt #/i), 'CASH-001');
    await user.click(screen.getByRole('button', { name: /Post Payment/i }));
    await waitFor(() => {
      expect(recordPaymentSpy).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByRole('dialog', { name: /Record Rent Payment/i }),
      ).not.toBeInTheDocument();
    });

    expect(await screen.findByText(/Payment Confirmed — RCPT-2026-0001/i)).toBeInTheDocument();
    expect(await screen.findByText(/^Paid$/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print Receipt PDF/i })).not.toBeInTheDocument();

    // 3b. Unified Print Invoice PDF opens 3-language menu and passes Tigrinya when chosen
    await user.click(await screen.findByRole('button', { name: /Print Invoice PDF/i }));
    expect(await screen.findByText(/Choose PDF Language/i)).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: /ትግርኛ/i }));
    await waitFor(() => {
      expect(getInvoiceHtmlSpy).toHaveBeenCalledWith('ch-1', 'ti');
    });

    await user.click(screen.getByRole('button', { name: /Close panel/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Payment Confirmed — RCPT-2026-0001/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 4. "Open Billing & Finance" still navigates to /payments
    await user.click(
      await screen.findByRole('button', { name: /Upcoming payment notifications/i }),
    );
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

    // Cash mode initially: Bank and Cheque fields are hidden; Reference is required
    expect(screen.queryByLabelText(/^Bank\s*\*?$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cheque Number/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Post Payment/i }));
    expect(await screen.findByText('Payment reference is required')).toBeInTheDocument();
    expect(recordSpy).not.toHaveBeenCalled();

    // Switch to Check -> Cheque Number + Bank + Reference + Deposit Date appear (all required)
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByLabelText(/^Bank\s*\*?$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Cheque Number/i)).toBeInTheDocument();
    expect(screen.getByText(/Date of Deposit/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Post Payment/i }));
    expect(await screen.findByText('Bank name is required')).toBeInTheDocument();
    expect(screen.getByText('Cheque number is required')).toBeInTheDocument();
    expect(screen.getByText('Payment reference is required')).toBeInTheDocument();
    expect(recordSpy).not.toHaveBeenCalled();

    // Switch to Mobile Money -> Transaction Reference and Provider/Bank are required
    await user.click(screen.getByRole('button', { name: 'Mobile Money' }));
    await user.click(screen.getByRole('button', { name: /Post Payment/i }));
    expect(await screen.findByText('Transaction reference is required')).toBeInTheDocument();
    expect(screen.getByText('Provider or bank name is required')).toBeInTheDocument();
    expect(recordSpy).not.toHaveBeenCalled();

    // Switch to Bank Transfer -> Cheque Number and Date of Deposit hide, Bank + Credit Reference required
    await user.click(screen.getByRole('button', { name: 'Bank Transfer' }));
    expect(screen.queryByLabelText(/Cheque Number/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Date of Deposit/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Post Payment/i }));
    expect(await screen.findByText('Bank name is required')).toBeInTheDocument();
    expect(screen.getByText('Payment reference is required')).toBeInTheDocument();
    expect(recordSpy).not.toHaveBeenCalled();

    const bankInput = screen.getByLabelText(/^Bank\s*\*?$/i);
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
          depositDate: undefined,
          reason: 'Paid at Bole branch',
        }),
      );
    });
  });

  it('locks PAID invoices as read-only and supports inline editing + 1 mo display on OPEN invoices in ChargeDetailsDrawer', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const updateLineSpy = vi
      .spyOn(financeService, 'updateChargeLineItem')
      .mockResolvedValue({} as never);
    const onChanged = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    const baseLineItems = [
      {
        id: 'li-base',
        chargeId: 'ch-test',
        leaseUtilityConfigId: null,
        lineType: 'BASE_RENT' as const,
        label: 'Base Rent',
        quantity: 1,
        previousReading: null,
        currentReading: null,
        unitRateCents: 1_000_000,
        amountCents: 1_000_000,
        notes: '1 month',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'li-util',
        chargeId: 'ch-test',
        leaseUtilityConfigId: 'lu-1',
        lineType: 'UTILITY' as const,
        label: 'Water Utility',
        quantity: 1,
        previousReading: null,
        currentReading: null,
        unitRateCents: 50_000,
        amountCents: 50_000,
        notes: '1 month',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const paidCharge: RentChargeRecord = {
      id: 'ch-test',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-01',
      roomNumber: '101',
      buildingName: 'Bole Tower A',
      tenantName: 'Selamawit Tekle',
      tenantBrandName: null,
      tenantTinNumber: null,
      periodMonth: '2026-12',
      periodStartDate: '2026-12-01T12:00:00.000Z',
      periodEndDate: '2027-01-01T12:00:00.000Z',
      cycleMonths: 1,
      dueDate: '2026-12-05T12:00:00.000Z',
      baseRentCents: 1_000_000,
      utilitiesTotalCents: 50_000,
      vatRateBps: 0,
      vatCents: 0,
      withholdingRateBps: 0,
      withholdingCents: 0,
      amountCents: 1_050_000,
      paidCents: 1_050_000,
      outstandingCents: 0,
      status: 'PAID',
      lineItems: baseLineItems,
      notes: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const { rerender } = render(
      <AppProviders queryClient={queryClient}>
        <ChargeDetailsDrawer
          open
          charge={paidCharge}
          canEdit
          onClose={vi.fn()}
          onChanged={onChanged}
        />
      </AppProviders>,
    );

    expect(screen.getByText(/Paid Invoice — Read-Only/i)).toBeInTheDocument();
    expect(screen.queryByText(/Add Utility \/ Service Fee Line/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit line item/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove line item/i })).not.toBeInTheDocument();

    // Fixed 1-month utility displays '1 mo ×' rather than '1 m² ×'
    const openCharge: RentChargeRecord = {
      ...paidCharge,
      status: 'OPEN',
      paidCents: 0,
      outstandingCents: 1_050_000,
    };

    rerender(
      <AppProviders queryClient={queryClient}>
        <ChargeDetailsDrawer
          open
          charge={openCharge}
          canEdit
          onClose={vi.fn()}
          onChanged={onChanged}
        />
      </AppProviders>,
    );

    expect(screen.queryByText(/Paid Invoice — Read-Only/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Add Utility \/ Service Fee Line/i)).toBeInTheDocument();
    expect(screen.getByText(/1 mo × ETB 500\.00/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Edit line item/i }));
    const descField = screen.getAllByLabelText(/Description/i)[0]!;
    await user.clear(descField);
    await user.type(descField, 'Updated Water');
    const amountField = screen.getAllByLabelText(/Amount \(ETB\)/i)[0]!;
    await user.clear(amountField);
    await user.type(amountField, '650');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(updateLineSpy).toHaveBeenCalledWith('ch-test', 'li-util', {
        label: 'Updated Water',
        lineType: 'UTILITY',
        amount: 650,
      });
      expect(onChanged).toHaveBeenCalled();
    });
  });

  it('invalidates finance and leasing query caches after saving a building utility template in BuildingUtilitiesCard', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([]);
    vi.spyOn(buildingsService, 'createUtility').mockResolvedValue({
      id: 'u-1',
      buildingId: 'b-1',
      name: 'Generator',
      lineType: 'UTILITY',
      billingMode: 'FIXED',
      defaultAmountCents: 50_000,
      unitLabel: null,
      unitRateCents: 0,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const building: BuildingRecord = {
      id: 'b-1',
      name: 'Bole Tower A',
      code: 'BLD-A',
      address: 'Bole',
      totalFloors: 5,
      defaultVatEnabled: false,
      defaultWithholdingRateBps: 0,
      notes: null,
      roomCount: 1,
      occupiedRoomCount: 1,
      vacantRoomCount: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const user = userEvent.setup();
    render(
      <AppProviders queryClient={queryClient}>
        <BuildingUtilitiesCard building={building} canManage />
      </AppProviders>,
    );

    await user.click(screen.getByRole('button', { name: /Add Utility \/ Fee/i }));
    await user.type(screen.getByLabelText(/Utility \/ Fee Name/i), 'Generator');
    await user.click(
      screen.getByRole('switch', { name: /Apply to existing active leases in this building/i }),
    );
    await user.click(screen.getByRole('button', { name: /Save Utility Template/i }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['finance-charges'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['finance-overview'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['leases'] });
    });
  });

  it('drives server-side overdue/upcoming filters, Building column, Overdue Word notice, and batch PDF notices in FinancePage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const prevDesktopApi = window.desktopApi;
    window.desktopApi = {
      ...prevDesktopApi!,
      exportPdfFromHtml: vi.fn().mockResolvedValue({
        filePath: '/tmp/payment-notices.pdf',
        fileName: 'payment-notices.pdf',
        sizeBytes: 2048,
      }),
      exportBatchPdfsFromHtml: vi.fn().mockResolvedValue({
        folderPath: '/tmp/Rent-Notices_Overdue',
        files: [
          {
            filePath: '/tmp/Rent-Notices_Overdue/Rent-Notice_Mekdes-Abebe_Rm201_2026-10_en.pdf',
            fileName: 'Rent-Notice_Mekdes-Abebe_Rm201_2026-10_en.pdf',
            sizeBytes: 2048,
          },
        ],
        totalSizeBytes: 2048,
      }),
      saveExportedFile: vi.fn().mockResolvedValue({
        filePath: '/tmp/Overdue-Notice.docx',
        fileName: 'Overdue-Notice.docx',
        sizeBytes: 1024,
      }),
    };

    try {
      const overdueCharge: RentChargeRecord = {
        id: 'ch-overdue',
        leaseId: 'l-over',
        leaseNumber: 'LSE-2026-010',
        roomNumber: '201',
        buildingName: 'Kirkos Annex',
        tenantName: 'Mekdes Abebe',
        tenantBrandName: null,
        tenantTinNumber: null,
        tenantPhone: '+251911889900',
        periodMonth: '2026-10',
        periodStartDate: '2026-10-01T12:00:00.000Z',
        periodEndDate: '2026-11-01T12:00:00.000Z',
        cycleMonths: 1,
        dueDate: new Date(Date.now() - 8 * 86_400_000).toISOString(),
        baseRentCents: 1_000_000,
        utilitiesTotalCents: 0,
        vatRateBps: 0,
        vatCents: 0,
        withholdingRateBps: 0,
        withholdingCents: 0,
        amountCents: 1_000_000,
        paidCents: 0,
        outstandingCents: 1_000_000,
        status: 'OPEN',
        lineItems: [],
        notes: null,
        createdAt: '2026-10-01T00:00:00.000Z',
      };

      vi.spyOn(financeService, 'getOverview').mockResolvedValue({
        totalBilledCents: 1_000_000,
        totalCollectedCents: 0,
        totalOutstandingCents: 1_000_000,
        totalExpensesCents: 0,
        expenseCount: 0,
        netOperatingCents: 0,
        openChargeCount: 1,
        scheduledFutureCents: 0,
        scheduledChargeCount: 0,
      });
      const listChargesSpy = vi.spyOn(financeService, 'listCharges').mockResolvedValue({
        items: [overdueCharge],
        total: 1,
        page: 1,
        pageSize: 25,
        counts: {
          all: 14,
          overdue: 5,
          dueToday: 1,
          dueSoon: 3,
          upcoming: 6,
          paid: 2,
          void: 1,
        },
        summary: {
          totalBilledCents: 1_000_000,
          totalPaidCents: 0,
          totalOutstandingCents: 1_000_000,
        },
      });
      vi.spyOn(financeService, 'listPayments').mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 25,
        summary: {
          totalNetAmountCents: 0,
          totalRentCollectedCents: 0,
          totalDepositsHeldCents: 0,
          paymentCount: 0,
          depositCount: 0,
          reversalCount: 0,
        },
      });
      vi.spyOn(financeService, 'listExpenses').mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 25,
        summary: {
          totalActiveAmountCents: 0,
          activeCount: 0,
          voidedCount: 0,
        },
      });
      vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([
        {
          id: 'rem-today',
          leaseId: 'l-today',
          leaseNumber: 'LSE-2026-011',
          buildingId: 'b-1',
          buildingName: 'Kirkos Annex',
          roomId: 'r-202',
          roomNumber: '202',
          tenantId: 't-today',
          tenantName: 'Alemayehu Law',
          tenantPhone: '+251911000111',
          chargeId: 'ch-due-today',
          periodMonth: '2026-12',
          periodStartDate: null,
          periodEndDate: null,
          cycleMonths: 1,
          billingDay: 10,
          dueDate: new Date().toISOString(),
          expectedAmountCents: 500_000,
          paidCents: 0,
          outstandingCents: 500_000,
          chargeStatus: 'OPEN',
          daysUntilDue: 0,
          urgency: 'DUE_TODAY',
        },
        {
          id: 'rem-soon',
          leaseId: 'l-soon',
          leaseNumber: 'LSE-2026-012',
          buildingId: 'b-1',
          buildingName: 'Kirkos Annex',
          roomId: 'r-301',
          roomNumber: '301',
          tenantId: 't-soon',
          tenantName: 'Zemen Studio',
          tenantPhone: '+251911000222',
          chargeId: 'ch-due-soon',
          periodMonth: '2026-12',
          periodStartDate: null,
          periodEndDate: null,
          cycleMonths: 1,
          billingDay: 15,
          dueDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
          expectedAmountCents: 800_000,
          paidCents: 0,
          outstandingCents: 800_000,
          chargeStatus: 'OPEN',
          daysUntilDue: 5,
          urgency: 'DUE_SOON',
        },
      ]);
      vi.spyOn(tenantsLeasesService, 'listLeases').mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 200,
      });
      vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([]);
      const batchPdfSpy = vi.spyOn(financeService, 'getBatchInvoicesHtml').mockResolvedValue({
        html: '<section class="notice-page"></section>',
        defaultFileName: 'payment-notices-en.pdf',
      });
      const batchItemsSpy = vi.spyOn(financeService, 'getBatchInvoiceItems').mockResolvedValue({
        items: [
          {
            html: '<section class="notice-page"></section>',
            defaultFileName: 'Rent-Notice_Mekdes-Abebe_Rm201_2026-10_en.pdf',
          },
        ],
      });
      const overdueWordSpy = vi.spyOn(reportsService, 'exportOverdueNoticeWord').mockResolvedValue({
        filePath: '/tmp/Overdue-Notice.docx',
        fileName: 'Overdue-Notice.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 1024,
      });

      const user = userEvent.setup();
      render(
        <AppProviders queryClient={queryClient}>
          <FinancePage />
        </AppProviders>,
      );

      expect(await screen.findByText('Kirkos Annex')).toBeInTheDocument();
      expect(screen.getByText('+251911889900')).toBeInTheDocument();
      expect(listChargesSpy).toHaveBeenCalledWith(
        expect.objectContaining({ bucket: 'all', sortBy: 'priority', page: 1, pageSize: 25 }),
      );
      expect(screen.getByText('Overdue (5)')).toBeInTheDocument();
      expect(screen.getByText('Due Soon ≤10d (3 · incl. 1 Today)')).toBeInTheDocument();
      expect(screen.getByText('2 invoice(s) due within 10 days')).toBeInTheDocument();

      // Opening Due Soon Queue drawer lets operator filter Due Today without changing Rent Charges table filters
      await user.click(screen.getByRole('button', { name: /View Due Soon Queue \(2\)/i }));
      expect(await screen.findByText('Alemayehu Law')).toBeInTheDocument();
      expect(screen.getByText('Zemen Studio')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Due Today (1)' }));
      expect(screen.getByText('Alemayehu Law')).toBeInTheDocument();
      expect(screen.queryByText('Zemen Studio')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Close panel/i }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(
        screen.getByText(
          /1 matching invoice\(s\) · Billed: ETB 10,000\.00 · Outstanding: ETB 10,000\.00/,
        ),
      ).toBeInTheDocument();

      // Clicking Overdue chip triggers backend query with bucket: 'overdue'
      await user.click(screen.getByRole('button', { name: 'Overdue (5)' }));
      await waitFor(() => {
        expect(listChargesSpy).toHaveBeenCalledWith(
          expect.objectContaining({ bucket: 'overdue', page: 1, pageSize: 25 }),
        );
      });

      // Clicking Overdue Word notice exports directly from overdue row
      await user.click(screen.getByRole('button', { name: /Export Overdue Notice \(Word\)/i }));
      await waitFor(() => {
        expect(overdueWordSpy).toHaveBeenCalledWith('l-over');
      });

      // Selecting the invoice row and exporting separate & combined PDF notices
      await user.click(screen.getByRole('checkbox', { name: /Select row/i }));
      expect(screen.getByText('1 invoice(s) selected')).toBeInTheDocument();
      const separatePdfButtons = screen.getAllByRole('button', { name: /^Separate PDFs$/i });
      await user.click(separatePdfButtons[separatePdfButtons.length - 1]!);
      await user.click(await screen.findByRole('menuitem', { name: /English/i }));
      await waitFor(() => {
        expect(batchItemsSpy).toHaveBeenCalledWith(['ch-overdue'], 'en');
        expect(window.desktopApi!.exportBatchPdfsFromHtml).toHaveBeenCalledTimes(1);
      });

      await user.click(screen.getByRole('button', { name: /Combined PDF \(1 file\)/i }));
      await user.click(await screen.findByRole('menuitem', { name: /English/i }));
      await waitFor(() => {
        expect(batchPdfSpy).toHaveBeenCalledWith(['ch-overdue'], 'en', 'overdue');
      });
    } finally {
      window.desktopApi = prevDesktopApi;
    }
  });

  it('displays persistent settlement details and prior activity on paid ChargeDetailsDrawer and full details in PaymentDetailsDrawer', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onInspectPayment = vi.fn();
    const onReversePayment = vi.fn();
    const onViewInvoice = vi.fn();
    const onViewLease = vi.fn();
    const user = userEvent.setup();

    const activePayment: PaymentEntryRecord = {
      id: 'pay-active',
      entryNumber: 'PAY-2026-0091',
      entryType: 'PAYMENT',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-01',
      roomNumber: '101',
      buildingName: 'Bole Tower A',
      tenantName: 'Selamawit Tekle',
      tenantBrandName: 'Selamawit Imports PLC',
      tenantTinNumber: 'TIN-001122',
      tenantPhone: '+251911223344',
      chargeId: 'ch-paid-detail',
      chargePeriodMonth: '2026-12',
      relatedEntryId: null,
      relatedEntryNumber: null,
      amountCents: 1_050_000,
      paymentMethod: 'BANK_TRANSFER',
      bankName: 'Commercial Bank of Ethiopia',
      chequeNumber: null,
      referenceNumber: 'FT-88990011',
      paidAt: '2026-12-03T10:00:00.000Z',
      depositDate: '2026-12-03T10:00:00.000Z',
      reason: 'Settled in full at Bole branch',
      recordedByUsername: 'admin',
      isReversed: false,
      reversalEntryId: null,
      reversalEntryNumber: null,
      createdAt: '2026-12-03T10:05:00.000Z',
    };

    const reversedPayment: PaymentEntryRecord = {
      ...activePayment,
      id: 'pay-old',
      entryNumber: 'PAY-2026-0080',
      isReversed: true,
      reversalEntryId: 'rev-1',
      reversalEntryNumber: 'REV-2026-0012',
      reason: 'Wrong bank selected',
    };

    const paidCharge: RentChargeRecord = {
      id: 'ch-paid-detail',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-01',
      roomNumber: '101',
      buildingName: 'Bole Tower A',
      tenantName: 'Selamawit Tekle',
      tenantBrandName: 'Selamawit Imports PLC',
      tenantTinNumber: 'TIN-001122',
      periodMonth: '2026-12',
      periodStartDate: '2026-12-01T12:00:00.000Z',
      periodEndDate: '2027-01-01T12:00:00.000Z',
      cycleMonths: 1,
      dueDate: '2026-12-05T12:00:00.000Z',
      baseRentCents: 1_000_000,
      utilitiesTotalCents: 50_000,
      vatRateBps: 0,
      vatCents: 0,
      withholdingRateBps: 0,
      withholdingCents: 0,
      amountCents: 1_050_000,
      paidCents: 1_050_000,
      outstandingCents: 0,
      status: 'PAID',
      lineItems: [],
      payments: [activePayment, reversedPayment],
      notes: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const { rerender } = render(
      <AppProviders queryClient={queryClient}>
        <ChargeDetailsDrawer
          open
          charge={paidCharge}
          canEdit
          onClose={vi.fn()}
          onChanged={vi.fn().mockResolvedValue(undefined)}
          onInspectPayment={onInspectPayment}
          onReversePayment={onReversePayment}
        />
      </AppProviders>,
    );

    expect(screen.getByText('Payment & Settlement Details')).toBeInTheDocument();
    expect(screen.getByText('PAY-2026-0091')).toBeInTheDocument();
    expect(screen.getByText('Commercial Bank of Ethiopia')).toBeInTheDocument();
    expect(screen.getByText('FT-88990011')).toBeInTheDocument();
    expect(screen.getByText('Settled in full at Bole branch')).toBeInTheDocument();
    expect(screen.getByText('Prior Payment Activity')).toBeInTheDocument();
    expect(screen.getByText('PAY-2026-0080')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print Receipt PDF/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print Invoice PDF/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View Full Details' }));
    expect(onInspectPayment).toHaveBeenCalledWith('pay-active');

    await user.click(screen.getByRole('button', { name: 'Reverse Payment' }));
    expect(onReversePayment).toHaveBeenCalledWith(activePayment);

    const invoiceHtmlSpy = vi.spyOn(financeService, 'getInvoiceHtml').mockResolvedValue({
      html: '<html><body>Paid Invoice</body></html>',
      defaultFileName: 'Paid-Invoice.pdf',
    });

    rerender(
      <AppProviders queryClient={queryClient}>
        <PaymentDetailsDrawer
          open
          payment={reversedPayment}
          canReverse
          onClose={vi.fn()}
          onViewInvoice={onViewInvoice}
          onViewLease={onViewLease}
          onSelectPayment={onInspectPayment}
        />
      </AppProviders>,
    );

    expect(screen.getByText('Payment Details — PAY-2026-0080')).toBeInTheDocument();
    expect(screen.getByText('Reversed by entry REV-2026-0012.')).toBeInTheDocument();
    expect(screen.getByText('+251911223344')).toBeInTheDocument();
    expect(screen.queryByText('Date of Deposit')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print Receipt PDF/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Print Invoice PDF/i }));
    await user.click(await screen.findByRole('menuitem', { name: /አማርኛ/i }));
    await waitFor(() => {
      expect(invoiceHtmlSpy).toHaveBeenCalledWith('ch-paid-detail', 'am');
    });

    await user.click(screen.getByRole('button', { name: 'View Reversal' }));
    expect(onInspectPayment).toHaveBeenCalledWith('rev-1');

    await user.click(screen.getByRole('button', { name: 'View Invoice' }));
    expect(onViewInvoice).toHaveBeenCalledWith('ch-paid-detail');

    await user.click(screen.getByRole('button', { name: 'View Lease' }));
    expect(onViewLease).toHaveBeenCalledWith('l-1');

    // Non-invoice deposits do not display Print Invoice PDF or Print Receipt PDF
    rerender(
      <AppProviders queryClient={queryClient}>
        <PaymentDetailsDrawer
          open
          payment={{
            ...activePayment,
            id: 'dep-1',
            entryNumber: 'DEP-2026-0001',
            entryType: 'DEPOSIT',
            chargeId: null,
            chargePeriodMonth: null,
          }}
          canReverse
          onClose={vi.fn()}
        />
      </AppProviders>,
    );
    expect(screen.queryByRole('button', { name: /Print/i })).not.toBeInTheDocument();
  });

  it('opens invoice and payment drawers on whole-row clicks in FinancePage without rendering the invoice eye button', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });

    const paidCharge: RentChargeRecord = {
      id: 'ch-row-click',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-999',
      roomNumber: '402',
      buildingName: 'Kirkos Annex',
      tenantName: 'Hanna Tesfaye',
      tenantBrandName: null,
      tenantTinNumber: null,
      periodMonth: '2026-12',
      periodStartDate: '2026-12-01T12:00:00.000Z',
      periodEndDate: '2027-01-01T12:00:00.000Z',
      cycleMonths: 1,
      dueDate: '2026-12-05T12:00:00.000Z',
      baseRentCents: 900_000,
      utilitiesTotalCents: 0,
      vatRateBps: 0,
      vatCents: 0,
      withholdingRateBps: 0,
      withholdingCents: 0,
      amountCents: 900_000,
      paidCents: 900_000,
      outstandingCents: 0,
      status: 'PAID',
      lineItems: [],
      notes: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const paymentRow: PaymentEntryRecord = {
      id: 'pay-row-click',
      entryNumber: 'PAY-2026-0777',
      entryType: 'PAYMENT',
      leaseId: 'l-1',
      leaseNumber: 'LSE-2026-999',
      roomNumber: '402',
      buildingName: 'Kirkos Annex',
      tenantName: 'Hanna Tesfaye',
      tenantBrandName: null,
      tenantTinNumber: null,
      tenantPhone: '+251922334455',
      chargeId: 'ch-row-click',
      chargePeriodMonth: '2026-12',
      relatedEntryId: null,
      relatedEntryNumber: null,
      amountCents: 900_000,
      paymentMethod: 'BANK_TRANSFER',
      bankName: 'Dashen Bank',
      chequeNumber: null,
      referenceNumber: 'FT-777888',
      paidAt: '2026-12-04T10:00:00.000Z',
      depositDate: null,
      reason: 'Monthly rent via Dashen',
      recordedByUsername: 'admin',
      isReversed: false,
      reversalEntryId: null,
      reversalEntryNumber: null,
      createdAt: '2026-12-04T10:00:00.000Z',
    };

    vi.spyOn(financeService, 'getOverview').mockResolvedValue({
      totalBilledCents: 900_000,
      totalCollectedCents: 900_000,
      totalOutstandingCents: 0,
      totalExpensesCents: 0,
      netOperatingCents: 900_000,
      openChargeCount: 0,
      scheduledFutureCents: 0,
      scheduledChargeCount: 0,
    });
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [paidCharge],
      total: 1,
      page: 1,
      pageSize: 25,
      counts: { all: 1, overdue: 0, dueToday: 0, dueSoon: 0, upcoming: 0, paid: 1, void: 0 },
      summary: { totalBilledCents: 900_000, totalPaidCents: 900_000, totalOutstandingCents: 0 },
    });
    const getChargeSpy = vi
      .spyOn(financeService, 'getCharge')
      .mockResolvedValue({ ...paidCharge, payments: [paymentRow] });
    vi.spyOn(financeService, 'listPayments').mockResolvedValue({
      items: [paymentRow],
      total: 1,
      page: 1,
      pageSize: 25,
      summary: { totalNetAmountCents: 900_000, paymentCount: 1, depositCount: 0, reversalCount: 0 },
    });
    const getPaymentSpy = vi.spyOn(financeService, 'getPayment').mockResolvedValue(paymentRow);
    vi.spyOn(financeService, 'listExpenses').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 25,
    });
    vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([]);
    vi.spyOn(tenantsLeasesService, 'listLeases').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([]);

    const user = userEvent.setup();
    render(
      <AppProviders queryClient={queryClient}>
        <FinancePage />
      </AppProviders>,
    );

    expect(await screen.findByText('Hanna Tesfaye')).toBeInTheDocument();
    expect(screen.queryByTestId('VisibilityOutlinedIcon')).not.toBeInTheDocument();

    await user.click(screen.getByText('Hanna Tesfaye'));
    await waitFor(() => {
      expect(getChargeSpy).toHaveBeenCalledWith('ch-row-click');
    });
    expect(await screen.findByText('Invoice Details — 2026-12')).toBeInTheDocument();
    expect(await screen.findByText('Payment & Settlement Details')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Close panel/i }));

    await user.click(await screen.findByRole('tab', { name: /Ledger Entries/i }));
    expect(await screen.findByText('PAY-2026-0777')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Print Paid Statement \(PDF\)/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print PDF Receipt/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Print Paid Statement \(PDF\)/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print PDF Receipt/i })).not.toBeInTheDocument();
    await user.click(screen.getByText('PAY-2026-0777'));
    await waitFor(() => {
      expect(getPaymentSpy).toHaveBeenCalledWith('pay-row-click');
    });
    expect(await screen.findByText('Payment Details — PAY-2026-0777')).toBeInTheDocument();
    expect(screen.getByText('FT-777888')).toBeInTheDocument();
  });
});
