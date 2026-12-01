import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import { Alert, Button, MenuItem, Stack, Tab, Tabs, TextField } from '@mui/material';
import type { ReportKind } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, ErrorState, LoadingState, PageHeader, useToast } from '../components/index.ts';
import {
  buildCollectionReportColumns,
  buildExpenseReportColumns,
  buildOccupancyReportColumns,
  buildOverdueReportColumns,
  buildTenantRosterColumns,
} from '../features/reports/report-columns.tsx';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { queryKeys } from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { openLocalPathViaDesktop, printPdfViaDesktop } from '../utils/desktop-files.ts';

export function ReportsPage() {
  const { t } = useTranslation(['reports', 'common']);
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [buildingId, setBuildingId] = useState('');
  const [kind, setKind] = useState<ReportKind>('collection-summary');
  const [busy, setBusy] = useState<'excel' | 'pdf' | null>(null);
  const [lastFile, setLastFile] = useState<{ fileName: string; filePath: string } | null>(null);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const overviewQuery = useQuery({
    queryKey: queryKeys.reportsOverview(month, buildingId),
    queryFn: () =>
      reportsService.getOverview({
        month,
        buildingId: buildingId || undefined,
      }),
  });

  const handleExportExcel = async () => {
    setBusy('excel');
    try {
      const res = await reportsService.exportDomainExcel({
        kind,
        month,
        buildingId: buildingId || undefined,
      });
      setLastFile({ fileName: res.fileName, filePath: res.filePath });
      showToast(t('reports:toasts.exportedExcel', { fileName: res.fileName }), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('reports:toasts.exportExcelError'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportPdf = async () => {
    setBusy('pdf');
    try {
      const payload = await reportsService.exportDomainPdfHtml({
        kind,
        month,
        buildingId: buildingId || undefined,
      });
      const saved = await printPdfViaDesktop(payload, showToast);
      if (saved) {
        setLastFile({ fileName: payload.defaultFileName, filePath: saved.filePath });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('reports:toasts.exportPdfError'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleOverdueWordNotice = useCallback(
    async (leaseId: string) => {
      try {
        const res = await reportsService.exportOverdueNoticeWord(leaseId);
        setLastFile({ fileName: res.fileName, filePath: res.filePath });
        showToast(t('reports:toasts.generatedWordNotice', { fileName: res.fileName }), 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('reports:toasts.exportWordNoticeError'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const collectionCols = useMemo(
    () => buildCollectionReportColumns(t, formatMoney),
    [formatMoney, t],
  );
  const overdueCols = useMemo(
    () =>
      buildOverdueReportColumns((leaseId) => void handleOverdueWordNotice(leaseId), t, formatMoney),
    [formatMoney, handleOverdueWordNotice, t],
  );
  const occupancyCols = useMemo(
    () => buildOccupancyReportColumns(t, formatMoney),
    [formatMoney, t],
  );
  const expenseCols = useMemo(() => buildExpenseReportColumns(t, formatMoney), [formatMoney, t]);
  const rosterCols = useMemo(() => buildTenantRosterColumns(t, formatMoney), [formatMoney, t]);

  if (overviewQuery.isLoading) {
    return <LoadingState message={t('reports:loading')} />;
  }
  if (overviewQuery.isError) {
    return (
      <ErrorState
        title={t('reports:loadError')}
        message={
          overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : t('common:states.somethingWentWrong')
        }
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  const overview = overviewQuery.data;
  const buildings = buildingsQuery.data ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('reports:title')}
        subtitle={t('reports:subtitle')}
        actions={
          <>
            <TextField
              size="small"
              type="month"
              label={t('reports:month')}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              select
              size="small"
              label={t('reports:building')}
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">{t('reports:allBuildings')}</MenuItem>
              {buildings.map((b) => (
                <MenuItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </MenuItem>
              ))}
            </TextField>
            <Button
              variant="contained"
              startIcon={<TableChartOutlinedIcon />}
              onClick={() => void handleExportExcel()}
              disabled={busy !== null}
            >
              {t('reports:exportExcel')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<PictureAsPdfOutlinedIcon />}
              onClick={() => void handleExportPdf()}
              disabled={busy !== null}
            >
              {t('reports:printPdf')}
            </Button>
            {lastFile ? (
              <Button
                variant="outlined"
                startIcon={<FolderOpenOutlinedIcon />}
                onClick={() => void openLocalPathViaDesktop(lastFile.filePath, showToast)}
              >
                {t('reports:openLastFile')}
              </Button>
            ) : null}
          </>
        }
      />

      {lastFile ? (
        <Alert severity="success" variant="outlined">
          {t('reports:lastGeneratedAlert', {
            fileName: lastFile.fileName,
            filePath: lastFile.filePath,
          })}
        </Alert>
      ) : null}

      <Tabs
        value={kind}
        onChange={(_e, next: ReportKind) => setKind(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        <Tab value="collection-summary" label={t('reports:tabs.collectionSummary')} />
        <Tab value="overdue-balances" label={t('reports:tabs.overdueBalances')} />
        <Tab value="building-occupancy" label={t('reports:tabs.buildingOccupancy')} />
        <Tab value="expense-statement" label={t('reports:tabs.expenseStatement')} />
        <Tab value="tenant-roster" label={t('reports:tabs.tenantRoster')} />
      </Tabs>

      {overview ? (
        kind === 'collection-summary' ? (
          <DataTable data={overview.collectionSummary} columns={collectionCols} />
        ) : kind === 'overdue-balances' ? (
          <DataTable data={overview.overdueBalances} columns={overdueCols} />
        ) : kind === 'building-occupancy' ? (
          <DataTable data={overview.occupancy} columns={occupancyCols} />
        ) : kind === 'expense-statement' ? (
          <DataTable data={overview.expenseSummary} columns={expenseCols} />
        ) : (
          <DataTable data={overview.tenantRoster} columns={rosterCols} />
        )
      ) : null}
    </Stack>
  );
}
