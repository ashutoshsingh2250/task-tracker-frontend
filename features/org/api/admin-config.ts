import type { AttendancePolicyOverrideValues, GeofencePage, GeofenceResponse, SiteAttendancePolicyResponse, TenantAttendancePolicyResponse, TenantLogoUploadDto, TenantLogoUploadResponse, TenantSettingsResponse, UpdateAttendancePolicyDto, UpdateTenantSettingsDto } from '../../../lib/api/generated/types.gen';
import { apiRequest } from '../../../lib/api/http';

export const adminConfigKeys = {
  settings: ['admin', 'tenant-settings'] as const,
  tenantPolicy: ['admin', 'attendance-policy'] as const,
  sitePolicy: (siteId: string) => ['admin', 'site-policy', siteId] as const,
  geofences: (siteId: string) => ['admin', 'geofences', siteId] as const,
};

export const getTenantSettings = () => apiRequest<TenantSettingsResponse>('/api/v1/admin/tenant-settings');
export const updateTenantSettings = (input: UpdateTenantSettingsDto) => apiRequest<TenantSettingsResponse>('/api/v1/admin/tenant-settings', { method: 'PATCH', body: input });
export const requestLogoUpload = (input: TenantLogoUploadDto) => apiRequest<TenantLogoUploadResponse>('/api/v1/admin/tenant-settings/logo-upload', { method: 'POST', body: input });

export async function uploadLogo(upload: TenantLogoUploadResponse, file: File) {
  const response = await fetch(upload.uploadUrl, { method: upload.method, headers: Object.fromEntries(Object.entries(upload.headers).map(([key, value]) => [key, String(value)])), body: file });
  if (!response.ok) throw new Error('logo-upload-failed');
}

export const getTenantAttendancePolicy = () => apiRequest<TenantAttendancePolicyResponse>('/api/v1/attendance-policy');
export const updateTenantAttendancePolicy = (input: UpdateAttendancePolicyDto) => apiRequest<TenantAttendancePolicyResponse>('/api/v1/attendance-policy', { method: 'PATCH', body: input });
export const getSiteAttendancePolicy = (siteId: string) => apiRequest<SiteAttendancePolicyResponse>(`/api/v1/sites/${encodeURIComponent(siteId)}/attendance-policy`);
export const updateSiteAttendancePolicy = (siteId: string, input: UpdateAttendancePolicyDto) => apiRequest<SiteAttendancePolicyResponse>(`/api/v1/sites/${encodeURIComponent(siteId)}/attendance-policy`, { method: 'PATCH', body: input });

export const listGeofences = (siteId: string) => apiRequest<GeofencePage>(`/api/v1/sites/${encodeURIComponent(siteId)}/geofences?active=false`);
export const createGeofence = (siteId: string, input: { name: string; center: { lat: number; lng: number }; radiusM?: number }) => apiRequest<GeofenceResponse>(`/api/v1/sites/${encodeURIComponent(siteId)}/geofences`, { method: 'POST', body: input });
export const updateGeofence = (siteId: string, geofenceId: string, input: { name?: string; center?: { lat: number; lng: number }; radiusM?: number }) => apiRequest<GeofenceResponse>(`/api/v1/sites/${encodeURIComponent(siteId)}/geofences/${encodeURIComponent(geofenceId)}`, { method: 'PATCH', body: input });
export const deactivateGeofence = (siteId: string, geofenceId: string) => apiRequest<void>(`/api/v1/sites/${encodeURIComponent(siteId)}/geofences/${encodeURIComponent(geofenceId)}`, { method: 'DELETE' });

export type PolicyField = keyof AttendancePolicyOverrideValues;
