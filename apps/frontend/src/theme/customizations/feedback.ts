import { alpha, type Components, type Theme } from '@mui/material/styles';
import { MUI_GRAY, MUI_ORANGE, type ThemePresetDefinition } from '../tokens.ts';

export function getFeedbackCustomizations(preset: ThemePresetDefinition): Components<Theme> {
  return {
    MuiAlert: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 10,
          variants: [
            {
              props: { variant: 'standard' },
              style: {
                color: (theme.vars ?? theme).palette.text.primary,
              },
            },
            {
              props: { variant: 'outlined' },
              style: {
                color: (theme.vars ?? theme).palette.text.primary,
              },
            },
            {
              props: { severity: 'warning' },
              style: {
                backgroundColor: MUI_ORANGE[100],
                border: `1px solid ${alpha(MUI_ORANGE[300], 0.5)}`,
                '& .MuiAlert-icon': {
                  color: MUI_ORANGE[500],
                },
                ...theme.applyStyles('dark', {
                  backgroundColor: alpha(MUI_ORANGE[900], 0.5),
                  border: `1px solid ${alpha(MUI_ORANGE[800], 0.5)}`,
                }),
              },
            },
          ],
        }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        root: ({ theme }) => ({
          '& .MuiDialog-paper': {
            borderRadius: '10px',
            border: '1px solid',
            borderColor: (theme.vars ?? theme).palette.divider,
            boxShadow: preset.light.baseShadow,
            ...theme.applyStyles('dark', {
              boxShadow: preset.dark.baseShadow,
            }),
          },
        }),
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: ({ theme }) => ({
          height: 8,
          borderRadius: 8,
          backgroundColor: MUI_GRAY[200],
          ...theme.applyStyles('dark', {
            backgroundColor: MUI_GRAY[800],
          }),
        }),
      },
    },
  };
}
