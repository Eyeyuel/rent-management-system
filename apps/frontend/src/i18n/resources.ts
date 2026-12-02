import { authAm } from './locales/am/auth.ts';
import { buildingsAm } from './locales/am/buildings.ts';
import { commonAm } from './locales/am/common.ts';
import { dashboardAm } from './locales/am/dashboard.ts';
import { financeAm } from './locales/am/finance.ts';
import { healthAm } from './locales/am/health.ts';
import { navAm } from './locales/am/nav.ts';
import { reportsAm } from './locales/am/reports.ts';
import { settingsAm } from './locales/am/settings.ts';
import { tenantsAm } from './locales/am/tenants.ts';
import { validationAm } from './locales/am/validation.ts';
import { authEn } from './locales/en/auth.ts';
import { buildingsEn } from './locales/en/buildings.ts';
import { commonEn } from './locales/en/common.ts';
import { dashboardEn } from './locales/en/dashboard.ts';
import { financeEn } from './locales/en/finance.ts';
import { healthEn } from './locales/en/health.ts';
import { navEn } from './locales/en/nav.ts';
import { reportsEn } from './locales/en/reports.ts';
import { settingsEn } from './locales/en/settings.ts';
import { tenantsEn } from './locales/en/tenants.ts';
import { validationEn } from './locales/en/validation.ts';
import { authTi } from './locales/ti/auth.ts';
import { buildingsTi } from './locales/ti/buildings.ts';
import { commonTi } from './locales/ti/common.ts';
import { dashboardTi } from './locales/ti/dashboard.ts';
import { financeTi } from './locales/ti/finance.ts';
import { healthTi } from './locales/ti/health.ts';
import { navTi } from './locales/ti/nav.ts';
import { reportsTi } from './locales/ti/reports.ts';
import { settingsTi } from './locales/ti/settings.ts';
import { tenantsTi } from './locales/ti/tenants.ts';
import { validationTi } from './locales/ti/validation.ts';

export const enResources = {
  common: commonEn,
  nav: navEn,
  auth: authEn,
  dashboard: dashboardEn,
  buildings: buildingsEn,
  tenants: tenantsEn,
  finance: financeEn,
  reports: reportsEn,
  settings: settingsEn,
  health: healthEn,
  validation: validationEn,
} as const;

export const amResources = {
  common: commonAm,
  nav: navAm,
  auth: authAm,
  dashboard: dashboardAm,
  buildings: buildingsAm,
  tenants: tenantsAm,
  finance: financeAm,
  reports: reportsAm,
  settings: settingsAm,
  health: healthAm,
  validation: validationAm,
} as const;

export const tiResources = {
  common: commonTi,
  nav: navTi,
  auth: authTi,
  dashboard: dashboardTi,
  buildings: buildingsTi,
  tenants: tenantsTi,
  finance: financeTi,
  reports: reportsTi,
  settings: settingsTi,
  health: healthTi,
  validation: validationTi,
} as const;

export const resources = {
  en: enResources,
  am: amResources,
  ti: tiResources,
} as const;

export type AppTranslationNamespace = keyof typeof enResources;
