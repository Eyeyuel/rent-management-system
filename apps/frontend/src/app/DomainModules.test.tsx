import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from './AppProviders.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { BuildingsPage } from '../pages/BuildingsPage.tsx';
import { FinancePage } from '../pages/FinancePage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { backupsService } from '../services/backups-notifications.service.ts';
import { financeService } from '../services/finance.service.ts';
import { healthService } from '../services/health.service.ts';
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

    const searchInput = screen.getByPlaceholderText(/Search rooms/i);
    await user.type(searchInput, 'Shop');
    expect(screen.getByText('Selam Trading')).toBeInTheDocument();
    expect(screen.queryByText('101')).not.toBeInTheDocument();

    // Opening the Room Details drawer shows size, computed rate/m², and full description without crowding the table
    await user.click(screen.getByRole('button', { name: 'View details for room 202' }));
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
});
