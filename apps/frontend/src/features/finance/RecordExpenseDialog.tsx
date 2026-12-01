import type { BuildingRecord } from '@rent/shared-types';
import { type CreateExpenseInput, createExpenseSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';

type ExpenseFormInput = z.input<typeof createExpenseSchema>;

interface RecordExpenseDialogProps {
  open: boolean;
  buildings: BuildingRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RecordExpenseDialog({
  open,
  buildings,
  onClose,
  onSaved,
}: RecordExpenseDialogProps) {
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateExpenseInput, ExpenseFormInput>(createExpenseSchema, {
    defaultValues: {
      buildingId: '',
      title: '',
      category: 'Maintenance',
      amount: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      vendor: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      buildingId: '',
      title: '',
      category: 'Maintenance',
      amount: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      vendor: '',
    });
  }, [open, reset]);

  const buildingOptions = useMemo(
    () => buildings.map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` })),
    [buildings],
  );

  const onSubmit = async (values: CreateExpenseInput) => {
    try {
      await financeService.createExpense({
        buildingId: values.buildingId || undefined,
        title: values.title,
        category: values.category,
        amount: values.amount,
        expenseDate: values.expenseDate,
        vendor: values.vendor || undefined,
      });
      showToast('Expense recorded', 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record expense', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title="Record Operating Expense"
      submitLabel="Save Expense"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="buildingId"
        control={control}
        label="Building (Optional)"
        options={buildingOptions}
        emptyOptionLabel="General / Portfolio-wide"
      />
      <FormTextField name="title" control={control} label="Title" required />
      <FormTextField name="category" control={control} label="Category" required />
      <FormTextField name="amount" control={control} label="Amount (ETB)" type="number" required />
      <FormTextField
        name="expenseDate"
        control={control}
        label="Expense Date"
        type="date"
        required
      />
      <FormTextField name="vendor" control={control} label="Vendor / Payee" />
    </FormDialog>
  );
}
