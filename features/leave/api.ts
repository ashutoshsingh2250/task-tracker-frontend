import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api/http';
import type {
  BalancePage, CreateLeaveRequestDto, LeaveDecisionDto, LeaveDecisionResponse, LeaveRequestPage,
  LeaveRequestResponse, LeaveTypeResponse, PendingLeaveRequestPage,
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

export const listLeaveTypes = () => apiRequest<LeaveTypeResponse[]>('/api/v1/leave/types');
export const listMyLeaveRequests = (cursor: string | null) => apiRequest<LeaveRequestPage>(`/api/v1/leave/requests/mine${cursorQuery(cursor)}`);
export const listPendingLeaveRequests = (cursor: string | null) => apiRequest<PendingLeaveRequestPage>(`/api/v1/leave/requests/pending${cursorQuery(cursor)}`);

export function createLeaveRequest(body: CreateLeaveRequestDto) {
  return apiRequest<LeaveRequestResponse>('/api/v1/leave/requests', { method: 'POST', body });
}

export function decideLeaveRequest(id: string, action: 'approve' | 'reject' | 'cancel', body: LeaveDecisionDto) {
  return apiRequest<LeaveDecisionResponse>(`/api/v1/leave/requests/${encodeURIComponent(id)}/${action}`, { method: 'POST', body });
}

export function leaveTypeName(type: LeaveRequestResponse['leaveType'], fallback: string) {
  return typeof type?.name === 'string' ? type.name : fallback;
}
