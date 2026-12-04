import AttachFileIcon from '@mui/icons-material/AttachFile';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { TenantRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { type CreateTenantInput, createTenantSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type DragEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  ConfirmDeleteDialog,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { openLocalPathViaDesktop } from '../../utils/desktop-files.ts';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  readFileAsDataUrl,
} from '../../utils/file-attachments.ts';

type TenantFormInput = z.input<typeof createTenantSchema>;

interface StagedAttachment {
  key: string;
  file: File;
}

interface TenantFormDialogProps {
  open: boolean;
  editingTenant: TenantRecord | null;
  buildingId: string;
  hasVacantRooms?: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onSavedAndCreateLease?: (tenant: TenantRecord) => Promise<void>;
}

function SectionHeading({ title }: { title: string }) {
  return (
    <Typography
      variant="overline"
      color="text.secondary"
      sx={{ fontWeight: 700, letterSpacing: '0.06em', display: 'block' }}
    >
      {title}
    </Typography>
  );
}

export function TenantFormDialog({
  open,
  editingTenant,
  buildingId,
  hasVacantRooms = false,
  onClose,
  onSaved,
  onSavedAndCreateLease,
}: TenantFormDialogProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [stagedFiles, setStagedFiles] = useState<StagedAttachment[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<{ id: string; fileName: string } | null>(
    null,
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateTenantInput, TenantFormInput>(createTenantSchema, {
    defaultValues: {
      buildingId,
      fullName: '',
      amharicName: '',
      brandName: '',
      tinNumber: '',
      contactPerson: '',
      phone: '',
      secondaryPhone: '',
      email: '',
      idNumber: '',
      notes: '',
    },
  });

  const existingDocsQuery = useQuery({
    queryKey: queryKeys.tenantDocuments(editingTenant?.id),
    queryFn: () => tenantsLeasesService.listDocuments(editingTenant!.id),
    enabled: open && Boolean(editingTenant?.id),
  });

  useEffect(() => {
    if (!open) return;
    setStagedFiles([]);
    setDragActive(false);
    reset(
      editingTenant
        ? {
            buildingId: editingTenant.buildingId,
            fullName: editingTenant.fullName,
            amharicName: editingTenant.amharicName ?? '',
            brandName: editingTenant.brandName ?? '',
            tinNumber: editingTenant.tinNumber ?? '',
            contactPerson: editingTenant.contactPerson ?? '',
            phone: editingTenant.phone,
            secondaryPhone: editingTenant.secondaryPhone ?? '',
            email: editingTenant.email ?? '',
            idNumber: editingTenant.idNumber ?? '',
            notes: editingTenant.notes ?? '',
          }
        : {
            buildingId,
            fullName: '',
            amharicName: '',
            brandName: '',
            tinNumber: '',
            contactPerson: '',
            phone: '',
            secondaryPhone: '',
            email: '',
            idNumber: '',
            notes: '',
          },
    );
  }, [buildingId, editingTenant, open, reset]);

  const stageSelectedFiles = (files: File[]) => {
    if (files.length === 0) return;

    const accepted: StagedAttachment[] = [];
    for (const file of files) {
      if (file.size === 0 || file.size > MAX_ATTACHMENT_BYTES) {
        showToast(t('tenants:toasts.fileTooLarge', { fileName: file.name }), 'error');
        continue;
      }
      accepted.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
      });
    }

    if (accepted.length > 0) {
      setStagedFiles((prev) => [...prev, ...accepted]);
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    stageSelectedFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    stageSelectedFiles(Array.from(event.dataTransfer.files ?? []));
  };

  const handleDeleteSavedDocument = async (docId: string, fileName: string) => {
    if (!editingTenant) return;
    setDeletingDocId(docId);
    try {
      await tenantsLeasesService.deleteDocument(editingTenant.id, docId);
      showToast(t('tenants:toasts.documentDeleted', { fileName }), 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.tenantDocuments(editingTenant.id) }),
        queryClient.invalidateQueries({ queryKey: ['tenants'] }),
      ]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('tenants:toasts.deleteDocumentError'),
        'error',
      );
    } finally {
      setDeletingDocId(null);
    }
  };

  const submitTenant = async (values: CreateTenantInput, createLeaseAfterSave: boolean) => {
    try {
      const payload = {
        fullName: values.fullName,
        amharicName: values.amharicName ?? null,
        brandName: values.brandName ?? null,
        tinNumber: values.tinNumber,
        contactPerson: values.contactPerson ?? null,
        phone: values.phone,
        secondaryPhone: values.secondaryPhone ?? null,
        email: values.email ?? '',
        idNumber: values.idNumber ?? null,
        notes: values.notes ?? null,
      };

      const savedTenant = editingTenant
        ? await tenantsLeasesService.updateTenant(editingTenant.id, payload)
        : await tenantsLeasesService.createTenant({
            buildingId: values.buildingId || buildingId,
            ...payload,
          });

      let failedUploads = 0;
      for (const item of stagedFiles) {
        try {
          const dataUrl = await readFileAsDataUrl(item.file, t('tenants:toasts.failedReadingFile'));
          await tenantsLeasesService.uploadDocument(savedTenant.id, {
            fileName: item.file.name,
            base64Data: dataUrl,
          });
        } catch {
          failedUploads += 1;
        }
      }

      if (stagedFiles.length > 0) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.tenantDocuments(savedTenant.id),
        });
      }

      if (failedUploads > 0) {
        showToast(
          t('tenants:toasts.partialDocumentUploadError', { count: failedUploads }),
          'warning',
        );
      } else {
        showToast(
          t(editingTenant ? 'tenants:toasts.tenantUpdated' : 'tenants:toasts.tenantAdded'),
          'success',
        );
      }

      onClose();
      if (createLeaseAfterSave && onSavedAndCreateLease) {
        await onSavedAndCreateLease(savedTenant);
      } else {
        await onSaved();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:toasts.tenantSaveError'), 'error');
    }
  };

  const showLeaseShortcut = Boolean(onSavedAndCreateLease);
  const savedDocs = existingDocsQuery.data ?? [];

  return (
    <>
      <FormDialog
        open={open}
        maxWidth="md"
        title={
          editingTenant
            ? t('tenants:form.editTenantTitle', { fullName: editingTenant.fullName })
            : t('tenants:form.addTenant')
        }
        submitLabel={editingTenant ? t('tenants:form.saveChanges') : t('tenants:form.saveTenant')}
        submitVariant={showLeaseShortcut ? 'outlined' : 'contained'}
        secondaryAction={
          showLeaseShortcut
            ? {
                label: t('tenants:form.saveAndCreateLease'),
                variant: 'contained',
                color: 'primary',
                disabled: !hasVacantRooms,
                disabledTooltip: t('tenants:form.noVacantRoomsForLease'),
                onClick: () => void handleSubmit((vals) => submitTenant(vals, true))(),
              }
            : undefined
        }
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={(event) => void handleSubmit((vals) => submitTenant(vals, false))(event)}
      >
        <Stack spacing={2.5}>
          <Box>
            <SectionHeading title={t('tenants:form.sections.identity')} />
            <Box
              sx={{
                mt: 1,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
              }}
            >
              <FormTextField
                name="fullName"
                control={control}
                label={t('tenants:form.fullName')}
                required
              />
              <FormTextField
                name="amharicName"
                control={control}
                label={t('tenants:form.amharicName')}
              />
              <FormTextField
                name="brandName"
                control={control}
                label={t('tenants:form.brandName')}
              />
              <FormTextField
                name="tinNumber"
                control={control}
                label={t('tenants:form.tinNumber')}
                required
              />
            </Box>
          </Box>

          <Divider />

          <Box>
            <SectionHeading title={t('tenants:form.sections.contacts')} />
            <Box
              sx={{
                mt: 1,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
              }}
            >
              <FormTextField
                name="phone"
                control={control}
                label={t('tenants:form.phone')}
                required
              />
              <FormTextField
                name="secondaryPhone"
                control={control}
                label={t('tenants:form.secondaryPhone')}
              />
              <FormTextField name="email" control={control} label={t('tenants:form.email')} />
              <FormTextField
                name="contactPerson"
                control={control}
                label={t('tenants:form.contactPerson')}
              />
            </Box>
          </Box>

          <Divider />

          <Box>
            <SectionHeading title={t('tenants:form.sections.idAndNotes')} />
            <Box
              sx={{
                mt: 1,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
                alignItems: 'start',
              }}
            >
              <FormTextField name="idNumber" control={control} label={t('tenants:form.idNumber')} />
              <FormTextField
                name="notes"
                control={control}
                label={t('tenants:form.notes')}
                multiline
                minRows={2}
              />
            </Box>
          </Box>

          <Divider />

          <Box>
            <SectionHeading title={t('tenants:form.sections.documents')} />
            <Paper
              variant="outlined"
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              sx={{
                mt: 1,
                p: 2,
                borderStyle: 'dashed',
                borderColor: dragActive ? 'primary.main' : 'divider',
                bgcolor: dragActive ? 'action.hover' : 'background.default',
                transition: 'border-color 150ms ease, background-color 150ms ease',
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <CloudUploadOutlinedIcon color="action" />
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {t('tenants:form.dropzoneTitle')}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {t('tenants:form.dropzoneHint')}
                    </Typography>
                  </Box>
                </Stack>

                <Button
                  variant="outlined"
                  size="small"
                  component="label"
                  startIcon={<AttachFileIcon />}
                  disabled={isSubmitting}
                >
                  {t('tenants:form.selectFiles')}
                  <input
                    type="file"
                    hidden
                    multiple
                    accept={ALLOWED_ATTACHMENT_ACCEPT}
                    onChange={handleFileInputChange}
                  />
                </Button>
              </Stack>

              {savedDocs.length > 0 || stagedFiles.length > 0 ? (
                <List dense sx={{ mt: 1.5, pt: 1, borderTop: 1, borderColor: 'divider' }}>
                  {savedDocs.map((doc) => (
                    <ListItem
                      key={doc.id}
                      disableGutters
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
                              disabled={deletingDocId === doc.id || isSubmitting}
                              onClick={() =>
                                setDeleteDocTarget({ id: doc.id, fileName: doc.fileName })
                              }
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

                  {stagedFiles.map((item) => (
                    <ListItem
                      key={item.key}
                      disableGutters
                      secondaryAction={
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={t('tenants:form.pendingUploadChip')}
                          />
                          <Tooltip title={t('tenants:tooltips.removeStagedFile')}>
                            <IconButton
                              size="small"
                              disabled={isSubmitting}
                              onClick={() =>
                                setStagedFiles((prev) => prev.filter((f) => f.key !== item.key))
                              }
                            >
                              <DeleteOutlineOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      }
                    >
                      <ListItemText
                        primary={item.file.name}
                        secondary={formatFileSize(item.file.size)}
                      />
                    </ListItem>
                  ))}
                </List>
              ) : null}
            </Paper>
          </Box>
        </Stack>
      </FormDialog>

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
          await handleDeleteSavedDocument(deleteDocTarget.id, deleteDocTarget.fileName);
        }}
      />
    </>
  );
}
