import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@rent/shared-config';
import type { AppLanguage, AuthUserSummary } from '@rent/shared-types';
import { create } from 'zustand';
import { DEFAULT_THEME_PRESET, THEME_PRESETS, type ThemePresetId } from '../theme/tokens.ts';

export type ThemePreference = 'system' | 'light' | 'dark';

const COLOR_SCHEME_STORAGE_KEY = 'rent.color-scheme';
const THEME_PRESET_STORAGE_KEY = 'rent.theme-preset';
const LANGUAGE_STORAGE_KEY = 'rent.language';
const ACTIVE_BUILDING_STORAGE_KEY = 'rent.active-building';

const VALID_LANGUAGE_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((entry) => entry.code));

export function readInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && VALID_LANGUAGE_CODES.has(saved)) {
      return saved as AppLanguage;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_LANGUAGE;
}

function syncDocumentLanguage(language: AppLanguage): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language;
  }

  try {
    if (language === DEFAULT_LANGUAGE) {
      localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    } else {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    }
  } catch {
    // Ignore storage access errors
  }
}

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

function readInitialActiveBuildingId(): string | null {
  try {
    const saved = sessionStorage.getItem(ACTIVE_BUILDING_STORAGE_KEY);
    return saved || null;
  } catch {
    return null;
  }
}

function syncActiveBuildingStorage(buildingId: string | null): void {
  try {
    if (buildingId) {
      sessionStorage.setItem(ACTIVE_BUILDING_STORAGE_KEY, buildingId);
    } else {
      sessionStorage.removeItem(ACTIVE_BUILDING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

interface AppState {
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  language: AppLanguage;
  mobileNavOpen: boolean;
  sessionToken: string | null;
  currentUser: AuthUserSummary | null;
  activeBuildingId: string | null;
  setThemePreference: (preference: ThemePreference) => void;
  setThemePreset: (preset: ThemePresetId) => void;
  setLanguage: (language: AppLanguage) => void;
  setMobileNavOpen: (open: boolean) => void;
  setSessionToken: (token: string | null) => void;
  setAuthSession: (token: string, user: AuthUserSummary) => void;
  setActiveBuildingId: (buildingId: string | null) => void;
  clearAuthSession: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  themePreference: readInitialThemePreference(),
  themePreset: readInitialThemePreset(),
  language: readInitialLanguage(),
  mobileNavOpen: false,
  sessionToken: null,
  currentUser: null,
  activeBuildingId: readInitialActiveBuildingId(),
  setThemePreference: (preference) => {
    syncColorSchemeMeta(preference);
    set({ themePreference: preference });
  },
  setThemePreset: (preset) => {
    syncThemePresetStorage(preset);
    set({ themePreset: preset });
  },
  setLanguage: (language) => {
    syncDocumentLanguage(language);
    set({ language });
  },
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setSessionToken: (token) => set({ sessionToken: token }),
  setAuthSession: (token, user) => set({ sessionToken: token, currentUser: user }),
  setActiveBuildingId: (buildingId) => {
    syncActiveBuildingStorage(buildingId);
    set({ activeBuildingId: buildingId });
  },
  clearAuthSession: () => {
    syncActiveBuildingStorage(null);
    set({ sessionToken: null, currentUser: null, activeBuildingId: null });
  },
}));
