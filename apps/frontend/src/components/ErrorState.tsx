import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import { Alert, AlertTitle, Button, Stack } from '@mui/material';
import { useTranslation } from 'react-i18next';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation('common');
  const resolvedTitle = title ?? t('states.somethingWentWrong');

  return (
    <Alert
      severity="error"
      icon={<ErrorOutlineOutlinedIcon />}
      action={
        onRetry ? (
          <Button color="inherit" size="small" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        ) : undefined
      }
    >
      <Stack spacing={0.5}>
        <AlertTitle sx={{ mb: 0 }}>{resolvedTitle}</AlertTitle>
        <span>{message}</span>
      </Stack>
    </Alert>
  );
}
