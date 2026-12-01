import type {
  AuthSessionResponse,
  AuthSetupStatusResponse,
  AuthUserSummary,
} from '@rent/shared-types';
import type { LoginInput, SetupAdminInput } from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const authService = {
  getSetupStatus: (): Promise<AuthSetupStatusResponse> =>
    apiRequest<AuthSetupStatusResponse>('/auth/setup-status'),

  setupAdmin: (input: SetupAdminInput): Promise<AuthSessionResponse> =>
    apiRequest<AuthSessionResponse>('/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  login: (input: LoginInput): Promise<AuthSessionResponse> =>
    apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getMe: (): Promise<{ user: AuthUserSummary }> =>
    apiRequest<{ user: AuthUserSummary }>('/auth/me'),

  logout: (): Promise<void> =>
    apiRequest<void>('/auth/logout', {
      method: 'POST',
    }),
};
