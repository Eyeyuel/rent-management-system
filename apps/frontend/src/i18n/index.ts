import { DEFAULT_LANGUAGE } from '@rent/shared-config';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readInitialLanguage } from '../stores/app-store.ts';
import { resources } from './resources.ts';
import './types.ts';

const initialLanguage = readInitialLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    defaultNS: 'common',
    ns: [
      'common',
      'nav',
      'auth',
      'dashboard',
      'buildings',
      'tenants',
      'finance',
      'reports',
      'settings',
      'health',
      'validation',
    ],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

export { i18n };
export default i18n;
