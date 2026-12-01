import type { HealthStatus } from '@rent/shared-types';
import { apiRequest } from './api-client.ts';

export const healthService = {
  getHealth: (): Promise<HealthStatus> => apiRequest<HealthStatus>('/health'),
};
