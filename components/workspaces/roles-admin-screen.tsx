'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CreateRoleDto, RoleResponse, RoleScope } from '../../lib/api/generated/types.gen';
import type { Permission } from '../../features/admin/api/roles';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import {
  createAssignment,
  createRole,
  listAssignments,
  listPermissions,
  listRoles,
  listScopeTargets,
  removeAssignment,
  roleKeys,
  ROLE_SCOPES,
  searchDirectory,
  updateRole,
} from '../../features/admin/api/roles';

type Target = { id: string; name: string };

function displayError(cause: unknown, t: ReturnType<typeof useTranslations<'RolesAdmin'>>) {
  if (cause instanceof ApiError && cause.status === 403) return t('permissionDenied');
  if (cause instanceof ApiError && cause.status === 409) return t('conflict');
  return t('requestError');
}

export function RolesAdminScreen({ onBack }: { onBack?: () => void }) {
  const t = useTranslations('RolesAdmin');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const deferredUserSearch = useDeferredValue(userSearch);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [assignmentRoleId, setAssignmentRoleId] = useState('');
  const [assignmentScope, setAssignmentScope] = useState<RoleScope>('TENANT');
  const [assignmentScopeId, setAssignmentScopeId] = useState('');
  const [notice, setNotice] = useState('');

  const rolesQuery = useQuery({ queryKey: roleKeys.all, queryFn: listRoles });
  const permissionsQuery = useQuery({ queryKey: roleKeys.permissions, queryFn: listPermissions });
  const directoryQuery = useQuery({
    queryKey: roleKeys.directory(deferredUserSearch),
    queryFn: () => searchDirectory(deferredUserSearch),
  });
  const assignmentsQuery = useQuery({
    queryKey: roleKeys.assignments(selectedUserId || null),
    queryFn: () => listAssignments(selectedUserId),
    enabled: Boolean(selectedUserId),
  });
  const needsOrgTarget = ['LEGAL_ENTITY', 'SITE', 'DEPARTMENT', 'TEAM'].includes(assignmentScope);
  const targetsQuery = useQuery({
    queryKey: roleKeys.orgTargets,
    queryFn: listScopeTargets,
    enabled: needsOrgTarget,
  });

  const roles = rolesQuery.data ?? [];
  const selectablePeople = directoryQuery.data?.items ?? [];
  const selectedRole = roles.find((role) => role.id === selectedRoleId) ?? null;
  const isCreating = editing && selectedRoleId === null;
  const targets = useMemo((): Target[] => {
    const data = targetsQuery.data;
    if (!data) return [];
    switch (assignmentScope) {
      case 'LEGAL_ENTITY': return data.legalEntities.map(({ id, name }) => ({ id, name }));
      case 'SITE': return data.sites.map(({ id, name }) => ({ id, name }));
      case 'DEPARTMENT': return data.departments.map(({ id, name }) => ({ id, name }));
      case 'TEAM': return data.teams.map(({ id, name }) => ({ id, name }));
      default: return [];
    }
  }, [assignmentScope, targetsQuery.data]);

  const refreshRoles = async () => {
    await queryClient.invalidateQueries({ queryKey: roleKeys.all });
    await queryClient.invalidateQueries({ queryKey: roleKeys.assignments(selectedUserId || null) });
  };

  const saveRole = useMutation({
    mutationFn: async () => {
      const input = { name: roleName.trim(), description: roleDescription.trim() || null, permissions: selectedPermissions };
      if (isCreating) return createRole(input as CreateRoleDto);
      if (!selectedRole) throw new Error('No role selected');
      return updateRole(selectedRole.id, input as CreateRoleDto);
    },
    onSuccess: async (role) => {
      setNotice(t('saved'));
      setSelectedRoleId(role.id);
      setEditing(false);
      await refreshRoles();
    },
    onError: (cause) => setNotice(displayError(cause, t)),
  });

  const addAssignment = useMutation({
    mutationFn: () => createAssignment({
      userId: selectedUserId,
      roleId: assignmentRoleId,
      scope: assignmentScope,
      ...(needsOrgTarget ? { scopeId: assignmentScopeId } : {}),
    }),
    onSuccess: async () => {
      setNotice(t('assignmentAdded'));
      setAssignmentRoleId('');
      await queryClient.invalidateQueries({ queryKey: roleKeys.assignments(selectedUserId) });
    },
    onError: (cause) => setNotice(displayError(cause, t)),
  });

  const deleteAssignment = useMutation({
    mutationFn: removeAssignment,
    onSuccess: async () => {
      setNotice(t('assignmentRemoved'));
      await queryClient.invalidateQueries({ queryKey: roleKeys.assignments(selectedUserId) });
    },
    onError: (cause) => setNotice(displayError(cause, t)),
  });

  const errorText = (cause: unknown) => displayError(cause, t);
  const startCreate = () => {
    setNotice('');
    setSelectedRoleId(null);
    setEditing(true);
    setRoleName('');
    setRoleDescription('');
    setSelectedPermissions([]);
  };
  const startEdit = (role: RoleResponse) => {
    setNotice('');
    setSelectedRoleId(role.id);
    setEditing(true);
    setRoleName(role.name);
    setRoleDescription(role.description ?? '');
    setSelectedPermissions([...role.permissions]);
  };

  function targetName(scope: RoleScope, scopeId: string | null) {
    if (!scopeId) return t(`scope_${scope}` as 'scope_TENANT');
    return targetsQuery.data?.[scope === 'LEGAL_ENTITY' ? 'legalEntities' : scope === 'SITE' ? 'sites' : scope === 'DEPARTMENT' ? 'departments' : 'teams']
      .find((target) => target.id === scopeId)?.name ?? scopeId;
  }

  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="roles-admin-title">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
        <div>
          <button type="button" onClick={() => onBack ? onBack() : router.push('/')} className="mb-3 min-h-11 text-sm font-semibold underline underline-offset-4">{t('backToAdmin')}</button>
          <h1 id="roles-admin-title" className="font-display text-title font-bold">{t('title')}</h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-6 text-ink-muted">{t('intro')}</p>
        </div>
        <Button type="button" variant="primary" onClick={startCreate}>{t('createRole')}</Button>
      </div>

      {notice && <p role="status" className="mt-4 border-s-2 border-ink bg-surface p-3 text-sm">{notice}</p>}
      {rolesQuery.isError && <p role="alert" className="mt-4 text-sm text-flagged">{errorText(rolesQuery.error)}</p>}
      {permissionsQuery.isError && <p role="alert" className="mt-4 text-sm text-flagged">{errorText(permissionsQuery.error)}</p>}

      <div className="mt-6 grid gap-7 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.6fr)]">
        <section aria-labelledby="role-register-title">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-2">
            <h2 id="role-register-title" className="font-display text-section font-semibold">{t('roleRegister')}</h2>
            <span className="text-sm tabular-nums text-ink-muted">{roles.length}</span>
          </div>
          {rolesQuery.isLoading ? <p className="py-4 text-sm text-ink-muted">{t('loading')}</p> : roles.length === 0 ? <p className="py-4 text-sm text-ink-muted">{t('noRoles')}</p> : (
            <ul className="divide-y divide-rule border-b border-rule">
              {roles.map((role) => (
                <li key={role.id}>
                  <button type="button" onClick={() => { setNotice(''); setEditing(false); setSelectedRoleId(role.id); }} aria-current={role.id === selectedRoleId ? 'true' : undefined} className={`min-h-16 w-full px-3 py-3 text-start ${role.id === selectedRoleId ? 'border-s-2 border-signal bg-surface' : 'hover:bg-surface'}`}>
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{role.name}</span>
                      <span className="shrink-0 text-xs text-ink-muted">{role.isSystem ? t('systemRole') : t('customRole')}</span>
                    </span>
                    <span className="mt-1 block text-sm text-ink-muted">{role.description || t('noDescription')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="role-detail-title" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-2">
            <h2 id="role-detail-title" className="font-display text-section font-semibold">{isCreating ? t('newRole') : selectedRole?.name ?? t('selectRole')}</h2>
            {selectedRole && !selectedRole.isSystem && !editing && <Button type="button" onClick={() => startEdit(selectedRole)}>{t('editRole')}</Button>}
          </div>

          {isCreating || (selectedRole && editing) ? (
            <form onSubmit={(event) => { event.preventDefault(); saveRole.mutate(); }} className="mt-4 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold">{t('roleName')}
                  <input required maxLength={100} value={roleName} onChange={(event) => setRoleName(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal" />
                </label>
                <label className="block text-sm font-semibold">{t('roleDescription')}
                  <input maxLength={500} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal" />
                </label>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">{t('permissions')}</legend>
                <p className="mt-1 text-sm text-ink-muted">{t('permissionHint')}</p>
                {permissionsQuery.data && <ul className="mt-3 grid gap-x-5 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
                  {permissionsQuery.data.permissions.map((permission) => (
                    <li key={permission}>
                      <label className="flex min-h-11 items-center gap-3 border-b border-rule py-2 text-sm">
                        <input type="checkbox" checked={selectedPermissions.includes(permission)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission] : current.filter((entry) => entry !== permission))} className="size-5 accent-ink" />
                        <span>{permission}</span>
                      </label>
                    </li>
                  ))}
                </ul>}
              </fieldset>
              {saveRole.isError && <p role="alert" className="text-sm text-flagged">{errorText(saveRole.error)}</p>}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" variant="primary" disabled={saveRole.isPending || !roleName.trim()}>{saveRole.isPending ? t('saving') : t('saveRole')}</Button>
                <Button type="button" onClick={() => { setEditing(false); if (isCreating) setSelectedRoleId(null); }}>{t('cancel')}</Button>
              </div>
            </form>
          ) : selectedRole ? (
            <>
              <p className="mt-3 text-sm leading-6 text-ink-muted">{selectedRole.isSystem ? t('systemRoleNote') : t('customRoleNote')}</p>
              <h3 className="mt-5 border-b border-rule pb-2 text-sm font-semibold">{t('grantedPermissions')}</h3>
              {selectedRole.permissions.length ? <ul className="mt-2 flex flex-wrap gap-2">{selectedRole.permissions.map((permission) => <li key={permission} className="border border-rule bg-surface px-2 py-1 text-sm">{permission}</li>)}</ul> : <p className="mt-2 text-sm text-ink-muted">{t('noPermissions')}</p>}
              <p className="mt-5 max-w-[70ch] text-sm leading-6 text-ink-muted">{t('scopeNote')}</p>
            </>
          ) : <p className="py-5 text-sm text-ink-muted">{t('selectRoleHint')}</p>}
        </section>
      </div>

      <section className="mt-9 border-t-2 border-ink pt-5" aria-labelledby="assignments-title">
        <h2 id="assignments-title" className="font-display text-section font-semibold">{t('assignments')}</h2>
        <p className="mt-2 max-w-[70ch] text-sm leading-6 text-ink-muted">{t('assignmentHint')}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(14rem,1fr)_minmax(12rem,1fr)]">
          <label className="block text-sm font-semibold">{t('findPerson')}
            <input type="search" value={userSearch} onChange={(event) => { setUserSearch(event.target.value); setSelectedUserId(''); }} placeholder={t('searchPeople')} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal" />
          </label>
          <label className="block text-sm font-semibold">{t('person')}
            <select value={selectedUserId} onChange={(event) => { setSelectedUserId(event.target.value); setNotice(''); }} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal">
              <option value="">{t('choosePerson')}</option>
              {(selectablePeople).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
        </div>
        {directoryQuery.isError && <p role="alert" className="mt-3 text-sm text-flagged">{errorText(directoryQuery.error)}</p>}

        {selectedUserId && <>
          <form onSubmit={(event) => { event.preventDefault(); addAssignment.mutate(); }} className="mt-5 grid gap-3 border-y border-rule py-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_1fr_auto] xl:items-end">
            <label className="block text-sm font-semibold">{t('role')}
              <select required value={assignmentRoleId} onChange={(event) => setAssignmentRoleId(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal">
                <option value="">{t('chooseRole')}</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">{t('scope')}
              <select value={assignmentScope} onChange={(event) => { setAssignmentScope(event.target.value as RoleScope); setAssignmentScopeId(''); }} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal">
                {ROLE_SCOPES.map((scope) => <option key={scope} value={scope}>{t(`scope_${scope}` as 'scope_TENANT')}</option>)}
              </select>
            </label>
            {needsOrgTarget && <label className="block text-sm font-semibold">{t('scopeTarget')}
              <select required value={assignmentScopeId} onChange={(event) => setAssignmentScopeId(event.target.value)} disabled={targetsQuery.isLoading || targetsQuery.isError || targets.length === 0} className="mt-2 h-11 w-full border border-rule bg-surface px-3 font-normal disabled:opacity-60">
                <option value="">{targetsQuery.isLoading ? t('loadingTargets') : t('chooseTarget')}</option>
                {targets.map((target) => <option key={target.id} value={target.id}>{target.name}</option>)}
              </select>
            </label>}
            <div className="text-sm text-ink-muted xl:pb-3">{t('scopeMeaning')}</div>
            <Button type="submit" variant="primary" disabled={addAssignment.isPending || !assignmentRoleId || (needsOrgTarget && !assignmentScopeId)}>{addAssignment.isPending ? t('adding') : t('addAssignment')}</Button>
          </form>
          {targetsQuery.isError && needsOrgTarget && <p role="alert" className="mt-3 text-sm text-flagged">{t('targetsUnavailable')}</p>}
          {addAssignment.isError && <p role="alert" className="mt-3 text-sm text-flagged">{errorText(addAssignment.error)}</p>}

          <h3 className="mt-5 text-sm font-semibold">{t('currentAssignments')}</h3>
          {assignmentsQuery.isLoading ? <p className="mt-2 text-sm text-ink-muted">{t('loading')}</p> : assignmentsQuery.isError ? <p role="alert" className="mt-2 text-sm text-flagged">{errorText(assignmentsQuery.error)}</p> : assignmentsQuery.data?.length ? (
            <ul className="mt-2 divide-y divide-rule border-y border-rule">
              {assignmentsQuery.data.map((assignment) => <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><span className="font-semibold">{assignment.role.name}</span><span className="ms-3 text-sm text-ink-muted">{targetName(assignment.scope, assignment.scopeId)}</span></span>
                <Button type="button" disabled={deleteAssignment.isPending} onClick={() => { setNotice(''); deleteAssignment.mutate(assignment.id); }}>{t('removeAssignment')}</Button>
              </li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-ink-muted">{t('noAssignments')}</p>}
        </>}
      </section>
    </section>
  );
}
