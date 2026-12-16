import { expect, it } from 'vitest';
import { canViewTeam } from '../../components/app-navigation';

it('shows Team for scoped attendance readers and approvers, but not self-only readers', () => {
  expect(canViewTeam([{ scope: 'SELF', permissions: ['attendance:read'] } as never])).toBe(false);
  expect(canViewTeam([{ scope: 'TEAM', permissions: ['attendance:read'] } as never])).toBe(true);
  expect(canViewTeam([{ scope: 'SELF', permissions: ['attendance:approve'] } as never])).toBe(true);
  expect(canViewTeam([])).toBe(false);
});
