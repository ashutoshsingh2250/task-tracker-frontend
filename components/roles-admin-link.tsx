'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { MeResponse } from '../lib/api/generated/types.gen';
import { apiRequest } from '../lib/api/http';

export function RolesAdminLink() {
  const t = useTranslations('RolesAdmin');
  const org = useTranslations('OrgAdmin');
  const users = useTranslations('UsersAdmin');
  const meQuery = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<MeResponse>('/api/v1/auth/me'), retry: false });
  if (!meQuery.data) return null;
  const canManageRoles = meQuery.data.permissions.includes('roles:manage');
  const canReadOrg = meQuery.data.permissions.includes('org:read');
  const canReadUsers = meQuery.data.permissions.includes('users:read');
  const canWriteUsers = meQuery.data.permissions.includes('users:write');
  if (!canManageRoles && !canReadOrg && !canReadUsers && !canWriteUsers) return null;
  return <div className="mt-6 flex flex-wrap gap-3">{canManageRoles && <Link href="/admin/roles" className="inline-flex min-h-11 items-center border border-ink px-4 py-2 text-sm font-semibold underline underline-offset-4">{t('entryTitle')}</Link>}{canReadOrg && <Link href="/admin/org" className="inline-flex min-h-11 items-center border border-ink px-4 py-2 text-sm font-semibold underline underline-offset-4">{org('title')}</Link>}{(canReadUsers || canWriteUsers) && <Link href="/admin/users" className="inline-flex min-h-11 items-center border border-ink px-4 py-2 text-sm font-semibold underline underline-offset-4">{users('title')}</Link>}</div>;
}
