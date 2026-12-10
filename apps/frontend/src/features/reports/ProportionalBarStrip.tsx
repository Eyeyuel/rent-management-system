import { Box, Paper, Stack, Tooltip, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export interface ProportionalBarSlice {
  key: string;
  legendText: string;
  tooltipTitle: string;
  percent: number;
  color: string;
  onClick?: () => void;
}

interface ProportionalBarStripProps {
  title: string;
  headerRight?: ReactNode;
  slices: ProportionalBarSlice[];
  footerRight?: ReactNode;
}

/** Shared horizontal stacked proportional bar with tooltips and color-dot legend. */
export function ProportionalBarStrip({
  title,
  headerRight,
  slices,
  footerRight,
}: ProportionalBarStripProps) {
  if (slices.length === 0) {
    return null;
  }

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }} className="tabular-nums">
            {title}
          </Typography>
          {typeof headerRight === 'string' ? (
            <Typography variant="caption" color="text.secondary" className="tabular-nums">
              {headerRight}
            </Typography>
          ) : (
            headerRight
          )}
        </Stack>

        <Box
          sx={{
            width: '100%',
            height: 12,
            borderRadius: 9999,
            overflow: 'hidden',
            display: 'flex',
            bgcolor: 'action.hover',
          }}
        >
          {slices.map((slice) => (
            <Tooltip key={slice.key} title={slice.tooltipTitle}>
              <Box
                onClick={slice.onClick}
                sx={{
                  width: `${slice.percent > 0 ? Math.max(slice.percent, 0.5) : 0}%`,
                  height: '100%',
                  bgcolor: slice.color,
                  cursor: slice.onClick ? 'pointer' : 'default',
                  transition: 'opacity 120ms ease',
                  '&:hover': slice.onClick ? { opacity: 0.85 } : undefined,
                }}
              />
            </Tooltip>
          ))}
        </Box>

        <Stack
          direction="row"
          spacing={2}
          sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }} useFlexGap>
            {slices.map((slice) => (
              <Tooltip key={slice.key} title={slice.tooltipTitle}>
                <Stack
                  direction="row"
                  spacing={0.75}
                  onClick={slice.onClick}
                  sx={{
                    alignItems: 'center',
                    cursor: slice.onClick ? 'pointer' : 'default',
                    '&:hover': slice.onClick ? { opacity: 0.8 } : undefined,
                  }}
                >
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: slice.color,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="caption" color="text.secondary" className="tabular-nums">
                    {slice.legendText}
                  </Typography>
                </Stack>
              </Tooltip>
            ))}
          </Stack>
          {footerRight ?? null}
        </Stack>
      </Stack>
    </Paper>
  );
}
