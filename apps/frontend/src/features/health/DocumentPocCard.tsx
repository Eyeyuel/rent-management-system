import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import { Alert, Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import type { ExcelInspectionResult } from '@rent/shared-types';
import { useState } from 'react';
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
        showToast(`Generated Excel workbook: ${generated.fileName}`, 'success');
      },
      'Excel export failed',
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
        showToast(`Generated Word document: ${generated.fileName}`, 'success');
      },
      'Word export failed',
    );
  }

  function handleExportPdf() {
    return runExport(
      'pdf',
      async () => {
        const payload = await reportsService.getSamplePdfHtml();
        if (!window.desktopApi?.exportPdfFromHtml) {
          showToast('PDF printToPDF requires the Electron desktop shell.', 'info');
          return;
        }
        const saved = await window.desktopApi.exportPdfFromHtml({
          html: payload.html,
          fileName: payload.defaultFileName,
          promptSave: true,
        });
        if (!saved) {
          showToast('PDF export cancelled.', 'info');
          return;
        }
        setLastExport({
          kind: 'pdf',
          fileName: payload.defaultFileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          mimeType: 'application/pdf',
        });
        showToast('Generated PDF statement via hidden print window.', 'success');
      },
      'PDF export failed',
    );
  }

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h3" component="h2" gutterBottom>
              Document Generation &amp; Local Files PoC
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Verifies ExcelJS (.xlsx write &amp; read), docx (.docx write), hidden Electron
              printToPDF(), file-type inspection, and local shell file opening.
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
              {busyExport === 'excel' ? 'Generating Excel...' : 'Export Sample Excel'}
            </Button>
            <Button
              variant="contained"
              color="secondary"
              startIcon={<DescriptionOutlinedIcon />}
              onClick={() => void handleExportWord()}
              disabled={busyExport !== null}
            >
              {busyExport === 'word' ? 'Generating Word...' : 'Export Sample Word'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<PictureAsPdfOutlinedIcon />}
              onClick={() => void handleExportPdf()}
              disabled={busyExport !== null}
            >
              {busyExport === 'pdf' ? 'Rendering PDF...' : 'Export Sample PDF'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<FolderOpenOutlinedIcon />}
              onClick={() =>
                void (lastExport && openLocalPathViaDesktop(lastExport.filePath, showToast))
              }
              disabled={!lastExport || busyExport !== null}
            >
              Open Last File
            </Button>
          </Stack>

          {lastExport ? (
            <Alert severity="success" variant="outlined">
              <Stack spacing={0.5}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Saved: {lastExport.fileName} ({lastExport.sizeBytes} bytes)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Path: {lastExport.filePath}
                </Typography>
                {lastExport.mimeType ? (
                  <Typography variant="caption" color="text.secondary">
                    Detected MIME: {lastExport.mimeType}
                  </Typography>
                ) : null}
                {lastExport.inspection ? (
                  <Typography variant="caption" color="text.secondary">
                    Excel Inspection: sheets [{lastExport.inspection.sheetNames.join(', ')}], rows:{' '}
                    {lastExport.inspection.rowCount}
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
