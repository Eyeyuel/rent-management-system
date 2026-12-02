import AddIcon from '@mui/icons-material/Add';
import { Box, Button, MenuItem, Stack, TextField } from '@mui/material';
import { USER_ROLES, type UserRecord, type UserRole } from '@rent/shared-types';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn, StatusChip, useToast } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { usersService } from '../../services/users-audit.service.ts';
import { ResetPasswordDialog } from './ResetPasswordDialog.tsx';
import { UserFormDialog } from './UserFormDialog.tsx';

export function UsersTab() {
  const { t } = useTranslation(['settings', 'common']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.users,
    queryFn: () => usersService.listUsers(),
    placeholderData: keepPreviousData,
  });

  const refreshUsersAndAudit = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs }),
      ]).then(() => undefined),
    [queryClient],
  );

  const handleToggleUserActive = useCallback(
    async (user: UserRecord) => {
      try {
        await usersService.updateUser(user.id, { isActive: !user.isActive });
        showToast(
          t('settings:users.statusToggleToast', {
            username: user.username,
            state: !user.isActive
              ? t('settings:users.activatedVerb')
              : t('settings:users.disabledVerb'),
          }),
          'success',
        );
        await queryClient.invalidateQueries({ queryKey: queryKeys.users });
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('settings:users.updateUserError'),
          'error',
        );
      }
    },
    [queryClient, showToast, t],
  );

  const handleChangeUserRole = useCallback(
    async (user: UserRecord, nextRole: UserRole) => {
      try {
        await usersService.updateUser(user.id, { role: nextRole });
        showToast(
          t('settings:users.updatedRoleToast', {
            username: user.username,
            role: t(`common:status.${nextRole}`),
          }),
          'success',
        );
        await refreshUsersAndAudit();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('settings:users.updateRoleError'),
          'error',
        );
      }
    },
    [refreshUsersAndAudit, showToast, t],
  );

  const userColumns = useMemo<Array<DataTableColumn<UserRecord, unknown>>>(
    () => [
      {
        accessorKey: 'username',
        header: t('settings:users.columns.username'),
        truncate: true,
        maxWidth: 150,
      },
      {
        accessorKey: 'fullName',
        header: t('settings:users.columns.fullName'),
        truncate: true,
        maxWidth: 180,
      },
      {
        accessorKey: 'role',
        header: t('settings:users.columns.role'),
        cell: (info) => {
          const user = info.row.original;
          return (
            <TextField
              select
              size="small"
              value={user.role}
              onChange={(e) => void handleChangeUserRole(user, e.target.value as UserRole)}
              sx={{ minWidth: 130 }}
            >
              {USER_ROLES.map((r) => (
                <MenuItem key={r} value={r}>
                  {t(`common:status.${r}`)}
                </MenuItem>
              ))}
            </TextField>
          );
        },
      },
      {
        accessorKey: 'activeSessionCount',
        header: t('settings:users.columns.activeSessions'),
      },
      {
        accessorKey: 'isActive',
        header: t('settings:users.columns.status'),
        cell: (i) => <StatusChip status={i.getValue<boolean>() ? 'Active' : 'Disabled'} />,
      },
      {
        id: 'actions',
        header: t('settings:users.columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const user = info.row.original;
          return (
            <Stack direction="row" spacing={1}>
              <Button size="small" onClick={() => void handleToggleUserActive(user)}>
                {user.isActive ? t('settings:users.disable') : t('settings:users.activate')}
              </Button>
              <Button size="small" onClick={() => setResetTarget(user)}>
                {t('settings:users.resetPassword')}
              </Button>
              <Button
                size="small"
                color="warning"
                onClick={() =>
                  void usersService.revokeSessions(user.id).then(() => {
                    showToast(
                      t('settings:users.revokedSessionsToast', { username: user.username }),
                      'info',
                    );
                    return queryClient.invalidateQueries({ queryKey: queryKeys.users });
                  })
                }
              >
                {t('settings:users.revokeSessions')}
              </Button>
            </Stack>
          );
        },
      },
    ],
    [handleChangeUserRole, handleToggleUserActive, queryClient, showToast, t],
  );

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setUserDialogOpen(true)}>
          {t('settings:users.addUser')}
        </Button>
      </Box>
      <DataTable
        data={usersQuery.data ?? []}
        columns={userColumns}
        loading={usersQuery.isLoading}
        fetching={usersQuery.isFetching}
        minBodyHeight={300}
        searchPlaceholder={t('settings:users.searchUsers')}
      />

      <UserFormDialog
        open={userDialogOpen}
        onClose={() => setUserDialogOpen(false)}
        onCreated={refreshUsersAndAudit}
      />

      <ResetPasswordDialog
        user={resetTarget}
        onClose={() => setResetTarget(null)}
        onResetSaved={refreshUsersAndAudit}
      />
    </Stack>
  );
}
