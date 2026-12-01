import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import { Alert, Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import type { ExcelInspectionResult } from '@rent/shared-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/index.ts';
import { reportsService } from '../../services/reports.service.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';

interface ExportResultSummary {
  kind: 'excel' | 'word' | 'pdf';
  fileName: string;
  filePath: string;
  sizeBytes: number;
  mimeType?: string;
  inspection?: ExcelInspectionResult;
}

export function DocumentPocCard() {
  const { t } = useTranslation('health');
  const { showToast } = useToast();
  const [busyExport, setBusyExport] = useState<'excel' | 'word' | 'pdf' | null>(null);
  const [lastExport, setLastExport] = useState<ExportResultSummary | null>(null);

  async function runExport(
    kind: 'excel' | 'word' | 'pdf',
    task: () => Promise<void>,
    fallbackError: string,
  ) {
    setBusyExport(kind);
    try {
      await task();
    } catch (err) {
      showToast(err instanceof Error ? err.message : fallbackError, 'error');
    } finally {
      setBusyExport(null);
    }
  }

  function handleExportExcel() {
    return runExport(
      'excel',
      async () => {
        const generated = await reportsService.exportSampleExcel();
        const inspection = await reportsService.inspectSampleExcel(generated.filePath);
        setLastExport({
          kind: 'excel',
          fileName: generated.fileName,
          filePath: generated.filePath,
          sizeBytes: generated.sizeBytes,
          mimeType: inspection.mimeType,
          inspection,
        });
        showToast(t('generatedExcelToast', { fileName: generated.fileName }), 'success');
      },
      t('excelExportFailed'),
    );
  }

  function handleExportWord() {
    return runExport(
      'word',
      async () => {
        const generated = await reportsService.exportSampleWord();
        setLastExport({
          kind: 'word',
          fileName: generated.fileName,
          filePath: generated.filePath,
          sizeBytes: generated.sizeBytes,
          mimeType: generated.mimeType,
        });
        showToast(t('generatedWordToast', { fileName: generated.fileName }), 'success');
      },
      t('wordExportFailed'),
    );
  }

  function handleExportPdf() {
    return runExport(
      'pdf',
      async () => {
        const payload = await reportsService.getSamplePdfHtml();
        if (!window.desktopApi?.exportPdfFromHtml) {
          showToast(t('pdfDesktopRequiredToast'), 'info');
          return;
        }
        const saved = await window.desktopApi.exportPdfFromHtml({
          html: payload.html,
          fileName: payload.defaultFileName,
          promptSave: true,
        });
        if (!saved) {
          showToast(t('pdfCancelledToast'), 'info');
          return;
        }
        setLastExport({
          kind: 'pdf',
          fileName: payload.defaultFileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          mimeType: 'application/pdf',
        });
        showToast(t('generatedPdfToast'), 'success');
      },
      t('pdfExportFailed'),
    );
  }

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h3" component="h2" gutterBottom>
              {t('pocTitle')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('pocDesc')}
            </Typography>
          </Box>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            useFlexGap
            sx={{ flexWrap: 'wrap' }}
          >
            <Button
              variant="contained"
              startIcon={<TableChartOutlinedIcon />}
              onClick={() => void handleExportExcel()}
              disabled={busyExport !== null}
            >
              {busyExport === 'excel' ? t('generatingExcel') : t('exportSampleExcel')}
            </Button>
            <Button
              variant="contained"
              color="secondary"
              startIcon={<DescriptionOutlinedIcon />}
              onClick={() => void handleExportWord()}
              disabled={busyExport !== null}
            >
              {busyExport === 'word' ? t('generatingWord') : t('exportSampleWord')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<PictureAsPdfOutlinedIcon />}
              onClick={() => void handleExportPdf()}
              disabled={busyExport !== null}
            >
              {busyExport === 'pdf' ? t('renderingPdf') : t('exportSamplePdf')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<FolderOpenOutlinedIcon />}
              onClick={() =>
                void (lastExport && openLocalPathViaDesktop(lastExport.filePath, showToast))
              }
              disabled={!lastExport || busyExport !== null}
            >
              {t('openLastFile')}
            </Button>
          </Stack>

          {lastExport ? (
            <Alert severity="success" variant="outlined">
              <Stack spacing={0.5}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {t('savedSummary', {
                    fileName: lastExport.fileName,
                    sizeBytes: lastExport.sizeBytes,
                  })}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('pathSummary', { filePath: lastExport.filePath })}
                </Typography>
                {lastExport.mimeType ? (
                  <Typography variant="caption" color="text.secondary">
                    {t('mimeSummary', { mimeType: lastExport.mimeType })}
                  </Typography>
                ) : null}
                {lastExport.inspection ? (
                  <Typography variant="caption" color="text.secondary">
                    {t('inspectionSummary', {
                      sheets: lastExport.inspection.sheetNames.join(', '),
                      rowCount: lastExport.inspection.rowCount,
                    })}
                  </Typography>
                ) : null}
              </Stack>
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
