import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import {
  Alert,
  Button,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import { NOTIFICATION_CHANNELS } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import {
  type SendNotificationPreviewInput,
  sendNotificationPreviewSchema,
} from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { notificationsService } from '../../services/backups-notifications.service.ts';
import { queryKeys } from '../../services/query-keys.ts';

export function NotificationsTab() {
  const { t } = useTranslation(['settings', 'common']);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const notificationsQuery = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => notificationsService.listLogs(),
  });

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useZodForm(sendNotificationPreviewSchema, {
    defaultValues: {
      channel: 'SMS',
      recipient: '+251900000000',
      subject: t('settings:notifications.defaultSubject'),
      message: t('settings:notifications.defaultMessage'),
    },
  });

  const channelOptions = useMemo(
    () => NOTIFICATION_CHANNELS.map((c) => ({ value: c, label: c })),
    [],
  );

  const onSubmit = async (values: SendNotificationPreviewInput) => {
    try {
      await notificationsService.sendPreview(values);
      showToast(t('settings:notifications.queuedToast'), 'info');
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('settings:notifications.queueError'),
        'error',
      );
    }
  };

  return (
    <Stack spacing={2.5}>
      <Alert severity="info" icon={<NotificationsOffOutlinedIcon />} variant="outlined">
        {t('settings:notifications.offlineBoundaryAlert', {
          adapterMode: notificationsQuery.data?.adapterMode ?? 'offline-noop',
        })}
      </Alert>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h3" component="h2">
              {t('settings:notifications.dispatchTitle')}
            </Typography>
            <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ alignItems: 'start' }}
              >
                <FormSelectField
                  name="channel"
                  control={control}
                  size="small"
                  label={t('settings:notifications.channel')}
                  options={channelOptions}
                  fullWidth={false}
                  sx={{ minWidth: 140 }}
                />
                <FormTextField
                  name="recipient"
                  control={control}
                  size="small"
                  label={t('settings:notifications.recipient')}
                  fullWidth={false}
                />
                <FormTextField
                  name="subject"
                  control={control}
                  size="small"
                  label={t('settings:notifications.subject')}
                  fullWidth={false}
                />
                <FormTextField
                  name="message"
                  control={control}
                  size="small"
                  label={t('settings:notifications.message')}
                  sx={{ flexGrow: 1 }}
                />
                <Button type="submit" variant="outlined" disabled={isSubmitting}>
                  {t('settings:notifications.queue')}
                </Button>
              </Stack>
            </form>
            <List dense>
              {(notificationsQuery.data?.items ?? []).map((item) => (
                <ListItem key={item.id}>
                  <ListItemText
                    primary={`[${item.channel}] ${item.subject} -> ${item.recipient} (${t(`common:status.${item.status}`, item.status)})`}
                    secondary={`${item.message} • ${formatDisplayDate(item.createdAt, 'yyyy-MM-dd HH:mm')}`}
                  />
                </ListItem>
              ))}
            </List>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
