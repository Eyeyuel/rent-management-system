import ClearRoundedIcon from '@mui/icons-material/ClearRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import {
  Box,
  Button,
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
  initialPageSize?: number;
  loading?: boolean;
  fetching?: boolean;
  minBodyHeight?: number | string;
}

const SKELETON_ROW_KEYS = ['sk-1', 'sk-2', 'sk-3', 'sk-4', 'sk-5', 'sk-6'] as const;

export function DataTable<TData extends object>({
  data,
  columns,
  searchPlaceholder,
  emptyTitle,
  emptyDescription,
  toolbarExtra,
  initialPageSize = 10,
  loading = false,
  fetching = false,
  minBodyHeight = 360,
}: DataTableProps<TData>) {
  const { t } = useTranslation('common');
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState<Array<{ id: string; desc: boolean }>>([]);
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('states.searchPlaceholder');
  const trimmedFilter = globalFilter.trim();
  const isFiltered = trimmedFilter.length > 0;
  const resolvedEmptyTitle = isFiltered
    ? t('states.noMatchesTitle')
    : (emptyTitle ?? t('states.noRecordsFound'));
  const resolvedEmptyDescription = isFiltered
    ? t('states.noMatchesDescription')
    : (emptyDescription ?? t('states.noRecordsDescription'));

  const table = useLegacyTable({
    data,
    columns,
    state: {
      globalFilter,
      sorting,
    },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: initialPageSize,
      },
    },
  });

  const rows = table.getRowModel().rows;
  const visibleColumns = table.getVisibleLeafColumns();
  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const totalFiltered = table.getFilteredRowModel().rows.length;
  const isInitialSkeleton = loading && data.length === 0;
  const isDimmedRefetch = fetching && data.length > 0;

  const handleFilterChange = (nextValue: string) => {
    setGlobalFilter(nextValue);
    table.setPageIndex(0);
  };

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            size="small"
            value={globalFilter}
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
              {isFiltered
                ? t('states.tableResultsCount', { filtered: totalFiltered, total: data.length })
                : t('states.tableTotalCount', { count: data.length })}
            </Typography>
          ) : null}
        </Stack>
        {toolbarExtra}
      </Stack>

      <Paper variant="outlined" sx={{ overflow: 'clip', bgcolor: 'background.default' }}>
        <TableContainer sx={{ minHeight: minBodyHeight }}>
          <Table size="small" sx={{ width: '100%' }}>
            <TableHead>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const colDef = header.column.columnDef as DataTableColumn<TData, unknown>;
                    const canSort = header.column.getCanSort();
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
                <TableCell
                  colSpan={Math.max(visibleColumns.length, 1)}
                  sx={{ p: 0, borderBottom: 0 }}
                >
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
                    {visibleColumns.map((column) => (
                      <TableCell key={`${rowKey}-${column.id}`}>
                        <Skeleton variant="text" height={22} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={Math.max(visibleColumns.length, 1)}
                    sx={{ borderBottom: 0, py: 4 }}
                  >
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
                rows.map((row) => (
                  <TableRow key={row.id} hover>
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
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={totalFiltered}
          page={pageIndex}
          onPageChange={(_e, nextPage) => table.setPageIndex(nextPage)}
          rowsPerPage={pageSize}
          onRowsPerPageChange={(e) => table.setPageSize(Number(e.target.value))}
          rowsPerPageOptions={[10, 25, 50, 100]}
        />
      </Paper>
    </Stack>
  );
}
