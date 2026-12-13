import type {
  CreateDepartmentDto,
  CreateLegalEntityDto,
  CreateSiteDto,
  CreateTeamDto,
  DepartmentPage,
  DepartmentResponse,
  LegalEntityPage,
  LegalEntityResponse,
  OrgTreeResponse,
  SitePage,
  SiteResponse,
  TeamPage,
  TeamResponse,
  UpdateDepartmentDto,
  UpdateLegalEntityDto,
  UpdateSiteDto,
  UpdateTeamDto,
} from '../../../lib/api/generated/types.gen';
import { apiRequest } from '../../../lib/api/http';

export const orgKeys = {
  all: ['org'] as const,
  legalEntities: ['org', 'legal-entities'] as const,
  sites: (legalEntityId?: string | null) => ['org', 'sites', legalEntityId ?? 'all'] as const,
  departments: (parentId?: string | null) => ['org', 'departments', parentId ?? 'all'] as const,
  teams: (departmentId?: string | null) => ['org', 'teams', departmentId ?? 'all'] as const,
  tree: ['org', 'tree'] as const,
};

type Page<T> = { items: T[]; nextCursor: string | null };
async function listPages<T>(path: string, filters: Record<string, string> = {}): Promise<Page<T>> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({ limit: '100', ...filters });
    if (cursor) params.set('cursor', cursor);
    const page = await apiRequest<Page<T>>(`${path}?${params}` as `/api/v1/${string}`);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return { items, nextCursor: null };
}

export const listLegalEntities = () => listPages<LegalEntityResponse>('/api/v1/legal-entities') as Promise<LegalEntityPage>;
export const getLegalEntity = (id: string) => apiRequest<LegalEntityResponse>(`/api/v1/legal-entities/${encodeURIComponent(id)}`);
export const createLegalEntity = (input: CreateLegalEntityDto) => apiRequest<LegalEntityResponse>('/api/v1/legal-entities', { method: 'POST', body: input });
export const updateLegalEntity = (id: string, input: UpdateLegalEntityDto) => apiRequest<LegalEntityResponse>(`/api/v1/legal-entities/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateLegalEntity = (id: string) => apiRequest<void>(`/api/v1/legal-entities/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const listSites = (legalEntityId?: string | null) => listPages<SiteResponse>('/api/v1/sites', legalEntityId ? { legalEntityId } : {}) as Promise<SitePage>;
export const getSite = (id: string) => apiRequest<SiteResponse>(`/api/v1/sites/${encodeURIComponent(id)}`);
export const createSite = (input: CreateSiteDto) => apiRequest<SiteResponse>('/api/v1/sites', { method: 'POST', body: input });
export const updateSite = (id: string, input: UpdateSiteDto) => apiRequest<SiteResponse>(`/api/v1/sites/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateSite = (id: string) => apiRequest<void>(`/api/v1/sites/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const listDepartments = (parentId?: string | null) => listPages<DepartmentResponse>('/api/v1/departments', parentId ? { parentId } : {}) as Promise<DepartmentPage>;
export const getDepartment = (id: string) => apiRequest<DepartmentResponse>(`/api/v1/departments/${encodeURIComponent(id)}`);
export const createDepartment = (input: CreateDepartmentDto) => apiRequest<DepartmentResponse>('/api/v1/departments', { method: 'POST', body: input });
export const updateDepartment = (id: string, input: UpdateDepartmentDto) => apiRequest<DepartmentResponse>(`/api/v1/departments/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateDepartment = (id: string) => apiRequest<void>(`/api/v1/departments/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const listTeams = (departmentId?: string | null) => listPages<TeamResponse>('/api/v1/teams', departmentId ? { departmentId } : {}) as Promise<TeamPage>;
export const getTeam = (id: string) => apiRequest<TeamResponse>(`/api/v1/teams/${encodeURIComponent(id)}`);
export const createTeam = (input: CreateTeamDto) => apiRequest<TeamResponse>('/api/v1/teams', { method: 'POST', body: input });
export const updateTeam = (id: string, input: UpdateTeamDto) => apiRequest<TeamResponse>(`/api/v1/teams/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateTeam = (id: string) => apiRequest<void>(`/api/v1/teams/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const loadOrgTree = () => apiRequest<OrgTreeResponse>('/api/v1/org-tree');
