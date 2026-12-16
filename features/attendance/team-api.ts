import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api/http';
import type {
  FlaggedPunchPage, LiveBoardPage, PunchReviewResultResponse, RegisterPage, ReviewPunchDto,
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
