import type { TenantRecord } from '@rent/shared-types';
import { type CreateTenantInput, createTenantSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

interface TenantFormDialogProps {
  open: boolean;
  editingTenant: TenantRecord | null;
  buildingId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function TenantFormDialog({
  open,
  editingTenant,
  buildingId,
  onClose,
  onSaved,
}: TenantFormDialogProps) {
  const { t } = useTranslation('tenants');
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm(createTenantSchema, {
    defaultValues: {
      buildingId,
      fullName: '',
      phone: '',
      email: '',
      idNumber: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingTenant
        ? {
            buildingId: editingTenant.buildingId,
            fullName: editingTenant.fullName,
            phone: editingTenant.phone,
            email: editingTenant.email ?? '',
            idNumber: editingTenant.idNumber ?? '',
          }
        : { buildingId, fullName: '', phone: '', email: '', idNumber: '' },
    );
  }, [buildingId, editingTenant, open, reset]);

  const onSubmit = async (values: CreateTenantInput) => {
    try {
      if (editingTenant) {
        await tenantsLeasesService.updateTenant(editingTenant.id, {
          fullName: values.fullName,
          phone: values.phone,
          email: values.email ?? '',
          idNumber: values.idNumber || undefined,
        });
        showToast(t('toasts.tenantUpdated'), 'success');
      } else {
        await tenantsLeasesService.createTenant({
          buildingId: values.buildingId || buildingId,
          fullName: values.fullName,
          phone: values.phone,
          email: values.email ?? '',
          idNumber: values.idNumber || undefined,
        });
        showToast(t('toasts.tenantAdded'), 'success');
      }
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.tenantSaveError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={
        editingTenant
          ? t('form.editTenantTitle', { fullName: editingTenant.fullName })
          : t('form.addTenant')
      }
      submitLabel={editingTenant ? t('form.saveChanges') : t('form.saveTenant')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField name="fullName" control={control} label={t('form.fullName')} required />
      <FormTextField name="phone" control={control} label={t('form.phone')} required />
      <FormTextField name="email" control={control} label={t('form.email')} />
      <FormTextField name="idNumber" control={control} label={t('form.idNumber')} />
    </FormDialog>
  );
}
