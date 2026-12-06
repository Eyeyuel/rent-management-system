import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  Stack,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material';
import type { DesktopExportPreferences } from '@rent/shared-types';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/index.ts';

export function ExportPreferencesCard() {
  const { t } = useTranslation('settings');
  const { showToast } = useToast();
  const [prefs, setPrefs] = useState<DesktopExportPreferences | null>(null);
  const [busy, setBusy] = useState(false);

  const hasDesktopSupport = Boolean(window.desktopApi?.getExportPreferences);

  useEffect(() => {
    let active = true;
    const api = window.desktopApi;
    if (!api?.getExportPreferences) {
      return undefined;
    }
    void api
      .getExportPreferences()
      .then((loaded) => {
        if (active) {
          setPrefs(loaded);
        }
      })
      .catch(() => {
        // Non-fatal in case desktop bridge isn't available yet
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChooseFolder = async () => {
    const api = window.desktopApi;
    if (!api?.selectDirectory || !api?.updateExportPreferences) {
      showToast(t('exportPrefs.desktopRequired'), 'info');
      return;
    }
    setBusy(true);
    try {
      const selected = await api.selectDirectory({
        title: t('exportPrefs.chooseFolderTitle'),
      });
      if (!selected) {
        return;
      }
      const updated = await api.updateExportPreferences({ defaultExportDir: selected });
      setPrefs(updated);
      showToast(t('exportPrefs.updatedToast'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('exportPrefs.updateError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetFolder = async () => {
    const api = window.desktopApi;
    if (!api?.updateExportPreferences) {
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateExportPreferences({ defaultExportDir: null });
      setPrefs(updated);
      showToast(t('exportPrefs.updatedToast'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('exportPrefs.updateError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFolder = async () => {
    const api = window.desktopApi;
    if (!api?.openExportFolder) {
      showToast(t('exportPrefs.desktopRequired'), 'info');
      return;
    }
    try {
      const openErr = await api.openExportFolder();
      if (openErr) {
        showToast(openErr, 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('exportPrefs.updateError'), 'error');
    }
  };

  const handleToggleAskBeforeSaving = async (checked: boolean) => {
    const api = window.desktopApi;
    if (!api?.updateExportPreferences) {
      showToast(t('exportPrefs.desktopRequired'), 'info');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateExportPreferences({ askBeforeSaving: checked });
      setPrefs(updated);
      showToast(t('exportPrefs.updatedToast'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('exportPrefs.updateError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Typography variant="h3" component="h2">
                {t('exportPrefs.title')}
              </Typography>
              {prefs ? (
                <Chip
                  size="small"
                  color={prefs.isCustomDir ? 'primary' : 'default'}
                  variant="outlined"
                  label={
                    prefs.isCustomDir
                      ? t('exportPrefs.customFolderBadge')
                      : t('exportPrefs.systemDefaultBadge')
                  }
                />
              ) : null}
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {t('exportPrefs.subtitle')}
            </Typography>
          </Box>

          {!hasDesktopSupport ? (
            <Alert severity="info" variant="outlined">
              {t('exportPrefs.desktopRequired')}
            </Alert>
          ) : (
            <>
              <Box
                sx={{
                  px: 1.75,
                  py: 1.25,
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {t('exportPrefs.defaultFolderLabel')}
                </Typography>
                <Tooltip title={prefs?.defaultExportDir ?? ''}>
                  <Typography
                    variant="body2"
                    sx={{ fontFamily: 'monospace', fontWeight: 500, mt: 0.25 }}
                    noWrap
                  >
                    {prefs?.defaultExportDir ?? '—'}
                  </Typography>
                </Tooltip>
              </Box>

              <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
                <Button
                  variant="outlined"
                  startIcon={<FolderOpenOutlinedIcon />}
                  onClick={() => void handleChooseFolder()}
                  disabled={busy}
                >
                  {t('exportPrefs.chooseFolder')}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<LaunchOutlinedIcon />}
                  onClick={() => void handleOpenFolder()}
                  disabled={busy || !prefs}
                >
                  {t('exportPrefs.openFolder')}
                </Button>
                {prefs?.isCustomDir ? (
                  <Button
                    variant="text"
                    startIcon={<RestartAltOutlinedIcon />}
                    onClick={() => void handleResetFolder()}
                    disabled={busy}
                  >
                    {t('exportPrefs.resetToDefault')}
                  </Button>
                ) : null}
              </Stack>

              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={prefs?.askBeforeSaving ?? true}
                      onChange={(_e, checked) => void handleToggleAskBeforeSaving(checked)}
                      disabled={busy || !prefs}
                    />
                  }
                  label={t('exportPrefs.askBeforeSavingLabel')}
                />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', ml: 6 }}
                >
                  {(prefs?.askBeforeSaving ?? true)
                    ? t('exportPrefs.askBeforeSavingOnHint')
                    : t('exportPrefs.askBeforeSavingOffHint')}
                </Typography>
              </Box>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
