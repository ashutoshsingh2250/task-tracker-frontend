'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { CreateDepartmentDto, CreateLegalEntityDto, CreateSiteDto, CreateTeamDto, DepartmentResponse, DirectoryPageResponse, LegalEntityResponse, SiteResponse, TeamResponse, TenantSettingsResponse, UpdateDepartmentDto, UpdateLegalEntityDto, UpdateSiteDto, UpdateTeamDto } from '../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../lib/api/http';
import { Button } from '../../components/button';
import { OrgTreeView } from './org-tree';
import { createDepartment, createLegalEntity, createSite, createTeam, deactivateDepartment, deactivateLegalEntity, deactivateSite, deactivateTeam, listDepartments, listLegalEntities, listSites, listTeams, loadOrgTree, orgKeys, updateDepartment, updateLegalEntity, updateSite, updateTeam } from './api/org';

type Kind = 'legal-entity' | 'site' | 'department' | 'team';
type Unit = LegalEntityResponse | SiteResponse | DepartmentResponse | TeamResponse;
type FormState = { kind: Kind; item?: Unit };
const kinds: Kind[] = ['legal-entity', 'site', 'department', 'team'];
const titleKeys: Record<Kind, 'legalEntities.title' | 'sites.title' | 'departments.title' | 'teams.title'> = { 'legal-entity': 'legalEntities.title', site: 'sites.title', department: 'departments.title', team: 'teams.title' };
const detailKeys: Record<Kind, 'legalEntities' | 'sites' | 'departments' | 'teams'> = { 'legal-entity': 'legalEntities', site: 'sites', department: 'departments', team: 'teams' };
const blockerKeys: Record<string, string> = { sites: 'sites', departments: 'departments', teams: 'teams', 'active-users': 'activeUsers', geofences: 'geofences', holidays: 'holidays', 'role-assignments': 'roleAssignments' };

function errorMessage(error: unknown, t: ReturnType<typeof useTranslations<'OrgAdmin'>>) {
  if (error instanceof ApiError && error.status === 403) return t('permissionDenied');
  if (error instanceof ApiError && error.status === 409) return t('conflict');
  return t('requestError');
}
function getId(unit: Unit) { return unit.id; }
function getName(unit: Unit) { return unit.name; }
function getParent(unit: Unit, kind: Kind) {
  if (kind === 'site') return (unit as SiteResponse).legalEntityId ?? '';
  if (kind === 'department') return (unit as DepartmentResponse).parentId ?? '';
  if (kind === 'team') return (unit as TeamResponse).departmentId ?? '';
  return '';
}

