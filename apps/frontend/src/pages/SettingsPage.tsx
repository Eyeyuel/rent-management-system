import { Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { PageHeader } from '../components/index.ts';
import { AppearanceTab } from '../features/settings/AppearanceTab.tsx';
import { AuditLogsTab } from '../features/settings/AuditLogsTab.tsx';
import { BackupsTab } from '../features/settings/BackupsTab.tsx';
import { NotificationsTab } from '../features/settings/NotificationsTab.tsx';
import { UsersTab } from '../features/settings/UsersTab.tsx';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

type SettingsTabKey = 'backup' | 'users' | 'audit' | 'notifications' | 'appearance';

export function SettingsPage() {
  const currentUser = useAppStore((s) => s.currentUser);
  const isAdmin = hasRole(currentUser?.role, ['ADMIN']);
  const canAudit = hasRole(currentUser?.role, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<SettingsTabKey>(
    isAdmin ? 'backup' : canAudit ? 'audit' : 'notifications',
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Backups, Users & Settings"
        subtitle="Hot SQLite VACUUM INTO backups & restore, staff role access control, immutable audit log, offline notifications, and UI appearance."
      />

      <Tabs
        value={tab}
        onChange={(_e, next: SettingsTabKey) => setTab(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        {isAdmin ? <Tab value="backup" label="Backups & Restore" /> : null}
        {isAdmin ? <Tab value="users" label="Users & Roles" /> : null}
        {canAudit ? <Tab value="audit" label="Audit History" /> : null}
        <Tab value="notifications" label="Notifications Boundary" />
        <Tab value="appearance" label="Appearance" />
      </Tabs>

      {tab === 'backup' && isAdmin ? <BackupsTab /> : null}
      {tab === 'users' && isAdmin ? <UsersTab /> : null}
      {tab === 'audit' && canAudit ? <AuditLogsTab /> : null}
      {tab === 'notifications' ? <NotificationsTab /> : null}
      {tab === 'appearance' ? <AppearanceTab /> : null}
    </Stack>
  );
}
