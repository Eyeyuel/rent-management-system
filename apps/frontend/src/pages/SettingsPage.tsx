import { Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/index.ts';
import { AppearanceTab } from '../features/settings/AppearanceTab.tsx';
import { AuditLogsTab } from '../features/settings/AuditLogsTab.tsx';
import { BackupsTab } from '../features/settings/BackupsTab.tsx';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { SystemHealthPage } from './SystemHealthPage.tsx';

type SettingsTabKey = 'backup' | 'audit' | 'appearance' | 'health';

export function SettingsPage() {
  const { t } = useTranslation('settings');
  const currentUser = useAppStore((s) => s.currentUser);
  const isAdmin = hasRole(currentUser?.role, ['ADMIN']);
  const canAudit = hasRole(currentUser?.role, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<SettingsTabKey>(
    isAdmin ? 'backup' : canAudit ? 'audit' : 'appearance',
  );

  const activeTab: SettingsTabKey =
    (tab === 'backup' && !isAdmin) || (tab === 'audit' && !canAudit) ? 'appearance' : tab;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

      <Tabs
        value={activeTab}
        onChange={(_e, next: SettingsTabKey) => setTab(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        {isAdmin ? <Tab value="backup" label={t('tabs.backup')} /> : null}
        {canAudit ? <Tab value="audit" label={t('tabs.audit')} /> : null}
        <Tab value="appearance" label={t('tabs.appearance')} />
        <Tab value="health" label={t('tabs.health')} />
      </Tabs>

      {activeTab === 'backup' && isAdmin ? <BackupsTab /> : null}
      {activeTab === 'audit' && canAudit ? <AuditLogsTab /> : null}
      {activeTab === 'appearance' ? <AppearanceTab /> : null}
      {activeTab === 'health' ? <SystemHealthPage /> : null}
    </Stack>
  );
}
