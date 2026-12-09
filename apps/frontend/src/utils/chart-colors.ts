import { getLuminance, lighten, type Theme } from '@mui/material/styles';

export type DashboardChartTone = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral';

/**
 * Resolves a vivid, high-contrast chart stroke color from the active theme
 * so sparklines, bars, donuts, and trend lines stay crisp on both light and dark surfaces.
 */
export function resolveBrightChartColor(theme: Theme, tone: DashboardChartTone): string {
  const isDark = theme.palette.mode === 'dark';

  if (tone === 'neutral') {
    return isDark ? theme.palette.grey[300] : theme.palette.grey[500];
  }

  const paletteColor = theme.palette[tone];
  const candidate = isDark ? paletteColor.light : paletteColor.main;
  const luminance = getLuminance(candidate);

  if (isDark) {
    return luminance < 0.42
      ? lighten(candidate, Math.min(0.48, 0.42 - luminance + 0.16))
      : candidate;
  }

  return luminance < 0.16 ? lighten(candidate, 0.22) : candidate;
}
