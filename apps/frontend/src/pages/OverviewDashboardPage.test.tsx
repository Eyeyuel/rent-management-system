import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { BuildingDashboardOverview } from '@rent/shared-types';
import { vi } from 'vitest';
import { AppProviders } from '../app/AppProviders.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { financeService } from '../services/finance.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { OverviewDashboardPage } from './OverviewDashboardPage.tsx';

function makeDashboard(
  overrides: Partial<BuildingDashboardOverview> = {},
): BuildingDashboardOverview {
  const building = {
    id: 'b1',
    name: 'Bole Tower A',
    code: 'BLD-A',
    address: 'Bole Road, Addis Ababa',
    totalFloors: 5,
    defaultVatEnabled: false,
    defaultWithholdingRateBps: 0,
    notes: null,
    roomCount: 10,
    occupiedRoomCount: 7,
    vacantRoomCount: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  return {
    building,
    finance: {
      totalBilledCents: 12_000_000,
      totalCollectedCents: 9_500_000,
      totalOutstandingCents: 2_500_000,
      totalExpensesCents: 1_200_000,
      netOperatingCents: 8_300_000,
      openChargeCount: 2,
      scheduledFutureCents: 0,
      scheduledChargeCount: 0,
    },
    occupancyRatePercent: 70,
    activeLeaseCount: 7,
    tenantCount: 7,
    overdueLeaseCount: 1,
    roomStatusBreakdown: {
      occupied: 7,
      vacant: 2,
      maintenance: 1,
    },
    monthlyTrend: [
      {
        month: '2026-07',
        billedCents: 2_000_000,
        collectedCents: 1_800_000,
        expensesCents: 200_000,
      },
      {
        month: '2026-08',
        billedCents: 2_000_000,
        collectedCents: 1_900_000,
        expensesCents: 150_000,
      },
      {
        month: '2026-09',
        billedCents: 2_000_000,
        collectedCents: 1_700_000,
        expensesCents: 300_000,
      },
      {
        month: '2026-10',
        billedCents: 2_000_000,
        collectedCents: 2_000_000,
        expensesCents: 250_000,
      },
      {
        month: '2026-11',
        billedCents: 2_000_000,
        collectedCents: 1_100_000,
        expensesCents: 150_000,
      },
      {
        month: '2026-12',
        billedCents: 2_000_000,
        collectedCents: 1_000_000,
        expensesCents: 150_000,
      },
    ],
    dailyCollectedSparkline: Array.from({ length: 14 }, (_, i) => i * 100),
    dailyBilledSparkline: Array.from({ length: 14 }, (_, i) => i * 50),
    dailyExpenseSparkline: Array.from({ length: 14 }, (_, i) => i * 20),
    sparklineDates: Array.from(
      { length: 14 },
      (_, i) => `2026-11-${String(18 + i).padStart(2, '0')}`,
    ),
    dailyOccupancySparkline: Array.from({ length: 14 }, (_, i) => (i < 7 ? 60 : 70)),
    overdueBalances: [
      {
        leaseId: 'l1',
        leaseNumber: 'LSE-2026-001',
        buildingName: 'Bole Tower A',
        floor: 2,
        roomNumber: '204',
        tenantName: 'Dawit Tesfaye',
        tenantPhone: '+251911223344',
        overdueChargeCount: 1,
        earliestDueDate: '2026-11-05T00:00:00.000Z',
        daysOverdue: 26,
        agingBucket: '1-30',
        overdueAmountCents: 2_500_000,
      },
    ],
    upcomingPaymentReminders: [],
    recentPayments: [
      {
        id: 'p1',
        entryNumber: 'PAY-20261201-AAA111',
        entryType: 'PAYMENT',
        leaseId: 'l1',
        leaseNumber: 'LSE-2026-001',
        roomNumber: '204',
        buildingName: 'Bole Tower A',
        tenantName: 'Dawit Tesfaye',
        tenantBrandName: null,
        tenantTinNumber: null,
        chargeId: 'c1',
        chargePeriodMonth: '2026-12',
        relatedEntryId: null,
        relatedEntryNumber: null,
        amountCents: 1_000_000,
        paymentMethod: 'BANK_TRANSFER',
        bankName: 'Commercial Bank of Ethiopia',
        chequeNumber: null,
        referenceNumber: 'FT-100',
        paidAt: '2026-12-01T08:00:00.000Z',
        depositDate: '2026-12-01T08:00:00.000Z',
        reason: null,
        recordedByUsername: 'admin',
        isReversed: false,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ],
    recentExpenses: [],
    ...overrides,
  };
}

describe('OverviewDashboardPage', () => {
  beforeEach(() => {
    vi.spyOn(financeService, 'listUpcomingReminders').mockResolvedValue([]);
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin User',
      role: 'ADMIN',
      isActive: true,
    });
    useAppStore.getState().setActiveBuildingId('b1');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
  });

  it('renders active building KPIs, charts, overdue balances, and recent ledger entries', async () => {
    const mockData = makeDashboard();
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([mockData.building]);
    vi.spyOn(buildingsService, 'getBuildingDashboard').mockResolvedValue(mockData);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <AppProviders queryClient={queryClient}>
        <AppShell>
          <OverviewDashboardPage />
        </AppShell>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /Bole Tower A — Building Overview/i }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('70.0%')).toBeInTheDocument();
    expect(screen.getByText(/7 \/ 10 rooms occupied/i)).toBeInTheDocument();
    expect(screen.getByText(/Collection & Billing Trend/i)).toBeInTheDocument();
    expect(screen.getByText(/Monthly Revenue vs Expenses/i)).toBeInTheDocument();
    expect(screen.getByText(/Room Occupancy Mix/i)).toBeInTheDocument();
    expect(screen.getByText(/Dawit Tesfaye • 204/i)).toBeInTheDocument();
    expect(screen.getByText(/PAY-20261201-AAA111/i)).toBeInTheDocument();
  });

  it('shows guided Add Your First Room banner when building has zero rooms', async () => {
    const emptyData = makeDashboard({
      building: {
        id: 'b1',
        name: 'Fresh Building',
        code: 'FRS-1',
        address: 'Kazanchis',
        totalFloors: 2,
        defaultVatEnabled: false,
        defaultWithholdingRateBps: 0,
        notes: null,
        roomCount: 0,
        occupiedRoomCount: 0,
        vacantRoomCount: 0,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      occupancyRatePercent: 0,
      roomStatusBreakdown: { occupied: 0, vacant: 0, maintenance: 0 },
      monthlyTrend: [
        { month: '2026-07', billedCents: 0, collectedCents: 0, expensesCents: 0 },
        { month: '2026-08', billedCents: 0, collectedCents: 0, expensesCents: 0 },
        { month: '2026-09', billedCents: 0, collectedCents: 0, expensesCents: 0 },
        { month: '2026-10', billedCents: 0, collectedCents: 0, expensesCents: 0 },
        { month: '2026-11', billedCents: 0, collectedCents: 0, expensesCents: 0 },
        { month: '2026-12', billedCents: 0, collectedCents: 0, expensesCents: 0 },
      ],
      dailyOccupancySparkline: Array.from({ length: 14 }, () => 0),
      overdueBalances: [],
      recentPayments: [],
    });

    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([emptyData.building]);
    vi.spyOn(buildingsService, 'getBuildingDashboard').mockResolvedValue(emptyData);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <AppProviders queryClient={queryClient}>
        <OverviewDashboardPage />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Fresh Building does not have any rooms yet/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Add Your First Room/i })).toBeInTheDocument();
    expect(
      screen.getAllByText(/No billing or payment activity recorded for recent months yet/i).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
