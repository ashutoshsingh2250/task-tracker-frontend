'use client';

import { useQuery } from '@tanstack/react-query';
import type { MeResponse } from '../lib/api/generated/types.gen';
import { apiRequest } from '../lib/api/http';

/** The signed-in user's profile and permissions, shared across the shell and pages. */
export function useAuthMe() {
  return useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<MeResponse>('/api/v1/auth/me'), retry: false });
}
