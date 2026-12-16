import { apiRequest } from '../../lib/api/http';
import type { CreateHolidayDto, HolidayPage, HolidayResponse, UpdateHolidayDto } from '../../lib/api/generated/types.gen';

export const holidayKeys = { all: ['attendance', 'holidays'] as const };

export function listHolidays(cursor: string | null) {
  const query = new URLSearchParams({ limit: '100' });
  if (cursor) query.set('cursor', cursor);
  return apiRequest<HolidayPage>(`/api/v1/holidays?${query}`);
}

export const createHoliday = (input: CreateHolidayDto) =>
  apiRequest<HolidayResponse>('/api/v1/holidays', { method: 'POST', body: input });

export const updateHoliday = (id: string, input: UpdateHolidayDto) =>
  apiRequest<HolidayResponse>(`/api/v1/holidays/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });

export const removeHoliday = (id: string) =>
  apiRequest<void>(`/api/v1/holidays/${encodeURIComponent(id)}`, { method: 'DELETE' });
