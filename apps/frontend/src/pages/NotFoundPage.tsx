import { Button } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/index.ts';

export function NotFoundPage() {
  const { t } = useTranslation('nav');
  const navigate = useNavigate();

  return (
    <EmptyState
      title={t('pageNotFoundTitle')}
      description={t('pageNotFoundDescription')}
      action={
        <Button variant="contained" onClick={() => void navigate('/')}>
          {t('backToSystemStatus')}
        </Button>
      }
    />
  );
}
