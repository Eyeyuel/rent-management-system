import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { z } from 'zod';
import { AppProviders } from '../app/AppProviders.tsx';
import { useZodForm } from '../hooks/useZodForm.ts';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog.tsx';
import { ConfirmReasonDialog } from './ConfirmReasonDialog.tsx';
import { DataTable, type DataTableColumn } from './DataTable.tsx';
import { FormDialog } from './form/FormDialog.tsx';
import { FormSelectField } from './form/FormSelectField.tsx';
import { FormTextField } from './form/FormTextField.tsx';
import { StatusChip } from './StatusChip.tsx';

function SampleFormDialogHost({
  onSubmitted,
}: {
  onSubmitted: (values: { title: string; dueDate: string; method: string; secret: string }) => void;
}) {
  const schema = z.object({
    title: z.string().trim().min(2, 'Title too short'),
    dueDate: z.string().min(4),
    method: z.string().min(1),
    secret: z.string().min(1),
  });

  const { control, handleSubmit } = useZodForm(schema, {
    defaultValues: {
      title: '',
      dueDate: '2026-12-01',
      method: 'CASH',
      secret: 'hunter2',
    },
  });

  return (
    <FormDialog
      open
      title="Sample Form Dialog"
      submitLabel="Save Entry"
      onClose={() => undefined}
      onSubmit={(event) => void handleSubmit(onSubmitted)(event)}
    >
      <FormTextField name="title" control={control} label="Title" required />
      <FormTextField name="dueDate" control={control} label="Due Date" type="date" />
      <FormSelectField
        name="method"
        control={control}
        label="Method"
        options={[
          { value: 'CASH', label: 'Cash' },
          { value: 'BANK', label: 'Bank Transfer' },
        ]}
      />
      <FormTextField
        name="secret"
        control={control}
        label="Secret"
        type="password"
        enablePasswordToggle
      />
    </FormDialog>
  );
}

