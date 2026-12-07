import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import {
  Button,
  Chip,
  Paper,
  Stack,
  Tab,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import type { AppLanguage } from '@rent/shared-types';
import type { ReportFilterInput, ReportKind } from '@rent/shared-validation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BatchSelectionBar,
  DataTable,
  ErrorState,
  ExportResultBanner,
  PageHeader,
  PrintLanguageMenuButton,
  useToast,
} from '../components/index.ts';
import { ReportsFilterBar } from '../features/reports/ReportsFilterBar.tsx';
import { ReportsSummaryStrip } from '../features/reports/ReportsSummaryStrip.tsx';
import {
  buildAccountStatementColumns,
  buildCollectionReportColumns,
  buildExpenseLedgerColumns,
  buildExpenseReportColumns,
  buildInvoiceTaxColumns,
  buildLeaseRenewalHistoryColumns,
  buildOccupancyReportColumns,
  buildOverdueReportColumns,
  buildTenantRosterColumns,
  buildUnitPerformanceColumns,
  buildUtilityUsageColumns,
} from '../features/reports/report-columns.tsx';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { queryKeys } from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import {
  type ExportedFileNotice,
  printPdfViaDesktop,
  saveBatchExportedDocumentsViaDesktop,
  saveExportedDocumentViaDesktop,
} from '../utils/desktop-files.ts';

