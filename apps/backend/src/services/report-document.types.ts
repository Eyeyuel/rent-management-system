import os from 'node:os';
import path from 'node:path';
import { getBackendConfig } from '../config/env.js';

export interface SampleReportLineItem {
  category: string;
  description: string;
  units: number;
  amount: number;
}

export interface SampleReportData {
  generatedAt: string;
  generatedBy: string;
  userCount: number;
  auditLogCount: number;
  databaseConfigured: boolean;
  items: SampleReportLineItem[];
}

export function resolveExportsDir(): string {
  const config = getBackendConfig();
  if (config.userDataPath) {
    return path.join(config.userDataPath, 'exports');
  }
  return path.join(os.tmpdir(), 'rent-management-exports');
}