describe('Shared Reusable UI & Form Primitives', () => {
  it('renders StatusChip with semantic domain tones', () => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <StatusChip status="VACANT" />
        <StatusChip status="TERMINATED" />
        <StatusChip status="OPEN" />
      </AppProviders>,
    );

    expect(screen.getByText('Vacant').closest('.MuiChip-colorSuccess')).not.toBeNull();
    expect(screen.getByText('Terminated').closest('.MuiChip-colorError')).not.toBeNull();
    expect(screen.getByText('Unpaid').closest('.MuiChip-colorWarning')).not.toBeNull();
  });

  it('validates ConfirmReasonDialog with Zod schema before invoking onConfirm', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const schema = z.object({
      reason: z.string().trim().min(3, 'Reason must be at least 3 characters'),
    });

    const user = userEvent.setup();
    render(
      <AppProviders queryClient={new QueryClient()}>
        <ConfirmReasonDialog
          open
          title="Reverse Payment"
          confirmLabel="Confirm Reversal"
          schema={schema}
          onClose={() => undefined}
          onConfirm={onConfirm}
        />
      </AppProviders>,
    );

    await user.click(screen.getByRole('button', { name: 'Confirm Reversal' }));
    expect(await screen.findByText('Reason must be at least 3 characters')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Reason/i), 'Duplicate slip');
    await user.click(screen.getByRole('button', { name: 'Confirm Reversal' }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({ reason: 'Duplicate slip' }, expect.anything());
    });
  });

  it('supports date label shrink, password toggle, select options, and form validation in FormDialog', async () => {
    const onSubmitted = vi.fn();
    const user = userEvent.setup();
    render(
      <AppProviders queryClient={new QueryClient()}>
        <SampleFormDialogHost onSubmitted={onSubmitted} />
      </AppProviders>,
    );

    const secretInput = screen.getByLabelText('Secret') as HTMLInputElement;
    expect(secretInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(secretInput.type).toBe('text');

    await user.click(screen.getByRole('button', { name: 'Save Entry' }));
    expect(await screen.findByText('Title too short')).toBeInTheDocument();
    expect(onSubmitted).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Title/i), 'Monthly Rent');
    await user.click(screen.getByRole('button', { name: 'Save Entry' }));

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledWith(
        {
          title: 'Monthly Rent',
          dueDate: '2026-12-01',
          method: 'CASH',
          secret: 'hunter2',
        },
        expect.anything(),
      );
    });
  });

  it('keeps DataTable headers steady through loading, refetching, 0-match search, and clear search', async () => {
    interface SampleRow {
      id: string;
      roomNumber: string;
      roomType: string;
    }
    const columns: Array<DataTableColumn<SampleRow, unknown>> = [
      { accessorKey: 'roomNumber', header: 'Room #' },
      { accessorKey: 'roomType', header: 'Type', truncate: true, maxWidth: 200 },
    ];
    const rows: SampleRow[] = [
      { id: '1', roomNumber: '101', roomType: 'Studio Suite' },
      { id: '2', roomNumber: '202', roomType: 'Showroom' },
    ];
    const user = userEvent.setup();

    const { rerender } = render(
      <AppProviders queryClient={new QueryClient()}>
        <DataTable data={[]} columns={columns} loading />
      </AppProviders>,
    );

    expect(screen.getByText('Room #')).toBeInTheDocument();
    expect(screen.getByText('Rows per page:')).toBeInTheDocument();

    rerender(
      <AppProviders queryClient={new QueryClient()}>
        <DataTable data={rows} columns={columns} fetching searchPlaceholder="Search rooms..." />
      </AppProviders>,
    );

    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('2 items')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { hidden: true })).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search rooms...');
    await user.type(searchInput, 'nomatch');

    expect(screen.getByText('Room #')).toBeInTheDocument();
    expect(screen.getByText('0 of 2')).toBeInTheDocument();
    expect(screen.getByText('No matching records')).toBeInTheDocument();

    const clearButtons = screen.getAllByRole('button', { name: 'Clear search' });
    await user.click(clearButtons[clearButtons.length - 1]!);

    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('202')).toBeInTheDocument();
  });

  it('requires explicit confirmation before invoking onConfirm in ConfirmDeleteDialog', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={new QueryClient()}>
        <ConfirmDeleteDialog
          open
          title="Delete Building"
          itemLabel="BLD-A — Bole Tower"
          description="Removes building from active listings."
          warningNote="All 12 room(s) will also be deleted."
          onClose={onClose}
          onConfirm={onConfirm}
        />
      </AppProviders>,
    );

    expect(screen.getByText('Delete Building')).toBeInTheDocument();
    expect(screen.getByText('BLD-A — Bole Tower')).toBeInTheDocument();
    expect(screen.getByText('All 12 room(s) will also be deleted.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  it('invokes DataTable onRowClick on cell clicks and Enter, while ignoring checkboxes and buttons', async () => {
    interface Row {
      id: string;
      roomNumber: string;
    }
    const onRowClick = vi.fn();
    const onRowAction = vi.fn();
    const onSelectionChange = vi.fn();
    const columns: Array<DataTableColumn<Row, unknown>> = [
      { accessorKey: 'roomNumber', header: 'Room #' },
      {
        id: 'actions',
        header: 'Actions',
        cell: (i) => (
          <button type="button" onClick={() => onRowAction(i.row.original.id)}>
            Row Action
          </button>
        ),
      },
    ];
    const rows: Row[] = [{ id: 'row-1', roomNumber: '301' }];
    const user = userEvent.setup();

    render(
      <AppProviders queryClient={new QueryClient()}>
        <DataTable
          data={rows}
          columns={columns}
          selectable
          getRowId={(r) => r.id}
          selectedIds={new Set()}
          onSelectionChange={onSelectionChange}
          onRowClick={onRowClick}
          getRowAriaLabel={(r) => `Inspect room ${r.roomNumber}`}
        />
      </AppProviders>,
    );

    // Interactive button click must not trigger onRowClick
    await user.click(screen.getByRole('button', { name: 'Row Action' }));
    expect(onRowAction).toHaveBeenCalledWith('row-1');
    expect(onRowClick).not.toHaveBeenCalled();

    // Checkbox click must not trigger onRowClick
    await user.click(screen.getByRole('checkbox', { name: 'Select row' }));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();

    // Cell click triggers onRowClick
    await user.click(screen.getByText('301'));
    expect(onRowClick).toHaveBeenCalledWith({ id: 'row-1', roomNumber: '301' });

    // Keyboard Enter on focused row triggers onRowClick
    const tableRow = screen.getByLabelText('Inspect room 301');
    tableRow.focus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });
});
