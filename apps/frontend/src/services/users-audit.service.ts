import type { AuditLogRecord, PaginatedResult, UserRecord, UserRole } from '@rent/shared-types';
import type {
  CreateUserInput,
  ResetUserPasswordInput,
  UpdateUserInput,
} from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

function toQueryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const usersService = {
  listUsers(): Promise<UserRecord[]> {
    return apiRequest<UserRecord[]>('/users');
  },

  createUser(input: CreateUserInput): Promise<UserRecord> {
    return apiRequest<UserRecord>('/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateUser(id: string, input: UpdateUserInput): Promise<UserRecord> {
    return apiRequest<UserRecord>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  resetPassword(id: string, input: ResetUserPasswordInput): Promise<{ revokedSessions: number }> {
    return apiRequest<{ revokedSessions: number }>(`/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  revokeSessions(id: string): Promise<{ revokedSessions: number }> {
    return apiRequest<{ revokedSessions: number }>(`/users/${id}/revoke-sessions`, {
      method: 'POST',
    });
  },
};

export const auditService = {
  listLogs(
    params: {
      page?: number;
      pageSize?: number;
      search?: string;
      entityType?: string;
      action?: string;
    } = {},
  ): Promise<PaginatedResult<AuditLogRecord>> {
    return apiRequest<PaginatedResult<AuditLogRecord>>(`/audit-logs${toQueryString(params)}`);
  },
};

export function hasRole(role: UserRole | undefined, allowed: readonly UserRole[]): boolean {
  return role !== undefined && allowed.includes(role);
}
