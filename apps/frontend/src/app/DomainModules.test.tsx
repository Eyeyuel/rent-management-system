import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AppProviders } from './AppProviders.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { BuildingsPage } from '../pages/BuildingsPage.tsx';
import { FinancePage } from '../pages/FinancePage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { backupsService, notificationsService } from '../services/backups-notifications.service.ts';
import { financeService } from '../services/finance.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { auditService, usersService } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

describe('Phase 8 Domain UI Modules', () => {
  afterEach(() => {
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

    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([
      {
        id: 'b1',
        name: 'Bole Tower',
        code: 'BLD-A',
        address: 'Addis Ababa',
        totalFloors: 4,
        notes: null,
        roomCount: 2,
        occupiedRoomCount: 1,
        vacantRoomCount: 1,
        createdAt: '2026-11-30T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
    ]);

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
          monthlyRateCents: 1500000,
          status: 'VACANT',
          notes: null,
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
          monthlyRateCents: 3000000,
          status: 'OCCUPIED',
          notes: null,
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

    await waitFor(() => {
      expect(screen.getByText('Selam Trading')).toBeInTheDocument();
    });
    expect(screen.getByText('101')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search rooms/i);
    await user.type(searchInput, 'Shop');
    expect(screen.getByText('Selam Trading')).toBeInTheDocument();
    expect(screen.queryByText('101')).not.toBeInTheDocument();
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
          amountCents: 5000000,
          paidCents: 3500000,
          outstandingCents: 1500000,
          status: 'PARTIAL',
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
    expect(screen.getByText('PARTIAL')).toBeInTheDocument();
  });

  it('shows Backup, Users, and Audit tabs for ADMIN and hides Users/Backups for STAFF', async () => {
    vi.spyOn(backupsService, 'listBackups').mockResolvedValue([]);
    vi.spyOn(usersService, 'listUsers').mockResolvedValue([]);
    vi.spyOn(auditService, 'listLogs').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    vi.spyOn(notificationsService, 'listLogs').mockResolvedValue({
      adapterMode: 'offline-noop',
      items: [],
    });

    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
    });

    const { unmount } = render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell>
          <SettingsPage />
        </AppShell>
      </AppProviders>,
    );

    expect(screen.getByRole('tab', { name: /Backups & Restore/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Users & Roles/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Audit History/i })).toBeInTheDocument();
    unmount();

    useAppStore.getState().setAuthSession('tok', {
      id: 'u2',
      username: 'staff',
      fullName: 'Staff User',
      role: 'STAFF',
      isActive: true,
    });

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell>
          <SettingsPage />
        </AppShell>
      </AppProviders>,
    );

    expect(screen.queryByRole('tab', { name: /Backups & Restore/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Users & Roles/i })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Notifications Boundary/i })).toBeInTheDocument();
  });
});
