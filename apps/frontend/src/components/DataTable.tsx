import ClearRoundedIcon from '@mui/icons-material/ClearRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import {
  Box,
  Button,
  Checkbox,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { flexRender } from '@tanstack/react-table';
import {
  type LegacyColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from './EmptyState.tsx';

export type DataTableColumn<TData extends object, TValue = unknown> = LegacyColumnDef<
  TData,
  TValue
> & {
  maxWidth?: number | string;
  truncate?: boolean;
  align?: 'left' | 'right' | 'center';
};

interface DataTableProps<TData extends object> {
  data: TData[];
  columns: Array<DataTableColumn<TData, unknown>>;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbarExtra?: ReactNode;
  summaryBar?: ReactNode;
  initialPageSize?: number;
  rowsPerPageOptions?: number[];
  loading?: boolean;
  fetching?: boolean;
  minBodyHeight?: number | string;
  serverMode?: boolean;
  totalCount?: number;
  page?: number;
  pageSize?: number;
  onPageChange?: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
  searchValue?: string;
  onSearchChange?: (nextSearch: string) => void;
  selectable?: boolean;
  getRowId?: (row: TData) => string;
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (next: Set<string>) => void;
  onRowClick?: (row: TData) => void;
  getRowAriaLabel?: (row: TData) => string;
  getRowTone?: (row: TData) => 'default' | 'success' | 'warning' | 'error';
}

const SKELETON_ROW_KEYS = ['sk-1', 'sk-2', 'sk-3', 'sk-4', 'sk-5', 'sk-6'] as const;
const INTERACTIVE_CLICK_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="link"], [role="checkbox"], [role="menuitem"], [data-row-click="ignore"]';

function isInteractiveClickTarget(
  target: EventTarget | null,
  currentTarget: EventTarget | null,
): boolean {
  if (typeof Element !== 'undefined' && target instanceof Element) {
    const interactive = target.closest(INTERACTIVE_CLICK_SELECTOR);
    if (interactive && interactive !== currentTarget) {
      return true;
    }
  }
  const selection = typeof window !== 'undefined' ? window.getSelection()?.toString() : '';
  return Boolean(selection && selection.trim().length > 0);
}

