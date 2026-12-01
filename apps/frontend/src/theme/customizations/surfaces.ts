import type { Components, Theme } from '@mui/material/styles';
import type { ThemePresetDefinition } from '../tokens.ts';

export function getSurfacesCustomizations(preset: ThemePresetDefinition): Components<Theme> {
  return {
    MuiAccordion: {
      defaultProps: {
        elevation: 0,
        disableGutters: true,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          padding: 4,
          overflow: 'clip',
          backgroundColor: (theme.vars ?? theme).palette.background.default,
          border: '1px solid',
          borderColor: (theme.vars ?? theme).palette.divider,
          ':before': {
            backgroundColor: 'transparent',
          },
          '&:not(:last-of-type)': {
            borderBottom: 'none',
          },
          '&:first-of-type': {
            borderTopLeftRadius: (theme.vars ?? theme).shape.borderRadius,
            borderTopRightRadius: (theme.vars ?? theme).shape.borderRadius,
          },
          '&:last-of-type': {
            borderBottomLeftRadius: (theme.vars ?? theme).shape.borderRadius,
            borderBottomRightRadius: (theme.vars ?? theme).shape.borderRadius,
          },
        }),
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: ({ theme }) => ({
          border: 'none',
          borderRadius: 8,
          '&:hover': { backgroundColor: preset.light.surfaceSubtle },
          '&:focus-visible': { backgroundColor: 'transparent' },
          ...theme.applyStyles('dark', {
            '&:hover': { backgroundColor: preset.dark.surfaceSubtle },
          }),
        }),
      },
    },
    MuiAccordionDetails: {
      styleOverrides: {
        root: {
          marginBottom: 20,
          border: 'none',
        },
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        outlined: ({ theme }) => ({
          borderColor: (theme.vars ?? theme).palette.divider,
        }),
      },
    },
    MuiCard: {
      defaultProps: {
        variant: 'outlined',
      },
      styleOverrides: {
        root: ({ theme }) => ({
          padding: 16,
          gap: 16,
          transition: 'all 100ms ease',
          backgroundColor: preset.light.surfaceSubtle,
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
          boxShadow: 'none',
          ...theme.applyStyles('dark', {
            backgroundColor: preset.dark.surfaceSubtle,
          }),
          variants: [
            {
              props: { variant: 'outlined' },
              style: {
                border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
                boxShadow: 'none',
                background: preset.light.cardOutlinedBg,
                ...theme.applyStyles('dark', {
                  background: preset.dark.cardOutlinedBg,
                }),
              },
            },
          ],
        }),
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: 0,
          '&:last-child': { paddingBottom: 0 },
        },
      },
    },
    MuiCardHeader: {
      styleOverrides: {
        root: {
          padding: 0,
        },
      },
    },
    MuiCardActions: {
      styleOverrides: {
        root: {
          padding: 0,
        },
      },
    },
  };
}
