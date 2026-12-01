import AddIcon from '@mui/icons-material/Add';
import { Box, Button, MenuItem, Stack, TextField } from '@mui/material';
import { USER_ROLES, type UserRecord, type UserRole } from '@rent/shared-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useCallback, useMemo, useState } from 'react';
import { DataTable, LoadingState, StatusChip, useToast } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { usersService } from '../../services/users-audit.service.ts';
import { ResetPasswordDialog } from './ResetPasswordDialog.tsx';
import { UserFormDialog } from './UserFormDialog.tsx';

export function UsersTab() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.users,
    queryFn: () => usersService.listUsers(),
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
        showToast(`${user.username} ${!user.isActive ? 'activated' : 'disabled'}`, 'success');
        await queryClient.invalidateQueries({ queryKey: queryKeys.users });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update user', 'error');
      }
    },
    [queryClient, showToast],
  );

  const handleChangeUserRole = useCallback(
    async (user: UserRecord, nextRole: UserRole) => {
      try {
        await usersService.updateUser(user.id, { role: nextRole });
        showToast(`Updated ${user.username} role to ${nextRole}`, 'success');
        await refreshUsersAndAudit();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update role', 'error');
      }
    },
    [refreshUsersAndAudit, showToast],
  );

  const userColumns = useMemo<Array<LegacyColumnDef<UserRecord, unknown>>>(
    () => [
      { accessorKey: 'username', header: 'Username' },
      { accessorKey: 'fullName', header: 'Full Name' },
      {
        accessorKey: 'role',
        header: 'Role',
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
                  {r}
                </MenuItem>
              ))}
            </TextField>
          );
        },
      },
      { accessorKey: 'activeSessionCount', header: 'Active Sessions' },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: (i) => <StatusChip status={i.getValue<boolean>() ? 'Active' : 'Disabled'} />,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: (info) => {
          const user = info.row.original;
          return (
            <Stack direction="row" spacing={1}>
              <Button size="small" onClick={() => void handleToggleUserActive(user)}>
                {user.isActive ? 'Disable' : 'Activate'}
              </Button>
              <Button size="small" onClick={() => setResetTarget(user)}>
                Reset Password
              </Button>
              <Button
                size="small"
                color="warning"
                onClick={() =>
                  void usersService.revokeSessions(user.id).then(() => {
                    showToast(`Revoked sessions for ${user.username}`, 'info');
                    return queryClient.invalidateQueries({ queryKey: queryKeys.users });
                  })
                }
              >
                Revoke Sessions
              </Button>
            </Stack>
          );
        },
      },
    ],
    [handleChangeUserRole, handleToggleUserActive, queryClient, showToast],
  );

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setUserDialogOpen(true)}>
          Add Staff User
        </Button>
      </Box>
      {usersQuery.isLoading ? (
        <LoadingState message="Loading staff users..." />
      ) : (
        <DataTable
          data={usersQuery.data ?? []}
          columns={userColumns}
          searchPlaceholder="Search users..."
        />
      )}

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
