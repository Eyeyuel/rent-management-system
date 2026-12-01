import type { PaletteMode } from '@mui/material/styles';
import { useEffect, useState } from 'react';
import { type ThemePreference, useAppStore } from '../stores/app-store.ts';
import { DEFAULT_THEME_PRESET, THEME_PRESETS, type ThemePresetId } from '../theme/tokens.ts';

function getSystemMode(): PaletteMode {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function useResolvedColorMode(): PaletteMode {
  const themePreference = useAppStore((state) => state.themePreference);
  const setThemePreference = useAppStore((state) => state.setThemePreference);
  const setThemePreset = useAppStore((state) => state.setThemePreset);
  const [systemMode, setSystemMode] = useState<PaletteMode>(getSystemMode);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemMode(event.matches ? 'dark' : 'light');
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'rent.color-scheme') {
        const next: ThemePreference =
          event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system';
        setThemePreference(next);
      } else if (event.key === 'rent.theme-preset') {
        const nextPreset = event.newValue as ThemePresetId | null;
        setThemePreset(
          nextPreset && nextPreset in THEME_PRESETS ? nextPreset : DEFAULT_THEME_PRESET,
        );
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [setThemePreference, setThemePreset]);

  if (themePreference === 'system') {
    return systemMode;
  }
  return themePreference;
}
