import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import { Alert, Button, MenuItem, Stack, Tab, Tabs, TextField } from '@mui/material';
import type { ReportKind } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { DataTable, ErrorState, LoadingState, PageHeader, useToast } from '../components/index.ts';
import {
  buildOverdueReportColumns,
  COLLECTION_REPORT_COLUMNS,
  EXPENSE_REPORT_COLUMNS,
  OCCUPANCY_REPORT_COLUMNS,
  TENANT_ROSTER_COLUMNS,
} from '../features/reports/report-columns.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { queryKeys } from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { openLocalPathViaDesktop, printPdfViaDesktop } from '../utils/desktop-files.ts';

export function ReportsPage() {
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
      showToast(`Exported Excel: ${res.fileName}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Excel export failed', 'error');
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
      showToast(err instanceof Error ? err.message : 'PDF export failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleOverdueWordNotice = useCallback(
    async (leaseId: string) => {
      try {
        const res = await reportsService.exportOverdueNoticeWord(leaseId);
        setLastFile({ fileName: res.fileName, filePath: res.filePath });
        showToast(`Generated Word overdue notice: ${res.fileName}`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Word notice export failed', 'error');
      }
    },
    [showToast],
  );

  const overdueCols = useMemo(
    () => buildOverdueReportColumns((leaseId) => void handleOverdueWordNotice(leaseId)),
    [handleOverdueWordNotice],
  );

  if (overviewQuery.isLoading) {
    return <LoadingState message="Calculating management and accounting reports..." />;
  }
  if (overviewQuery.isError) {
    return (
      <ErrorState
        title="Unable to generate reports"
        message={overviewQuery.error instanceof Error ? overviewQuery.error.message : 'Error'}
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  const overview = overviewQuery.data;
  const buildings = buildingsQuery.data ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Reports & Exports"
        subtitle="Accountant summaries, overdue statements, building occupancy, Excel workbooks, PDF prints, and Word notices."
        actions={
          <>
            <TextField
              size="small"
              type="month"
              label="Month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              select
              size="small"
              label="Building"
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">All Buildings</MenuItem>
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
              Export Excel (.xlsx)
            </Button>
            <Button
              variant="outlined"
              startIcon={<PictureAsPdfOutlinedIcon />}
              onClick={() => void handleExportPdf()}
              disabled={busy !== null}
            >
              Print PDF
            </Button>
            {lastFile ? (
              <Button
                variant="outlined"
                startIcon={<FolderOpenOutlinedIcon />}
                onClick={() => void openLocalPathViaDesktop(lastFile.filePath, showToast)}
              >
                Open Last File
              </Button>
            ) : null}
          </>
        }
      />

      {lastFile ? (
        <Alert severity="success" variant="outlined">
          Last generated file: {lastFile.fileName} ({lastFile.filePath})
        </Alert>
      ) : null}

      <Tabs
        value={kind}
        onChange={(_e, next: ReportKind) => setKind(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        <Tab value="collection-summary" label="Rent Collection" />
        <Tab value="overdue-balances" label="Overdue Balances" />
        <Tab value="building-occupancy" label="Building Occupancy" />
        <Tab value="expense-statement" label="Expense Statement" />
        <Tab value="tenant-roster" label="Tenant Roster" />
      </Tabs>

      {overview ? (
        kind === 'collection-summary' ? (
          <DataTable data={overview.collectionSummary} columns={COLLECTION_REPORT_COLUMNS} />
        ) : kind === 'overdue-balances' ? (
          <DataTable data={overview.overdueBalances} columns={overdueCols} />
        ) : kind === 'building-occupancy' ? (
          <DataTable data={overview.occupancy} columns={OCCUPANCY_REPORT_COLUMNS} />
        ) : kind === 'expense-statement' ? (
          <DataTable data={overview.expenseSummary} columns={EXPENSE_REPORT_COLUMNS} />
        ) : (
          <DataTable data={overview.tenantRoster} columns={TENANT_ROSTER_COLUMNS} />
        )
      ) : null}
    </Stack>
  );
}
