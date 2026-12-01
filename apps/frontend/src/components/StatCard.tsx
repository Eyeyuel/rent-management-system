import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';

interface StatCardProps {
  label: string;
  value: string | number;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'error';
  caption?: string;
  chipLabel?: string;
  chipColor?: 'default' | 'success' | 'warning' | 'error';
}

const TONE_COLOR = {
  default: 'text.primary',
  primary: 'primary.main',
  success: 'success.main',
  warning: 'warning.main',
  error: 'error.main',
} as const;

export function StatCard({
  label,
  value,
  tone = 'default',
  caption,
  chipLabel,
  chipColor = 'default',
}: StatCardProps) {
  return (
    <Card variant="outlined" sx={{ height: '100%', flexGrow: 1 }}>
      <CardContent>
        <Typography component="h2" variant="subtitle2" color="text.secondary" gutterBottom>
          {label}
        </Typography>
        <Stack direction="column" sx={{ justifyContent: 'space-between', flexGrow: 1, gap: 0.75 }}>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
          >
            <Typography
              variant="h4"
              component="p"
              className="tabular-nums"
              sx={{ color: TONE_COLOR[tone] }}
            >
              {value}
            </Typography>
            {chipLabel ? <Chip size="small" color={chipColor} label={chipLabel} /> : null}
          </Stack>
          {caption ? (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {caption}
            </Typography>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
