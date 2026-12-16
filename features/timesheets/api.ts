import { apiRequest } from '../../lib/api/http';
import type {
  CreateTimeEntryDto, PendingPageResponse, TimeEntryResponse, TimesheetsWeekControllerSubmitData,
  WeekDecisionResponse, WeekResponse, WeekSubmitResponse,
} from '../../lib/api/generated/types.gen';

export const timesheetKeys = {
  all: ['timesheets'] as const,
  week: (week: string) => ['timesheets', 'week', week] as const,
  pending: ['timesheets', 'pending'] as const,
};

export function getWeek(week: string) {
  return apiRequest<WeekResponse>(`/api/v1/timesheets/week${week ? '?' + new URLSearchParams({ week }) : ''}`);
}

export function createEntry(body: CreateTimeEntryDto) {
  return apiRequest<TimeEntryResponse>('/api/v1/time-entries', { method: 'POST', body });
}

export function updateEntry(id: string, body: { minutes: number; taskId?: string | null; note: string | null }) {
  return apiRequest<TimeEntryResponse>(`/api/v1/time-entries/${encodeURIComponent(id)}`, { method: 'PATCH', body });
}

export function removeEntry(id: string) {
  return apiRequest<void>(`/api/v1/time-entries/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function submitWeek(week: string) {
  const body: TimesheetsWeekControllerSubmitData['body'] = { week };
  return apiRequest<WeekSubmitResponse>('/api/v1/timesheets/submit', { method: 'POST', body });
}

export function getPending(cursor: string | null) {
  const params = new URLSearchParams({ limit: '100' });
  if (cursor) params.set('cursor', cursor);
  return apiRequest<PendingPageResponse>(`/api/v1/timesheets/pending?${params}`);
}

export function decideWeek(userId: string, week: string, action: 'approve' | 'reject') {
  return apiRequest<WeekDecisionResponse>(`/api/v1/timesheets/${encodeURIComponent(userId)}/${action}`, { method: 'POST', body: { week } });
}
