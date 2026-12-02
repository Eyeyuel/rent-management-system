import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BuildingRecord } from '@rent/shared-types';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { buildingsService } from '../../services/buildings.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { BuildingGate } from './BuildingGate.tsx';

function makeBuilding(overrides: Partial<BuildingRecord> = {}): BuildingRecord {
  return {
    id: 'b1',
    name: 'Bole Tower A',
    code: 'BLD-A',
    address: 'Bole Road, Addis Ababa',
    totalFloors: 5,
    defaultVatEnabled: false,
    defaultWithholdingRateBps: 0,
    notes: null,
    roomCount: 4,
    occupiedRoomCount: 3,
    vacantRoomCount: 1,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('BuildingGate', () => {
  beforeEach(() => {
    useAppStore.getState().setAuthSession('tok', {
      id: 'u1',
      username: 'admin',
      fullName: 'Admin User',
      role: 'ADMIN',
      isActive: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAppStore.getState().clearAuthSession();
  });

  it('saves and continues in one click when adding a single building on onboarding', async () => {
    const storedBuildings: BuildingRecord[] = [];
    vi.spyOn(buildingsService, 'listBuildings').mockImplementation(async () => [
      ...storedBuildings,
    ]);
    vi.spyOn(buildingsService, 'createBuilding').mockImplementation(async (input) => {
      const created = makeBuilding({
        id: `b-${storedBuildings.length + 1}`,
        name: input.name,
        code: input.code,
        address: input.address,
        totalFloors: input.totalFloors,
        roomCount: 0,
        occupiedRoomCount: 0,
        vacantRoomCount: 0,
      });
      storedBuildings.push(created);
      return created;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={queryClient}>
        <BuildingGate>
          <div>Workspace Unlocked</div>
        </BuildingGate>
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /Add Your First Building/i }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Building Name/i), 'Bole Tower A');
    await user.type(screen.getByLabelText(/Building Code/i), 'BLD-A');
    await user.type(screen.getByLabelText(/Address/i), 'Bole Road');
    await user.click(screen.getByRole('button', { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(screen.getByText('Workspace Unlocked')).toBeInTheDocument();
    });
    expect(useAppStore.getState().activeBuildingId).toBe('b-1');
  });

  it('queues multiple buildings with Save & Add Another and enters workspace on Continue to Dashboard', async () => {
    const storedBuildings: BuildingRecord[] = [];
    vi.spyOn(buildingsService, 'listBuildings').mockImplementation(async () => [
      ...storedBuildings,
    ]);
    vi.spyOn(buildingsService, 'createBuilding').mockImplementation(async (input) => {
      const created = makeBuilding({
        id: `b-${storedBuildings.length + 1}`,
        name: input.name,
        code: input.code,
        address: input.address,
        totalFloors: input.totalFloors,
        roomCount: 0,
        occupiedRoomCount: 0,
        vacantRoomCount: 0,
      });
      storedBuildings.push(created);
      return created;
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={queryClient}>
        <BuildingGate>
          <div>Workspace Unlocked</div>
        </BuildingGate>
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /Add Your First Building/i }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Building Name/i), 'Bole Tower A');
    await user.type(screen.getByLabelText(/Building Code/i), 'BLD-A');
    await user.type(screen.getByLabelText(/Address/i), 'Bole Road');
    await user.click(screen.getByRole('button', { name: /Save & Add Another/i }));

    await waitFor(() => {
      expect(screen.getByText('Bole Tower A')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Continue to Dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText('Workspace Unlocked')).toBeInTheDocument();
    });
    expect(useAppStore.getState().activeBuildingId).toBe('b-1');
  });

  it('auto-selects a single building when returning', async () => {
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([makeBuilding()]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <AppProviders queryClient={queryClient}>
        <BuildingGate>
          <div>Single Building Ready</div>
        </BuildingGate>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(screen.getByText('Single Building Ready')).toBeInTheDocument();
    });
    expect(useAppStore.getState().activeBuildingId).toBe('b1');
  });

  it('shows building picker when 2+ buildings exist and no building is active yet', async () => {
    vi.spyOn(buildingsService, 'listBuildings').mockResolvedValue([
      makeBuilding({ id: 'b1', name: 'Alpha Plaza', code: 'ALP' }),
      makeBuilding({ id: 'b2', name: 'Beta Complex', code: 'BET' }),
    ]);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={queryClient}>
        <BuildingGate>
          <div>Managed Workspace</div>
        </BuildingGate>
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /Choose a Building to Manage/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Alpha Plaza')).toBeInTheDocument();
    expect(screen.getByText('Beta Complex')).toBeInTheDocument();

    const manageButtons = screen.getAllByRole('button', { name: /Manage Building/i });
    await user.click(manageButtons[1]!);

    await waitFor(() => {
      expect(screen.getByText('Managed Workspace')).toBeInTheDocument();
    });
    expect(useAppStore.getState().activeBuildingId).toBe('b2');
  });
});
