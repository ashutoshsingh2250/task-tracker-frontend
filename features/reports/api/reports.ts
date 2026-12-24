'use client';

import type { ExportListItem, ReportView, ScheduleView } from '../../../lib/api/generated/types.gen';
import { apiRequest } from '../../../lib/api/http';

export type ReportType = 'attendance-register' | 'late-early' | 'overtime' | 'leave-balances' | 'task-completion' | 'overdue-tasks' | 'timesheet-utilization';

export type ExportStatusData = {
  id: string;
  status: 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED';
  url: string | null;
  error: string | null;
};



export type ReportViewData = Pick<ReportView, 'taskIds'> & {
  type: string;
  title: string;
  context: string | null;
  headers: string[];
  rows: Array<Array<string | number | null>>;
};


export type ExportFormat = 'CSV' | 'XLSX' | 'PDF';
export type ReportParams = Record<string, string | number>;

export const reportTypes: ReportType[] = ['attendance-register', 'late-early', 'overtime', 'leave-balances', 'task-completion', 'overdue-tasks', 'timesheet-utilization'];

export const reportParamKeys: Record<ReportType, string[]> = {
  'attendance-register': ['from', 'to', 'userId', 'siteId'],
  'late-early': ['from', 'to'],
  overtime: ['from', 'to'],
  'leave-balances': ['year'],
  'task-completion': ['from', 'to'],
  'overdue-tasks': [],
  'timesheet-utilization': ['from', 'to'],
};

export const reportKeys = {
  all: ['reports'] as const,
  catalog: ['reports', 'catalog'] as const,
  view: (type: ReportType, params: ReportParams) => ['reports', 'view', type, params] as const,
  exports: ['reports', 'exports'] as const,
  schedules: ['reports', 'schedules'] as const,
};

function queryString(params: ReportParams) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => query.set(key, String(value)));
  const text = query.toString();
  return text ? `?${text}` : '';
}

export async function fetchReportCatalog(): Promise<{ types: string[] }> {
  return apiRequest<{ types: string[] }>('/api/v1/reports/catalog');
}

export async function fetchReport(type: ReportType, params: ReportParams): Promise<ReportViewData> {
  const value = await apiRequest<ReportViewData>(`/api/v1/reports/types/${encodeURIComponent(type)}${queryString(params)}`);
  return value;
}

export async function listExports(): Promise<ExportListItem[]> {
  return apiRequest<ExportListItem[]>('/api/v1/reports/exports');
}

export async function requestExport(type: ReportType, format: ExportFormat, params: ReportParams) {
  return apiRequest<{ id: string; status: string }>('/api/v1/reports/exports', { method: 'POST', body: { type, format, ...(Object.keys(params).length ? { params } : {}) } });
}

export async function fetchExportStatus(id: string): Promise<ExportStatusData> {
  return apiRequest<ExportStatusData>(`/api/v1/reports/exports/${encodeURIComponent(id)}`);
}

export async function listSchedules(): Promise<ScheduleView[]> {
  return apiRequest<ScheduleView[]>('/api/v1/reports/schedules');
}

export async function createSchedule(type: ReportType, format: ExportFormat, intervalDays: number, params: ReportParams) {
  return apiRequest<{ id: string; nextRunAt: string }>('/api/v1/reports/schedules', { method: 'POST', body: { type, format, intervalDays, ...(Object.keys(params).length ? { params } : {}) } });
}

export async function cancelSchedule(id: string) {
  return apiRequest<void>(`/api/v1/reports/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function reportParamsValid(type: ReportType, params: ReportParams): boolean {
  const allowed = reportParamKeys[type];
  const keys = Object.keys(params);
  if (keys.some((key) => !allowed.includes(key))) return false;
  if (allowed.includes('from') && (params.from == null || String(params.from) === '')) return false;
  if (allowed.includes('to') && (params.to == null || String(params.to) === '')) return false;
  if (allowed.includes('year') && (params.year == null || String(params.year) === '')) return false;
  if ('from' in params && 'to' in params && String(params.to) < String(params.from)) return false;
  if ('year' in params && (!Number.isInteger(params.year) || Number(params.year) < 2000 || Number(params.year) > 2100)) return false;
  return true;
}
