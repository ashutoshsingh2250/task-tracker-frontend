import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api/http';
import type {
  CreateShiftDto, DayMapResponse, FlaggedPunchPage, LiveBoardPage, PendingRegularizationPage, PunchReviewResultResponse,
  RegularizationDecisionResponse, RegisterPage, ReviewPunchDto, SelfieViewResponse, ShiftPage, ShiftResponse,
} from '../../lib/api/generated/types.gen';

export const teamKeys = {
  all: ['attendance', 'team'] as const,
  board: ['attendance', 'team', 'board'] as const,
  register: ['attendance', 'team', 'register'] as const,
  flagged: ['attendance', 'team', 'flagged'] as const,
};

function pageQuery(cursor: string | null, filters?: Record<string, string>) {
  const query = new URLSearchParams(filters);
  query.set('limit', '50');
  if (cursor) query.set('cursor', cursor);
  return `?${query.toString()}`;
}

export function useLiveBoard() {
  return useInfiniteQuery({
    queryKey: teamKeys.board,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiRequest<LiveBoardPage>(`/api/v1/attendance/live-board${pageQuery(pageParam)}`),
    getNextPageParam: (page) => page.nextCursor,
  });
}

export function useAttendanceRegister(from: string, to: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...teamKeys.register, from, to],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiRequest<RegisterPage>(`/api/v1/attendance/register${pageQuery(pageParam, { from, to })}`),
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export function useFlaggedPunches(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: teamKeys.flagged,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiRequest<FlaggedPunchPage>(`/api/v1/attendance/flagged-punches${pageQuery(pageParam)}`),
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export function reviewPunch(punchId: string, body: ReviewPunchDto) {
  return apiRequest<PunchReviewResultResponse>(`/api/v1/attendance/punches/${encodeURIComponent(punchId)}/review`, { method: 'POST', body });
}

export const getDayMap = (userId: string, workDate: string) => {
  const query = new URLSearchParams({ userId, workDate });
  return apiRequest<DayMapResponse>(`/api/v1/attendance/day-map?${query.toString()}`);
};

export const getPunchSelfieUrl = (punchId: string) =>
  apiRequest<SelfieViewResponse>(`/api/v1/attendance/punches/${encodeURIComponent(punchId)}/selfie`);

export const regularizationKeys = {
  pending: ['attendance', 'regularization', 'pending'] as const,
  mine: ['attendance', 'regularization', 'mine'] as const,
};

export function usePendingRegularizations(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: regularizationKeys.pending,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiRequest<PendingRegularizationPage>(`/api/v1/attendance/regularization-requests/pending${pageQuery(pageParam)}`),
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export function decideRegularization(requestId: string, action: 'approve' | 'reject', body: { comment?: string }) {
  return apiRequest<RegularizationDecisionResponse>(`/api/v1/attendance/regularization-requests/${encodeURIComponent(requestId)}/${action}`, { method: 'POST', body });
}

export const shiftKeys = {
  all: ['attendance', 'shifts'] as const,
  list: ['attendance', 'shifts', 'list'] as const,
  assignments: ['attendance', 'shifts', 'assignments'] as const,
};

export const listShifts = () => apiRequest<ShiftPage>('/api/v1/shifts?limit=100');
export const editShift = (id: string, body: CreateShiftDto) => apiRequest<ShiftResponse>(`/api/v1/shifts/${id}`, { method: 'PATCH', body });
export const createShift = (body: CreateShiftDto) => apiRequest<ShiftResponse>('/api/v1/shifts', { method: 'POST', body });
export const deactivateShift = (id: string) => apiRequest<void>(`/api/v1/shifts/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const createShiftAssignments = (body: { userIds: string[]; shiftId: string; effectiveFrom: string; effectiveTo?: string }) =>
  apiRequest<{ createdCount: number }>('/api/v1/shift-assignments/bulk', { method: 'POST', body });
