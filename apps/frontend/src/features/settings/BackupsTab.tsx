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
import { LoadingState, useToast } from '../../components/index.ts';
import { backupsService } from '../../services/backups-notifications.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';

export function BackupsTab() {
  const { t } = useTranslation('settings');
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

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
        t('backups.createdToast', { fileName: result.fileName, sizeBytes: result.sizeBytes }),
        'success',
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

  const handleRestoreBackup = async (sourcePath?: string) => {
    let targetPath = sourcePath;
    if (!targetPath) {
      if (!window.desktopApi?.selectOpenPath) {
        showToast(t('backups.fileDesktopRequired'), 'info');
        return;
      }
      const picked = await window.desktopApi.selectOpenPath({
        title: t('backups.selectDbFile'),
        filters: [{ name: t('backups.sqliteDatabaseFilter'), extensions: ['db'] }],
      });
      if (!picked) return;
      targetPath = picked;
    }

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

  return (
    <Stack spacing={2.5}>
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
                onClick={() => void handleRestoreBackup()}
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
                        onClick={() => void openLocalPathViaDesktop(entry.filePath, showToast)}
                      >
                        {t('backups.locate')}
                      </Button>
                      <Button
                        size="small"
                        color="warning"
                        onClick={() => void handleRestoreBackup(entry.filePath)}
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
    </Stack>
  );
}
