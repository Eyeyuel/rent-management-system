import BackupOutlinedIcon from '@mui/icons-material/BackupOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import RestorePageOutlinedIcon from '@mui/icons-material/RestorePageOutlined';
import {
  Button,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import type { BackupFileEntry } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDeleteDialog, LoadingState, useToast } from '../../components/index.ts';
import { backupsService } from '../../services/backups-notifications.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { showInFolderViaDesktop } from '../../utils/desktop-files.ts';
import { ExportPreferencesCard } from './ExportPreferencesCard.tsx';

export function BackupsTab() {
  const { t } = useTranslation(['settings', 'health']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<{ filePath: string; fileName: string } | null>(
    null,
  );

  const backupsQuery = useQuery({
    queryKey: queryKeys.backups,
    queryFn: () => backupsService.listBackups(),
  });

  const handleCreateBackup = async (chooseExternalFolder: boolean) => {
    setBusy(true);
    try {
      let targetDir: string | undefined;
      if (chooseExternalFolder) {
        if (!window.desktopApi?.selectDirectory) {
          showToast(t('backups.folderDesktopRequired'), 'info');
          return;
        }
        const selected = await window.desktopApi.selectDirectory({
          title: t('backups.selectExternalFolder'),
        });
        if (!selected) return;
        targetDir = selected;
      }

      const result = await backupsService.createBackup(targetDir);
      showToast(
        t('settings:backups.createdToast', {
          fileName: result.fileName,
          sizeBytes: result.sizeBytes,
        }),
        'success',
        window.desktopApi?.showItemInFolder
          ? {
              actions: [
                {
                  label: t('health:showInFolder'),
                  onClick: () => void showInFolderViaDesktop(result.filePath, showToast),
                },
              ],
            }
          : undefined,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.backups }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs }),
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('backups.backupFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const executeRestoreBackup = async (targetPath: string) => {
    setBusy(true);
    try {
      const res = await backupsService.restoreBackup(targetPath);
      showToast(
        t('backups.restoredToast', {
          integrityCheck: res.integrityCheck,
          path: res.safetySnapshotPath,
        }),
        'success',
      );
      await queryClient.invalidateQueries();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('backups.restoreFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePickExternalBackupForRestore = async () => {
    if (!window.desktopApi?.selectOpenPath) {
      showToast(t('backups.fileDesktopRequired'), 'info');
      return;
    }
    const picked = await window.desktopApi.selectOpenPath({
      title: t('backups.selectDbFile'),
      filters: [{ name: t('backups.sqliteDatabaseFilter'), extensions: ['db'] }],
    });
    if (!picked) return;
    const fileName = picked.split(/[\\/]/).pop() || picked;
    setRestoreTarget({ filePath: picked, fileName });
  };

  return (
    <Stack spacing={2.5}>
      <ExportPreferencesCard />

      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h3" component="h2">
              {t('backups.cardTitle')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('backups.cardDescription')}
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Button
                variant="contained"
                startIcon={<BackupOutlinedIcon />}
                onClick={() => void handleCreateBackup(false)}
                disabled={busy}
              >
                {t('backups.createLocalBackup')}
              </Button>
              <Button
                variant="outlined"
                startIcon={<FolderOpenOutlinedIcon />}
                onClick={() => void handleCreateBackup(true)}
                disabled={busy}
              >
                {t('backups.exportToUsb')}
              </Button>
              <Button
                variant="outlined"
                color="warning"
                startIcon={<RestorePageOutlinedIcon />}
                onClick={() => void handlePickExternalBackupForRestore()}
                disabled={busy}
              >
                {t('backups.restoreFromDbFile')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {backupsQuery.isLoading ? (
        <LoadingState message={t('backups.listingBackups')} />
      ) : (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h3" component="h2" gutterBottom>
              {t('backups.directoryTitle', { count: backupsQuery.data?.length ?? 0 })}
            </Typography>
            <List dense>
              {(backupsQuery.data ?? []).map((entry: BackupFileEntry) => (
                <ListItem
                  key={entry.filePath}
                  secondaryAction={
                    <Stack direction="row" spacing={1}>
                      <Button
                        size="small"
                        onClick={() => void showInFolderViaDesktop(entry.filePath, showToast)}
                      >
                        {t('backups.locate')}
                      </Button>
                      <Button
                        size="small"
                        color="warning"
                        onClick={() =>
                          setRestoreTarget({ filePath: entry.filePath, fileName: entry.fileName })
                        }
                        disabled={busy}
                      >
                        {t('backups.restore')}
                      </Button>
                    </Stack>
                  }
                >
                  <ListItemText
                    primary={entry.fileName}
                    secondary={t('backups.entrySecondary', {
                      sizeBytes: entry.sizeBytes,
                      date: formatDisplayDate(entry.modifiedAt, 'yyyy-MM-dd HH:mm:ss'),
                    })}
                  />
                </ListItem>
              ))}
            </List>
          </CardContent>
        </Card>
      )}

      <ConfirmDeleteDialog
        open={Boolean(restoreTarget)}
        title={t('backups.restoreConfirmTitle')}
        itemLabel={restoreTarget?.fileName}
        description={t('backups.restoreConfirmDescription')}
        warningNote={t('backups.restoreConfirmWarning')}
        confirmLabel={t('backups.restoreConfirmLabel')}
        confirmColor="warning"
        icon={<RestorePageOutlinedIcon fontSize="small" />}
        onClose={() => setRestoreTarget(null)}
        onConfirm={async () => {
          if (!restoreTarget) return;
          await executeRestoreBackup(restoreTarget.filePath);
        }}
      />
    </Stack>
  );
}
