'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { TimezoneSelect } from '../../components/timezone-select';

import { Feedback, PageHeader } from '../../components/page-surface';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AdminLocalNav } from '../../components/admin-local-nav';
import type { CreateDepartmentDto, CreateLegalEntityDto, CreateSiteDto, CreateTeamDto, DepartmentResponse, DirectoryPageResponse, LegalEntityResponse, SiteResponse, TeamResponse, TenantSettingsResponse, UpdateDepartmentDto, UpdateLegalEntityDto, UpdateSiteDto, UpdateTeamDto } from '../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../lib/api/http';
import { Button } from '../../components/button';
import { UnitDisclosure } from './org-tree';
import { createDepartment, createLegalEntity, createSite, createTeam, deactivateDepartment, deactivateLegalEntity, deactivateSite, deactivateTeam, listDepartments, listLegalEntities, listSites, listTeams, orgKeys, updateDepartment, updateLegalEntity, updateSite, updateTeam } from './api/org';

type Kind = 'legal-entity' | 'site' | 'department' | 'team';
type Selection = { mode: 'edit'; kind: Kind; id: string } | { mode: 'create'; kind: Kind; parentId: string | null };
type OrgNode = { kind: Kind; id: string; name: string; meta: string; children: OrgNode[] };
const blockerKeys: Record<string, string> = { sites: 'sites', departments: 'departments', teams: 'teams', 'active-users': 'activeUsers', geofences: 'geofences', holidays: 'holidays', 'role-assignments': 'roleAssignments', 'shift-assignments': 'shiftAssignments' };
const detailKeys: Record<Kind, 'legalEntities' | 'sites' | 'departments' | 'teams'> = { 'legal-entity': 'legalEntities', site: 'sites', department: 'departments', team: 'teams' };

function explain(error: unknown, t: ReturnType<typeof useTranslations<'OrgAdmin'>>) {
  if (!(error instanceof ApiError)) return t('requestError');
  const type = error.problem?.type ?? '';
  const base = error.status === 403 ? t('permissionDenied') : type.includes('site-timezone-locked') ? t('timezoneLocked') : type.includes('org-name-taken') ? t('nameTaken') : error.status === 409 ? t('conflict') : t('requestError');
  const detail = error.problem?.detail;
  return detail && detail !== base ? `${base} ${detail}` : base;
}

function findNode(nodes: OrgNode[], id: string): OrgNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = findNode(node.children, id);
    if (child) return child;
  }
  return null;
}

function ancestorTrail(nodes: OrgNode[], id: string, path: OrgNode[] = []): OrgNode[] | null {
  for (const node of nodes) {
    const next = [...path, node];
    if (node.id === id) return next;
    const child = ancestorTrail(node.children, id, next);
    if (child) return child;
  }
  return null;
}

function buildNodes(entities: LegalEntityResponse[], sites: SiteResponse[], departments: DepartmentResponse[], teams: TeamResponse[], t: ReturnType<typeof useTranslations<'OrgAdmin'>>): OrgNode[] {
  const sitesUnder = (entityId: string | null) => sites.filter((site) => (site.legalEntityId ?? null) === entityId).map((site) => ({ kind: 'site' as const, id: site.id, name: site.name, meta: site.timezone, children: [] }));
  const teamsUnder = (departmentId: string | null) => teams.filter((team) => (team.departmentId ?? null) === departmentId).map((team) => ({ kind: 'team' as const, id: team.id, name: team.name, meta: t('tree.team'), children: [] }));
  const seen = new Set<string>();
  function departmentNode(department: DepartmentResponse): OrgNode {
    seen.add(department.id);
    return {
      kind: 'department',
      id: department.id,
      name: department.name,
      meta: t('tree.department'),
      children: [...departments.filter((child) => child.parentId === department.id && !seen.has(child.id)).map(departmentNode), ...teamsUnder(department.id)],
    };
  }
  const roots = departments.filter((department) => !department.parentId || !departments.some((parent) => parent.id === department.parentId));
  const departmentNodes = roots.map(departmentNode);
  for (const department of departments) if (!seen.has(department.id)) departmentNodes.push(departmentNode(department));
  return [
    ...entities.map((entity) => ({ kind: 'legal-entity' as const, id: entity.id, name: entity.name, meta: t('tree.legalEntity'), children: sitesUnder(entity.id) })),
    ...sitesUnder(null),
    ...departmentNodes,
    ...teamsUnder(null),
  ];
}

