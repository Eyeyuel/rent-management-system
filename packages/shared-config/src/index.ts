export const APP_CONFIG = {
  name: 'Rent Management System',
  slug: 'rent-management-system',
  appId: 'com.rent.management',
} as const;

export const USER_DATA_SUBDIRS = ['database', 'documents', 'exports', 'backups', 'logs'] as const;

export const DATABASE_FILENAME = 'app.db';

export const API_HEADERS = {
  appToken: 'x-app-token',
  locale: 'x-app-locale',
} as const;

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', intlLocale: 'en-US' },
  { code: 'am', label: 'Amharic', nativeLabel: 'አማርኛ', intlLocale: 'am-ET' },
  { code: 'ti', label: 'Tigrinya', nativeLabel: 'ትግርኛ', intlLocale: 'ti-ER' },
] as const;

export const DEFAULT_LANGUAGE = 'en' as const;

export const SQLITE_PRAGMAS = {
  journalMode: 'WAL',
  foreignKeys: 'ON',
  busyTimeoutMs: 5000,
} as const;

export const BRAND_THEME_COLORS = {
  primaryHex: '#0F4C81',
  primaryArgb: 'FF0F4C81',
  secondaryHex: '#0F766E',
  textHex: '#0F172A',
  mutedTextHex: '#475569',
  subtleTextHex: '#64748B',
  surfaceSubtleHex: '#F8FAFC',
  borderHex: '#CBD5E1',
  borderLightHex: '#E2E8F0',
  whiteHex: '#FFFFFF',
  whiteArgb: 'FFFFFFFF',
} as const;