export function OrgAdminScreen() {
  const t = useTranslations('OrgAdmin');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Kind | 'tree'>('tree');
  const workspaceQuery = useQuery({ queryKey: ['admin', 'tenant-settings', 'workspace-name'], queryFn: () => apiRequest<TenantSettingsResponse>('/api/v1/admin/tenant-settings'), retry: false });
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [blockers, setBlockers] = useState<Array<{ kind: string; count: number }> | null>(null);
  const [unitPendingDeactivation, setUnitPendingDeactivation] = useState<Unit | null>(null);
  const treeQuery = useQuery({ queryKey: orgKeys.tree, queryFn: loadOrgTree });
  const entitiesQuery = useQuery({ queryKey: orgKeys.legalEntities, queryFn: listLegalEntities });
  const sitesQuery = useQuery({ queryKey: orgKeys.sites(), queryFn: () => listSites() });
  const departmentsQuery = useQuery({ queryKey: orgKeys.departments(), queryFn: () => listDepartments() });
  const teamsQuery = useQuery({ queryKey: orgKeys.teams(), queryFn: () => listTeams() });
  const managersQuery = useQuery({ queryKey: ['org', 'managers'], queryFn: () => apiRequest<DirectoryPageResponse>('/api/v1/users/directory?limit=100') });
  const entities = entitiesQuery.data?.items ?? [];
  const sites = sitesQuery.data?.items ?? [];
  const departments = departmentsQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];
  const managers = managersQuery.data?.items ?? [];
  const allUnits: Record<Kind, Unit[]> = { 'legal-entity': entities, site: sites, department: departments, team: teams };
  const isLoading = entitiesQuery.isLoading || sitesQuery.isLoading || departmentsQuery.isLoading || teamsQuery.isLoading;
  async function refresh() { await queryClient.invalidateQueries({ queryKey: orgKeys.all }); }

  const saveMutation = useMutation({
    mutationFn: async ({ state, values }: { state: FormState; values: FormData }) => {
      const item = state.item;
      const name = String(values.get('name') ?? '').trim();
      if (!name) throw new Error('Name is required');
      if (state.kind === 'legal-entity') return item ? updateLegalEntity(item.id, { name } satisfies UpdateLegalEntityDto) : createLegalEntity({ name } satisfies CreateLegalEntityDto);
      if (state.kind === 'site') {
        const data = { name, timezone: String(values.get('timezone') ?? '').trim(), address: String(values.get('address') ?? '').trim() || null, legalEntityId: String(values.get('legalEntityId') ?? '') || null };
        return item ? updateSite(item.id, data satisfies UpdateSiteDto) : createSite(data satisfies CreateSiteDto);
      }
      if (state.kind === 'department') {
        const data = { name, parentId: String(values.get('parentId') ?? '') || null };
        return item ? updateDepartment(item.id, data satisfies UpdateDepartmentDto) : createDepartment(data satisfies CreateDepartmentDto);
      }
      const data = { name, departmentId: String(values.get('departmentId') ?? '') || null, managerId: String(values.get('managerId') ?? '') || null };
      return item ? updateTeam(item.id, data satisfies UpdateTeamDto) : createTeam(data satisfies CreateTeamDto);
    },
    onSuccess: async () => { setForm(null); setError(''); setNotice(t('saved')); await refresh(); },
    onError: (cause) => { setNotice(''); setError(errorMessage(cause, t)); },
  });

  const deactivateMutation = useMutation({
    mutationFn: ({ kind, id }: { kind: Kind; id: string }) => kind === 'legal-entity' ? deactivateLegalEntity(id) : kind === 'site' ? deactivateSite(id) : kind === 'department' ? deactivateDepartment(id) : deactivateTeam(id),
    onSuccess: async () => { setBlockers(null); setUnitPendingDeactivation(null); setError(''); setNotice(t('deactivated')); await refresh(); },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 409 && cause.problem?.type?.includes('org-unit-in-use')) {
        if (Array.isArray(cause.problem.blockers)) setBlockers(cause.problem.blockers);
      }
      setError(errorMessage(cause, t));
    },
  });

  function openForm(kind: Kind, item?: Unit) { setError(''); setNotice(''); setForm({ kind, item }); }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (form) saveMutation.mutate({ state: form, values: new FormData(event.currentTarget) }); }
  function askDeactivate(kind: Kind, item: Unit) {
    if (!window.confirm(t('confirmDeactivate', { name: getName(item) }))) return;
    setUnitPendingDeactivation(item); setBlockers(null); setError(''); deactivateMutation.mutate({ kind, id: getId(item) });
  }
  const items = tab === 'tree' ? [] : allUnits[tab];
  const tabLabels = ['tree', ...kinds] as const;
  const detailGroup = form ? detailKeys[form.kind] : 'legalEntities';
  const current = form?.item;
  const treeData = treeQuery.data;

  return (
    <section className="px-4 py-6 text-ink sm:px-7" aria-labelledby="org-admin-title">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5"><div><Link href="/" className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{t('backToAdmin')}</Link><p className="text-sm text-ink-muted">{workspaceQuery.data?.name ?? t('workspaceFallback')}</p><h1 id="org-admin-title" className="mt-1 font-display text-title font-bold">{t('title')}</h1><p className="mt-2 max-w-[70ch] text-sm leading-6 text-ink-muted">{t('description')}</p></div>{tab !== 'tree' && <Button variant="primary" onClick={() => openForm(tab)}>{t('createAction', { kind: t(titleKeys[tab]) })}</Button>}</header>
      <nav aria-label={t('sections')} className="mt-4 flex gap-2 overflow-x-auto border-b border-rule pb-3">{tabLabels.map((kind) => <button key={kind} type="button" aria-current={tab === kind ? 'page' : undefined} onClick={() => { setTab(kind); setError(''); setNotice(''); }} className={`min-h-11 shrink-0 border-b-2 px-3 text-sm focus-visible:outline-2 focus-visible:outline-signal ${tab === kind ? 'border-signal font-semibold' : 'border-transparent text-ink-muted'}`}>{kind === 'tree' ? t('tree.title') : t(titleKeys[kind])}</button>)}</nav>
      {tab !== 'tree' && <p className="mt-3 text-xs text-ink-muted">{t('activeOnly')}</p>}
      {error && <p role="alert" className="mt-3 border-s-2 border-flagged bg-surface px-3 py-2 text-sm text-flagged">{error}</p>}{notice && <p role="status" className="mt-3 text-sm text-ink-muted">{notice}</p>}
      <div className="mt-5">{tab === 'tree' ? treeQuery.isLoading ? <p role="status" className="py-5 text-sm text-ink-muted">{t('tree.loading')}</p> : treeQuery.isError ? <p role="alert" className="text-sm text-flagged">{t('requestError')}</p> : treeData ? <OrgTreeView data={treeData} /> : null : isLoading ? <p role="status" className="py-5 text-sm text-ink-muted">{t('loading')}</p> : <section aria-labelledby="org-list-title"><h2 id="org-list-title" className="font-display text-section font-semibold">{t(titleKeys[tab])}</h2>{items.length === 0 ? <p className="mt-4 border-y border-rule py-6 text-sm text-ink-muted">{t(tab === 'legal-entity' ? 'legalEntities.empty' : tab === 'site' ? 'sites.empty' : tab === 'department' ? 'departments.empty' : 'teams.empty')}</p> : <ul className="mt-4 divide-y divide-rule border-y border-rule">{items.map((item) => <li key={getId(item)} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{getName(item)}</p><p className="mt-1 text-xs text-ink-muted">{tab === 'site' ? `${(item as SiteResponse).timezone} · ${(item as SiteResponse).address ?? ''}` : getParent(item, tab) || t('topLevel')}</p></div><div className="flex gap-2"><Button onClick={() => openForm(tab, item)}>{t('edit')}</Button>{!('deletedAt' in item && item.deletedAt) && <Button variant="danger" onClick={() => askDeactivate(tab, item)} disabled={deactivateMutation.isPending}>{t('deactivateAction')}</Button>}</div></li>)}</ul>}</section>}</div>
      {form && <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setForm(null); }}><form role="dialog" aria-modal="true" aria-labelledby="org-form-title" onSubmit={submit} className="max-h-[90dvh] w-full max-w-xl overflow-auto border border-rule bg-paper p-5 sm:p-7"><h2 id="org-form-title" className="font-display text-section font-semibold">{t(`${detailGroup}.${current ? 'updateTitle' : 'createTitle'}`)}</h2><p className="mt-2 text-sm text-ink-muted">{t('formHint')}</p><label className="mt-5 block text-sm font-semibold">{t('name')}<input name="name" required maxLength={120} defaultValue={current?.name ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
        {form.kind === 'site' && <><label className="mt-4 block text-sm font-semibold">{t('sites.timezone')}<input name="timezone" required defaultValue={(current as SiteResponse | undefined)?.timezone ?? 'UTC'} placeholder="Asia/Kolkata" className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label><label className="mt-4 block text-sm font-semibold">{t('sites.address')}<input name="address" defaultValue={(current as SiteResponse | undefined)?.address ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label><label className="mt-4 block text-sm font-semibold">{t('sites.legalEntity')}<select name="legalEntityId" defaultValue={(current as SiteResponse | undefined)?.legalEntityId ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('none')}</option>{entities.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}</select></label></>}
        {form.kind === 'department' && <label className="mt-4 block text-sm font-semibold">{t('departments.parent')}<select name="parentId" defaultValue={(current as DepartmentResponse | undefined)?.parentId ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('none')}</option>{departments.filter((department) => department.id !== current?.id).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>}
        {form.kind === 'team' && <><label className="mt-4 block text-sm font-semibold">{t('teams.department')}<select name="departmentId" defaultValue={(current as TeamResponse | undefined)?.departmentId ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('none')}</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><label className="mt-4 block text-sm font-semibold">{t('teams.manager')}<select name="managerId" defaultValue={(current as TeamResponse | undefined)?.managerId ?? ''} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('none')}</option>{managers.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label></>}
        <div className="mt-6 flex justify-end gap-2"><Button onClick={() => setForm(null)}>{t('cancel')}</Button><Button variant="primary" type="submit" disabled={saveMutation.isPending}>{t(saveMutation.isPending ? 'saving' : 'save')}</Button></div></form></div>}
      {blockers && unitPendingDeactivation && <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"><section role="dialog" aria-modal="true" aria-labelledby="blockers-title" className="w-full max-w-lg border border-rule bg-paper p-5 sm:p-7"><h2 id="blockers-title" className="font-display text-section font-semibold">{t('deactivate.blockersTitle')}</h2><p className="mt-2 text-sm text-ink-muted">{t('deactivate.blockersHint')}</p><ul className="mt-4 list-disc ps-6">{blockers.map((blocker) => { const key = blockerKeys[blocker.kind] ?? 'unknown'; return <li key={blocker.kind}>{t(`deactivate.${key}_${blocker.count === 1 ? 'one' : 'other'}`, { count: blocker.count })}</li>; })}</ul><div className="mt-5 flex justify-end"><Button onClick={() => { setBlockers(null); setUnitPendingDeactivation(null); }}>{t('close')}</Button></div></section></div>}
    </section>
  );
}