export function OrgAdminScreen() {
  const t = useTranslations('OrgAdmin');
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [heldName, setHeldName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [blockers, setBlockers] = useState<Array<{ kind: string; count: number }> | null>(null);
  const [phone, setPhone] = useState(false);
  const workspaceQuery = useQuery({ queryKey: ['admin', 'tenant-settings', 'workspace-name'], queryFn: () => apiRequest<TenantSettingsResponse>('/api/v1/admin/tenant-settings'), retry: false });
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
  const nodes = useMemo(() => buildNodes(entitiesQuery.data?.items ?? [], sitesQuery.data?.items ?? [], departmentsQuery.data?.items ?? [], teamsQuery.data?.items ?? [], t), [entitiesQuery.data, sitesQuery.data, departmentsQuery.data, teamsQuery.data, t]);
  const isLoading = entitiesQuery.isLoading || sitesQuery.isLoading || departmentsQuery.isLoading || teamsQuery.isLoading;
  const loadError = entitiesQuery.error ?? sitesQuery.error ?? departmentsQuery.error ?? teamsQuery.error;
  const selectedId = selection?.mode === 'edit' ? selection.id : null;
  const selectedNode = selectedId ? findNode(nodes, selectedId) : null;
  const trail = selectedId ? ancestorTrail(nodes, selectedId) ?? [] : selection?.mode === 'create' && selection.parentId ? ancestorTrail(nodes, selection.parentId) ?? [] : [];
  const currentSite = selection?.mode === 'edit' && selection.kind === 'site' ? sites.find((site) => site.id === selection.id) : undefined;
  const currentDepartment = selection?.mode === 'edit' && selection.kind === 'department' ? departments.find((department) => department.id === selection.id) : undefined;
  const currentTeam = selection?.mode === 'edit' && selection.kind === 'team' ? teams.find((team) => team.id === selection.id) : undefined;
  const currentName = selection?.mode === 'edit' ? (entities.find((entity) => entity.id === selection.id)?.name ?? currentSite?.name ?? currentDepartment?.name ?? currentTeam?.name ?? heldName) : '';

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia('(max-width: 639px)');
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  async function refresh() { await queryClient.invalidateQueries({ queryKey: orgKeys.all }); }
  function openCreate(kind: Kind, parentId: string | null) { setError(''); setNotice(''); setBlockers(null); setSelection({ mode: 'create', kind, parentId }); }
  function openEdit(node: OrgNode) { setError(''); setNotice(''); setBlockers(null); setHeldName(node.name); setSelection({ mode: 'edit', kind: node.kind, id: node.id }); }

  const saveMutation = useFormMutation({
    mutationFn: async ({ state, values }: { state: Selection; values: FormData }) => {
      const name = String(values.get('name') ?? '').trim();
      if (state.kind === 'legal-entity') {
        const input = { name } satisfies UpdateLegalEntityDto;
        return state.mode === 'edit' ? updateLegalEntity(state.id, input) : createLegalEntity(input satisfies CreateLegalEntityDto);
      }
      if (state.kind === 'site') {
        const timezone = String(values.get('timezone') ?? '').trim();
        const address = String(values.get('address') ?? '').trim() || null;
        const legalEntityId = String(values.get('legalEntityId') ?? '') || null;
        if (state.mode === 'edit') {
          const current = sites.find((site) => site.id === state.id);
          const input: UpdateSiteDto = { name, address, legalEntityId, ...(timezone !== current?.timezone ? { timezone } : {}) };
          return updateSite(state.id, input);
        }
        return createSite({ name, timezone, address, legalEntityId } satisfies CreateSiteDto);
      }
      if (state.kind === 'department') {
        const parentId = String(values.get('parentId') ?? '') || null;
        const input = { name, parentId } satisfies UpdateDepartmentDto;
        return state.mode === 'edit' ? updateDepartment(state.id, input) : createDepartment(input satisfies CreateDepartmentDto);
      }
      const input = { name, departmentId: String(values.get('departmentId') ?? '') || null, managerId: String(values.get('managerId') ?? '') || null } satisfies UpdateTeamDto;
      return state.mode === 'edit' ? updateTeam(state.id, input) : createTeam(input satisfies CreateTeamDto);
    },
    onSuccess: async (result, { state }) => {
      setError('');
      setNotice(t('saved'));
      setHeldName(result.name);
      setSelection({ mode: 'edit', kind: state.kind, id: result.id });
      await refresh();
    },
    onError: (cause) => { setNotice(''); setError(explain(cause, t)); },
  });

  const deactivateMutation = useFormMutation({
    mutationFn: ({ kind, id }: { kind: Kind; id: string; parent: OrgNode | null }) => kind === 'legal-entity' ? deactivateLegalEntity(id) : kind === 'site' ? deactivateSite(id) : kind === 'department' ? deactivateDepartment(id) : deactivateTeam(id),
    onSuccess: async (_result, { parent }) => {
      setBlockers(null);
      setError('');
      setNotice(t('deactivated'));
      setSelection(parent ? { mode: 'edit', kind: parent.kind, id: parent.id } : null);
      await refresh();
    },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 409 && cause.problem?.type?.includes('org-unit-in-use') && Array.isArray(cause.problem.blockers)) setBlockers(cause.problem.blockers);
      setNotice('');
      setError(explain(cause, t));
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selection) saveMutation.mutate({ state: selection, values: new FormData(event.currentTarget) });
  }
  function deactivateSelected() {
    if (selection?.mode !== 'edit') return;
    const parent = ancestorTrail(nodes, selection.id)?.slice(0, -1).at(-1) ?? null;
    setBlockers(null);
    setError('');
    deactivateMutation.mutate({ kind: selection.kind, id: selection.id, parent });
  }

  const editorTitle = selection ? t(`${detailKeys[selection.kind]}.${selection.mode === 'create' ? 'createTitle' : 'updateTitle'}`) : '';
  const parentDefault = selection?.mode === 'create' ? selection.parentId ?? '' : selection?.kind === 'site' ? currentSite?.legalEntityId ?? '' : selection?.kind === 'department' ? currentDepartment?.parentId ?? '' : currentTeam?.departmentId ?? '';
  const phoneChildren = phone && selectedNode ? selectedNode.children : [];

  return (
    <section aria-labelledby="org-admin-title">
      <PageHeader id="org-admin-title" title={t('title')} description={`${workspaceQuery.data?.name ?? t('workspaceFallback')}. ${t('description')}`} navigation={<AdminLocalNav current="organization" />} />
      <p className="mt-3 text-xs text-ink-muted">{t('activeOnly')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => openCreate('legal-entity', null)}>{t('addLegalEntity')}</Button>
        <Button onClick={() => openCreate('site', null)}>{t('addSite')}</Button>
        <Button onClick={() => openCreate('department', null)}>{t('addDepartment')}</Button>
        <Button onClick={() => openCreate('team', null)}>{t('addTeam')}</Button>
      </div>
      {notice && <Feedback className="mt-4">{notice}</Feedback>}
      {loadError && <Feedback tone="error" className="mt-4">{explain(loadError, t)}</Feedback>}
      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] lg:items-start lg:gap-8">
        <div className={selection && phone ? 'hidden' : undefined}>
          {isLoading ? <Feedback>{t('loading')}</Feedback> : nodes.length === 0 ? <Feedback tone="empty">{t('tree.empty')}</Feedback> : <Hierarchy nodes={nodes} selectedId={selectedId} onSelect={openEdit} />}
        </div>
        <div className="mt-8 lg:mt-0">
          {phoneChildren.length > 0 && (
            <div className="mb-5">
              <h2 className="text-sm font-semibold">{t('children', { name: selectedNode?.name ?? '' })}</h2>
              <ul className="mt-2 border-y border-rule">
                {phoneChildren.map((child) => <li key={child.id}><button type="button" onClick={() => openEdit(child)} className="flex min-h-11 w-full items-center gap-3 px-1 text-start focus-visible:outline-2 focus-visible:outline-signal"><span className="font-semibold">{child.name}</span><span className="text-xs text-ink-muted">{child.meta}</span></button></li>)}
              </ul>
            </div>
          )}
          {!selection ? <Feedback tone="empty">{t('selectPrompt')}</Feedback> : (
            <form onSubmit={submit} key={`${selection.mode}-${selection.kind}-${selection.mode === 'edit' ? selection.id : selection.parentId ?? 'root'}`}>
              {trail.length > 0 && (
                <nav aria-label={t('trail')} className="flex flex-wrap items-center gap-2 text-sm">
                  {trail.map((node, index) => index < trail.length - 1 || selection.mode === 'create' ? <button key={node.id} type="button" onClick={() => openEdit(node)} className="min-h-11 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-signal">{node.name}</button> : <span key={node.id} className="font-semibold">{node.name}</span>)}
                </nav>
              )}
              <h2 id="org-form-title" className="section-title mt-3">{editorTitle}</h2>
              <p className="mt-2 text-sm text-ink-muted">{t('formHint')}</p>
              {error && <Feedback tone="error" className="mt-3">{error}</Feedback>}
              <label className="mt-5 block text-sm font-semibold">{t('name')}<input name="name" required maxLength={120} defaultValue={selection.mode === 'edit' ? currentName : ''} className="mt-2 form-control w-full font-normal" /></label>
              {selection.kind === 'site' && <>
                <label className="mt-4 block text-sm font-semibold">{t('sites.timezone')}<TimezoneSelect initial={currentSite?.timezone} /></label>
                <p className="mt-2 text-sm text-ink-muted">{t('timezoneHint')}</p>
                <label className="mt-4 block text-sm font-semibold">{t('sites.address')}<input name="address" defaultValue={currentSite?.address ?? ''} className="mt-2 form-control w-full font-normal" /></label>
                <label className="mt-4 block text-sm font-semibold">{t('sites.legalEntity')}<select name="legalEntityId" defaultValue={parentDefault} className="mt-2 form-control w-full font-normal"><option value="">{t('none')}</option>{entities.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}</select></label>
              </>}
              {selection.kind === 'department' && <label className="mt-4 block text-sm font-semibold">{t('departments.parent')}<select name="parentId" defaultValue={parentDefault} className="mt-2 form-control w-full font-normal"><option value="">{t('none')}</option>{departments.filter((department) => department.id !== selectedId).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>}
              {selection.kind === 'team' && <>
                <label className="mt-4 block text-sm font-semibold">{t('teams.department')}<select name="departmentId" defaultValue={parentDefault} className="mt-2 form-control w-full font-normal"><option value="">{t('none')}</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
                <label className="mt-4 block text-sm font-semibold">{t('teams.manager')}<select name="managerId" defaultValue={currentTeam?.managerId ?? ''} className="mt-2 form-control w-full font-normal"><option value="">{t('none')}</option>{managers.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
              </>}
              {selection.mode === 'edit' && selectedNode && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {selection.kind === 'legal-entity' && <Button onClick={() => openCreate('site', selection.id)}>{t('addSiteUnder', { name: selectedNode.name })}</Button>}
                  {selection.kind === 'department' && <Button onClick={() => openCreate('department', selection.id)}>{t('addDepartmentUnder', { name: selectedNode.name })}</Button>}
                  {selection.kind === 'department' && <Button onClick={() => openCreate('team', selection.id)}>{t('addTeamUnder', { name: selectedNode.name })}</Button>}
                </div>
              )}
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                {selection.mode === 'edit' && <Button variant="danger" onClick={deactivateSelected} disabled={deactivateMutation.isPending}>{t('deactivateAction')}</Button>}
                <Button onClick={() => { setSelection(null); setError(''); }}>{t('cancel')}</Button>
                <Button variant="primary" type="submit" disabled={saveMutation.isPending}>{t(saveMutation.isPending ? 'saving' : 'save')}</Button>
              </div>
            </form>
          )}
        </div>
      </div>
      {blockers && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="blockers-title" className="w-full max-w-lg border border-rule bg-paper p-5 sm:p-7">
            <h2 id="blockers-title" className="section-title">{t('deactivate.blockersTitle')}</h2>
            <p className="mt-2 text-sm text-ink-muted">{t('deactivate.blockersHint')}</p>
            <ul className="mt-4 list-disc ps-6">{blockers.map((blocker) => { const key = blockerKeys[blocker.kind] ?? 'unknown'; return <li key={blocker.kind}>{t(`deactivate.${key}_${blocker.count === 1 ? 'one' : 'other'}`, { count: blocker.count })}</li>; })}</ul>
            <div className="mt-5 flex justify-end"><Button onClick={() => setBlockers(null)}>{t('close')}</Button></div>
          </section>
        </div>
      )}
    </section>
  );
}

