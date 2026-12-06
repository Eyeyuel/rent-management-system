import { amET, enUS, type Localization } from '@mui/material/locale';
import { createTheme, type PaletteMode, type Shadows, type Theme } from '@mui/material/styles';
import type {} from '@mui/x-charts/themeAugmentation';
import type { AppLanguage } from '@rent/shared-types';
import {
  getChartsCustomizations,
  getDataDisplayCustomizations,
  getFeedbackCustomizations,
  getInputsCustomizations,
  getNavigationCustomizations,
  getSurfacesCustomizations,
} from './customizations/index.ts';
import {
  DEFAULT_THEME_PRESET,
  DESIGN_TOKENS,
  LAYOUT_TOKENS,
  type ModeColorTokens,
  THEME_PRESET_LIST,
  THEME_PRESETS,
  type ThemePresetId,
} from './tokens.ts';

export {
  DEFAULT_THEME_PRESET,
  DESIGN_TOKENS,
  LAYOUT_TOKENS,
  THEME_PRESET_LIST,
  THEME_PRESETS,
  type ThemePresetId,
};

function buildModePalette(paletteTokens: ModeColorTokens, mode: PaletteMode) {
  return {
    mode,
    primary: {
      main: paletteTokens.primary,
      light: paletteTokens.primaryLight,
      dark: paletteTokens.primaryDark,
      ...(paletteTokens.primaryContrastText
        ? { contrastText: paletteTokens.primaryContrastText }
        : {}),
    },
    secondary: {
      main: paletteTokens.secondary,
    },
    success: {
      main: paletteTokens.success,
      ...(paletteTokens.successLight ? { light: paletteTokens.successLight } : {}),
      ...(paletteTokens.successDark ? { dark: paletteTokens.successDark } : {}),
      ...(paletteTokens.successContrastText
        ? { contrastText: paletteTokens.successContrastText }
        : {}),
    },
    warning: {
      main: paletteTokens.warning,
      ...(paletteTokens.warningLight ? { light: paletteTokens.warningLight } : {}),
      ...(paletteTokens.warningDark ? { dark: paletteTokens.warningDark } : {}),
    },
    error: {
      main: paletteTokens.error,
      ...(paletteTokens.errorLight ? { light: paletteTokens.errorLight } : {}),
      ...(paletteTokens.errorDark ? { dark: paletteTokens.errorDark } : {}),
    },
    info: {
      main: paletteTokens.info,
      ...(paletteTokens.infoLight ? { light: paletteTokens.infoLight } : {}),
      ...(paletteTokens.infoDark ? { dark: paletteTokens.infoDark } : {}),
    },
    background: {
      default: paletteTokens.backgroundDefault,
      paper: paletteTokens.backgroundPaper,
    },
    text: {
      primary: paletteTokens.textPrimary,
      secondary: paletteTokens.textSecondary,
    },
    divider: paletteTokens.divider,
    action: {
      hover: paletteTokens.actionHover,
      selected: paletteTokens.actionSelected,
    },
  };
}

const tiER: Localization = {
  components: {
    MuiBreadcrumbs: {
      defaultProps: {
        expandText: 'መንገዲ ኣርኢ',
      },
    },
    MuiTablePagination: {
      defaultProps: {
        getItemAriaLabel: (type) => {
          if (type === 'first') return 'ናብ ቀዳማይ ገጽ ኪድ';
          if (type === 'last') return 'ናብ መወዳእታ ገጽ ኪድ';
          if (type === 'next') return 'ናብ ዝቕጽል ገጽ ኪድ';
          return 'ናብ ዝሓለፈ ገጽ ኪድ';
        },
        labelRowsPerPage: 'መስመራት ኣብ ሓደ ገጽ:',
        labelDisplayedRows: ({ from, to, count }) =>
          `${from}-${to} ካብ ${count !== -1 ? count : `ልዕሊ ${to}`}`,
      },
    },
    MuiRating: {
      defaultProps: {
        getLabelText: (value) => `${value} ኮኾ${value !== 1 ? 'ባት' : 'ብ'}`,
        emptyLabelText: 'ባዶ',
      },
    },
    MuiAutocomplete: {
      defaultProps: {
        clearText: 'ኣጽሪ',
        closeText: 'ዕጾ',
        loadingText: 'ይጽዕን ኣሎ…',
        noOptionsText: 'ምርጫታት የለዉን',
        openText: 'ክፈት',
      },
    },
    MuiAlert: {
      defaultProps: {
        closeText: 'ዕጾ',
      },
    },
    MuiPagination: {
      defaultProps: {
        'aria-label': 'ዳህሳስ ገጽ',
        getItemAriaLabel: (type, page, selected) => {
          if (type === 'page') {
            return `${selected ? '' : 'ናብ '}ገጽ ${page}${selected ? '' : ' ኪድ'}`;
          }
          if (type === 'first') return 'ናብ ቀዳማይ ገጽ ኪድ';
          if (type === 'last') return 'ናብ መወዳእታ ገጽ ኪድ';
          if (type === 'next') return 'ናብ ዝቕጽል ገጽ ኪድ';
          return 'ናብ ዝሓለፈ ገጽ ኪድ';
        },
      },
    },
  },
};

