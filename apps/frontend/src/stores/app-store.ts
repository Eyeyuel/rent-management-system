import type { AuthUserSummary } from '@rent/shared-types';
import { create } from 'zustand';
import { DEFAULT_THEME_PRESET, THEME_PRESETS, type ThemePresetId } from '../theme/tokens.ts';

export type ThemePreference = 'system' | 'light' | 'dark';

const COLOR_SCHEME_STORAGE_KEY = 'rent.color-scheme';
const THEME_PRESET_STORAGE_KEY = 'rent.theme-preset';

function readInitialThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function readInitialThemePreset(): ThemePresetId {
  try {
    const saved = localStorage.getItem(THEME_PRESET_STORAGE_KEY) as ThemePresetId | null;
    if (saved && saved in THEME_PRESETS) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_THEME_PRESET;
}

function syncColorSchemeMeta(preference: ThemePreference): void {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', preference === 'system' ? 'light dark' : preference);
    }
  }

  try {
    if (preference === 'system') {
      localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    } else {
      localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, preference);
    }
  } catch {
    // Ignore storage access errors
  }
}

function syncThemePresetStorage(preset: ThemePresetId): void {
  try {
    if (preset === DEFAULT_THEME_PRESET) {
      localStorage.removeItem(THEME_PRESET_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_PRESET_STORAGE_KEY, preset);
    }
  } catch {
    // Ignore storage access errors
  }
}

interface AppState {
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  mobileNavOpen: boolean;
  sessionToken: string | null;
  currentUser: AuthUserSummary | null;
  setThemePreference: (preference: ThemePreference) => void;
  setThemePreset: (preset: ThemePresetId) => void;
  setMobileNavOpen: (open: boolean) => void;
  setSessionToken: (token: string | null) => void;
  setAuthSession: (token: string, user: AuthUserSummary) => void;
  clearAuthSession: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  themePreference: readInitialThemePreference(),
  themePreset: readInitialThemePreset(),
  mobileNavOpen: false,
  sessionToken: null,
  currentUser: null,
  setThemePreference: (preference) => {
    syncColorSchemeMeta(preference);
    set({ themePreference: preference });
  },
  setThemePreset: (preset) => {
    syncThemePresetStorage(preset);
    set({ themePreset: preset });
  },
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setSessionToken: (token) => set({ sessionToken: token }),
  setAuthSession: (token, user) => set({ sessionToken: token, currentUser: user }),
  clearAuthSession: () => set({ sessionToken: null, currentUser: null }),
}));
