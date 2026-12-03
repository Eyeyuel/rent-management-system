import UnfoldMoreRoundedIcon from '@mui/icons-material/UnfoldMoreRounded';
import { buttonBaseClasses } from '@mui/material/ButtonBase';
import { dividerClasses } from '@mui/material/Divider';
import { menuItemClasses } from '@mui/material/MenuItem';
import { selectClasses } from '@mui/material/Select';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import { tabClasses } from '@mui/material/Tab';
import { alpha, type Components, type Theme } from '@mui/material/styles';
import * as React from 'react';
import { MUI_GRAY, type ThemePresetDefinition } from '../tokens.ts';

const SelectChevronIcon = React.forwardRef<SVGSVGElement, SvgIconProps>((props, ref) => (
  <UnfoldMoreRoundedIcon fontSize="small" {...props} ref={ref} />
));
SelectChevronIcon.displayName = 'SelectChevronIcon';

export function getNavigationCustomizations(preset: ThemePresetDefinition): Components<Theme> {
  const isMonochrome = preset.buttonStyle === 'monochrome';

  return {
    MuiAppBar: {
      defaultProps: {
        elevation: 0,
        color: 'inherit',
      },
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: (theme.vars ?? theme).palette.background.default,
          borderBottom: `1px solid ${(theme.vars ?? theme).palette.divider}`,
        }),
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          padding: '6px 8px',
          [`&.${menuItemClasses.focusVisible}`]: {
            backgroundColor: 'transparent',
          },
          [`&.${menuItemClasses.selected}`]: {
            [`&.${menuItemClasses.focusVisible}`]: {
              backgroundColor: preset.light.actionSelected,
            },
            ...theme.applyStyles('dark', {
              [`&.${menuItemClasses.focusVisible}`]: {
                backgroundColor: preset.dark.actionSelected,
              },
            }),
          },
        }),
      },
    },
    MuiMenu: {
      styleOverrides: {
        list: {
          gap: '0px',
          [`&.${dividerClasses.root}`]: {
            margin: '0 -8px',
          },
        },
        paper: ({ theme }) => ({
          marginTop: '4px',
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
          backgroundImage: 'none',
          background: preset.light.cardOutlinedBg,
          boxShadow: preset.light.baseShadow,
          [`& .${buttonBaseClasses.root}`]: {
            '&.Mui-selected': {
              backgroundColor: preset.light.actionSelected,
            },
          },
          ...theme.applyStyles('dark', {
            background: preset.dark.backgroundPaper,
            boxShadow: preset.dark.baseShadow,
            [`& .${buttonBaseClasses.root}`]: {
              '&.Mui-selected': {
                backgroundColor: preset.dark.actionSelected,
              },
            },
          }),
        }),
      },
    },
    MuiSelect: {
      defaultProps: {
        IconComponent: SelectChevronIcon,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          backgroundColor: (theme.vars ?? theme).palette.background.default,
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: preset.light.borderStrong,
          },
          '&:hover:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
            borderColor: isMonochrome
              ? MUI_GRAY[400]
              : (theme.vars ?? theme).palette.text.secondary,
          },
          [`&.${selectClasses.focused} .MuiOutlinedInput-notchedOutline`]: {
            borderColor: preset.light.primary,
            borderWidth: 2,
          },
          '&:before, &:after': {
            display: 'none',
          },
          ...theme.applyStyles('dark', {
            backgroundColor: (theme.vars ?? theme).palette.background.default,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: preset.dark.borderStrong,
            },
            '&:hover:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
              borderColor: isMonochrome
                ? MUI_GRAY[500]
                : (theme.vars ?? theme).palette.text.secondary,
            },
            [`&.${selectClasses.focused} .MuiOutlinedInput-notchedOutline`]: {
              borderColor: preset.dark.primary,
              borderWidth: 2,
            },
          }),
        }),
        select: {
          display: 'block',
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          paddingRight: '34px',
        },
      },
    },
    MuiLink: {
      defaultProps: {
        underline: 'none',
      },
      styleOverrides: {
        root: ({ theme }) => ({
          color: (theme.vars ?? theme).palette.text.primary,
          fontWeight: 500,
          position: 'relative',
          textDecoration: 'none',
          width: 'fit-content',
          '&::before': {
            content: '""',
            position: 'absolute',
            width: '100%',
            height: '1px',
            bottom: 0,
            left: 0,
            backgroundColor: (theme.vars ?? theme).palette.text.secondary,
            opacity: 0.3,
            transition: 'width 0.3s ease, opacity 0.3s ease',
          },
          '&:hover::before': {
            width: 0,
          },
          '&:focus-visible': {
            outline: `3px solid ${alpha(preset.light.primary, 0.5)}`,
            outlineOffset: '4px',
            borderRadius: '2px',
          },
          ...theme.applyStyles('dark', {
            '&:focus-visible': {
              outline: `3px solid ${alpha(preset.dark.primary, 0.5)}`,
            },
          }),
        }),
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: ({ theme }) => ({
          backgroundColor: (theme.vars ?? theme).palette.background.paper,
          borderColor: (theme.vars ?? theme).palette.divider,
        }),
      },
    },
    MuiPaginationItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&.Mui-selected': {
            color: preset.light.containedText ?? '#FFFFFF',
            backgroundColor: preset.light.containedBg ?? MUI_GRAY[900],
          },
          ...theme.applyStyles('dark', {
            '&.Mui-selected': {
              color: preset.dark.containedText ?? '#000000',
              backgroundColor: preset.dark.containedBg ?? MUI_GRAY[50],
            },
          }),
        }),
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: ({ theme }) => ({
          minHeight: 'fit-content',
          borderBottom: `1px solid ${(theme.vars ?? theme).palette.divider}`,
        }),
        indicator: ({ theme }) => ({
          backgroundColor: isMonochrome ? MUI_GRAY[800] : preset.light.primary,
          ...theme.applyStyles('dark', {
            backgroundColor: isMonochrome ? MUI_GRAY[200] : preset.dark.primary,
          }),
        }),
      },
    },
    MuiTab: {
      styleOverrides: {
        root: ({ theme }) => ({
          padding: '6px 10px',
          marginBottom: '6px',
          textTransform: 'none',
          minWidth: 'fit-content',
          minHeight: 'fit-content',
          fontWeight: 500,
          fontSize: '0.875rem',
          color: (theme.vars ?? theme).palette.text.secondary,
          borderRadius: (theme.vars ?? theme).shape.borderRadius,
          border: '1px solid',
          borderColor: 'transparent',
          '&:hover': {
            color: (theme.vars ?? theme).palette.text.primary,
            backgroundColor: isMonochrome ? MUI_GRAY[100] : preset.light.actionHover,
            borderColor: isMonochrome ? MUI_GRAY[200] : preset.light.divider,
          },
          [`&.${tabClasses.selected}`]: {
            color: (theme.vars ?? theme).palette.text.primary,
            fontWeight: 600,
          },
          ...theme.applyStyles('dark', {
            '&:hover': {
              color: (theme.vars ?? theme).palette.text.primary,
              backgroundColor: isMonochrome ? MUI_GRAY[800] : preset.dark.actionHover,
              borderColor: isMonochrome ? MUI_GRAY[700] : preset.dark.divider,
            },
            [`&.${tabClasses.selected}`]: {
              color: '#FFFFFF',
            },
          }),
        }),
      },
    },
    MuiStepConnector: {
      styleOverrides: {
        line: ({ theme }) => ({
          borderTop: '1px solid',
          borderColor: (theme.vars ?? theme).palette.divider,
          flex: 1,
          borderRadius: '99px',
        }),
      },
    },
    MuiStepIcon: {
      styleOverrides: {
        root: ({ theme }) => ({
          color: 'transparent',
          border: `1px solid ${MUI_GRAY[400]}`,
          width: 12,
          height: 12,
          borderRadius: '50%',
          '& text': {
            display: 'none',
          },
          '&.Mui-active': {
            border: 'none',
            color: (theme.vars ?? theme).palette.primary.main,
          },
          '&.Mui-completed': {
            border: 'none',
            color: (theme.vars ?? theme).palette.success.main,
          },
          ...theme.applyStyles('dark', {
            border: `1px solid ${MUI_GRAY[700]}`,
            '&.Mui-active': {
              border: 'none',
              color: (theme.vars ?? theme).palette.primary.light,
            },
            '&.Mui-completed': {
              border: 'none',
              color: (theme.vars ?? theme).palette.success.light,
            },
          }),
          variants: [
            {
              props: { completed: true },
              style: {
                width: 12,
                height: 12,
              },
            },
          ],
        }),
      },
    },
    MuiStepLabel: {
      styleOverrides: {
        label: ({ theme }) => ({
          '&.Mui-completed': {
            opacity: 0.6,
            ...theme.applyStyles('dark', { opacity: 0.5 }),
          },
        }),
      },
    },
  };
}
