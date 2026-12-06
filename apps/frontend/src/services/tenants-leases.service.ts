import type {
  LeaseRecord,
  LeaseStatus,
  PaginatedResult,
  TenantDocumentRecord,
  TenantRecord,
} from '@rent/shared-types';
import type {
  CreateLeaseInput,
  CreateTenantInput,
  RenewLeaseInput,
  TerminateLeaseInput,
  UpdateLeaseBillingInput,
  UpdateLeaseLitigationInput,
  UpdateTenantInput,
  UploadTenantDocumentInput,
} from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const tenantsLeasesService = {
  listTenants(
    params: {
      page?: number;
      pageSize?: number;
      buildingId?: string;
      search?: string;
    } = {},
  ): Promise<PaginatedResult<TenantRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<TenantRecord>>(`/tenants${qs ? `?${qs}` : ''}`);
  },

  createTenant(input: CreateTenantInput): Promise<TenantRecord> {
    return apiRequest<TenantRecord>('/tenants', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTenant(id: string, input: UpdateTenantInput): Promise<TenantRecord> {
    return apiRequest<TenantRecord>(`/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  archiveTenant(id: string): Promise<{ archived: true }> {
    return apiRequest<{ archived: true }>(`/tenants/${id}`, {
      method: 'DELETE',
    });
  },

  listDocuments(tenantId: string): Promise<TenantDocumentRecord[]> {
    return apiRequest<TenantDocumentRecord[]>(`/tenants/${tenantId}/documents`);
  },

  uploadDocument(
    tenantId: string,
    input: UploadTenantDocumentInput,
  ): Promise<TenantDocumentRecord> {
    return apiRequest<TenantDocumentRecord>(`/tenants/${tenantId}/documents`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteDocument(tenantId: string, documentId: string): Promise<{ deleted: true }> {
    return apiRequest<{ deleted: true }>(`/tenants/${tenantId}/documents/${documentId}`, {
      method: 'DELETE',
    });
  },

  listLeases(
    params: {
      page?: number;
      pageSize?: number;
      status?: LeaseStatus | '';
      buildingId?: string;
      search?: string;
    } = {},
  ): Promise<PaginatedResult<LeaseRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.status) query.set('status', params.status);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<LeaseRecord>>(`/leases${qs ? `?${qs}` : ''}`);
  },

  getLease(id: string): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>(`/leases/${id}`);
  },

  createLease(input: CreateLeaseInput): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>('/leases', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  renewLease(id: string, input: RenewLeaseInput): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>(`/leases/${id}/renew`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  terminateLease(id: string, input: TerminateLeaseInput): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>(`/leases/${id}/terminate`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateLeaseBilling(id: string, input: UpdateLeaseBillingInput): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>(`/leases/${id}/billing`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  updateLeaseLitigation(id: string, input: UpdateLeaseLitigationInput): Promise<LeaseRecord> {
    return apiRequest<LeaseRecord>(`/leases/${id}/litigation`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
