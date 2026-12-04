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
      netOperatingCents: 3000000,
      openChargeCount: 1,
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
          periodMonth: '2026-11',
          dueDate: '2026-11-05T00:00:00.000Z',
          baseRentCents: 5000000,
          utilitiesTotalCents: 0,
          lateFeeCents: 0,
          vatRateBps: 0,
          vatCents: 0,
          withholdingRateBps: 0,
          withholdingCents: 0,
          amountCents: 5000000,
          paidCents: 3500000,
          outstandingCents: 1500000,
          status: 'PARTIAL',
          lateFeeDecision: 'PENDING',
          lateFeeDecisionAt: null,
          lateFeeNote: null,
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
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([]);
    vi.spyOn(financeService, 'listOverduePrompts').mockResolvedValue([]);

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
    expect(screen.getByText('Partial')).toBeInTheDocument();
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
    expect(screen.queryByRole('tab', { name: /Notifications Boundary/i })).not.toBeInTheDocument();
  });

  it('renders ReportsPage scope filters, KPI strip, Utility & Meters, and scoped Excel export', async () => {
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
        totalLateFeesCents: 0,
        totalBilledCents: 1500000,
        totalCollectedCents: 1200000,
        totalOutstandingCents: 300000,
        totalExpensesCents: 200000,
        netOperatingCents: 1000000,
        collectionRatePercent: 80,
        utilityEntryCount: 1,
        invoiceCount: 1,
        overdueLeaseCount: 0,
      },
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
          lateFeeCents: 0,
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
          billingMode: 'METERED',
          unitLabel: 'kWh',
          previousReading: 1250,
          currentReading: 1500,
          quantity: 250,
          unitRateCents: 576,
          amountCents: 144000,
        },
      ],
      utilitySubtotals: [
        {
          utilityName: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'METERED',
          unitLabel: 'kWh',
          entryCount: 1,
          totalQuantity: 250,
          totalAmountCents: 144000,
        },
      ],
      invoiceTaxDetails: [],
      occupancy: [],
      unitPerformance: [],
      accountStatement: [],
      overdueBalances: [],
      expenseSummary: [],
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
      expect(screen.getByText(/BLD-A · Bole Tower/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('80%').length).toBeGreaterThanOrEqual(2);

    // Switch to Utility & Meters tab
    await user.click(screen.getByRole('tab', { name: /Utility & Meters/i }));
    await waitFor(() => {
      expect(screen.getByText(/Electricity \(1 · 250 kWh\)/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/250 kWh/i).length).toBeGreaterThanOrEqual(2);

    // Select Last 6M preset -> re-queries overview with wider range
    await user.click(screen.getByRole('button', { name: 'Last 6M' }));
    await waitFor(() => {
      expect(getOverviewSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          buildingId: 'b1',
        }),
      );
    });

    // Export Excel on active Utility & Meters tab
    await user.click(screen.getByRole('button', { name: /Export Excel/i }));
    await waitFor(() => {
      expect(exportExcelSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'utility-usage',
          buildingId: 'b1',
        }),
      );
    });

    // Switch to Tenant Roster -> Lease Renewal History sub-view
    await user.click(screen.getByRole('tab', { name: /Tenant Roster/i }));
    await user.click(screen.getByRole('button', { name: /Lease Renewal History \(1\)/i }));
    await waitFor(() => {
      expect(screen.getByText('Annual CPI adjustment')).toBeInTheDocument();
    });
  });
});
