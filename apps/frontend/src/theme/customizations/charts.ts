import type { Theme } from '@mui/material/styles';
import { axisClasses, chartsGridClasses, legendClasses } from '@mui/x-charts';
import type { ChartsComponents } from '@mui/x-charts/themeAugmentation';
import { MUI_GRAY, type ThemePresetDefinition } from '../tokens.ts';

export function getChartsCustomizations(preset: ThemePresetDefinition): ChartsComponents<Theme> {
  return {
    MuiChartsAxis: {
      styleOverrides: {
        root: ({ theme }) => ({
          [`& .${axisClasses.line}`]: {
            stroke: MUI_GRAY[300],
          },
          [`& .${axisClasses.tick}`]: {
            stroke: MUI_GRAY[300],
          },
          [`& .${axisClasses.tickLabel}`]: {
            fill: MUI_GRAY[500],
            fontWeight: 500,
          },
          ...theme.applyStyles('dark', {
            [`& .${axisClasses.line}`]: {
              stroke: MUI_GRAY[700],
            },
            [`& .${axisClasses.tick}`]: {
              stroke: MUI_GRAY[700],
            },
            [`& .${axisClasses.tickLabel}`]: {
              fill: MUI_GRAY[300],
              fontWeight: 500,
            },
          }),
        }),
      },
    },
    MuiChartsTooltip: {
      styleOverrides: {
        mark: ({ theme }) => ({
          ry: 6,
          boxShadow: 'none',
          border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
        }),
        table: ({ theme }) => ({
          border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          backgroundColor: preset.light.backgroundPaper,
          ...theme.applyStyles('dark', {
            backgroundColor: preset.dark.backgroundPaper,
          }),
        }),
      },
    },
    MuiChartsLegend: {
      styleOverrides: {
        root: {
          [`& .${legendClasses.mark}`]: {
            ry: 6,
          },
        },
      },
    },
    MuiChartsGrid: {
      styleOverrides: {
        root: ({ theme }) => ({
          [`& .${chartsGridClasses.line}`]: {
            stroke: MUI_GRAY[200],
            strokeDasharray: '4 2',
            strokeWidth: 0.8,
          },
          ...theme.applyStyles('dark', {
            [`& .${chartsGridClasses.line}`]: {
              stroke: MUI_GRAY[700],
              strokeDasharray: '4 2',
              strokeWidth: 0.8,
            },
          }),
        }),
      },
    },
  };
}
