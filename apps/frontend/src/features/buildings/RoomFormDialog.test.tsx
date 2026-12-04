import { QueryClient } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BuildingRecord, RoomRecord } from '@rent/shared-types';
import {
  formatFloorDisplayName,
  formatFloorShortCode,
  formatRoomNumber,
  isRoomNumberValidForFloor,
  parseRoomNumber,
  suggestNextRoomUnit,
} from '@rent/shared-utils';
import { roomQuerySchema } from '@rent/shared-validation';
import { vi } from 'vitest';
import { AppProviders } from '../../app/AppProviders.tsx';
import { buildingsService } from '../../services/buildings.service.ts';
import { RoomFormDialog } from './RoomFormDialog.tsx';

const SAMPLE_BUILDING: BuildingRecord = {
  id: 'b-1',
  name: 'Bole Tower A',
  code: 'BLD-A',
  address: 'Bole Road',
  totalFloors: 12,
  defaultVatEnabled: false,
  defaultWithholdingRateBps: 0,
  notes: null,
  roomCount: 2,
  occupiedRoomCount: 1,
  vacantRoomCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const SMALL_BUILDING: BuildingRecord = {
  ...SAMPLE_BUILDING,
  id: 'b-2',
  name: 'Small Villa',
  code: 'BLD-S',
  totalFloors: 2,
};

function makeRoom(
  id: string,
  buildingId: string,
  floor: number,
  roomNumber: string,
  overrides: Partial<RoomRecord> = {},
): RoomRecord {
  return {
    id,
    buildingId,
    buildingName: 'Bole Tower A',
    buildingCode: 'BLD-A',
    roomNumber,
    floor,
    roomType: 'Office',
    sizeSqm: 35,
    monthlyRateCents: 1_500_000,
    status: 'VACANT',
    notes: null,
    activeTenantName: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Shared room numbering helpers', () => {
  it('formats and parses ground, upper, double-digit, and basement room numbers', () => {
    expect(formatRoomNumber(0, 1)).toBe('001');
    expect(formatRoomNumber(1, 2)).toBe('102');
    expect(formatRoomNumber(10, 1)).toBe('1001');
    expect(formatRoomNumber(11, 15)).toBe('1115');
    expect(formatRoomNumber(-1, 1)).toBe('B101');
    expect(formatRoomNumber(-2, 9)).toBe('B209');

    expect(parseRoomNumber('001')).toEqual({ floor: 0, unitNumber: 1, normalized: '001' });
    expect(parseRoomNumber('1001')).toEqual({ floor: 10, unitNumber: 1, normalized: '1001' });
    expect(parseRoomNumber('b105')).toEqual({ floor: -1, unitNumber: 5, normalized: 'B105' });

    expect(parseRoomNumber('000')).toBeNull();
    expect(parseRoomNumber('100')).toBeNull();
    expect(parseRoomNumber('B100')).toBeNull();
    expect(parseRoomNumber('G-01')).toBeNull();
    expect(parseRoomNumber('1A')).toBeNull();

    expect(isRoomNumberValidForFloor('001', 0)).toBe(true);
    expect(isRoomNumberValidForFloor('101', 0)).toBe(false);
    expect(isRoomNumberValidForFloor('B101', -1)).toBe(true);
    expect(isRoomNumberValidForFloor('1001', 10)).toBe(true);
  });

  it('suggests next unit on floor and formats readable floor labels across locales', () => {
    expect(suggestNextRoomUnit(0, [])).toBe(1);
    expect(suggestNextRoomUnit(0, ['001', '002'])).toBe(3);
    expect(suggestNextRoomUnit(-1, ['B101', 'B103'])).toBe(4);
    const fullFloor = Array.from({ length: 99 }, (_, i) => formatRoomNumber(1, i + 1));
    expect(suggestNextRoomUnit(1, fullFloor)).toBeNull();

    expect(formatFloorShortCode(-1)).toBe('B1');
    expect(formatFloorShortCode(0)).toBe('G');
    expect(formatFloorShortCode(10)).toBe('F10');

    expect(formatFloorDisplayName(-1, 'en')).toBe('Basement 1 (B1)');
    expect(formatFloorDisplayName(0, 'en')).toBe('Ground (0)');
    expect(formatFloorDisplayName(0, 'am')).toBe('ምድር ቤት (0)');
    expect(formatFloorDisplayName(0, 'ti')).toBe('ምድሪ ቤት (0)');
  });
});

function mockListRoomsStrict(allItems: RoomRecord[]) {
  return vi.spyOn(buildingsService, 'listRooms').mockImplementation(async (params = {}) => {
    const parsed = roomQuerySchema.parse(params);
    const filtered = parsed.buildingId
      ? allItems.filter((item) => item.buildingId === parsed.buildingId)
      : allItems;
    const start = (parsed.page - 1) * parsed.pageSize;
    return {
      items: filtered.slice(start, start + parsed.pageSize),
      total: filtered.length,
      page: parsed.page,
      pageSize: parsed.pageSize,
    };
  });
}

describe('RoomFormDialog smart floor-prefixed room registration', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('auto-suggests next free unit, displays taken floor chips, supports 1-click conflict fix, and submits exact roomNumber', async () => {
    const listSpy = mockListRoomsStrict([
      makeRoom('r-1', 'b-1', 0, '001'),
      makeRoom('r-2', 'b-1', 1, '101'),
      makeRoom('r-3', 'b-1', 1, '102'),
    ]);
    const createRoomSpy = vi
      .spyOn(buildingsService, 'createRoom')
      .mockResolvedValue(makeRoom('r-4', 'b-1', -1, 'B101'));
    const onClose = vi.fn();
    const onSaved = vi.fn().mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SAMPLE_BUILDING]}
          defaultBuildingId="b-1"
          onClose={onClose}
          onSaved={onSaved}
        />
      </AppProviders>,
    );

    // Floor 1 already has 101 and 102 -> auto-suggests 103 & displays taken chips
    expect(await screen.findByText('103')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 200 }));
    expect(screen.getByText(/Already registered on this floor:/i)).toBeInTheDocument();
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('102')).toBeInTheDocument();

    // Active building is shown read-only with no Building combobox
    expect(screen.getByText('BLD-A — Bole Tower A')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /^Building$/i })).not.toBeInTheDocument();

    // Switch floor to 0 -> auto-suggests 002 (001 already exists)
    const floorInput = screen.getByLabelText(/^Floor$/i);
    await user.clear(floorInput);
    await user.type(floorInput, '0');
    expect(await screen.findByText('002')).toBeInTheDocument();
    expect(screen.getAllByText(/Ground \(0\)/i).length).toBeGreaterThanOrEqual(1);

    // Manually enter already-used unit 01 -> flags duplicate, shows Taken badge & 1-click recovery
    const unitInput = screen.getByLabelText(/Unit # on Floor/i);
    await user.clear(unitInput);
    await user.type(unitInput, '1');
    expect(
      (await screen.findAllByText(/Room 001 already exists in this building/i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('001 • Taken')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeDisabled();

    // Click 1-click "Use 002" button -> restores valid next room & re-enables submit
    await user.click(screen.getByRole('button', { name: /Use 002/i }));
    expect(await screen.findByText('002')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeEnabled();

    // Switch floor down to -1 (Basement 1) -> auto-suggests B101
    await user.clear(floorInput);
    await user.type(floorInput, '-1');
    expect(await screen.findByText('B101')).toBeInTheDocument();
    expect(screen.getAllByText(/Basement 1 \(B1\)/i).length).toBeGreaterThanOrEqual(1);

    // Switch to floor 10 -> auto-suggests 1001
    await user.clear(floorInput);
    await user.type(floorInput, '10');
    expect(await screen.findByText('1001')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create Room/i }));

    await waitFor(() => {
      expect(createRoomSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          buildingId: 'b-1',
          floor: 10,
          roomNumber: '1001',
          roomType: 'Office',
          status: 'VACANT',
        }),
      );
    });
  });

  it('offers the fixed 10 room types and limits new room status to Vacant and Maintenance', async () => {
    mockListRoomsStrict([]);
    const createRoomSpy = vi
      .spyOn(buildingsService, 'createRoom')
      .mockResolvedValue(makeRoom('r-new', 'b-1', 1, '101', { roomType: 'Electronic Shop' }));

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SAMPLE_BUILDING, SMALL_BUILDING]}
          defaultBuildingId="b-1"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    expect(await screen.findByText('101')).toBeInTheDocument();

    // Check Status options exclude Occupied
    await user.click(screen.getByRole('combobox', { name: /Status/i }));
    const statusListbox = await screen.findByRole('listbox');
    expect(within(statusListbox).getByRole('option', { name: 'Vacant' })).toBeInTheDocument();
    expect(within(statusListbox).getByRole('option', { name: 'Maintenance' })).toBeInTheDocument();
    expect(
      within(statusListbox).queryByRole('option', { name: 'Occupied' }),
    ).not.toBeInTheDocument();
    await user.click(within(statusListbox).getByRole('option', { name: 'Maintenance' }));

    // Select a standardized Room Type
    await user.click(screen.getByRole('combobox', { name: /Room Type/i }));
    const typeListbox = await screen.findByRole('listbox');
    expect(within(typeListbox).getByRole('option', { name: 'Display' })).toBeInTheDocument();
    expect(within(typeListbox).getByRole('option', { name: 'Boutique Store' })).toBeInTheDocument();
    await user.click(within(typeListbox).getByRole('option', { name: 'Electronic Shop' }));

    await user.click(screen.getByRole('button', { name: /Create Room/i }));

    await waitFor(() => {
      expect(createRoomSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          buildingId: 'b-1',
          roomType: 'Electronic Shop',
          status: 'MAINTENANCE',
        }),
      );
    });
  });

  it('locks Status to Occupied when editing an actively leased room', async () => {
    mockListRoomsStrict([]);
    const updateRoomSpy = vi
      .spyOn(buildingsService, 'updateRoom')
      .mockResolvedValue(
        makeRoom('r-occ', 'b-1', 1, '101', { status: 'OCCUPIED', roomType: 'Shop' }),
      );

    const occupiedRoom = makeRoom('r-occ', 'b-1', 1, '101', {
      status: 'OCCUPIED',
      roomType: 'Shop',
      sizeSqm: 40,
      monthlyRateCents: 2_000_000,
    });

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={occupiedRoom}
          buildings={[SAMPLE_BUILDING]}
          defaultBuildingId="b-1"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    const statusSelect = await screen.findByRole('combobox', { name: /Status/i });
    expect(statusSelect).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText(/Occupied status is managed automatically by an active lease/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateRoomSpy).toHaveBeenCalledTimes(1);
    });
    expect(updateRoomSpy.mock.calls[0]?.[1]).not.toHaveProperty('status');
  });

  it('computes monthly rate live in Price per m² mode and submits calculated monthlyRate', async () => {
    mockListRoomsStrict([]);
    const createRoomSpy = vi
      .spyOn(buildingsService, 'createRoom')
      .mockResolvedValue(
        makeRoom('r-sqm', 'b-1', 1, '101', { sizeSqm: 45, monthlyRateCents: 2_250_000 }),
      );

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SAMPLE_BUILDING]}
          defaultBuildingId="b-1"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    expect(await screen.findByText('101')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Price per m²/i }));

    // Incomplete m² inputs disable Create Room and show guidance
    expect(
      await screen.findByText(
        /Enter a valid Size \(m²\) and Price per m² to calculate Monthly Rate/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeDisabled();

    const sizeInput = screen.getByLabelText(/Size \(m²\)/i);
    await user.clear(sizeInput);
    await user.type(sizeInput, '45');

    const pricePerSqmInput = screen.getByLabelText(/Price per m² \(ETB\)/i);
    await user.type(pricePerSqmInput, '500');

    expect(await screen.findByText(/ETB 22,500\.00/i)).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Create Room/i });
    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    await waitFor(() => {
      expect(createRoomSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          buildingId: 'b-1',
          sizeSqm: 45,
          monthlyRate: 22500,
        }),
      );
    });
  });

  it('blocks floor exceeding building totalFloors', async () => {
    mockListRoomsStrict([]);

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SMALL_BUILDING]}
          defaultBuildingId="b-2"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    const floorInput = await screen.findByLabelText(/^Floor$/i);
    await user.clear(floorInput);
    await user.type(floorInput, '3');

    expect(
      (await screen.findAllByText(/Floor cannot exceed this building’s max floor \(2\)/i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeDisabled();
  });

  it('paginates across 200+ existing building rooms and blocks save on load error with Retry', async () => {
    // 201 rooms: floors 2 (99), 3 (99), and floor 1 units 101..103 (3 rooms -> 103 lands on page 2)
    const manyRooms: RoomRecord[] = [
      ...Array.from({ length: 99 }, (_, i) =>
        makeRoom(`f2-${i}`, 'b-1', 2, formatRoomNumber(2, i + 1)),
      ),
      ...Array.from({ length: 99 }, (_, i) =>
        makeRoom(`f3-${i}`, 'b-1', 3, formatRoomNumber(3, i + 1)),
      ),
      makeRoom('r-101', 'b-1', 1, '101'),
      makeRoom('r-102', 'b-1', 1, '102'),
      makeRoom('r-103', 'b-1', 1, '103'),
    ];
    const listSpy = mockListRoomsStrict(manyRooms);

    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SAMPLE_BUILDING]}
          defaultBuildingId="b-1"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    expect(await screen.findByText('104')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(listSpy).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 2, pageSize: 200 }));

    cleanup();
    vi.restoreAllMocks();

    const failThenSucceed = vi
      .spyOn(buildingsService, 'listRooms')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        items: [makeRoom('r-1', 'b-1', 1, '101')],
        total: 1,
        page: 1,
        pageSize: 200,
      });

    const user = userEvent.setup();
    render(
      <AppProviders
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RoomFormDialog
          open
          editingRoom={null}
          buildings={[SAMPLE_BUILDING]}
          defaultBuildingId="b-1"
          onClose={vi.fn()}
          onSaved={vi.fn().mockResolvedValue(undefined)}
        />
      </AppProviders>,
    );

    expect(
      await screen.findByText(/Unable to verify existing room numbers\. Retry before saving\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('102')).toBeInTheDocument();
    expect(failThenSucceed).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeEnabled();
  });
});
