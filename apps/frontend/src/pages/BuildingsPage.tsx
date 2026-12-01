import AddIcon from '@mui/icons-material/Add';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Button, IconButton, MenuItem, Stack, TextField, Tooltip } from '@mui/material';
import {
  type BuildingRecord,
  ROOM_STATUSES,
  type RoomRecord,
  type RoomStatus,
} from '@rent/shared-types';
import { formatCents } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useCallback, useMemo, useState } from 'react';
import {
  DataTable,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { BuildingFormDialog } from '../features/buildings/BuildingFormDialog.tsx';
import { BuildingSummaryCards } from '../features/buildings/BuildingSummaryCards.tsx';
import { RoomFormDialog } from '../features/buildings/RoomFormDialog.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { invalidatePropertyGraph, queryKeys } from '../services/query-keys.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

export function BuildingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const canManage = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);
  const canArchive = hasRole(userRole, ['ADMIN']);

  const [selectedBuildingId, setSelectedBuildingId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<RoomStatus | ''>('');
  const [buildingDialogOpen, setBuildingDialogOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<BuildingRecord | null>(null);
  const [roomDialogOpen, setRoomDialogOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const roomsQuery = useQuery({
    queryKey: queryKeys.rooms(selectedBuildingId, selectedStatus),
    queryFn: () =>
      buildingsService.listRooms({
        page: 1,
        pageSize: 200,
        buildingId: selectedBuildingId || undefined,
        status: selectedStatus || undefined,
      }),
  });

  const refreshProperties = useCallback(() => invalidatePropertyGraph(queryClient), [queryClient]);

  const handleArchiveBuilding = async (building: BuildingRecord) => {
    try {
      await buildingsService.archiveBuilding(building.id);
      showToast(`Archived ${building.name}`, 'success');
      if (selectedBuildingId === building.id) {
        setSelectedBuildingId('');
      }
      await refreshProperties();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to archive building', 'error');
    }
  };

  const handleArchiveRoom = useCallback(
    async (room: RoomRecord) => {
      try {
        await buildingsService.archiveRoom(room.id);
        showToast(`Archived room ${room.roomNumber}`, 'success');
        await refreshProperties();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to archive room', 'error');
      }
    },
    [refreshProperties, showToast],
  );

  const roomColumns = useMemo<Array<LegacyColumnDef<RoomRecord, unknown>>>(
    () => [
      { accessorKey: 'buildingCode', header: 'Building' },
      { accessorKey: 'roomNumber', header: 'Room #' },
      { accessorKey: 'floor', header: 'Floor' },
      { accessorKey: 'roomType', header: 'Type' },
      {
        accessorKey: 'monthlyRateCents',
        header: 'Monthly Rate',
        cell: (info) => formatCents(info.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: (info) => <StatusChip status={info.getValue<RoomStatus>()} />,
      },
      {
        accessorKey: 'activeTenantName',
        header: 'Current Tenant',
        cell: (info) => info.getValue<string | null>() ?? '—',
      },
      ...(canManage
        ? [
            {
              id: 'actions',
              header: 'Actions',
              enableSorting: false,
              cell: (info) => {
                const room = info.row.original;
                return (
                  <Stack direction="row" spacing={0.5}>
                    <Tooltip title="Edit room">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingRoom(room);
                          setRoomDialogOpen(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    {canArchive ? (
                      <Tooltip title="Archive room">
                        <IconButton size="small" onClick={() => void handleArchiveRoom(room)}>
                          <ArchiveOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    ) : null}
                  </Stack>
                );
              },
            } satisfies LegacyColumnDef<RoomRecord, unknown>,
          ]
        : []),
    ],
    [canManage, canArchive, handleArchiveRoom],
  );

  if (buildingsQuery.isLoading || roomsQuery.isLoading) {
    return <LoadingState message="Loading buildings and rooms..." />;
  }
  if (buildingsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load buildings"
        message={buildingsQuery.error instanceof Error ? buildingsQuery.error.message : 'Error'}
        onRetry={() => void buildingsQuery.refetch()}
      />
    );
  }

  const buildings = buildingsQuery.data ?? [];
  const rooms = roomsQuery.data?.items ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Buildings & Rooms"
        subtitle="Manage properties, floors, unit rates, and occupancy status across buildings."
        actions={
          canManage ? (
            <>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() => {
                  setEditingBuilding(null);
                  setBuildingDialogOpen(true);
                }}
              >
                Add Building
              </Button>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                disabled={buildings.length === 0}
                onClick={() => {
                  setEditingRoom(null);
                  setRoomDialogOpen(true);
                }}
              >
                Add Room
              </Button>
            </>
          ) : undefined
        }
      />

      <BuildingSummaryCards
        buildings={buildings}
        selectedBuildingId={selectedBuildingId}
        canManage={canManage}
        canArchive={canArchive}
        onSelectBuilding={setSelectedBuildingId}
        onEditBuilding={(building) => {
          setEditingBuilding(building);
          setBuildingDialogOpen(true);
        }}
        onArchiveBuilding={(building) => void handleArchiveBuilding(building)}
      />

      <DataTable
        data={rooms}
        columns={roomColumns}
        searchPlaceholder="Search rooms by number, type, or building..."
        emptyTitle="No rooms yet"
        emptyDescription="Add a building first, then register rooms with floor and rate details."
        toolbarExtra={
          <Stack direction="row" spacing={1.5}>
            <TextField
              select
              size="small"
              label="Building"
              value={selectedBuildingId}
              onChange={(e) => setSelectedBuildingId(e.target.value)}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="">All Buildings</MenuItem>
              {buildings.map((b) => (
                <MenuItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as RoomStatus | '')}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="">All Statuses</MenuItem>
              {ROOM_STATUSES.map((st) => (
                <MenuItem key={st} value={st}>
                  {st}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        }
      />

      <BuildingFormDialog
        open={buildingDialogOpen}
        editingBuilding={editingBuilding}
        onClose={() => {
          setBuildingDialogOpen(false);
          setEditingBuilding(null);
        }}
        onSaved={refreshProperties}
      />

      <RoomFormDialog
        open={roomDialogOpen}
        editingRoom={editingRoom}
        buildings={buildings}
        defaultBuildingId={selectedBuildingId}
        onClose={() => {
          setRoomDialogOpen(false);
          setEditingRoom(null);
        }}
        onSaved={refreshProperties}
      />
    </Stack>
  );
}
