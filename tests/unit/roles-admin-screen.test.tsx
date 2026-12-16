import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppQueryProvider } from '../../lib/query/app-query-provider';
import { RolesAdminScreen } from '../../components/workspaces/roles-admin-screen';
import type { RoleResponse } from '../../lib/api/generated/types.gen';
import en from '../../messages/en.json';

afterEach(cleanup);

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

const routerPush = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: routerPush }) }));

const tenantAdmin: RoleResponse = {
  id: 'tenant-admin', name: 'Tenant Admin', description: 'Full workspace access', isSystem: true, systemKey: 'TENANT_ADMIN', permissions: ['roles:manage', 'users:read', 'users:write'],
};
const employee: RoleResponse = {
  id: 'employee', name: 'Employee', description: 'Own work', isSystem: true, systemKey: 'EMPLOYEE', permissions: ['tasks:read'],
};
const custom: RoleResponse = {
  id: 'custom-role', name: 'Shift reviewer', description: 'Reviews shift records', isSystem: false, systemKey: null, permissions: ['attendance:read'],
};
const people = { items: [{ id: 'user-1', name: 'Alex Morgan' }], nextCursor: null };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}

function renderScreen() {
  return render(<NextIntlClientProvider locale="en" messages={en}><AppQueryProvider><RolesAdminScreen /></AppQueryProvider></NextIntlClientProvider>);
}

function handlerFor({
  roleList = [tenantAdmin, employee, custom],
  assignments = [],
  onCreateRole = vi.fn(),
  onUpdateRole = vi.fn(),
  onAssign = vi.fn(),
  onRemove = vi.fn(),
  permissions = ['roles:manage'],
}: {
  roleList?: RoleResponse[];
  assignments?: Array<{ id: string; userId: string; role: RoleResponse; scope: string; scopeId: string | null }>;
  onCreateRole?: (body: unknown) => void;
  onUpdateRole?: (body: unknown) => void;
  onAssign?: (body: unknown) => void;
  onRemove?: () => void;
  permissions?: string[];
} = {}) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    if (url.pathname === '/api/v1/auth/me') return json({ userId: 'admin-1', tenantId: 'tenant-1', name: 'Admin', permissions, grants: [] });
    if (url.pathname === '/api/v1/admin/roles' && method === 'GET') return json(roleList);
    if (url.pathname === '/api/v1/admin/permissions') return json({ permissions: ['attendance:read', 'roles:manage', 'users:read'] });
    if (url.pathname === '/api/v1/users/directory') return json(people);
    if (url.pathname === '/api/v1/admin/users/user-1/role-assignments') return json(assignments);
    if (url.pathname === '/api/v1/legal-entities') return json({ items: [{ id: 'entity-1', name: 'North Group', createdAt: '', updatedAt: '' }], nextCursor: null });
    if (url.pathname === '/api/v1/sites') return json({ items: [{ id: 'site-1', name: 'North Site', timezone: 'UTC', legalEntityId: null, address: null, createdAt: '', updatedAt: '' }], nextCursor: null });
    if (url.pathname === '/api/v1/departments') return json({ items: [{ id: 'department-1', name: 'Packing', parentId: null, createdAt: '', updatedAt: '' }], nextCursor: null });
    if (url.pathname === '/api/v1/teams') return json({ items: [{ id: 'team-1', name: 'Morning Crew', departmentId: null, managerId: null, createdAt: '', updatedAt: '' }], nextCursor: null });
    if (url.pathname === '/api/v1/admin/roles' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      onCreateRole(body);
      return json({ ...custom, ...body }, 201);
    }
    if (url.pathname === '/api/v1/admin/roles/custom-role' && method === 'PATCH') {
      const body = JSON.parse(String(init?.body));
      onUpdateRole(body);
      return json({ ...custom, ...body });
    }
    if (url.pathname === '/api/v1/admin/role-assignments' && method === 'POST') {
      const body = JSON.parse(String(init?.body));
      onAssign(body);
      return json({ id: 'assignment-new', role: custom, scopeId: null, ...body }, 201);
    }
    if (url.pathname === '/api/v1/admin/role-assignments/assignment-old' && method === 'DELETE') {
      onRemove();
      return new Response(null, { status: 204 });
    }
    return json({ title: 'Not found' }, 404);
  };
}

