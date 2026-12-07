import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import { Box, Button, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  type ExportedFileNotice,
  openLocalPathViaDesktop,
  showInFolderViaDesktop,
} from '../utils/desktop-files.ts';
import { useToast } from './toast-context.ts';

interface ExportResultBannerProps {
  file: ExportedFileNotice | null;
  onDismiss: () => void;
}

function getParentDir(filePath: string): string {
  const lastSep = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return lastSep > 0 ? filePath.slice(0, lastSep) : filePath;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`;
}

function FormatIcon({ kind }: { kind: ExportedFileNotice['kind'] }) {
  if (kind === 'excel') {
    return <TableChartOutlinedIcon fontSize="small" color="success" />;
  }
  if (kind === 'word') {
    return <DescriptionOutlinedIcon fontSize="small" color="primary" />;
  }
  return <PictureAsPdfOutlinedIcon fontSize="small" color="error" />;
}

export function ExportResultBanner({ file, onDismiss }: ExportResultBannerProps) {
  const { t } = useTranslation(['health', 'common']);
  const { showToast } = useToast();

  if (!file) {
    return null;
  }

  const folderPath = file.folderPath || getParentDir(file.filePath);
  const isBatch = Boolean(file.fileCount && file.fileCount > 1);

  return (
    <Paper
      variant="outlined"
      sx={{
        px: 2,
        py: 1.25,
        borderColor: 'success.main',
        bgcolor: 'action.hover',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
      >
        <Stack
          direction="row"
          spacing={1.25}
          sx={{ alignItems: 'center', minWidth: 0, flexGrow: 1 }}
        >
          <CheckCircleIcon color="success" fontSize="small" sx={{ flexShrink: 0 }} />
          <FormatIcon kind={file.kind} />
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {file.fileName}
              </Typography>
              {typeof file.sizeBytes === 'number' && file.sizeBytes > 0 ? (
                <Typography variant="caption" color="text.secondary">
                  ({formatByteSize(file.sizeBytes)})
                </Typography>
              ) : null}
            </Stack>
            <Tooltip title={isBatch ? folderPath : file.filePath}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', fontFamily: 'monospace' }}
                noWrap
              >
                {t('health:savedToFolder', { folder: folderPath })}
              </Typography>
            </Tooltip>
          </Box>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          {isBatch ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<FolderOpenOutlinedIcon fontSize="small" />}
              onClick={() => void openLocalPathViaDesktop(folderPath, showToast)}
            >
              {t('health:openFolder')}
            </Button>
          ) : (
            <>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<LaunchOutlinedIcon fontSize="small" />}
                onClick={() => void openLocalPathViaDesktop(file.filePath, showToast)}
              >
                {t('health:openFile')}
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<FolderOpenOutlinedIcon fontSize="small" />}
                onClick={() => void showInFolderViaDesktop(file.filePath, showToast)}
              >
                {t('health:showInFolder')}
              </Button>
            </>
          )}
          <IconButton
            size="small"
            aria-label={t('common:actions.close', { defaultValue: 'Close' })}
            onClick={onDismiss}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
    </Paper>
  );
}
