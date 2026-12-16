import { expect, it } from 'vitest';
import { availableAdminDestinations, canViewTeam } from '../../components/app-navigation';

it('shows Team for scoped attendance readers and approvers, but not self-only readers', () => {
  expect(canViewTeam([{ scope: 'SELF', permissions: ['attendance:read'] } as never])).toBe(false);
  expect(canViewTeam([{ scope: 'TEAM', permissions: ['attendance:read'] } as never])).toBe(true);
  expect(canViewTeam([{ scope: 'SELF', permissions: ['attendance:approve'] } as never])).toBe(true);
  expect(canViewTeam([])).toBe(false);
});

it('shows holiday administration only to users with attendance configuration access', () => {
  expect(availableAdminDestinations(['attendance:configure'] as never).some((item) => item.href === '/admin/holidays')).toBe(true);
  expect(availableAdminDestinations(['attendance:read'] as never).some((item) => item.href === '/admin/holidays')).toBe(false);
});

it('shows task status administration only with tenant settings access', () => {
  expect(availableAdminDestinations(['settings:write'] as never).some((item) => item.href === '/admin/task-statuses')).toBe(true);
  expect(availableAdminDestinations(['tasks:write'] as never).some((item) => item.href === '/admin/task-statuses')).toBe(false);
});

it('splits workspace settings by permission and keeps roles out of an audit-only list', () => {
  const siteAdmin = availableAdminDestinations(['geofences:write', 'org:read'] as never);
  expect(siteAdmin.map((item) => item.key)).toEqual(['sitesGeofences', 'organization']);
  const audit = availableAdminDestinations(['audit:read'] as never);
  expect(audit.map((item) => item.key)).toEqual(['audit']);
  expect(availableAdminDestinations(['roles:manage'] as never).some((item) => item.key === 'roles')).toBe(true);
});

it('adds leave administration only for a tenant grant', () => {
  const href = '/leave?view=administration';
  expect(availableAdminDestinations([], [{ scope: 'TENANT', permissions: ['leave:approve'] }] as never).some((item) => item.href === href)).toBe(true);
  expect(availableAdminDestinations(['leave:approve'] as never, [{ scope: 'TEAM', permissions: ['leave:approve'] }] as never).some((item) => item.href === href)).toBe(false);
});