describe('RolesAdminScreen', () => {
  beforeEach(() => fetchMock.mockReset());

  it('keeps the create action aligned beside the role intro', async () => {
    fetchMock.mockImplementation(handlerFor());
    renderScreen();
    const intro = await screen.findByText('Define the permissions a role carries, then assign it to a person at the scope where that access applies.');
    const header = screen.getByRole('heading', { name: 'Roles and permissions' }).parentElement?.parentElement;
    expect(header).toContainElement(intro);
    expect(header).toContainElement(await screen.findByRole('button', { name: 'Create a role' }));
  });
  it('lists system and custom roles and keeps system roles immutable', async () => {
    fetchMock.mockImplementation(handlerFor());
    renderScreen();
    expect(await screen.findByText('Tenant Admin')).toBeVisible();
    expect(screen.getAllByText('System role')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: /Tenant Admin/ }));
    expect(screen.getByText('System roles are supplied by the workspace and cannot be edited. Create a custom role to define a different set of permissions.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Edit role' })).not.toBeInTheDocument();
  });

  it('creates a custom role using the backend permission catalog', async () => {
    const onCreateRole = vi.fn();
    fetchMock.mockImplementation(handlerFor({ onCreateRole }));
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Create a role' }));
    await user.type(screen.getByLabelText('Role name'), 'Weekend lead');
    await user.click(screen.getByLabelText('roles:manage'));
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    await waitFor(() => expect(onCreateRole).toHaveBeenCalledWith({ name: 'Weekend lead', description: null, permissions: ['roles:manage'] }));
    expect(await screen.findByRole('status')).toHaveTextContent('Role saved.');
  });

  it('updates only editable roles', async () => {
    const onUpdateRole = vi.fn();
    fetchMock.mockImplementation(handlerFor({ onUpdateRole }));
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Shift reviewer/ }));
    await user.click(screen.getByRole('button', { name: 'Edit role' }));
    const name = screen.getByLabelText('Role name');
    await user.clear(name);
    await user.type(name, 'Night reviewer');
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    await waitFor(() => expect(onUpdateRole).toHaveBeenCalledWith({ name: 'Night reviewer', description: 'Reviews shift records', permissions: ['attendance:read'] }));
  });

  it('adds a role assignment with selected scope and removes a current assignment', async () => {
    const onAssign = vi.fn();
    const onRemove = vi.fn();
    fetchMock.mockImplementation(handlerFor({
      onAssign,
      onRemove,
      assignments: [{ id: 'assignment-old', userId: 'user-1', role: custom, scope: 'SITE', scopeId: 'site-1' }],
    }));
    const user = userEvent.setup();
    renderScreen();
    await user.type(await screen.findByLabelText('Find a person'), 'Alex');
    await user.selectOptions(screen.getByLabelText('Person'), 'user-1');
    await screen.findByRole('option', { name: 'Shift reviewer' });
    await user.selectOptions(screen.getByLabelText('Role'), 'custom-role');
    await user.selectOptions(screen.getByLabelText('Scope'), 'SITE');
    await screen.findByRole('option', { name: 'North Site' });
    await user.selectOptions(screen.getByLabelText('Scope target'), 'site-1');
    await user.click(screen.getByRole('button', { name: 'Add assignment' }));
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith({ userId: 'user-1', roleId: 'custom-role', scope: 'SITE', scopeId: 'site-1' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Role assignment added.');
    const removeButton = await screen.findByRole('button', { name: 'Remove' });
    await user.click(removeButton);
    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
  });

  it('shows a safe conflict message when the backend rejects role editing', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/admin/roles/custom-role' && init?.method === 'PATCH') {
        return new Response(JSON.stringify({ title: 'Conflict', detail: 'Private role data' }), { status: 409, headers: { 'content-type': 'application/problem+json' } });
      }
      return handlerFor()(input, init);
    });
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Shift reviewer/ }));
    await user.click(screen.getByRole('button', { name: 'Edit role' }));
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This change conflicts with current workspace access. Refresh the list and try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Private role data');
  });

  it('hides role changes when the signed-in grant is not role management', async () => {
    fetchMock.mockImplementation(handlerFor({ permissions: ['settings:write'] }));
    renderScreen();
    expect(await screen.findByText('Your current access does not include role management.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create a role' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Find a person')).not.toBeInTheDocument();
  });
});
