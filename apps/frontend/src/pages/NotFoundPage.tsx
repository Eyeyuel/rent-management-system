import { Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/index.ts';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <EmptyState
      title="Page not found"
      description="The requested view is not available yet."
      action={
        <Button variant="contained" onClick={() => void navigate('/')}>
          Back to System Status
        </Button>
      }
    />
  );
}
