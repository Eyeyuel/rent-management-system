import AttachFileIcon from '@mui/icons-material/AttachFile';
import { Button, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import type { TenantRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, useToast } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';

interface TenantDocumentsDialogProps {
  tenant: TenantRecord | null;
  onClose: () => void;
}

export function TenantDocumentsDialog({ tenant, onClose }: TenantDocumentsDialogProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const docsQuery = useQuery({
    queryKey: queryKeys.tenantDocuments(tenant?.id),
    queryFn: () => tenantsLeasesService.listDocuments(tenant!.id),
    enabled: Boolean(tenant?.id),
  });

  const handleUploadAttachment = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !tenant) return;

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(t('tenants:toasts.failedReadingFile')));
        reader.readAsDataURL(file);
      });
      await tenantsLeasesService.uploadDocument(tenant.id, {
        fileName: file.name,
        base64Data: dataUrl,
      });
      showToast(t('tenants:toasts.documentUploaded', { fileName: file.name }), 'success');
      await queryClient.invalidateQueries({ queryKey: queryKeys.tenantDocuments(tenant.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.tenants });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:toasts.uploadFailed'), 'error');
    } finally {
      event.target.value = '';
    }
  };

  const docs = docsQuery.data ?? [];

  return (
    <AppDialog
      open={Boolean(tenant)}
      title={t('tenants:form.attachmentsTitle', { fullName: tenant?.fullName ?? '' })}
      onClose={onClose}
      actions={<Button onClick={onClose}>{t('common:actions.close')}</Button>}
    >
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Button variant="outlined" component="label" startIcon={<AttachFileIcon />}>
          {t('tenants:form.uploadIdAgreement')}
          <input type="file" hidden onChange={(e) => void handleUploadAttachment(e)} />
        </Button>
        <List dense>
          {docs.map((doc) => (
            <ListItem
              key={doc.id}
              secondaryAction={
                <Button
                  size="small"
                  onClick={() => void openLocalPathViaDesktop(doc.storedPath, showToast)}
                >
                  {t('common:actions.open')}
                </Button>
              }
            >
              <ListItemText
                primary={doc.fileName}
                secondary={`${Math.round(doc.sizeBytes / 1024)} KB • ${formatDisplayDate(doc.createdAt)}`}
              />
            </ListItem>
          ))}
          {docs.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('tenants:form.noAttachments')}
            </Typography>
          ) : null}
        </List>
      </Stack>
    </AppDialog>
  );
}
