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
import { FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { notificationsService } from '../../services/backups-notifications.service.ts';
import { queryKeys } from '../../services/query-keys.ts';

export function NotificationsTab() {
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
      subject: 'Rent Reminder',
      message: 'Sample offline reminder message',
    },
  });

  const channelOptions = useMemo(
    () => NOTIFICATION_CHANNELS.map((c) => ({ value: c, label: c })),
    [],
  );

  const onSubmit = async (values: SendNotificationPreviewInput) => {
    try {
      await notificationsService.sendPreview(values);
      showToast('Queued via offline adapter (SKIPPED_OFFLINE)', 'info');
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to queue notification', 'error');
    }
  };

  return (
    <Stack spacing={2.5}>
      <Alert severity="info" icon={<NotificationsOffOutlinedIcon />} variant="outlined">
        Offline-First Boundary Active ({notificationsQuery.data?.adapterMode ?? 'offline-noop'}).
        Core workflows run 100% offline; future SMS/email gateways plug into NOTIFICATION_ADAPTER.
      </Alert>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h3" component="h2">
              Test Notification Boundary Dispatch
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
                  label="Channel"
                  options={channelOptions}
                  fullWidth={false}
                  sx={{ minWidth: 140 }}
                />
                <FormTextField
                  name="recipient"
                  control={control}
                  size="small"
                  label="Recipient"
                  fullWidth={false}
                />
                <FormTextField
                  name="subject"
                  control={control}
                  size="small"
                  label="Subject"
                  fullWidth={false}
                />
                <FormTextField
                  name="message"
                  control={control}
                  size="small"
                  label="Message"
                  sx={{ flexGrow: 1 }}
                />
                <Button type="submit" variant="outlined" disabled={isSubmitting}>
                  Queue
                </Button>
              </Stack>
            </form>
            <List dense>
              {(notificationsQuery.data?.items ?? []).map((item) => (
                <ListItem key={item.id}>
                  <ListItemText
                    primary={`[${item.channel}] ${item.subject} -> ${item.recipient} (${item.status})`}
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
