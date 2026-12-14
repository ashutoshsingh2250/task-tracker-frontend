'use client';

import { apiRequest } from '../../../lib/api/http';

export type AuditFilters = {
  from?: string;
  to?: string;
  actorId?: string;
  actorType?: 'USER' | 'SYSTEM' | 'API_KEY';
  action?: string;
  entityType?: string;
  entityId?: string;
};

export type AuditRecord = {
  id: string;
  actorId: string | null;
  actorType: string;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: string;
};

export type AuditPage = { items: AuditRecord[]; nextCursor: string | null };
export type AuditExport = { id: string; status: 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED'; createdAt?: string };
export type AuditExportStatus = { id: string; status: AuditExport['status']; url: string | null; error: string | null };

export const auditKeys = {
  all: ['audit'] as const,
  list: (filters: AuditFilters, cursor?: string) => ['audit', 'list', filters, cursor ?? null] as const,
  exports: ['audit', 'exports'] as const,
  export: (id: string) => ['audit', 'export', id] as const,
};

function queryString(filters: AuditFilters, cursor?: string) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  if (cursor) query.set('cursor', cursor);
  const text = query.toString();
  return text ? `?${text}` : '';
}

export function listAudit(filters: AuditFilters, cursor?: string) {
  return apiRequest<AuditPage>(`/api/v1/audit-logs${queryString(filters, cursor)}`);
}

export function requestAuditExport(filters: AuditFilters) {
  return apiRequest<{ id: string; status: 'QUEUED' }>('/api/v1/audit-logs/exports', { method: 'POST', body: filters });
}

export function listAuditExports() {
  return apiRequest<AuditExport[]>('/api/v1/audit-logs/exports');
}

export function getAuditExport(id: string) {
  return apiRequest<AuditExportStatus>(`/api/v1/audit-logs/exports/${encodeURIComponent(id)}`);
}

export function auditFiltersValid(filters: AuditFilters) {
  return !(filters.from && filters.to && filters.to < filters.from);
}
