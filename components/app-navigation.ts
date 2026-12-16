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

const workDestinations = [
  primaryDestinations[0],
  primaryDestinations[1],
  primaryDestinations[2],
  moreDestinations[1],
] as const;

const managementDestinations = [moreDestinations[0], moreDestinations[2], moreDestinations[3]] as const;

export type ShellGroupKey = 'work' | 'management' | 'administration';

export function shellGroups(permissions: Permission[] = [], grants: MeResponse['grants'] = []) {
  const groups: { key: ShellGroupKey; items: Array<{ key: string; href: string }> }[] = [
    { key: 'work', items: [...workDestinations] },
    { key: 'management', items: managementDestinations.filter((item) => item.key !== 'team' || canViewTeam(grants)) },
  ];
  if (availableAdminDestinations(permissions).length) groups.push({ key: 'administration', items: [adminDestination] });
  return groups.filter((group) => group.items.length);
}

const nestedCurrent: Record<string, { namespace: 'Navigation' | 'Tasks'; key: string }> = {
  '/tasks/board': { namespace: 'Tasks', key: 'board' },
  '/tasks/calendar': { namespace: 'Tasks', key: 'calendar' },
  '/tasks/new': { namespace: 'Tasks', key: 'createTask' },
  '/admin/settings': { namespace: 'Navigation', key: 'settings' },
  '/admin/users': { namespace: 'Navigation', key: 'people' },
  '/admin/shifts': { namespace: 'Navigation', key: 'shifts' },
  '/admin/holidays': { namespace: 'Navigation', key: 'holidays' },
  '/admin/task-statuses': { namespace: 'Navigation', key: 'taskStatuses' },
  '/admin/org': { namespace: 'Navigation', key: 'organization' },
  '/admin/roles': { namespace: 'Navigation', key: 'roles' },
  '/admin/audit': { namespace: 'Navigation', key: 'audit' },
};

export function breadcrumbFor(pathname: string) {
  const catalog = [...workDestinations, ...managementDestinations, adminDestination];
  const parent = catalog.filter((item) => pathname.startsWith(`${item.href}/`)).sort((left, right) => right.href.length - left.href.length)[0];
  if (!parent) return null;
  return { parent, current: nestedCurrent[pathname] };
}
