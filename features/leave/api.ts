import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api/http';
import type {
  AdjustBalanceDto, BalancePage, BalanceResponse, CreateLeaveRequestDto, DirectoryPageResponse, LeaveDecisionDto,
  LeaveDecisionResponse, LeaveRequestPage, LeaveRequestResponse, LeaveTypeResponse, PendingLeaveRequestPage,
  TeamCalendarResponse, UpdateLeaveTypeDto,
} from '../../lib/api/generated/types.gen';

export const leaveKeys = {
  all: ['leave'] as const,
  balances: ['leave', 'balances', 'mine'] as const,
  mine: ['leave', 'requests', 'mine'] as const,
  pending: ['leave', 'requests', 'pending'] as const,
  types: ['leave', 'types'] as const,
};

function cursorQuery(cursor: string | null) {
  return cursor ? '?' + new URLSearchParams({ cursor }) : '';
}

export function useLeaveBalances(enabled = true) {
  return useInfiniteQuery({
    queryKey: leaveKeys.balances,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => apiRequest<BalancePage>(`/api/v1/leave/balances/mine${cursorQuery(pageParam)}`),
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export const listLeaveTypes = (includeInactive = false) => apiRequest<LeaveTypeResponse[]>(`/api/v1/leave/types${includeInactive ? '?includeInactive=true' : ''}`);
export const updateLeaveType = (id: string, body: UpdateLeaveTypeDto) => apiRequest<LeaveTypeResponse>(`/api/v1/leave/types/${encodeURIComponent(id)}`, { method: 'PATCH', body });
export const deactivateLeaveType = (id: string) => apiRequest<LeaveTypeResponse>(`/api/v1/leave/types/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const listMyLeaveRequests = (cursor: string | null) => apiRequest<LeaveRequestPage>(`/api/v1/leave/requests/mine${cursorQuery(cursor)}`);
export const listPendingLeaveRequests = (cursor: string | null) => apiRequest<PendingLeaveRequestPage>(`/api/v1/leave/requests/pending${cursorQuery(cursor)}`);
export const listTeamLeaveCalendar = () => apiRequest<TeamCalendarResponse>('/api/v1/leave/calendar');
export const listLeaveDirectory = (cursor: string | null) => {
  const params = new URLSearchParams({ limit: '100' });
  if (cursor) params.set('cursor', cursor);
  return apiRequest<DirectoryPageResponse>(`/api/v1/users/directory?${params}`);
};
export const listLeaveBalancesFor = (userId: string, cursor: string | null) => {
  const params = new URLSearchParams({ limit: '100' });
  if (cursor) params.set('cursor', cursor);
  return apiRequest<BalancePage>(`/api/v1/leave/balances/${encodeURIComponent(userId)}?${params}`);
};
export const adjustLeaveBalance = (userId: string, body: AdjustBalanceDto) => apiRequest<BalanceResponse>(`/api/v1/leave/balances/${encodeURIComponent(userId)}/adjust`, { method: 'POST', body });

export function createLeaveRequest(body: CreateLeaveRequestDto) {
  return apiRequest<LeaveRequestResponse>('/api/v1/leave/requests', { method: 'POST', body });
}

export function decideLeaveRequest(id: string, action: 'approve' | 'reject' | 'cancel', body: LeaveDecisionDto) {
  return apiRequest<LeaveDecisionResponse>(`/api/v1/leave/requests/${encodeURIComponent(id)}/${action}`, { method: 'POST', body });
}

export function leaveTypeName(type: LeaveRequestResponse['leaveType'], fallback: string) {
  return typeof type?.name === 'string' ? type.name : fallback;
}