export function DataTable<TData extends object>({
  data,
  columns,
  searchPlaceholder,
  emptyTitle,
  emptyDescription,
  toolbarExtra,
  summaryBar,
  initialPageSize = 10,
  rowsPerPageOptions = [10, 25, 50, 100],
  loading = false,
  fetching = false,
  minBodyHeight = 360,
  serverMode = false,
  totalCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  searchValue,
  onSearchChange,
  selectable = false,
  getRowId,
  selectedIds,
  onSelectionChange,
  onRowClick,
  getRowAriaLabel,
  getRowTone,
}: DataTableProps<TData>) {
  const { t } = useTranslation('common');
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState<Array<{ id: string; desc: boolean }>>([]);
  const activeSearch = serverMode ? (searchValue ?? '') : globalFilter;
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('states.searchPlaceholder');
  const trimmedFilter = activeSearch.trim();
  const isFiltered = trimmedFilter.length > 0;
  const resolvedEmptyTitle = isFiltered
    ? t('states.noMatchesTitle')
    : (emptyTitle ?? t('states.noRecordsFound'));
  const resolvedEmptyDescription = isFiltered
    ? t('states.noMatchesDescription')
    : (emptyDescription ?? t('states.noRecordsDescription'));

  const effectivePageSize = serverMode ? (pageSize ?? initialPageSize) : undefined;
  const serverPageCount =
    serverMode && effectivePageSize
      ? Math.max(1, Math.ceil((totalCount ?? data.length) / effectivePageSize))
      : undefined;

  const table = useLegacyTable({
    data,
    columns,
    state: {
      globalFilter: serverMode ? undefined : globalFilter,
      sorting,
    },
    manualFiltering: serverMode,
    manualPagination: serverMode,
    enableSorting: !serverMode,
    pageCount: serverPageCount,
    onGlobalFilterChange: serverMode ? undefined : setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: serverMode ? undefined : getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: serverMode ? undefined : getPaginationRowModel(),
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: initialPageSize,
      },
    },
  });

  const rows = table.getRowModel().rows;
  const visibleColumns = table.getVisibleLeafColumns();
  const effectivePageIndex = serverMode ? (page ?? 0) : table.getState().pagination.pageIndex;
  const effectiveRowsPerPage = serverMode
    ? (pageSize ?? initialPageSize)
    : table.getState().pagination.pageSize;
  const effectiveTotalCount = serverMode
    ? (totalCount ?? data.length)
    : table.getFilteredRowModel().rows.length;
  const isInitialSkeleton = loading && data.length === 0;
  const isDimmedRefetch = fetching && data.length > 0;

  const showSelection = Boolean(selectable && getRowId && onSelectionChange);
  const effectiveColSpan = Math.max(visibleColumns.length + (showSelection ? 1 : 0), 1);

  const currentPageRowIds = showSelection && getRowId ? rows.map((r) => getRowId(r.original)) : [];
  const allSelectedOnPage =
    showSelection &&
    currentPageRowIds.length > 0 &&
    Boolean(selectedIds) &&
    currentPageRowIds.every((id) => selectedIds!.has(id));
  const someSelectedOnPage =
    showSelection &&
    !allSelectedOnPage &&
    Boolean(selectedIds) &&
    currentPageRowIds.some((id) => selectedIds!.has(id));

  const handleToggleAllOnPage = () => {
    if (!onSelectionChange || !selectedIds) return;
    const next = new Set(selectedIds);
    if (allSelectedOnPage) {
      for (const id of currentPageRowIds) {
        next.delete(id);
      }
    } else {
      for (const id of currentPageRowIds) {
        next.add(id);
      }
    }
    onSelectionChange(next);
  };

  const handleToggleRow = (rowId: string) => {
    if (!onSelectionChange || !selectedIds) return;
    const next = new Set(selectedIds);
    if (next.has(rowId)) {
      next.delete(rowId);
    } else {
      next.add(rowId);
    }
    onSelectionChange(next);
  };

  const handleFilterChange = (nextValue: string) => {
    if (serverMode) {
      onSearchChange?.(nextValue);
      return;
    }
    setGlobalFilter(nextValue);
    table.setPageIndex(0);
  };

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', flexWrap: 'wrap' }}
        useFlexGap
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            size="small"
            value={activeSearch}
            onChange={(e) => handleFilterChange(e.target.value)}
            placeholder={resolvedSearchPlaceholder}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: isFiltered ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      edge="end"
                      aria-label={t('actions.clearSearch')}
                      onClick={() => handleFilterChange('')}
                    >
                      <ClearRoundedIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
            sx={{ minWidth: { xs: '100%', sm: 280 } }}
          />
          {!isInitialSkeleton ? (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
            >
              {isFiltered && !serverMode
                ? t('states.tableResultsCount', {
                    filtered: effectiveTotalCount,
                    total: data.length,
                  })
                : t('states.tableTotalCount', { count: effectiveTotalCount })}
            </Typography>
          ) : null}
        </Stack>
        {toolbarExtra}
      </Stack>

      {summaryBar}

      <Paper variant="outlined" sx={{ overflow: 'clip', bgcolor: 'background.default' }}>
        <TableContainer sx={{ minHeight: minBodyHeight }}>
          <Table size="small" sx={{ width: '100%' }}>
            <TableHead>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {showSelection ? (
                    <TableCell padding="checkbox" sx={{ width: 42 }}>
                      <Checkbox
                        size="small"
                        checked={allSelectedOnPage}
                        indeterminate={someSelectedOnPage}
                        disabled={currentPageRowIds.length === 0}
                        onChange={handleToggleAllOnPage}
                        slotProps={{
                          input: {
                            'aria-label': t('actions.selectAllOnPage', {
                              defaultValue: 'Select all on page',
                            }),
                          },
                        }}
                      />
                    </TableCell>
                  ) : null}
                  {headerGroup.headers.map((header) => {
                    const colDef = header.column.columnDef as DataTableColumn<TData, unknown>;
                    const canSort = !serverMode && header.column.getCanSort();
                    const sortDir = header.column.getIsSorted();
                    return (
                      <TableCell
                        key={header.id}
                        align={colDef.align}
                        sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <TableSortLabel
                            active={Boolean(sortDir)}
                            direction={sortDir === 'desc' ? 'desc' : 'asc'}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </TableSortLabel>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
              <TableRow aria-hidden="true">
                <TableCell colSpan={effectiveColSpan} sx={{ p: 0, borderBottom: 0 }}>
                  <Box sx={{ height: 2 }}>
                    <LinearProgress
                      sx={{
                        height: 2,
                        opacity: fetching ? 1 : 0,
                        transition: 'opacity 150ms ease',
                      }}
                    />
                  </Box>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody
              sx={{
                opacity: isDimmedRefetch ? 0.6 : 1,
                transition: 'opacity 150ms ease',
                '& .MuiTableRow-root:last-of-type .MuiTableCell-root': {
                  borderBottom: 0,
                },
              }}
            >
              {isInitialSkeleton ? (
                SKELETON_ROW_KEYS.map((rowKey) => (
                  <TableRow key={rowKey}>
                    {showSelection ? (
                      <TableCell padding="checkbox">
                        <Skeleton variant="rectangular" width={18} height={18} />
                      </TableCell>
                    ) : null}
                    {visibleColumns.map((column) => (
                      <TableCell key={`${rowKey}-${column.id}`}>
                        <Skeleton variant="text" height={22} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={effectiveColSpan} sx={{ borderBottom: 0, py: 4 }}>
                    <EmptyState
                      title={resolvedEmptyTitle}
                      description={resolvedEmptyDescription}
                      action={
                        isFiltered ? (
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => handleFilterChange('')}
                          >
                            {t('actions.clearSearch')}
                          </Button>
                        ) : undefined
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const rowId = showSelection && getRowId ? getRowId(row.original) : null;
                  const isRowSelected = rowId !== null && Boolean(selectedIds?.has(rowId));
                  const isClickable = Boolean(onRowClick);
                  const rowTone = getRowTone ? getRowTone(row.original) : 'default';
                  return (
                    <TableRow
                      key={row.id}
                      hover
                      selected={isRowSelected}
                      tabIndex={isClickable ? 0 : undefined}
                      aria-label={
                        isClickable && getRowAriaLabel ? getRowAriaLabel(row.original) : undefined
                      }
                      onClick={
                        onRowClick
                          ? (event) => {
                              if (isInteractiveClickTarget(event.target, event.currentTarget))
                                return;
                              onRowClick(row.original);
                            }
                          : undefined
                      }
                      onKeyDown={
                        onRowClick
                          ? (event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                onRowClick(row.original);
                              }
                            }
                          : undefined
                      }
                      sx={(theme) => ({
                        ...(rowTone !== 'default'
                          ? { bgcolor: alpha(theme.palette[rowTone].main, 0.06) }
                          : {}),
                        ...(isClickable
                          ? {
                              cursor: 'pointer',
                              '&:focus-visible': {
                                outline: '2px solid',
                                outlineColor: 'primary.main',
                                outlineOffset: -2,
                              },
                            }
                          : {}),
                      })}
                    >
                      {showSelection && rowId !== null ? (
                        <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                          <Checkbox
                            size="small"
                            checked={isRowSelected}
                            onChange={() => handleToggleRow(rowId)}
                            slotProps={{
                              input: {
                                'aria-label': t('actions.selectRow', {
                                  defaultValue: 'Select row',
                                }),
                              },
                            }}
                          />
                        </TableCell>
                      ) : null}
                      {row.getVisibleCells().map((cell) => {
                        const colDef = cell.column.columnDef as DataTableColumn<TData, unknown>;
                        return (
                          <TableCell
                            key={cell.id}
                            align={colDef.align}
                            className="tabular-nums"
                            sx={
                              colDef.truncate
                                ? {
                                    maxWidth: colDef.maxWidth ?? 220,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }
                                : colDef.maxWidth !== undefined
                                  ? { maxWidth: colDef.maxWidth }
                                  : undefined
                            }
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={effectiveTotalCount}
          page={effectivePageIndex}
          onPageChange={(_e, nextPage) => {
            if (serverMode) {
              onPageChange?.(nextPage);
            } else {
              table.setPageIndex(nextPage);
            }
          }}
          rowsPerPage={effectiveRowsPerPage}
          onRowsPerPageChange={(e) => {
            const nextSize = Number(e.target.value);
            if (serverMode) {
              onPageSizeChange?.(nextSize);
            } else {
              table.setPageSize(nextSize);
            }
          }}
          rowsPerPageOptions={rowsPerPageOptions}
        />
      </Paper>
    </Stack>
  );
}
