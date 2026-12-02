import type {
  BuildingDashboardOverview,
  BuildingRecord,
  PaginatedResult,
  RoomRecord,
  RoomStatus,
} from '@rent/shared-types';
import type {
  CreateBuildingInput,
  CreateRoomInput,
  UpdateBuildingInput,
  UpdateRoomInput,
} from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const buildingsService = {
  listBuildings(): Promise<BuildingRecord[]> {
    return apiRequest<BuildingRecord[]>('/buildings');
  },

  getBuildingDashboard(id: string): Promise<BuildingDashboardOverview> {
    return apiRequest<BuildingDashboardOverview>(`/buildings/${id}/dashboard`);
  },

  createBuilding(input: CreateBuildingInput): Promise<BuildingRecord> {
    return apiRequest<BuildingRecord>('/buildings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateBuilding(id: string, input: UpdateBuildingInput): Promise<BuildingRecord> {
    return apiRequest<BuildingRecord>(`/buildings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  archiveBuilding(id: string): Promise<{ archived: true }> {
    return apiRequest<{ archived: true }>(`/buildings/${id}`, {
      method: 'DELETE',
    });
  },

  listRooms(
    params: {
      page?: number;
      pageSize?: number;
      buildingId?: string;
      status?: RoomStatus | '';
      search?: string;
    } = {},
  ): Promise<PaginatedResult<RoomRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.status) query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<RoomRecord>>(`/rooms${qs ? `?${qs}` : ''}`);
  },

  createRoom(input: CreateRoomInput): Promise<RoomRecord> {
    return apiRequest<RoomRecord>('/rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateRoom(id: string, input: UpdateRoomInput): Promise<RoomRecord> {
    return apiRequest<RoomRecord>(`/rooms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  archiveRoom(id: string): Promise<{ archived: true }> {
    return apiRequest<{ archived: true }>(`/rooms/${id}`, {
      method: 'DELETE',
    });
  },
};
