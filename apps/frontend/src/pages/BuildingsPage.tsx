import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { Button, IconButton, MenuItem, Skeleton, Stack, TextField, Tooltip } from '@mui/material';
import {
  type BuildingRecord,
  ROOM_STATUSES,
  type RoomRecord,
  type RoomStatus,
} from '@rent/shared-types';
import { formatFloorDisplayName } from '@rent/shared-utils';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ConfirmDeleteDialog,
  DataTable,
  type DataTableColumn,
  ErrorState,
  PageHeader,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { BuildingFormDialog } from '../features/buildings/BuildingFormDialog.tsx';
import { BuildingSummaryCards } from '../features/buildings/BuildingSummaryCards.tsx';
import { BuildingUtilitiesCard } from '../features/buildings/BuildingUtilitiesCard.tsx';
import { RoomDetailsDrawer } from '../features/buildings/RoomDetailsDrawer.tsx';
import { RoomFormDialog } from '../features/buildings/RoomFormDialog.tsx';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { invalidatePropertyGraph, queryKeys } from '../services/query-keys.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

export function BuildingsPage() {
  const { t } = useTranslation(['buildings', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const setActiveBuildingId = useAppStore((s) => s.setActiveBuildingId);
  const language = useAppStore((s) => s.language);
  const canManage = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);
  const canDelete = hasRole(userRole, ['ADMIN']);

  const [selectedStatus, setSelectedStatus] = useState<RoomStatus | ''>('');
  const [buildingDialogOpen, setBuildingDialogOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<BuildingRecord | null>(null);
  const [roomDialogOpen, setRoomDialogOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [selectedDetailRoomId, setSelectedDetailRoomId] = useState<string | null>(null);
  const [deleteBuildingTarget, setDeleteBuildingTarget] = useState<BuildingRecord | null>(null);
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<RoomRecord | null>(null);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const buildings = buildingsQuery.data ?? [];
  const effectiveBuildingId = activeBuildingId || buildings[0]?.id || '';

  const roomsQuery = useQuery({
    queryKey: queryKeys.rooms(effectiveBuildingId, selectedStatus),
    queryFn: () =>
      buildingsService.listRooms({
        page: 1,
        pageSize: 200,
        buildingId: effectiveBuildingId || undefined,
        status: selectedStatus || undefined,
      }),
    enabled: buildingsQuery.isSuccess,
    placeholderData: keepPreviousData,
  });

  const refreshProperties = useCallback(() => invalidatePropertyGraph(queryClient), [queryClient]);

  const handleDeleteBuilding = async (building: BuildingRecord) => {
    try {
      await buildingsService.archiveBuilding(building.id);
      showToast(t('buildings:toasts.deletedBuilding', { name: building.name }), 'success');
      if (activeBuildingId === building.id) {
        setActiveBuildingId(null);
      }
      await refreshProperties();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('buildings:toasts.deleteBuildingError'),
        'error',
      );
    }
  };

  const handleDeleteRoom = useCallback(
    async (room: RoomRecord) => {
      try {
        await buildingsService.archiveRoom(room.id);
        showToast(t('buildings:toasts.deletedRoom', { roomNumber: room.roomNumber }), 'success');
        await refreshProperties();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('buildings:toasts.deleteRoomError'),
          'error',
        );
      }
    },
    [refreshProperties, showToast, t],
  );

  const sizeFormatter = useMemo(
    () => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }),
    [],
  );

  const roomColumns = useMemo<Array<DataTableColumn<RoomRecord, unknown>>>(
    () => [
      { accessorKey: 'buildingCode', header: t('buildings:columns.building') },
      {
        accessorKey: 'roomNumber',
        header: t('buildings:columns.roomNumber'),
        cell: (info) => {
          const room = info.row.original;
          return (
            <Button
              size="small"
              variant="text"
              onClick={() => setSelectedDetailRoomId(room.id)}
              sx={{
                minWidth: 0,
                px: 0.75,
                py: 0.25,
                fontWeight: 600,
                textTransform: 'none',
              }}
            >
              {room.roomNumber}
            </Button>
          );
        },
      },
      {
        accessorKey: 'floor',
        header: t('buildings:columns.floor'),
        cell: (info) => formatFloorDisplayName(info.getValue<number>(), language),
      },
      {
        accessorKey: 'roomType',
        header: t('buildings:columns.type'),
        truncate: true,
        maxWidth: 160,
        cell: (info) => {
          const roomType = info.getValue<string>();
          return t(`buildings:roomTypes.${roomType}` as never, { defaultValue: roomType });
        },
      },
      {
        accessorKey: 'sizeSqm',
        header: t('buildings:columns.size'),
        cell: (info) => {
          const size = info.getValue<number | null>();
          return size !== null
            ? t('buildings:roomSizeValue', { size: sizeFormatter.format(size) })
            : t('common:labels.notAvailable');
        },
      },
      {
        accessorKey: 'monthlyRateCents',
        header: t('buildings:columns.monthlyRate'),
        cell: (info) => formatMoney(info.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: t('buildings:columns.status'),
        cell: (info) => <StatusChip status={info.getValue<RoomStatus>()} />,
      },
      {
        accessorKey: 'activeTenantName',
        header: t('buildings:columns.currentTenant'),
        truncate: true,
        maxWidth: 180,
        cell: (info) => info.getValue<string | null>() ?? t('common:labels.notAvailable'),
      },
      {
        id: 'actions',
        header: t('buildings:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const room = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title={t('buildings:tooltips.viewRoom')}>
                <IconButton
                  size="small"
                  aria-label={t('buildings:tooltips.viewRoomAria', {
                    roomNumber: room.roomNumber,
                  })}
                  onClick={() => setSelectedDetailRoomId(room.id)}
                >
                  <VisibilityOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {canManage ? (
                <Tooltip title={t('buildings:tooltips.editRoom')}>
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
              ) : null}
              {canDelete ? (
                <Tooltip title={t('buildings:tooltips.deleteRoom')}>
                  <IconButton
                    size="small"
                    aria-label={t('buildings:tooltips.deleteRoom')}
                    onClick={() => setDeleteRoomTarget(room)}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                  >
                    <DeleteOutlineOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Stack>
          );
        },
      } satisfies DataTableColumn<RoomRecord, unknown>,
    ],
    [canManage, canDelete, formatMoney, language, sizeFormatter, t],
  );

  if (buildingsQuery.isError) {
    return (
      <ErrorState
        title={t('buildings:loadError')}
        message={
          buildingsQuery.error instanceof Error
            ? buildingsQuery.error.message
            : t('common:states.somethingWentWrong')
        }
        onRetry={() => void buildingsQuery.refetch()}
      />
    );
  }

  const activeBuilding = buildings.find((b) => b.id === effectiveBuildingId) ?? null;
  const displayedBuildings = activeBuilding ? [activeBuilding] : buildings;
  const rooms = roomsQuery.data?.items ?? [];
  const selectedDetailRoom = rooms.find((r) => r.id === selectedDetailRoomId) ?? null;

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('buildings:title')}
        subtitle={t('buildings:subtitle')}
        actions={
          canManage ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              disabled={buildings.length === 0}
              onClick={() => {
                setEditingRoom(null);
                setRoomDialogOpen(true);
              }}
            >
              {t('buildings:addRoom')}
            </Button>
          ) : undefined
        }
      />

      {buildingsQuery.isLoading ? (
        <Skeleton variant="rounded" height={116} />
      ) : (
        <BuildingSummaryCards
          buildings={displayedBuildings}
          selectedBuildingId={effectiveBuildingId}
          canManage={canManage}
          canDelete={canDelete}
          onSelectBuilding={(id) => {
            if (id) setActiveBuildingId(id);
          }}
          onEditBuilding={(building) => {
            setEditingBuilding(building);
            setBuildingDialogOpen(true);
          }}
          onDeleteBuilding={(building) => setDeleteBuildingTarget(building)}
        />
      )}

      <BuildingUtilitiesCard building={activeBuilding} canManage={canManage} />

      <DataTable
        data={rooms}
        columns={roomColumns}
        loading={buildingsQuery.isLoading || roomsQuery.isLoading}
        fetching={roomsQuery.isFetching}
        searchPlaceholder={t('buildings:searchRooms')}
        emptyTitle={t('buildings:noRoomsTitle')}
        emptyDescription={t('buildings:noRoomsDesc')}
        toolbarExtra={
          <TextField
            select
            size="small"
            label={t('buildings:statusFilterLabel')}
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as RoomStatus | '')}
            sx={{ minWidth: 150 }}
          >
            <MenuItem value="">{t('buildings:allStatuses')}</MenuItem>
            {ROOM_STATUSES.map((st) => (
              <MenuItem key={st} value={st}>
                {t(`common:status.${st}`)}
              </MenuItem>
            ))}
          </TextField>
        }
      />

      <BuildingFormDialog
        open={buildingDialogOpen}
        editingBuilding={editingBuilding}
        onClose={() => {
          setBuildingDialogOpen(false);
          setEditingBuilding(null);
        }}
        onSaved={async (saved) => {
          setActiveBuildingId(saved.id);
          await refreshProperties();
        }}
      />

      <RoomFormDialog
        open={roomDialogOpen}
        editingRoom={editingRoom}
        buildings={buildings}
        defaultBuildingId={effectiveBuildingId}
        onClose={() => {
          setRoomDialogOpen(false);
          setEditingRoom(null);
        }}
        onSaved={refreshProperties}
      />

      <RoomDetailsDrawer
        room={selectedDetailRoom}
        canManage={canManage}
        onClose={() => setSelectedDetailRoomId(null)}
        onEditRoom={(room) => {
          setEditingRoom(room);
          setRoomDialogOpen(true);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteBuildingTarget)}
        title={t('buildings:deleteConfirm.buildingTitle')}
        itemLabel={
          deleteBuildingTarget
            ? `${deleteBuildingTarget.code} — ${deleteBuildingTarget.name}`
            : undefined
        }
        description={t('buildings:deleteConfirm.buildingDescription')}
        warningNote={
          deleteBuildingTarget && deleteBuildingTarget.roomCount > 0
            ? t('buildings:deleteConfirm.buildingWarning', {
                count: deleteBuildingTarget.roomCount,
              })
            : undefined
        }
        onClose={() => setDeleteBuildingTarget(null)}
        onConfirm={async () => {
          if (!deleteBuildingTarget) return;
          await handleDeleteBuilding(deleteBuildingTarget);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteRoomTarget)}
        title={t('buildings:deleteConfirm.roomTitle')}
        itemLabel={
          deleteRoomTarget
            ? `${deleteRoomTarget.buildingCode} · #${deleteRoomTarget.roomNumber}`
            : undefined
        }
        description={t('buildings:deleteConfirm.roomDescription', {
          roomNumber: deleteRoomTarget?.roomNumber ?? '',
        })}
        onClose={() => setDeleteRoomTarget(null)}
        onConfirm={async () => {
          if (!deleteRoomTarget) return;
          await handleDeleteRoom(deleteRoomTarget);
        }}
      />
    </Stack>
  );
}
