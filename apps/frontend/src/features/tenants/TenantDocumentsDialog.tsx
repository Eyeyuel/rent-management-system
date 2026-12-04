import AttachFileIcon from '@mui/icons-material/AttachFile';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import {
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { TenantRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, ConfirmDeleteDialog, useToast } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  readFileAsDataUrl,
} from '../../utils/file-attachments.ts';

interface TenantDocumentsDialogProps {
  tenant: TenantRecord | null;
  onClose: () => void;
}

export function TenantDocumentsDialog({ tenant, onClose }: TenantDocumentsDialogProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [deleteDocTarget, setDeleteDocTarget] = useState<{ id: string; fileName: string } | null>(
    null,
  );

  const docsQuery = useQuery({
    queryKey: queryKeys.tenantDocuments(tenant?.id),
    queryFn: () => tenantsLeasesService.listDocuments(tenant!.id),
    enabled: Boolean(tenant?.id),
  });

  const handleUploadAttachments = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0 || !tenant) return;

    setBusy(true);
    try {
      for (const file of files) {
        if (file.size === 0 || file.size > MAX_ATTACHMENT_BYTES) {
          showToast(t('tenants:toasts.fileTooLarge', { fileName: file.name }), 'error');
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file, t('tenants:toasts.failedReadingFile'));
        await tenantsLeasesService.uploadDocument(tenant.id, {
          fileName: file.name,
          base64Data: dataUrl,
        });
        showToast(t('tenants:toasts.documentUploaded', { fileName: file.name }), 'success');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.tenantDocuments(tenant.id) }),
        queryClient.invalidateQueries({ queryKey: ['tenants'] }),
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:toasts.uploadFailed'), 'error');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  const handleDeleteDocument = async (docId: string, fileName: string) => {
    if (!tenant) return;
    setBusy(true);
    try {
      await tenantsLeasesService.deleteDocument(tenant.id, docId);
      showToast(t('tenants:toasts.documentDeleted', { fileName }), 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.tenantDocuments(tenant.id) }),
        queryClient.invalidateQueries({ queryKey: ['tenants'] }),
      ]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('tenants:toasts.deleteDocumentError'),
        'error',
      );
    } finally {
      setBusy(false);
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
        <Button variant="outlined" component="label" startIcon={<AttachFileIcon />} disabled={busy}>
          {t('tenants:form.uploadIdAgreement')}
          <input
            type="file"
            hidden
            multiple
            accept={ALLOWED_ATTACHMENT_ACCEPT}
            onChange={(e) => void handleUploadAttachments(e)}
          />
        </Button>
        <List dense>
          {docs.map((doc) => (
            <ListItem
              key={doc.id}
              secondaryAction={
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <Button
                    size="small"
                    onClick={() => void openLocalPathViaDesktop(doc.storedPath, showToast)}
                  >
                    {t('common:actions.open')}
                  </Button>
                  <Tooltip title={t('tenants:tooltips.deleteDocument')}>
                    <IconButton
                      size="small"
                      color="error"
                      disabled={busy}
                      onClick={() => setDeleteDocTarget({ id: doc.id, fileName: doc.fileName })}
                    >
                      <DeleteOutlineOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              }
            >
              <ListItemText
                primary={doc.fileName}
                secondary={`${formatFileSize(doc.sizeBytes)} • ${formatDisplayDate(doc.createdAt)}`}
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

      <ConfirmDeleteDialog
        open={Boolean(deleteDocTarget)}
        title={t('tenants:deleteDocumentConfirm.title')}
        itemLabel={deleteDocTarget?.fileName}
        description={t('tenants:deleteDocumentConfirm.description', {
          fileName: deleteDocTarget?.fileName ?? '',
        })}
        onClose={() => setDeleteDocTarget(null)}
        onConfirm={async () => {
          if (!deleteDocTarget) return;
          await handleDeleteDocument(deleteDocTarget.id, deleteDocTarget.fileName);
        }}
      />
    </AppDialog>
  );
}