function Hierarchy({ nodes, selectedId, onSelect }: { nodes: OrgNode[]; selectedId: string | null; onSelect: (node: OrgNode) => void }) {
  return (
    <ul className="border-y border-rule">
      {nodes.map((node) => <HierarchyNode key={node.id} node={node} selectedId={selectedId} onSelect={onSelect} />)}
    </ul>
  );
}

function HierarchyNode({ node, selectedId, onSelect }: { node: OrgNode; selectedId: string | null; onSelect: (node: OrgNode) => void }) {
  const t = useTranslations('OrgAdmin');
  const label = <span className="flex min-w-0 flex-1 items-baseline gap-3"><span className="font-semibold [overflow-wrap:anywhere]">{node.name}</span><span className="text-xs text-ink-muted">{node.meta}</span></span>;
  if (node.children.length === 0) {
    return <li><button type="button" aria-current={node.id === selectedId ? 'true' : undefined} onClick={() => onSelect(node)} className={`flex min-h-11 w-full items-center px-1 py-2 text-start focus-visible:outline-2 focus-visible:outline-signal ${node.id === selectedId ? 'bg-primary-subtle' : ''}`}>{label}</button></li>;
  }
  return (
    <li>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <UnitDisclosure label={label} selected={node.id === selectedId}>
            <Hierarchy nodes={node.children} selectedId={selectedId} onSelect={onSelect} />
          </UnitDisclosure>
        </div>
        <Button className="mt-1 shrink-0" onClick={() => onSelect(node)}>{t('editName', { name: node.name })}</Button>
      </div>
    </li>
  );
}
