import type { MeResponse } from '../lib/api/generated/types.gen';

type Permission = MeResponse['permissions'][number];

export const primaryDestinations = [
  { key: 'today', href: '/today' },
  { key: 'tasks', href: '/tasks' },
  { key: 'leave', href: '/leave' },
] as const;

export const moreDestinations = [
  { key: 'team', href: '/team' },
  { key: 'timesheets', href: '/timesheets' },
  { key: 'reports', href: '/reports' },
  { key: 'notifications', href: '/notifications' },
] as const;

export const adminDestination = { key: 'admin', href: '/admin' } as const;

const adminDestinations: { key: 'settings' | 'people' | 'organization' | 'roles' | 'audit' | 'shifts' | 'holidays' | 'taskStatuses'; href: string; permissions: Permission[] }[] = [
  { key: 'settings', href: '/admin/settings', permissions: ['settings:write', 'geofences:write', 'attendance:configure'] },
  { key: 'people', href: '/admin/users', permissions: ['users:read', 'users:write'] },
  { key: 'shifts', href: '/admin/shifts', permissions: ['attendance:configure'] },
  { key: 'holidays', href: '/admin/holidays', permissions: ['attendance:configure'] },
  { key: 'taskStatuses', href: '/admin/task-statuses', permissions: ['settings:write'] },
  { key: 'organization', href: '/admin/org', permissions: ['org:read', 'org:write'] },
  { key: 'roles', href: '/admin/roles', permissions: ['roles:manage'] },
  { key: 'audit', href: '/admin/audit', permissions: ['audit:read'] },
];

export function availableAdminDestinations(permissions: Permission[] = []) {
  return adminDestinations.filter((item) => item.permissions.some((permission) => permissions.includes(permission)));
}

export function canViewTeam(grants: MeResponse['grants'] = []) {
  return grants.some((grant) => grant.permissions.includes('attendance:approve')
    || (grant.permissions.includes('attendance:read') && grant.scope !== 'SELF'));
}

export function matchesDestination(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
