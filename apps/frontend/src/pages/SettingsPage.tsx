import { Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('settings');
  const currentUser = useAppStore((s) => s.currentUser);
  const isAdmin = hasRole(currentUser?.role, ['ADMIN']);
  const canAudit = hasRole(currentUser?.role, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<SettingsTabKey>(
    isAdmin ? 'backup' : canAudit ? 'audit' : 'notifications',
  );

  return (
    <Stack spacing={3}>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

      <Tabs
        value={tab}
        onChange={(_e, next: SettingsTabKey) => setTab(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        {isAdmin ? <Tab value="backup" label={t('tabs.backup')} /> : null}
        {isAdmin ? <Tab value="users" label={t('tabs.users')} /> : null}
        {canAudit ? <Tab value="audit" label={t('tabs.audit')} /> : null}
        <Tab value="notifications" label={t('tabs.notifications')} />
        <Tab value="appearance" label={t('tabs.appearance')} />
      </Tabs>

      {tab === 'backup' && isAdmin ? <BackupsTab /> : null}
      {tab === 'users' && isAdmin ? <UsersTab /> : null}
      {tab === 'audit' && canAudit ? <AuditLogsTab /> : null}
      {tab === 'notifications' ? <NotificationsTab /> : null}
      {tab === 'appearance' ? <AppearanceTab /> : null}
    </Stack>
  );
}
