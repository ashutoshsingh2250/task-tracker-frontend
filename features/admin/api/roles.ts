'use client';

import type {
  CreateRoleDto,
  CreateRoleAssignmentDto,
  DepartmentPage,
  DirectoryPageResponse,
  LegalEntityPage,
  PermissionCatalogResponse,
  RoleAssignmentResponse,
  RoleResponse,
  RoleScope,
  SitePage,
  TeamPage,
  UpdateRoleDto,
} from '../../../lib/api/generated/types.gen';
import { apiRequest } from '../../../lib/api/http';

export type Permission = RoleResponse['permissions'][number];

export const roleKeys = {
  all: ['admin', 'roles'] as const,
  permissions: ['admin', 'permissions'] as const,
  assignments: (userId: string | null) => ['admin', 'role-assignments', userId] as const,
  directory: (query: string) => ['admin', 'directory', query] as const,
  orgTargets: ['admin', 'role-scope-targets'] as const,
};

export type RoleScopeTargets = {
  legalEntities: LegalEntityPage['items'];
  sites: SitePage['items'];
  departments: DepartmentPage['items'];
  teams: TeamPage['items'];
};

export function listRoles(): Promise<RoleResponse[]> {
  return apiRequest<RoleResponse[]>('/api/v1/admin/roles');
}

export function listPermissions(): Promise<PermissionCatalogResponse> {
  return apiRequest<PermissionCatalogResponse>('/api/v1/admin/permissions');
}

export function createRole(input: CreateRoleDto): Promise<RoleResponse> {
  return apiRequest<RoleResponse>('/api/v1/admin/roles', { method: 'POST', body: input });
}

export function updateRole(roleId: string, input: UpdateRoleDto): Promise<RoleResponse> {
  return apiRequest<RoleResponse>(`/api/v1/admin/roles/${encodeURIComponent(roleId)}`, { method: 'PATCH', body: input });
}

export function listAssignments(userId: string): Promise<RoleAssignmentResponse[]> {
  return apiRequest<RoleAssignmentResponse[]>(`/api/v1/admin/users/${encodeURIComponent(userId)}/role-assignments`);
}

export function createAssignment(input: Omit<CreateRoleAssignmentDto, 'scopeId'> & { scopeId?: string | null }): Promise<RoleAssignmentResponse> {
  return apiRequest<RoleAssignmentResponse>('/api/v1/admin/role-assignments', { method: 'POST', body: input });
}

export function removeAssignment(assignmentId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/admin/role-assignments/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' });
}

export function searchDirectory(query: string): Promise<DirectoryPageResponse> {
  const params = new URLSearchParams({ limit: '100' });
  if (query.trim()) params.set('q', query.trim());
  return apiRequest<DirectoryPageResponse>(`/api/v1/users/directory?${params.toString()}` as `/api/v1/${string}`);
}

async function fetchAllPages<TPage extends { items: TItem[]; nextCursor: string | null }, TItem>(
  path: string,
): Promise<TItem[]> {
  const items: TItem[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({ limit: '100' });
    if (cursor) params.set('cursor', cursor);
    const page = await apiRequest<TPage>(`${path}?${params.toString()}` as `/api/v1/${string}`);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

export async function listScopeTargets(): Promise<RoleScopeTargets> {
  const [legalEntities, sites, departments, teams] = await Promise.all([
    fetchAllPages<LegalEntityPage, LegalEntityPage['items'][number]>('/api/v1/legal-entities'),
    fetchAllPages<SitePage, SitePage['items'][number]>('/api/v1/sites'),
    fetchAllPages<DepartmentPage, DepartmentPage['items'][number]>('/api/v1/departments'),
    fetchAllPages<TeamPage, TeamPage['items'][number]>('/api/v1/teams'),
  ]);
  return { legalEntities, sites, departments, teams };
}

export const ROLE_SCOPES: RoleScope[] = ['TENANT', 'LEGAL_ENTITY', 'SITE', 'DEPARTMENT', 'TEAM', 'SELF', 'REPORTS'];
