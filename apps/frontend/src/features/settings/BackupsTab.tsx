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
import { LoadingState, useToast } from '../../components/index.ts';
import { backupsService } from '../../services/backups-notifications.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';

export function BackupsTab() {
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
          showToast('External folder selection requires the Electron desktop shell.', 'info');
          return;
        }
        const selected = await window.desktopApi.selectDirectory({
          title: 'Select USB / External Backup Folder',
        });
        if (!selected) return;
        targetDir = selected;
      }

      const result = await backupsService.createBackup(targetDir);
      showToast(`Backup created: ${result.fileName} (${result.sizeBytes} bytes)`, 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.backups }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs }),
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBackup = async (sourcePath?: string) => {
    let targetPath = sourcePath;
    if (!targetPath) {
      if (!window.desktopApi?.selectOpenPath) {
        showToast('File selection requires the Electron desktop shell.', 'info');
        return;
      }
      const picked = await window.desktopApi.selectOpenPath({
        title: 'Select SQLite Backup File (.db)',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      });
      if (!picked) return;
      targetPath = picked;
    }

    setBusy(true);
    try {
      const res = await backupsService.restoreBackup(targetPath);
      showToast(
        `Database restored (${res.integrityCheck}). Safety snapshot saved to ${res.safetySnapshotPath}`,
        'success',
      );
      await queryClient.invalidateQueries();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'error');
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
              SQLite WAL-Safe Hot Backup &amp; Restore
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Uses SQLite VACUUM INTO to create a consistent single-file snapshot without stopping
              active readers, and automatically creates a pre-restore safety snapshot before
              restoring.
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Button
                variant="contained"
                startIcon={<BackupOutlinedIcon />}
                onClick={() => void handleCreateBackup(false)}
                disabled={busy}
              >
                Create Local Backup
              </Button>
              <Button
                variant="outlined"
                startIcon={<FolderOpenOutlinedIcon />}
                onClick={() => void handleCreateBackup(true)}
                disabled={busy}
              >
                Export Backup to Folder / USB
              </Button>
              <Button
                variant="outlined"
                color="warning"
                startIcon={<RestorePageOutlinedIcon />}
                onClick={() => void handleRestoreBackup()}
                disabled={busy}
              >
                Restore from .db File...
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {backupsQuery.isLoading ? (
        <LoadingState message="Listing local backups..." />
      ) : (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h3" component="h2" gutterBottom>
              Local Backups Directory ({backupsQuery.data?.length ?? 0})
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
                        Locate
                      </Button>
                      <Button
                        size="small"
                        color="warning"
                        onClick={() => void handleRestoreBackup(entry.filePath)}
                        disabled={busy}
                      >
                        Restore
                      </Button>
                    </Stack>
                  }
                >
                  <ListItemText
                    primary={entry.fileName}
                    secondary={`${entry.sizeBytes} bytes • ${formatDisplayDate(entry.modifiedAt, 'yyyy-MM-dd HH:mm:ss')}`}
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
