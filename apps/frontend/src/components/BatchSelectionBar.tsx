import { Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface BatchSelectionBarProps {
  selectedLabel: string;
  clearLabel: string;
  onClear: () => void;
  busy?: boolean;
  children: ReactNode;
}

export function BatchSelectionBar({
  selectedLabel,
  clearLabel,
  onClear,
  busy = false,
  children,
}: BatchSelectionBarProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        px: 2,
        py: 1,
        borderColor: 'primary.main',
        bgcolor: 'action.hover',
      }}
    >
      <Stack spacing={1}>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {selectedLabel}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            {children}
            <Button size="small" color="inherit" disabled={busy} onClick={onClear}>
              {clearLabel}
            </Button>
          </Stack>
        </Stack>
        {busy ? <LinearProgress /> : null}
      </Stack>
    </Paper>
  );
}
