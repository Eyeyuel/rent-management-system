import { buttonBaseClasses } from '@mui/material/ButtonBase';
import { chipClasses } from '@mui/material/Chip';
import { iconButtonClasses } from '@mui/material/IconButton';
import { svgIconClasses } from '@mui/material/SvgIcon';
import { typographyClasses } from '@mui/material/Typography';
import { alpha, type Components, type Theme } from '@mui/material/styles';
import type { ThemePresetDefinition } from '../tokens.ts';

export function getDataDisplayCustomizations(preset: ThemePresetDefinition): Components<Theme> {
  return {
    MuiList: {
      styleOverrides: {
        root: {
          padding: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        },
      },
    },
    MuiListItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          [`& .${svgIconClasses.root}`]: {
            width: '1rem',
            height: '1rem',
            color: (theme.vars ?? theme).palette.text.secondary,
          },
          [`& .${typographyClasses.root}`]: {
            fontWeight: 500,
          },
          [`& .${buttonBaseClasses.root}`]: {
            display: 'flex',
            gap: 8,
            padding: '4px 8px',
            borderRadius: (theme.vars ?? theme).shape.borderRadius,
            color: (theme.vars ?? theme).palette.text.secondary,
            opacity: 0.85,
            transition: 'background-color 140ms ease, color 140ms ease, opacity 140ms ease',
            '&:hover': {
              opacity: 1,
              backgroundColor: preset.light.actionHover,
              color: (theme.vars ?? theme).palette.text.primary,
              [`& .${svgIconClasses.root}`]: {
                color: (theme.vars ?? theme).palette.text.primary,
              },
              ...theme.applyStyles('dark', {
                backgroundColor: preset.dark.actionHover,
              }),
            },
            '&.Mui-selected': {
              opacity: 1,
              color: (theme.vars ?? theme).palette.text.primary,
              backgroundColor: preset.light.navSelectedBg,
              [`& .${svgIconClasses.root}`]: {
                color: (theme.vars ?? theme).palette.text.primary,
              },
              [`& .${typographyClasses.root}`]: {
                fontWeight: 600,
              },
              '&:focus-visible': {
                backgroundColor: alpha(preset.light.actionSelected, 0.8),
              },
              '&:hover': {
                backgroundColor: preset.light.actionSelected,
              },
              ...theme.applyStyles('dark', {
                backgroundColor: preset.dark.navSelectedBg,
                '&:focus-visible': {
                  backgroundColor: alpha(preset.dark.actionSelected, 0.8),
                },
                '&:hover': {
                  backgroundColor: preset.dark.actionSelected,
                },
              }),
            },
            '&:focus-visible': {
              backgroundColor: 'transparent',
            },
          },
        }),
      },
    },
    MuiListItemText: {
      styleOverrides: {
        primary: ({ theme }) => ({
          fontSize: theme.typography.body2.fontSize,
          fontWeight: 500,
          lineHeight: theme.typography.body2.lineHeight,
        }),
        secondary: ({ theme }) => ({
          fontSize: theme.typography.caption.fontSize,
          lineHeight: theme.typography.caption.lineHeight,
        }),
      },
    },
    MuiListSubheader: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: 'transparent',
          padding: '4px 8px',
          fontSize: theme.typography.caption.fontSize,
          fontWeight: 500,
          lineHeight: theme.typography.caption.lineHeight,
        }),
      },
    },
    MuiListItemIcon: {
      styleOverrides: {
        root: {
          minWidth: 0,
        },
      },
    },
    MuiChip: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: ({ theme }) => ({
          border: '1px solid',
          borderRadius: '999px',
          [`& .${chipClasses.label}`]: {
            fontWeight: 600,
          },
          variants: [
            {
              props: { color: 'default' },
              style: {
                borderColor: preset.light.chipDefaultBorder,
                backgroundColor: preset.light.chipDefaultBg,
                [`& .${chipClasses.label}`]: {
                  color: preset.light.chipDefaultText,
                },
                [`& .${chipClasses.icon}`]: {
                  color: preset.light.chipDefaultText,
                },
                ...theme.applyStyles('dark', {
                  borderColor: preset.dark.chipDefaultBorder,
                  backgroundColor: preset.dark.chipDefaultBg,
                  [`& .${chipClasses.label}`]: {
                    color: preset.dark.chipDefaultText,
                  },
                  [`& .${chipClasses.icon}`]: {
                    color: preset.dark.chipDefaultText,
                  },
                }),
              },
            },
            {
              props: { color: 'success' },
              style: {
                borderColor: preset.light.chipSuccessBorder,
                backgroundColor: preset.light.chipSuccessBg,
                [`& .${chipClasses.label}`]: {
                  color: preset.light.chipSuccessText,
                },
                [`& .${chipClasses.icon}`]: {
                  color: preset.light.chipSuccessText,
                },
                ...theme.applyStyles('dark', {
                  borderColor: preset.dark.chipSuccessBorder,
                  backgroundColor: preset.dark.chipSuccessBg,
                  [`& .${chipClasses.label}`]: {
                    color: preset.dark.chipSuccessText,
                  },
                  [`& .${chipClasses.icon}`]: {
                    color: preset.dark.chipSuccessText,
                  },
                }),
              },
            },
            {
              props: { color: 'warning' },
              style: {
                borderColor: preset.light.chipWarningBorder,
                backgroundColor: preset.light.chipWarningBg,
                [`& .${chipClasses.label}`]: {
                  color: preset.light.chipWarningText,
                },
                [`& .${chipClasses.icon}`]: {
                  color: preset.light.chipWarningText,
                },
                ...theme.applyStyles('dark', {
                  borderColor: preset.dark.chipWarningBorder,
                  backgroundColor: preset.dark.chipWarningBg,
                  [`& .${chipClasses.label}`]: {
                    color: preset.dark.chipWarningText,
                  },
                  [`& .${chipClasses.icon}`]: {
                    color: preset.dark.chipWarningText,
                  },
                }),
              },
            },
            {
              props: { color: 'error' },
              style: {
                borderColor: preset.light.chipErrorBorder,
                backgroundColor: preset.light.chipErrorBg,
                [`& .${chipClasses.label}`]: {
                  color: preset.light.chipErrorText,
                },
                [`& .${chipClasses.icon}`]: {
                  color: preset.light.chipErrorText,
                },
                ...theme.applyStyles('dark', {
                  borderColor: preset.dark.chipErrorBorder,
                  backgroundColor: preset.dark.chipErrorBg,
                  [`& .${chipClasses.label}`]: {
                    color: preset.dark.chipErrorText,
                  },
                  [`& .${chipClasses.icon}`]: {
                    color: preset.dark.chipErrorText,
                  },
                }),
              },
            },
            {
              props: { size: 'small' },
              style: {
                maxHeight: 20,
                [`& .${chipClasses.label}`]: {
                  fontSize: theme.typography.caption.fontSize,
                },
                [`& .${svgIconClasses.root}`]: {
                  fontSize: theme.typography.caption.fontSize,
                },
              },
            },
            {
              props: { size: 'medium' },
              style: {
                [`& .${chipClasses.label}`]: {
                  fontSize: theme.typography.caption.fontSize,
                },
              },
            },
          ],
        }),
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: (theme.vars ?? theme).palette.background.paper,
        }),
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderColor: (theme.vars ?? theme).palette.divider,
          fontSize: '0.875rem',
        }),
        head: ({ theme }) => ({
          color: (theme.vars ?? theme).palette.text.secondary,
          fontSize: '0.8125rem',
          fontWeight: 500,
          whiteSpace: 'nowrap',
          borderBottomColor: preset.light.tableCellBorder,
          ...theme.applyStyles('dark', {
            borderBottomColor: preset.dark.tableCellBorder,
          }),
        }),
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&.MuiTableRow-hover:hover': {
            backgroundColor: preset.light.actionHover,
            ...theme.applyStyles('dark', {
              backgroundColor: preset.dark.actionHover,
            }),
          },
        }),
      },
    },
    MuiTablePagination: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: (theme.vars ?? theme).palette.background.paper,
          borderTop: `1px solid ${(theme.vars ?? theme).palette.divider}`,
        }),
        actions: {
          display: 'flex',
          gap: 8,
          marginRight: 6,
          [`& .${iconButtonClasses.root}`]: {
            minWidth: 0,
            width: 32,
            height: 32,
          },
        },
      },
    },
    MuiIcon: {
      defaultProps: {
        fontSize: 'small',
      },
      styleOverrides: {
        root: {
          variants: [
            {
              props: { fontSize: 'small' },
              style: {
                fontSize: '1rem',
              },
            },
          ],
        },
      },
    },
  };
}
