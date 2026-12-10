import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'error';
  caption?: string;
  chipLabel?: string;
  chipColor?: 'default' | 'success' | 'warning' | 'error';
  headerBadge?: ReactNode;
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
  headerBadge,
}: StatCardProps) {
  return (
    <Card variant="outlined" sx={{ height: '100%', flexGrow: 1 }}>
      <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: 'space-between', alignItems: 'center', minHeight: 22 }}
        >
          <Typography component="h2" variant="subtitle2" color="text.secondary" noWrap>
            {label}
          </Typography>
          {headerBadge ?? null}
        </Stack>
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
            <Typography variant="caption" className="tabular-nums" sx={{ color: 'text.secondary' }}>
              {caption}
            </Typography>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
