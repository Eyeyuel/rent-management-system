import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from './AppProviders.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { BuildingsPage } from '../pages/BuildingsPage.tsx';
import { FinancePage } from '../pages/FinancePage.tsx';
import { ReportsPage } from '../pages/ReportsPage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { backupsService } from '../services/backups-notifications.service.ts';
import { financeService } from '../services/finance.service.ts';
import { healthService } from '../services/health.service.ts';
import { reportsService } from '../services/reports.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { auditService } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

describe('Phase 8 Domain UI Modules', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
  });

  it('renders Buildings & Rooms TanStack Table and filters search results', async () => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });
    useAppStore.getState().setActiveBuildingId('b1');

    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([
      {
        id: 'b1',
        name: 'Bole Tower',
        code: 'BLD-A',
        address: 'Addis Ababa',
        totalFloors: 4,
        defaultVatEnabled: false,
        defaultWithholdingRateBps: 0,
        notes: null,
        roomCount: 2,
        occupiedRoomCount: 1,
        vacantRoomCount: 1,
        createdAt: '2026-11-30T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
    ]);

    vi.spyOn(buildingsService, 'listUtilities').mockResolvedValue([]);

    vi.spyOn(buildingsService, 'listRooms').mockResolvedValue({
      items: [
        {
          id: 'r1',
          buildingId: 'b1',
          buildingName: 'Bole Tower',
          buildingCode: 'BLD-A',
          roomNumber: '101',
          floor: 1,
          roomType: '1BR',
          sizeSqm: 45,
          monthlyRateCents: 1500000,
          status: 'VACANT',
          notes: 'Sunny corner flat overlooking the inner courtyard.',
          activeTenantName: null,
          createdAt: '2026-11-30T10:00:00.000Z',
          updatedAt: '2026-11-30T10:00:00.000Z',
        },
        {
          id: 'r2',
          buildingId: 'b1',
          buildingName: 'Bole Tower',
          buildingCode: 'BLD-A',
          roomNumber: '202',
          floor: 2,
          roomType: 'Shop',
          sizeSqm: 85,
          monthlyRateCents: 3000000,
          status: 'OCCUPIED',
          notes: 'Street-level retail storefront with double glass entrance.',
          activeTenantName: 'Selam Trading',
          createdAt: '2026-11-30T10:00:00.000Z',
          updatedAt: '2026-11-30T10:00:00.000Z',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 200,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={queryClient}>
        <AppShell>
          <BuildingsPage />
        </AppShell>
      </AppProviders>,
    );

    expect(await screen.findByText('Selam Trading', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('45 m²')).toBeInTheDocument();
    expect(screen.getByText('85 m²')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Room/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Building/i })).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search rooms/i);
    await user.type(searchInput, 'Shop');
    expect(screen.getByText('Selam Trading')).toBeInTheDocument();
    expect(screen.queryByText('101')).not.toBeInTheDocument();

    await user.clear(searchInput);
    expect(await screen.findByText('101')).toBeInTheDocument();

    const deleteRoomSpy = vi
      .spyOn(buildingsService, 'archiveRoom')
      .mockResolvedValue({ archived: true });
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete room' });
    await user.click(deleteButtons[0]!);
    expect(deleteRoomSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('Delete Room')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await waitFor(() => {
      expect(deleteRoomSpy).toHaveBeenCalledWith('r1');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Opening the Room Details drawer shows size, computed rate/m², and full description without crowding the table
    await user.click(await screen.findByRole('button', { name: 'View details for room 202' }));
    expect(await screen.findByText('Room 202 Details')).toBeInTheDocument();
    expect(
      screen.getByText('Street-level retail storefront with double glass entrance.'),
    ).toBeInTheDocument();
  });

  it('renders Finance overview KPIs and Charges table', async () => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'acct',
      fullName: 'Accountant',
      role: 'ACCOUNTANT',
      isActive: true,
    });

    vi.spyOn(financeService, 'getOverview').mockResolvedValue({
      totalBilledCents: 5000000,
      totalCollectedCents: 3500000,
      totalOutstandingCents: 1500000,
      totalExpensesCents: 500000,
      expenseCount: 2,
      netOperatingCents: 3000000,
      openChargeCount: 1,
      scheduledFutureCents: 0,
      scheduledChargeCount: 0,
    });
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [
        {
          id: 'c1',
          leaseId: 'l1',
          leaseNumber: 'LSE-2026-001',
          roomNumber: '101',
          buildingName: 'Bole Tower',
          tenantName: 'Dawit Tesfaye',
          tenantBrandName: null,
          tenantTinNumber: null,
          periodMonth: '2026-11',
          periodStartDate: '2026-11-01T12:00:00.000Z',
          periodEndDate: '2026-12-01T12:00:00.000Z',
          cycleMonths: 1,
          dueDate: '2026-11-05T00:00:00.000Z',
          baseRentCents: 5000000,
          utilitiesTotalCents: 0,
          vatRateBps: 0,
          vatCents: 0,
          withholdingRateBps: 0,
          withholdingCents: 0,
          amountCents: 5000000,
          paidCents: 0,
          outstandingCents: 5000000,
          status: 'OPEN',
          lineItems: [],
          notes: null,
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(financeService, 'listPayments').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
      summary: {
        totalNetAmountCents: 3500000,
        totalRentCollectedCents: 3500000,
        totalDepositsHeldCents: 500000,
        paymentCount: 2,
        depositCount: 1,
        reversalCount: 0,
      },
    });
    vi.spyOn(financeService, 'listExpenses').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
      summary: {
        totalActiveAmountCents: 500000,
        activeCount: 2,
        voidedCount: 0,
      },
    });
    vi.spyOn(tenantsLeasesService, 'listLeases').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([]);
    vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([]);

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell>
          <FinancePage />
        </AppShell>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('Dawit Tesfaye')).toBeInTheDocument();
    });
    expect(screen.getByText('Unpaid')).toBeInTheDocument();
    expect(screen.getAllByText('All-Time · To Today')).toHaveLength(2);
    expect(screen.getByText('70% Rate')).toBeInTheDocument();
    expect(screen.getByText(/Operating Expenses: ETB 5,000\.00 \(2\)/i)).toBeInTheDocument();
  });

  it('shows streamlined Admin Settings tabs including System Status', async () => {
    vi.spyOn(backupsService, 'listBackups').mockResolvedValue([]);
    vi.spyOn(auditService, 'listLogs').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    vi.spyOn(healthService, 'getHealth').mockResolvedValue({
      status: 'ok',
      timestamp: '2026-12-01T10:00:00.000Z',
      uptimeSeconds: 10,
      database: 'connected',
    });

    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });
    useAppStore.getState().setActiveBuildingId('b1');

    const getExportPrefsSpy = vi.fn().mockResolvedValue({
      defaultExportDir: '/home/admin/Documents',
      systemDefaultDir: '/home/admin/Documents',
      isCustomDir: false,
      askBeforeSaving: true,
    });
    const updateExportPrefsSpy = vi.fn().mockResolvedValue({
      defaultExportDir: '/home/admin/Documents',
      systemDefaultDir: '/home/admin/Documents',
      isCustomDir: false,
      askBeforeSaving: false,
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
      saveExportedFile: vi.fn().mockResolvedValue(null),
      getExportPreferences: getExportPrefsSpy,
      updateExportPreferences: updateExportPrefsSpy,
      openExportFolder: vi.fn().mockResolvedValue(''),
      exportPdfFromHtml: vi.fn().mockResolvedValue(null),
    };

    try {
      const user = userEvent.setup();
      render(
        <AppProviders
          queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <AppShell>
            <SettingsPage />
          </AppShell>
        </AppProviders>,
      );

      expect(screen.getByRole('tab', { name: /Backups & Restore/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Audit History/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Appearance/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /System Status/i })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /Users & Roles/i })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('tab', { name: /Notifications Boundary/i }),
      ).not.toBeInTheDocument();

      expect(await screen.findByText('Export & Download Location')).toBeInTheDocument();
      expect(screen.getByText('/home/admin/Documents')).toBeInTheDocument();
      const askSwitch = screen.getByRole('switch', {
        name: /Ask where to save each file before downloading/i,
      });
      expect(askSwitch).toBeChecked();
      await user.click(askSwitch);
      await waitFor(() => {
        expect(updateExportPrefsSpy).toHaveBeenCalledWith({ askBeforeSaving: false });
      });
    } finally {
      delete window.desktopApi;
    }
  });

  it('renders ReportsPage building scope badge, 4 owner KPIs, WHT column, merged Invoices/Utilities tab, and EN/AM/TI Excel export', async () => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });
    useAppStore.getState().setActiveBuildingId('b1');

    const getOverviewSpy = vi.spyOn(reportsService, 'getOverview').mockResolvedValue({
      generatedAt: '2026-12-02T10:00:00.000Z',
      month: '2026-12',
      fromMonth: '2026-12',
      toMonth: '2026-12',
      appliedFilters: {
        fromMonth: '2026-12',
        toMonth: '2026-12',
        buildingId: 'b1',
      },
      summary: {
        totalBaseRentCents: 1200000,
        totalVatCents: 180000,
        totalWithholdingCents: 24000,
        totalUtilitiesCents: 144000,
        totalBilledCents: 1500000,
        totalCollectedCents: 1200000,
        totalOutstandingCents: 300000,
        totalExpensesCents: 200000,
        netOperatingCents: 1000000,
        collectionRatePercent: 80,
        utilityEntryCount: 1,
        invoiceCount: 1,
        expenseEntryCount: 1,
        overdueLeaseCount: 0,
      },
      monthlyTrend: [
        {
          periodMonth: '2026-12',
          baseRentCents: 1200000,
          vatCents: 180000,
          withholdingCents: 24000,
          utilitiesTotalCents: 144000,
          billedCents: 1500000,
          collectedCents: 1200000,
          outstandingCents: 300000,
          expensesCents: 200000,
          netOperatingCents: 1000000,
          invoiceCount: 1,
          expenseCount: 1,
        },
      ],
      filterOptions: {
        buildings: [{ id: 'b1', code: 'BLD-A', name: 'Bole Tower' }],
        floors: [2],
        rooms: [
          {
            id: 'r1',
            buildingId: 'b1',
            floor: 2,
            roomNumber: '204',
            roomType: 'Office',
          },
        ],
        tenants: [{ id: 't1', fullName: 'Dawit Tesfaye', phone: '+251911223344' }],
        leases: [
          {
            id: 'l1',
            leaseNumber: 'LSE-001',
            buildingId: 'b1',
            floor: 2,
            roomId: 'r1',
            roomNumber: '204',
            tenantId: 't1',
            tenantName: 'Dawit Tesfaye',
            status: 'ACTIVE',
          },
        ],
        utilityNames: ['Electricity'],
      },
      collectionSummary: [
        {
          buildingId: 'b1',
          buildingName: 'Bole Tower',
          buildingCode: 'BLD-A',
          roomCount: 1,
          baseRentCents: 1200000,
          vatCents: 180000,
          withholdingCents: 24000,
          utilitiesTotalCents: 144000,
          billedCents: 1500000,
          collectedCents: 1200000,
          outstandingCents: 300000,
          expensesCents: 200000,
          netOperatingCents: 1000000,
          collectionRatePercent: 80,
        },
      ],
      utilityUsage: [
        {
          lineItemId: 'li1',
          periodMonth: '2026-12',
          buildingId: 'b1',
          buildingCode: 'BLD-A',
          buildingName: 'Bole Tower',
          floor: 2,
          roomId: 'r1',
          roomNumber: '204',
          tenantId: 't1',
          tenantName: 'Dawit Tesfaye',
          leaseId: 'l1',
          leaseNumber: 'LSE-001',
          utilityName: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'PER_SQM',
          unitLabel: 'm²',
          previousReading: null,
          currentReading: null,
          quantity: 50,
          unitRateCents: 2500,
          amountCents: 125000,
        },
      ],
      utilitySubtotals: [
        {
          utilityName: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'PER_SQM',
          unitLabel: 'm²',
          entryCount: 1,
          totalQuantity: 50,
          totalAmountCents: 125000,
        },
      ],
      invoiceTaxDetails: [],
      occupancy: [
        {
          buildingId: 'b1',
          buildingName: 'Bole Tower',
          buildingCode: 'BLD-A',
          totalRooms: 1,
          occupiedRooms: 1,
          vacantRooms: 0,
          maintenanceRooms: 0,
          occupancyRatePercent: 100,
          monthlyPotentialCents: 1200000,
          activeContractRentCents: 1200000,
          totalSizeSqm: 40,
          occupiedSizeSqm: 40,
        },
      ],
      unitPerformance: [
        {
          roomId: 'r1',
          buildingId: 'b1',
          buildingCode: 'BLD-A',
          buildingName: 'Bole Tower',
          floor: 2,
          roomNumber: '204',
          roomType: 'Office',
          sizeSqm: 40,
          monthlyRateCents: 1200000,
          ratePerSqmCents: 30000,
          status: 'OCCUPIED',
          activeTenantName: 'Dawit Tesfaye',
          leaseCount: 1,
          billedCents: 1500000,
          utilitiesBilledCents: 144000,
          collectedCents: 1200000,
          outstandingCents: 300000,
        },
      ],
      accountStatement: [],
      overdueBalances: [],
      expenseSummary: [
        {
          category: 'Maintenance',
          expenseCount: 1,
          totalAmountCents: 200000,
        },
      ],
      expenseEntries: [],
      tenantRoster: [],
      leaseRenewals: [
        {
          renewalId: 'ren-1',
          leaseId: 'l1',
          leaseNumber: 'LSE-001',
          buildingId: 'b1',
          buildingCode: 'BLD-A',
          buildingName: 'Bole Tower',
          floor: 2,
          roomNumber: '204',
          sizeSqm: 40,
          tenantId: 't1',
          tenantName: 'Dawit Tesfaye',
          tenantPhone: '+251911223344',
          leaseStartDate: '2026-01-01T00:00:00.000Z',
          previousEndDate: '2026-12-31T00:00:00.000Z',
          newEndDate: '2027-12-31T00:00:00.000Z',
          previousMonthlyRentCents: 1000000,
          newMonthlyRentCents: 1200000,
          rentChangeCents: 200000,
          renewedAt: '2026-12-01T10:00:00.000Z',
          notes: 'Annual CPI adjustment',
          performedByName: 'Admin',
        },
      ],
    });

    const exportExcelSpy = vi.spyOn(reportsService, 'exportDomainExcel').mockResolvedValue({
      filePath: '/tmp/utility-usage.xlsx',
      fileName: 'utility-usage.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: 5120,
    });

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell>
          <ReportsPage />
        </AppShell>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Bole Tower — Reports & Exports/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('BLD-A')).toBeInTheDocument();
    expect(screen.getByText('Collection & Financial Statement')).toBeInTheDocument();
    expect(screen.getAllByText('Operating Expenses').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/1 entries · Top: Maintenance \(100%\)/i)).toBeInTheDocument();
    expect(screen.getByText('− WHT')).toBeInTheDocument();
    expect(screen.getAllByText('80%').length).toBeGreaterThanOrEqual(2);

    // Switch to Rooms & Floors visual occupancy summary
    await user.click(screen.getByRole('tab', { name: /Rooms & Floors/i }));
    expect(await screen.findByText('Room Occupancy Mix')).toBeInTheDocument();
    expect(screen.getByText(/Floor 2/i)).toBeInTheDocument();

    // Switch to Operating Expenses -> By Category visual panel
    await user.click(screen.getByRole('tab', { name: /Operating Expenses/i }));
    await user.click(screen.getByRole('button', { name: /By Category/i }));
    expect(await screen.findByText('Category Spend Breakdown')).toBeInTheDocument();

    // Switch to Invoices & Taxes -> Utilities & Services sub-view
    await user.click(screen.getByRole('tab', { name: /Invoices & Taxes/i }));
    await user.click(screen.getByRole('button', { name: /Utilities & Services/i }));
    await waitFor(() => {
      expect(screen.getByText(/Electricity \(1 · 50 m²\)/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/50 m²/i).length).toBeGreaterThanOrEqual(2);

    // Select All Time preset -> queries overview with allTime: true
    await user.click(screen.getByRole('button', { name: 'All Time' }));
    await waitFor(() => {
      expect(getOverviewSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          allTime: true,
          buildingId: 'b1',
        }),
      );
    });

    // Select Last 6M preset -> exits allTime and re-queries overview with wider range
    await user.click(screen.getByRole('button', { name: 'Last 6M' }));
    await waitFor(() => {
      expect(getOverviewSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          allTime: false,
          buildingId: 'b1',
        }),
      );
    });

    // Export Excel on active Utilities & Services sub-view (via EN/AM/TI menu)
    await user.click(screen.getByRole('button', { name: /Export Excel/i }));
    await user.click(await screen.findByRole('menuitem', { name: /English/i }));
    await waitFor(() => {
      expect(exportExcelSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'utility-usage',
          buildingId: 'b1',
        }),
        'en',
      );
    });
    expect(await screen.findByText(/utility-usage\.xlsx/i)).toBeInTheDocument();

    // Switch to Tenant Roster -> Lease Renewal History sub-view (live snapshot chip in table toolbar)
    await user.click(screen.getByRole('tab', { name: /Tenant Roster/i }));
    expect(screen.getByText('Live snapshot as of today')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Lease Renewal History \(1\)/i }));
    await waitFor(() => {
      expect(screen.getByText('Annual CPI adjustment')).toBeInTheDocument();
    });
  });

  it('opens LeaseDetailsDrawer when clicking Lease # in Rent Charges or Ledger Entries', async () => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });

    vi.spyOn(financeService, 'getOverview').mockResolvedValue({
      totalBilledCents: 5000000,
      totalCollectedCents: 5000000,
      totalOutstandingCents: 0,
      totalExpensesCents: 0,
      netOperatingCents: 5000000,
      openChargeCount: 0,
      scheduledFutureCents: 0,
      scheduledChargeCount: 0,
    });
    vi.spyOn(financeService, 'listCharges').mockResolvedValue({
      items: [
        {
          id: 'c1',
          leaseId: 'l1',
          leaseNumber: 'LSE-2026-001',
          roomNumber: '101',
          buildingName: 'Bole Tower',
          tenantName: 'Dawit Tesfaye',
          tenantBrandName: 'Dawit Coffee Roasters',
          tenantTinNumber: '0011223344',
          periodMonth: '2026-11',
          periodStartDate: '2026-11-01T12:00:00.000Z',
          periodEndDate: '2026-12-01T12:00:00.000Z',
          cycleMonths: 1,
          dueDate: '2026-11-05T00:00:00.000Z',
          baseRentCents: 5000000,
          utilitiesTotalCents: 0,
          vatRateBps: 0,
          vatCents: 0,
          withholdingRateBps: 0,
          withholdingCents: 0,
          amountCents: 5000000,
          paidCents: 5000000,
          outstandingCents: 0,
          status: 'PAID',
          lineItems: [],
          notes: null,
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(financeService, 'listPayments').mockResolvedValue({
      items: [
        {
          id: 'p1',
          entryNumber: 'PAY-2026-0001',
          entryType: 'PAYMENT',
          leaseId: 'l1',
          leaseNumber: 'LSE-2026-001',
          chargeId: 'c1',
          chargePeriodMonth: '2026-11',
          relatedEntryId: null,
          relatedEntryNumber: null,
          roomNumber: '101',
          buildingName: 'Bole Tower',
          tenantName: 'Dawit Tesfaye',
          tenantBrandName: 'Dawit Coffee Roasters',
          tenantTinNumber: '0011223344',
          amountCents: 5000000,
          paymentMethod: 'CASH',
          bankName: null,
          chequeNumber: null,
          referenceNumber: 'RCPT-1',
          paidAt: '2026-11-01T10:00:00.000Z',
          depositDate: null,
          reason: null,
          recordedByUsername: 'admin',
          isReversed: false,
          createdAt: '2026-11-01T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(financeService, 'listExpenses').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    vi.spyOn(tenantsLeasesService, 'listLeases').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    const getLeaseSpy = vi.spyOn(tenantsLeasesService, 'getLease').mockResolvedValue({
      id: 'l1',
      leaseNumber: 'LSE-2026-001',
      roomId: 'r1',
      roomNumber: '101',
      roomSizeSqm: 45,
      buildingId: 'b1',
      buildingName: 'Bole Tower',
      tenantId: 't1',
      tenantName: 'Dawit Tesfaye',
      tenantPhone: '+251911223344',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
      initialEndDate: '2026-12-31T00:00:00.000Z',
      monthlyRentCents: 5000000,
      initialMonthlyRentCents: 5000000,
      depositCents: 5000000,
      billingDay: 1,
      paymentFrequencyMonths: 1,
      vatEnabled: false,
      withholdingRateBps: 0,
      utilities: [],
      renewals: [],
      status: 'ACTIVE',
      notes: null,
      terminatedAt: null,
      terminationReason: null,
      totalChargedCents: 5000000,
      totalPaidCents: 5000000,
      balanceCents: 0,
      scheduledChargeCount: 0,
      scheduledFutureCents: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([]);
    vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([]);

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell>
          <FinancePage />
        </AppShell>
      </AppProviders>,
    );

    const chargeLeaseBtn = await screen.findByRole('button', { name: 'LSE-2026-001' });
    await user.click(chargeLeaseBtn);

    expect(await screen.findByText(/Lease LSE-2026-001 — Details & History/i)).toBeInTheDocument();
    expect(getLeaseSpy).toHaveBeenCalledWith('l1');

    await user.click(screen.getByRole('button', { name: /Close panel/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Lease LSE-2026-001 — Details & History/i)).not.toBeInTheDocument();
    });

    await user.click(await screen.findByRole('tab', { name: /Ledger Entries/i }));
    const ledgerLeaseBtn = await screen.findByRole('button', { name: 'LSE-2026-001' });
    await user.click(ledgerLeaseBtn);

    expect(await screen.findByText(/Lease LSE-2026-001 — Details & History/i)).toBeInTheDocument();
  });
});