export function ReportsPage() {
  const { t } = useTranslation(['reports', 'common', 'buildings']);
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const currentMonth = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const [filters, setFilters] = useState<ReportFilterInput>(() => ({
    fromMonth: currentMonth,
    toMonth: currentMonth,
    buildingId: activeBuildingId || undefined,
  }));

  useEffect(() => {
    setFilters((prev) => {
      const nextBld = activeBuildingId || undefined;
      if (prev.buildingId === nextBld) return prev;
      return {
        ...prev,
        buildingId: nextBld,
        floor: undefined,
        roomId: undefined,
        leaseId: undefined,
      };
    });
  }, [activeBuildingId]);

  const [kind, setKind] = useState<ReportKind>('collection-summary');
  const [occupancyView, setOccupancyView] = useState<'summary' | 'rooms'>('summary');
  const [expenseView, setExpenseView] = useState<'ledger' | 'categories'>('ledger');
  const [rosterView, setRosterView] = useState<'roster' | 'renewals'>('roster');
  const [busy, setBusy] = useState<'excel' | 'pdf' | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [selectedOverdueLeaseIds, setSelectedOverdueLeaseIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [prevBuildingId, setPrevBuildingId] = useState(activeBuildingId);
  const [prevKind, setPrevKind] = useState(kind);
  const [lastFile, setLastFile] = useState<ExportedFileNotice | null>(null);

  if (prevBuildingId !== activeBuildingId) {
    setPrevBuildingId(activeBuildingId);
    setSelectedOverdueLeaseIds(new Set());
  }
  if (prevKind !== kind) {
    setPrevKind(kind);
    setSelectedOverdueLeaseIds(new Set());
  }

  const overviewQuery = useQuery({
    queryKey: queryKeys.reportsOverview(filters),
    queryFn: () => reportsService.getOverview(filters),
    placeholderData: keepPreviousData,
  });

  const handleExportExcel = async () => {
    setBusy('excel');
    try {
      const res = await reportsService.exportDomainExcel({
        ...filters,
        kind,
      });
      const saved = await saveExportedDocumentViaDesktop(res, 'excel', showToast, {
        successMessage: t('reports:toasts.exportedExcel', { fileName: res.fileName }),
      });
      if (saved) {
        setLastFile({
          fileName: saved.fileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          kind: 'excel',
        });
      }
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
        ...filters,
        kind,
      });
      const saved = await printPdfViaDesktop(payload, showToast);
      if (saved) {
        setLastFile({
          fileName: saved.fileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          kind: 'pdf',
        });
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
        const saved = await saveExportedDocumentViaDesktop(res, 'word', showToast, {
          successMessage: t('reports:toasts.generatedWordNotice', { fileName: res.fileName }),
        });
        if (saved) {
          setLastFile({
            fileName: saved.fileName,
            filePath: saved.filePath,
            sizeBytes: saved.sizeBytes,
            kind: 'word',
          });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('reports:toasts.exportWordNoticeError'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const handleBatchOverdueWordNotices = useCallback(
    async (leaseIds: string[], lang: AppLanguage) => {
      if (leaseIds.length === 0) return;
      setBatchBusy(true);
      try {
        const result = await reportsService.exportBatchOverdueNoticesWord(leaseIds, lang);
        const saved = await saveBatchExportedDocumentsViaDesktop(result.items, 'word', showToast, {
          batchFolderName: `Overdue-Notices_${new Date().toISOString().slice(0, 10)}`,
          successMessage: t('reports:toasts.generatedBatchWordNotices', {
            count: result.items.length,
          }),
        });
        if (saved) {
          setLastFile(saved);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('reports:toasts.exportWordNoticeError'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handleLeaseAgreementWord = useCallback(
    async (leaseId: string) => {
      try {
        const res = await reportsService.exportLeaseAgreementWord(leaseId);
        const saved = await saveExportedDocumentViaDesktop(res, 'word', showToast, {
          successMessage: t('reports:toasts.generatedWordAgreement', { fileName: res.fileName }),
        });
        if (saved) {
          setLastFile({
            fileName: saved.fileName,
            filePath: saved.filePath,
            sizeBytes: saved.sizeBytes,
            kind: 'word',
          });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('reports:toasts.exportWordAgreementError'),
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
  const utilityCols = useMemo(() => buildUtilityUsageColumns(t, formatMoney), [formatMoney, t]);
  const invoiceTaxCols = useMemo(() => buildInvoiceTaxColumns(t, formatMoney), [formatMoney, t]);
  const occupancyCols = useMemo(
    () => buildOccupancyReportColumns(t, formatMoney),
    [formatMoney, t],
  );
  const unitPerformanceCols = useMemo(
    () =>
      buildUnitPerformanceColumns(t, formatMoney, (roomType) =>
        t(`buildings:roomTypes.${roomType}` as never, { defaultValue: roomType }),
      ),
    [formatMoney, t],
  );
  const statementCols = useMemo(
    () => buildAccountStatementColumns(t, formatMoney),
    [formatMoney, t],
  );
  const overdueCols = useMemo(
    () =>
      buildOverdueReportColumns((leaseId) => void handleOverdueWordNotice(leaseId), t, formatMoney),
    [formatMoney, handleOverdueWordNotice, t],
  );
  const expenseSummaryCols = useMemo(
    () => buildExpenseReportColumns(t, formatMoney),
    [formatMoney, t],
  );
  const expenseLedgerCols = useMemo(
    () => buildExpenseLedgerColumns(t, formatMoney),
    [formatMoney, t],
  );
  const rosterCols = useMemo(
    () =>
      buildTenantRosterColumns((leaseId) => void handleLeaseAgreementWord(leaseId), t, formatMoney),
    [formatMoney, handleLeaseAgreementWord, t],
  );
  const renewalHistoryCols = useMemo(
    () =>
      buildLeaseRenewalHistoryColumns(
        (leaseId) => void handleLeaseAgreementWord(leaseId),
        t,
        formatMoney,
      ),
    [formatMoney, handleLeaseAgreementWord, t],
  );

  const selectedOverdueArray = useMemo(
    () => Array.from(selectedOverdueLeaseIds),
    [selectedOverdueLeaseIds],
  );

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

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('reports:title')}
        subtitle={t('reports:subtitle')}
        actions={
          <>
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
          </>
        }
      />

      <ExportResultBanner file={lastFile} onDismiss={() => setLastFile(null)} />

      <ReportsFilterBar
        filters={filters}
        currentMonth={currentMonth}
        defaultBuildingId={activeBuildingId || undefined}
        filterOptions={overview?.filterOptions}
        onChange={setFilters}
      />

      <ReportsSummaryStrip summary={overview?.summary} formatMoney={formatMoney} />

      <Tabs
        value={kind}
        onChange={(_e, next: ReportKind) => setKind(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        <Tab value="collection-summary" label={t('reports:tabs.collectionSummary')} />
        <Tab value="utility-usage" label={t('reports:tabs.utilityUsage')} />
        <Tab value="invoice-tax-detail" label={t('reports:tabs.invoiceTaxDetail')} />
        <Tab value="building-occupancy" label={t('reports:tabs.buildingOccupancy')} />
        <Tab value="account-statement" label={t('reports:tabs.accountStatement')} />
        <Tab value="overdue-balances" label={t('reports:tabs.overdueBalances')} />
        <Tab value="expense-statement" label={t('reports:tabs.expenseStatement')} />
        <Tab value="tenant-roster" label={t('reports:tabs.tenantRoster')} />
      </Tabs>

      {kind === 'collection-summary' ? (
        <DataTable
          data={overview?.collectionSummary ?? []}
          columns={collectionCols}
          loading={overviewQuery.isLoading}
          fetching={overviewQuery.isFetching}
          minBodyHeight={300}
        />
      ) : kind === 'utility-usage' ? (
        <Stack spacing={1.5}>
          {(overview?.utilitySubtotals?.length ?? 0) > 0 ? (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Stack
                direction="row"
                spacing={1}
                useFlexGap
                sx={{ flexWrap: 'wrap', alignItems: 'center' }}
              >
                {overview?.utilitySubtotals.map((sub) => {
                  const qtyStr =
                    sub.totalQuantity > 0
                      ? ` · ${sub.totalQuantity.toLocaleString()}${sub.unitLabel ? ` ${sub.unitLabel}` : ''}`
                      : '';
                  return (
                    <Chip
                      key={`${sub.utilityName}-${sub.billingMode ?? ''}-${sub.unitLabel ?? ''}`}
                      variant={
                        filters.utilityName?.toLowerCase() === sub.utilityName.toLowerCase()
                          ? 'filled'
                          : 'outlined'
                      }
                      color="primary"
                      clickable
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          utilityName:
                            prev.utilityName?.toLowerCase() === sub.utilityName.toLowerCase()
                              ? undefined
                              : sub.utilityName,
                        }))
                      }
                      label={`${sub.utilityName} (${sub.entryCount}${qtyStr}): ${formatMoney(sub.totalAmountCents)}`}
                    />
                  );
                })}
              </Stack>
            </Paper>
          ) : null}
          <DataTable
            data={overview?.utilityUsage ?? []}
            columns={utilityCols}
            loading={overviewQuery.isLoading}
            fetching={overviewQuery.isFetching}
            minBodyHeight={300}
          />
        </Stack>
      ) : kind === 'invoice-tax-detail' ? (
        <DataTable
          data={overview?.invoiceTaxDetails ?? []}
          columns={invoiceTaxCols}
          loading={overviewQuery.isLoading}
          fetching={overviewQuery.isFetching}
          minBodyHeight={300}
        />
      ) : kind === 'building-occupancy' ? (
        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={occupancyView}
              onChange={(_e, next: 'summary' | 'rooms' | null) => {
                if (next) setOccupancyView(next);
              }}
            >
              <ToggleButton value="summary">{t('reports:subViews.buildingOccupancy')}</ToggleButton>
              <ToggleButton value="rooms">{t('reports:subViews.roomPerformance')}</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
          {occupancyView === 'summary' ? (
            <DataTable
              data={overview?.occupancy ?? []}
              columns={occupancyCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          ) : (
            <DataTable
              data={overview?.unitPerformance ?? []}
              columns={unitPerformanceCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          )}
        </Stack>
      ) : kind === 'account-statement' ? (
        <DataTable
          data={overview?.accountStatement ?? []}
          columns={statementCols}
          loading={overviewQuery.isLoading}
          fetching={overviewQuery.isFetching}
          minBodyHeight={300}
        />
      ) : kind === 'overdue-balances' ? (
        <Stack spacing={1.5}>
          {selectedOverdueArray.length > 0 ? (
            <BatchSelectionBar
              selectedLabel={t('reports:batch.selectedOverdueCount', {
                count: selectedOverdueArray.length,
              })}
              clearLabel={t('reports:batch.clearSelection')}
              busy={batchBusy}
              onClear={() => setSelectedOverdueLeaseIds(new Set())}
            >
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                color="error"
                disabled={batchBusy}
                startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                label={t('reports:batch.exportWordNotices')}
                onSelectLanguage={(lang) =>
                  void handleBatchOverdueWordNotices(selectedOverdueArray, lang)
                }
              />
            </BatchSelectionBar>
          ) : null}
          <DataTable
            data={overview?.overdueBalances ?? []}
            columns={overdueCols}
            selectable
            getRowId={(row) => row.leaseId}
            selectedIds={selectedOverdueLeaseIds}
            onSelectionChange={setSelectedOverdueLeaseIds}
            loading={overviewQuery.isLoading}
            fetching={overviewQuery.isFetching}
            minBodyHeight={300}
          />
        </Stack>
      ) : kind === 'expense-statement' ? (
        <Stack spacing={1.5}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', sm: 'center' },
            }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={expenseView}
              onChange={(_e, next: 'ledger' | 'categories' | null) => {
                if (next) setExpenseView(next);
              }}
            >
              <ToggleButton value="ledger">{t('reports:subViews.expenseLedger')}</ToggleButton>
              <ToggleButton value="categories">
                {t('reports:subViews.expenseCategories')}
              </ToggleButton>
            </ToggleButtonGroup>
            {(overview?.expenseSummary?.length ?? 0) > 0 ? (
              <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {overview?.expenseSummary.map((cat) => (
                  <Chip
                    key={cat.category}
                    size="small"
                    variant="outlined"
                    label={
                      <Typography variant="caption">
                        {cat.category} ({cat.expenseCount}): {formatMoney(cat.totalAmountCents)}
                      </Typography>
                    }
                  />
                ))}
              </Stack>
            ) : null}
          </Stack>
          {expenseView === 'ledger' ? (
            <DataTable
              data={overview?.expenseEntries ?? []}
              columns={expenseLedgerCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          ) : (
            <DataTable
              data={overview?.expenseSummary ?? []}
              columns={expenseSummaryCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          )}
        </Stack>
      ) : (
        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={rosterView}
              onChange={(_e, next: 'roster' | 'renewals' | null) => {
                if (next) setRosterView(next);
              }}
            >
              <ToggleButton value="roster">{t('reports:subViews.tenantRoster')}</ToggleButton>
              <ToggleButton value="renewals">
                {t('reports:subViews.leaseRenewals', {
                  count: overview?.leaseRenewals.length ?? 0,
                })}
              </ToggleButton>
            </ToggleButtonGroup>
          </Stack>
          {rosterView === 'roster' ? (
            <DataTable
              data={overview?.tenantRoster ?? []}
              columns={rosterCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          ) : (
            <DataTable
              data={overview?.leaseRenewals ?? []}
              columns={renewalHistoryCols}
              loading={overviewQuery.isLoading}
              fetching={overviewQuery.isFetching}
              minBodyHeight={300}
            />
          )}
        </Stack>
      )}
    </Stack>
  );
}