const MUI_LOCALE_BY_LANGUAGE: Record<AppLanguage, Localization> = {
  en: enUS,
  am: amET,
  ti: tiER,
};

export function createAppTheme(
  mode: PaletteMode = 'light',
  presetId: ThemePresetId = DEFAULT_THEME_PRESET,
  language: AppLanguage = 'en',
): Theme {
  const preset = THEME_PRESETS[presetId] ?? THEME_PRESETS[DEFAULT_THEME_PRESET];
  const baseShadow = mode === 'dark' ? preset.dark.baseShadow : preset.light.baseShadow;
  const defaultTheme = createTheme();
  const customShadows = [...defaultTheme.shadows] as Shadows;
  customShadows[1] = baseShadow;

  return createTheme(
    {
      cssVariables: {
        colorSchemeSelector: 'data-color-scheme',
      },
      defaultColorScheme: mode,
      colorSchemes: {
        light: {
          palette: buildModePalette(preset.light, 'light'),
        },
        dark: {
          palette: buildModePalette(preset.dark, 'dark'),
        },
      },
      shape: {
        borderRadius: LAYOUT_TOKENS.radiusMd,
      },
      shadows: customShadows,
      typography: {
        fontFamily: LAYOUT_TOKENS.fontSans,
        h1: {
          fontSize: '1.5rem',
          fontWeight: 600,
          lineHeight: 1.35,
          letterSpacing: '-0.015em',
        },
        h2: {
          fontSize: '1.25rem',
          fontWeight: 600,
          lineHeight: 1.35,
          letterSpacing: '-0.01em',
        },
        h3: {
          fontSize: '1.125rem',
          fontWeight: 600,
          lineHeight: 1.4,
        },
        h4: {
          fontSize: '1.5rem',
          fontWeight: 600,
          lineHeight: 1.5,
        },
        h5: {
          fontSize: '1.25rem',
          fontWeight: 600,
          lineHeight: 1.334,
        },
        h6: {
          fontSize: '1.125rem',
          fontWeight: 600,
          lineHeight: 1.6,
        },
        subtitle1: {
          fontSize: '1.125rem',
          fontWeight: 500,
          lineHeight: 1.5,
        },
        subtitle2: {
          fontSize: '0.875rem',
          fontWeight: 500,
          lineHeight: 1.57,
        },
        body1: {
          fontSize: '0.875rem',
          fontWeight: 400,
          lineHeight: 1.5,
        },
        body2: {
          fontSize: '0.875rem',
          fontWeight: 400,
          lineHeight: 1.43,
        },
        caption: {
          fontSize: '0.75rem',
          fontWeight: 400,
          lineHeight: 1.66,
        },
        button: {
          fontSize: '0.8125rem',
          fontWeight: 500,
          lineHeight: 1.75,
          textTransform: 'none',
        },
      },
      components: {
        ...getChartsCustomizations(preset),
        ...getInputsCustomizations(preset),
        ...getDataDisplayCustomizations(preset),
        ...getFeedbackCustomizations(preset),
        ...getNavigationCustomizations(preset),
        ...getSurfacesCustomizations(preset),
      },
    },
    MUI_LOCALE_BY_LANGUAGE[language],
  );
}
