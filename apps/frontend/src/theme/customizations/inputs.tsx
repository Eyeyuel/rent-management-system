import CheckBoxOutlineBlankRoundedIcon from '@mui/icons-material/CheckBoxOutlineBlankRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import { alpha, type Components, type Theme } from '@mui/material/styles';
import { outlinedInputClasses } from '@mui/material/OutlinedInput';
import { svgIconClasses } from '@mui/material/SvgIcon';
import { toggleButtonClasses } from '@mui/material/ToggleButton';
import { toggleButtonGroupClasses } from '@mui/material/ToggleButtonGroup';
import { MUI_BRAND, MUI_GRAY, type ThemePresetDefinition } from '../tokens.ts';

export function getInputsCustomizations(preset: ThemePresetDefinition): Components<Theme> {
  const isMonochrome = preset.buttonStyle === 'monochrome';

  return {
    MuiButtonBase: {
      defaultProps: {
        disableTouchRipple: true,
        disableRipple: true,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          boxSizing: 'border-box',
          transition: 'all 100ms ease-in',
          '&:focus-visible': {
            outline: `3px solid ${alpha(preset.light.primary, 0.5)}`,
            outlineOffset: '2px',
          },
          ...theme.applyStyles('dark', {
            '&:focus-visible': {
              outline: `3px solid ${alpha(preset.dark.primary, 0.5)}`,
              outlineOffset: '2px',
            },
          }),
        }),
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          boxShadow: 'none',
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          textTransform: 'none',
          fontWeight: 500,
          variants: [
            {
              props: { size: 'small' },
              style: {
                minHeight: '2.25rem',
                padding: '6px 12px',
                lineHeight: 1.35,
              },
            },
            {
              props: { size: 'medium' },
              style: {
                minHeight: '2.5rem',
                padding: '8px 16px',
                lineHeight: 1.35,
              },
            },
            ...(isMonochrome
              ? [
                  {
                    props: { color: 'primary' as const, variant: 'contained' as const },
                    style: {
                      '&:not(.Mui-disabled)': {
                        color: preset.light.containedText ?? '#FFFFFF',
                        backgroundColor: preset.light.containedBg ?? MUI_GRAY[900],
                        backgroundImage:
                          preset.light.containedGradient ??
                          `linear-gradient(to bottom, ${MUI_GRAY[700]}, ${MUI_GRAY[800]})`,
                        boxShadow:
                          preset.light.containedShadow ??
                          `inset 0 1px 0 ${MUI_GRAY[600]}, inset 0 -1px 0 1px hsl(220, 0%, 0%)`,
                        border: `1px solid ${preset.light.containedBorder ?? MUI_GRAY[700]}`,
                      },
                      '&:hover:not(.Mui-disabled)': {
                        backgroundImage: 'none',
                        backgroundColor: preset.light.containedHoverBg ?? MUI_GRAY[700],
                        boxShadow: 'none',
                      },
                      '&:active:not(.Mui-disabled)': {
                        backgroundColor: MUI_GRAY[800],
                      },
                      ...theme.applyStyles('dark', {
                        '&:not(.Mui-disabled)': {
                          color: preset.dark.containedText ?? '#000000',
                          backgroundColor: preset.dark.containedBg ?? MUI_GRAY[50],
                          backgroundImage:
                            preset.dark.containedGradient ??
                            `linear-gradient(to bottom, ${MUI_GRAY[100]}, ${MUI_GRAY[50]})`,
                          boxShadow:
                            preset.dark.containedShadow ?? 'inset 0 -1px 0 hsl(220, 30%, 80%)',
                          border: `1px solid ${preset.dark.containedBorder ?? MUI_GRAY[50]}`,
                        },
                        '&:hover:not(.Mui-disabled)': {
                          backgroundImage: 'none',
                          backgroundColor: preset.dark.containedHoverBg ?? MUI_GRAY[300],
                          boxShadow: 'none',
                        },
                        '&:active:not(.Mui-disabled)': {
                          backgroundColor: MUI_GRAY[400],
                        },
                      }),
                    },
                  },
                ]
              : []),
            {
              props: { variant: 'contained' },
              style: {
                '&.Mui-disabled': {
                  backgroundImage: 'none',
                  backgroundColor: preset.light.disabledBg,
                  color: preset.light.disabledText,
                  border: `1px solid ${preset.light.disabledBorder}`,
                  boxShadow: 'none',
                },
                ...theme.applyStyles('dark', {
                  '&.Mui-disabled': {
                    backgroundImage: 'none',
                    backgroundColor: preset.dark.disabledBg,
                    color: preset.dark.disabledText,
                    border: `1px solid ${preset.dark.disabledBorder}`,
                    boxShadow: 'none',
                  },
                }),
              },
            },
            {
              props: { color: 'secondary', variant: 'contained' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: '#FFFFFF',
                  backgroundColor: MUI_BRAND[300],
                  backgroundImage: `linear-gradient(to bottom, ${alpha(MUI_BRAND[400], 0.8)}, ${MUI_BRAND[500]})`,
                  boxShadow: `inset 0 2px 0 ${alpha(MUI_BRAND[200], 0.2)}, inset 0 -2px 0 ${alpha(MUI_BRAND[700], 0.4)}`,
                  border: `1px solid ${MUI_BRAND[500]}`,
                },
                '&:hover:not(.Mui-disabled)': {
                  backgroundColor: MUI_BRAND[700],
                  boxShadow: 'none',
                },
                '&:active:not(.Mui-disabled)': {
                  backgroundColor: MUI_BRAND[700],
                  backgroundImage: 'none',
                },
              },
            },
            {
              props: { color: 'success', variant: 'contained' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: '#FFFFFF',
                  backgroundColor: '#15803D',
                  backgroundImage: 'none',
                  border: '1px solid #166534',
                },
                '&:hover:not(.Mui-disabled)': {
                  color: '#FFFFFF',
                  backgroundColor: '#166534',
                  backgroundImage: 'none',
                  boxShadow: 'none',
                },
                '&:active:not(.Mui-disabled)': {
                  color: '#FFFFFF',
                  backgroundColor: '#14532D',
                  backgroundImage: 'none',
                },
                ...theme.applyStyles('dark', {
                  '&:not(.Mui-disabled)': {
                    color: '#052E16',
                    backgroundColor: '#22C55E',
                    backgroundImage: 'none',
                    border: '1px solid #16A34A',
                  },
                  '&:hover:not(.Mui-disabled)': {
                    color: '#052E16',
                    backgroundColor: '#4ADE80',
                    backgroundImage: 'none',
                    boxShadow: 'none',
                  },
                  '&:active:not(.Mui-disabled)': {
                    color: '#052E16',
                    backgroundColor: '#16A34A',
                    backgroundImage: 'none',
                  },
                }),
              },
            },
            {
              props: { variant: 'outlined' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: (theme.vars ?? theme).palette.text.primary,
                  border: '1px solid',
                  borderColor: preset.light.outlinedBorder ?? MUI_GRAY[200],
                  backgroundColor: preset.light.outlinedBg ?? alpha(MUI_GRAY[50], 0.3),
                },
                '&:hover:not(.Mui-disabled)': {
                  backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
                  borderColor: isMonochrome ? MUI_GRAY[300] : preset.light.borderStrong,
                },
                '&:active:not(.Mui-disabled)': {
                  backgroundColor: isMonochrome ? MUI_GRAY[200] : preset.light.actionSelected,
                },
                '&.Mui-disabled': {
                  backgroundColor: 'transparent',
                  borderColor: preset.light.disabledBorder,
                  color: preset.light.disabledText,
                },
                ...theme.applyStyles('dark', {
                  '&:not(.Mui-disabled)': {
                    backgroundColor: preset.dark.outlinedBg ?? MUI_GRAY[800],
                    borderColor: preset.dark.outlinedBorder ?? MUI_GRAY[700],
                  },
                  '&:hover:not(.Mui-disabled)': {
                    backgroundColor: isMonochrome ? MUI_GRAY[900] : preset.dark.actionHover,
                    borderColor: isMonochrome ? MUI_GRAY[600] : preset.dark.borderStrong,
                  },
                  '&:active:not(.Mui-disabled)': {
                    backgroundColor: isMonochrome ? MUI_GRAY[900] : preset.dark.actionSelected,
                  },
                  '&.Mui-disabled': {
                    backgroundColor: 'transparent',
                    borderColor: preset.dark.disabledBorder,
                    color: preset.dark.disabledText,
                  },
                }),
              },
            },
            {
              props: { color: 'secondary', variant: 'outlined' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: MUI_BRAND[700],
                  border: '1px solid',
                  borderColor: MUI_BRAND[200],
                  backgroundColor: MUI_BRAND[50],
                },
                '&:hover:not(.Mui-disabled)': {
                  backgroundColor: MUI_BRAND[100],
                  borderColor: MUI_BRAND[400],
                },
                '&:active:not(.Mui-disabled)': {
                  backgroundColor: alpha(MUI_BRAND[200], 0.7),
                },
                ...theme.applyStyles('dark', {
                  '&:not(.Mui-disabled)': {
                    color: MUI_BRAND[50],
                    border: '1px solid',
                    borderColor: MUI_BRAND[900],
                    backgroundColor: alpha(MUI_BRAND[900], 0.3),
                  },
                  '&:hover:not(.Mui-disabled)': {
                    borderColor: MUI_BRAND[700],
                    backgroundColor: alpha(MUI_BRAND[900], 0.6),
                  },
                  '&:active:not(.Mui-disabled)': {
                    backgroundColor: alpha(MUI_BRAND[900], 0.5),
                  },
                }),
              },
            },
            {
              props: { variant: 'text' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: isMonochrome
                    ? MUI_GRAY[600]
                    : (theme.vars ?? theme).palette.text.secondary,
                },
                '&:hover:not(.Mui-disabled)': {
                  backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
                },
                '&:active:not(.Mui-disabled)': {
                  backgroundColor: isMonochrome ? MUI_GRAY[200] : preset.light.actionSelected,
                },
                '&.Mui-disabled': {
                  color: preset.light.disabledText,
                },
                ...theme.applyStyles('dark', {
                  '&:not(.Mui-disabled)': {
                    color: isMonochrome ? MUI_GRAY[50] : (theme.vars ?? theme).palette.text.primary,
                  },
                  '&:hover:not(.Mui-disabled)': {
                    backgroundColor: isMonochrome ? MUI_GRAY[700] : preset.dark.actionHover,
                  },
                  '&:active:not(.Mui-disabled)': {
                    backgroundColor: isMonochrome
                      ? alpha(MUI_GRAY[700], 0.7)
                      : preset.dark.actionSelected,
                  },
                  '&.Mui-disabled': {
                    color: preset.dark.disabledText,
                  },
                }),
              },
            },
            {
              props: { color: 'secondary', variant: 'text' },
              style: {
                '&:not(.Mui-disabled)': {
                  color: MUI_BRAND[700],
                },
                '&:hover:not(.Mui-disabled)': {
                  backgroundColor: alpha(MUI_BRAND[100], 0.5),
                },
                '&:active:not(.Mui-disabled)': {
                  backgroundColor: alpha(MUI_BRAND[200], 0.7),
                },
                ...theme.applyStyles('dark', {
                  '&:not(.Mui-disabled)': {
                    color: MUI_BRAND[100],
                  },
                  '&:hover:not(.Mui-disabled)': {
                    backgroundColor: alpha(MUI_BRAND[900], 0.5),
                  },
                  '&:active:not(.Mui-disabled)': {
                    backgroundColor: alpha(MUI_BRAND[900], 0.3),
                  },
                }),
              },
            },
          ],
        }),
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          boxShadow: 'none',
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          textTransform: 'none',
          fontWeight: theme.typography.fontWeightMedium,
          letterSpacing: 0,
          '&:not(.Mui-disabled)': {
            color: (theme.vars ?? theme).palette.text.primary,
            border: '1px solid',
            borderColor: preset.light.outlinedBorder ?? MUI_GRAY[200],
            backgroundColor: preset.light.outlinedBg ?? alpha(MUI_GRAY[50], 0.3),
          },
          '&:hover:not(.Mui-disabled)': {
            backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
            borderColor: isMonochrome ? MUI_GRAY[300] : preset.light.borderStrong,
          },
          '&:active:not(.Mui-disabled)': {
            backgroundColor: isMonochrome ? MUI_GRAY[200] : preset.light.actionSelected,
          },
          '&.Mui-disabled': {
            color: preset.light.disabledText,
            border: '1px solid transparent',
            backgroundColor: 'transparent',
          },
          ...theme.applyStyles('dark', {
            '&:not(.Mui-disabled)': {
              backgroundColor: preset.dark.outlinedBg ?? MUI_GRAY[800],
              borderColor: preset.dark.outlinedBorder ?? MUI_GRAY[700],
            },
            '&:hover:not(.Mui-disabled)': {
              backgroundColor: isMonochrome ? MUI_GRAY[900] : preset.dark.actionHover,
              borderColor: isMonochrome ? MUI_GRAY[600] : preset.dark.borderStrong,
            },
            '&:active:not(.Mui-disabled)': {
              backgroundColor: isMonochrome ? MUI_GRAY[900] : preset.dark.actionSelected,
            },
            '&.Mui-disabled': {
              color: preset.dark.disabledText,
              borderColor: 'transparent',
              backgroundColor: 'transparent',
            },
          }),
          variants: [
            {
              props: { size: 'small' },
              style: {
                width: '2.25rem',
                height: '2.25rem',
                padding: '0.25rem',
                [`& .${svgIconClasses.root}`]: { fontSize: '1rem' },
              },
            },
            {
              props: { size: 'medium' },
              style: {
                width: '2.5rem',
                height: '2.5rem',
              },
            },
          ],
          '.MuiInputAdornment-root &, .MuiInputAdornment-root &:not(.Mui-disabled)': {
            width: 'auto',
            height: 'auto',
            padding: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            borderRadius: '999px',
            ...theme.applyStyles('dark', {
              border: 'none',
              backgroundColor: 'transparent',
            }),
          },
          '.MuiInputAdornment-root &:hover:not(.Mui-disabled)': {
            border: 'none',
            backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
            ...theme.applyStyles('dark', {
              border: 'none',
              backgroundColor: isMonochrome ? MUI_GRAY[800] : preset.dark.actionHover,
            }),
          },
          '.MuiAutocomplete-endAdornment &, .MuiAutocomplete-endAdornment &:not(.Mui-disabled)': {
            width: 'auto',
            height: 'auto',
            padding: '4px',
            border: 'none',
            backgroundColor: 'transparent',
            borderRadius: '999px',
            ...theme.applyStyles('dark', {
              border: 'none',
              backgroundColor: 'transparent',
            }),
          },
          '.MuiAutocomplete-endAdornment &:hover:not(.Mui-disabled)': {
            border: 'none',
            backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
            ...theme.applyStyles('dark', {
              border: 'none',
              backgroundColor: isMonochrome ? MUI_GRAY[800] : preset.dark.actionHover,
            }),
          },
        }),
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: '10px',
          boxShadow: `0 4px 16px ${alpha(MUI_GRAY[400], 0.2)}`,
          [`& .${toggleButtonGroupClasses.selected}`]: {
            color: preset.light.primary,
          },
          ...theme.applyStyles('dark', {
            [`& .${toggleButtonGroupClasses.selected}`]: {
              color: '#fff',
            },
            boxShadow: `0 4px 16px ${alpha(MUI_BRAND[700], 0.5)}`,
          }),
        }),
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          padding: '10px 14px',
          textTransform: 'none',
          borderRadius: '10px',
          fontWeight: 500,
          ...theme.applyStyles('dark', {
            color: MUI_GRAY[400],
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
            [`&.${toggleButtonClasses.selected}`]: {
              color: MUI_BRAND[300],
            },
          }),
        }),
      },
    },
    MuiCheckbox: {
      defaultProps: {
        disableRipple: true,
        icon: <CheckBoxOutlineBlankRoundedIcon sx={{ color: 'hsla(210, 0%, 0%, 0.0)' }} />,
        checkedIcon: <CheckRoundedIcon sx={{ height: 14, width: 14 }} />,
        indeterminateIcon: <RemoveRoundedIcon sx={{ height: 14, width: 14 }} />,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          margin: 10,
          padding: 0,
          height: 16,
          width: 16,
          borderRadius: 5,
          border: '1px solid',
          borderColor: alpha(MUI_GRAY[300], 0.8),
          boxShadow: '0 0 0 1.5px hsla(210, 0%, 0%, 0.04) inset',
          backgroundColor: alpha(MUI_GRAY[100], 0.4),
          transition: 'border-color, background-color, 120ms ease-in',
          '&:hover': {
            borderColor: MUI_BRAND[300],
          },
          '&.Mui-focusVisible': {
            outline: `3px solid ${alpha(preset.light.primary, 0.5)}`,
            outlineOffset: '2px',
            borderColor: preset.light.primary,
          },
          '&.Mui-checked': {
            color: '#FFFFFF',
            backgroundColor: preset.light.primary,
            borderColor: preset.light.primary,
            boxShadow: 'none',
            '&:hover': {
              backgroundColor: preset.light.primaryDark,
            },
          },
          ...theme.applyStyles('dark', {
            borderColor: alpha(MUI_GRAY[700], 0.8),
            boxShadow: '0 0 0 1.5px hsl(210, 0%, 0%) inset',
            backgroundColor: alpha(MUI_GRAY[900], 0.8),
            '&:hover': {
              borderColor: MUI_BRAND[300],
            },
            '&.Mui-focusVisible': {
              borderColor: preset.dark.primary,
              outline: `3px solid ${alpha(preset.dark.primary, 0.5)}`,
              outlineOffset: '2px',
            },
            '&.Mui-checked': {
              backgroundColor: preset.dark.primary,
              borderColor: preset.dark.primary,
            },
          }),
        }),
      },
    },
    MuiInputBase: {
      styleOverrides: {
        input: ({ theme }) => ({
          '&::placeholder': {
            opacity: 0.7,
            color: (theme.vars ?? theme).palette.text.secondary,
          },
        }),
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        input: {
          padding: '10px 14px',
          fontSize: '0.875rem',
          lineHeight: 1.4375,
          '&.MuiInputBase-inputSizeSmall': {
            padding: '7.5px 12px',
          },
          '&.MuiInputBase-inputAdornedStart': {
            paddingLeft: 0,
          },
          '&.MuiInputBase-inputAdornedEnd': {
            paddingRight: 0,
          },
          '&.MuiSelect-select': {
            paddingRight: '34px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          },
          '&.MuiSelect-select.MuiInputBase-inputSizeSmall': {
            paddingRight: '34px',
          },
        },
        root: ({ theme }) => ({
          color: (theme.vars ?? theme).palette.text.primary,
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          backgroundColor: (theme.vars ?? theme).palette.background.default,
          transition: 'border-color 120ms ease-in',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: preset.light.borderStrong,
          },
          '&:hover:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
            borderColor: isMonochrome
              ? MUI_GRAY[400]
              : (theme.vars ?? theme).palette.text.secondary,
          },
          [`&.${outlinedInputClasses.focused} .MuiOutlinedInput-notchedOutline`]: {
            borderColor: preset.light.primary,
            borderWidth: 2,
          },
          ...theme.applyStyles('dark', {
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: preset.dark.borderStrong,
            },
            '&:hover:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
              borderColor: isMonochrome
                ? MUI_GRAY[500]
                : (theme.vars ?? theme).palette.text.secondary,
            },
            [`&.${outlinedInputClasses.focused} .MuiOutlinedInput-notchedOutline`]: {
              borderColor: preset.dark.primary,
              borderWidth: 2,
            },
          }),
          variants: [
            {
              props: { size: 'small' },
              style: {
                '&:not(.MuiInputBase-multiline)': {
                  minHeight: '2.25rem',
                },
              },
            },
            {
              props: { size: 'medium' },
              style: {
                '&:not(.MuiInputBase-multiline)': {
                  minHeight: '2.5rem',
                },
              },
            },
          ],
        }),
      },
    },
    MuiInputAdornment: {
      styleOverrides: {
        root: ({ theme }) => ({
          color: MUI_GRAY[500],
          ...theme.applyStyles('dark', {
            color: MUI_GRAY[400],
          }),
        }),
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: '0.875rem',
          '&.MuiInputLabel-outlined': {
            transform: 'translate(14px, 10px) scale(1)',
          },
          '&.MuiInputLabel-outlined.MuiInputLabel-sizeSmall': {
            transform: 'translate(14px, 7.5px) scale(1)',
          },
          '&.MuiInputLabel-outlined.MuiInputLabel-shrink': {
            transform: 'translate(14px, -9px) scale(0.75)',
          },
        },
      },
    },
    MuiFormLabel: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontSize: theme.typography.body2.fontSize,
        }),
      },
    },
  };
}
