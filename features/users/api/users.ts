import { requestError } from '../../../i18n/request-error';
import type { CreateUserDto, DeactivateUserDto, ImportApplyResponse, ImportDryRunResponse, InvitationResponse, UpdateUserDto, UserPageResponse, UserResponse } from '../../../lib/api/generated/types.gen';
import { apiRequest } from '../../../lib/api/http';

export const userKeys = {
  all: ['users'] as const,
  list: (filters: Record<string, string>) => ['users', 'list', filters] as const,
};

export async function listUsers(filters: Record<string, string>): Promise<UserPageResponse> {
  const query = new URLSearchParams({ limit: '100', ...filters });
  return apiRequest<UserPageResponse>(`/api/v1/users?${query}`);
}

export const createUser = (input: CreateUserDto) => apiRequest<UserResponse>('/api/v1/users', { method: 'POST', body: input });
export const updateUser = (id: string, input: UpdateUserDto) => apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateUser = (id: string, input: DeactivateUserDto) => apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/deactivate`, { method: 'POST', body: input });
export const reactivateUser = (id: string) => apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/reactivate`, { method: 'POST' });
export const resendInvitation = (id: string) => apiRequest<InvitationResponse>(`/api/v1/users/${encodeURIComponent(id)}/invitation`, { method: 'POST' });

async function uploadCsv<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  const body = new FormData();
  body.append('file', file);
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const response = await fetch(path, { method: 'POST', credentials: 'include', cache: 'no-store', body, headers: { Accept: 'application/json, application/problem+json, text/csv' } });
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    let detail = requestError();
    if (contentType.includes('json')) {
      try {
        const problem = await response.json() as { detail?: string; title?: string };
        detail = problem.detail ?? problem.title ?? detail;
      } catch { /* Keep the safe fallback. */ }
    }
    throw new Error(detail);
  }
  if (response.headers.get('content-type')?.includes('text/csv')) return await response.text() as T;
  return await response.json() as T;
}

export const downloadUserImportTemplate = () => fetch('/api/v1/users/import/template', { credentials: 'include', cache: 'no-store' }).then(async (response) => {
  if (!response.ok) throw new Error(requestError());
  return response.text();
});
export const dryRunUserImport = (file: File) => uploadCsv<ImportDryRunResponse>('/api/v1/users/import/dry-run', file);
export const applyUserImport = (file: File, planId: string) => uploadCsv<ImportApplyResponse>('/api/v1/users/import/apply', file, { planId });
export const userImportErrorReport = (file: File) => uploadCsv<string>('/api/v1/users/import/error-report', file);
