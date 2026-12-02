import type { BuildingRecord } from '@rent/shared-types';
import { type CreateExpenseInput, createExpenseSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';

type ExpenseFormInput = z.input<typeof createExpenseSchema>;

interface RecordExpenseDialogProps {
  open: boolean;
  buildings: BuildingRecord[];
  defaultBuildingId?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RecordExpenseDialog({
  open,
  buildings,
  defaultBuildingId = '',
  onClose,
  onSaved,
}: RecordExpenseDialogProps) {
  const { t } = useTranslation('finance');
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateExpenseInput, ExpenseFormInput>(createExpenseSchema, {
    defaultValues: {
      buildingId: defaultBuildingId,
      title: '',
      category: 'Maintenance',
      amount: '',
      expenseDate: '',
      vendor: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      buildingId: defaultBuildingId,
      title: '',
      category: 'Maintenance',
      amount: '',
      expenseDate: '',
      vendor: '',
    });
  }, [defaultBuildingId, open, reset]);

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
      showToast(t('toasts.expenseSaved'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.expenseError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={t('form.recordOperatingExpenseTitle')}
      submitLabel={t('form.saveExpense')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="buildingId"
        control={control}
        label={t('form.buildingOptional')}
        options={buildingOptions}
        emptyOptionLabel={t('form.generalPortfolioWide')}
      />
      <FormTextField name="title" control={control} label={t('form.expenseTitle')} required />
      <FormTextField name="category" control={control} label={t('form.expenseCategory')} required />
      <FormTextField
        name="amount"
        control={control}
        label={t('form.amount')}
        type="number"
        required
      />
      <FormTextField
        name="expenseDate"
        control={control}
        label={t('form.expenseDate')}
        type="date"
        required
      />
      <FormTextField name="vendor" control={control} label={t('form.vendorName')} />
    </FormDialog>
  );
}
