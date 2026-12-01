import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import {
  InputAdornment,
  Paper,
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

interface DataTableProps<TData extends object> {
  data: TData[];
  columns: Array<LegacyColumnDef<TData, unknown>>;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbarExtra?: ReactNode;
  initialPageSize?: number;
}

export function DataTable<TData extends object>({
  data,
  columns,
  searchPlaceholder,
  emptyTitle,
  emptyDescription,
  toolbarExtra,
  initialPageSize = 10,
}: DataTableProps<TData>) {
  const { t } = useTranslation('common');
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState<Array<{ id: string; desc: boolean }>>([]);
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('states.searchPlaceholder');
  const resolvedEmptyTitle = emptyTitle ?? t('states.noRecordsFound');
  const resolvedEmptyDescription = emptyDescription ?? t('states.noRecordsDescription');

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
  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const totalFiltered = table.getFilteredRowModel().rows.length;

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
      >
        <TextField
          size="small"
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder={resolvedSearchPlaceholder}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: { xs: '100%', sm: 260 } }}
        />
        {toolbarExtra}
      </Stack>

      {rows.length === 0 ? (
        <EmptyState title={resolvedEmptyTitle} description={resolvedEmptyDescription} />
      ) : (
        <Paper variant="outlined" sx={{ overflow: 'clip', bgcolor: 'background.default' }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sortDir = header.column.getIsSorted();
                      return (
                        <TableCell key={header.id} sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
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
              </TableHead>
              <TableBody
                sx={{
                  '& .MuiTableRow-root:last-of-type .MuiTableCell-root': {
                    borderBottom: 0,
                  },
                }}
              >
                {rows.map((row) => (
                  <TableRow key={row.id} hover>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="tabular-nums">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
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
      )}
    </Stack>
  );
}
