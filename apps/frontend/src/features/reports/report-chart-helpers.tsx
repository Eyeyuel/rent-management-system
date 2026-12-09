import { Box, Typography } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useDrawingArea } from '@mui/x-charts/hooks';

const StyledPieText = styled('text', {
  shouldForwardProp: (prop) => prop !== 'variant',
})<{ variant: 'primary' | 'secondary' }>(({ theme }) => ({
  textAnchor: 'middle',
  dominantBaseline: 'central',
  fill: (theme.vars ?? theme).palette.text.secondary,
  variants: [
    {
      props: { variant: 'primary' },
      style: {
        fontSize: theme.typography.h5.fontSize,
        fontWeight: theme.typography.h5.fontWeight,
        fill: (theme.vars ?? theme).palette.text.primary,
      },
    },
    {
      props: ({ variant }) => variant !== 'primary',
      style: {
        fontSize: theme.typography.caption.fontSize,
        fontWeight: theme.typography.body2.fontWeight,
      },
    },
  ],
}));

export function ReportPieCenterLabel({
  primaryText,
  secondaryText,
}: {
  primaryText: string;
  secondaryText: string;
}) {
  const { width, height, left, top } = useDrawingArea();
  const primaryY = top + height / 2 - 9;
  const secondaryY = primaryY + 22;

  return (
    <>
      <StyledPieText variant="primary" x={left + width / 2} y={primaryY}>
        {primaryText}
      </StyledPieText>
      <StyledPieText variant="secondary" x={left + width / 2} y={secondaryY}>
        {secondaryText}
      </StyledPieText>
    </>
  );
}

export function formatReportMonthLabel(
  periodMonth: string,
  locale: string,
  includeYear = false,
): string {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return periodMonth;
  }
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    ...(includeYear ? { year: '2-digit' as const } : {}),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthIdx, 1)));
}

export function resolveReportChartLocale(language: string): string {
  return language === 'am' ? 'am-ET' : language === 'ti' ? 'ti-ER' : 'en-US';
}

export function ReportChartEmptyState({
  message,
  height = 240,
}: {
  message: string;
  height?: number;
}) {
  return (
    <Box
      sx={{
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        px: 3,
        borderRadius: 1,
        border: '1px dashed',
        borderColor: 'divider',
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {message}
      </Typography>
    </Box>
  );
}
