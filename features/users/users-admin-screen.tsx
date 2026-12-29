'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { ValidatedInput } from '../../components/validated-input';
import { TimezoneSelect } from '../../components/timezone-select';

import { Feedback, PageHeader } from '../../components/page-surface';

import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { AdminLocalNav } from '../../components/admin-local-nav';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { CreateUserDto, DeactivateUserDto, OrgTreeResponse, UpdateUserDto, UserResponse } from '../../lib/api/generated/types.gen';
import { loadOrgTree } from '../org/api/org';
import { ApiError } from '../../lib/api/http';
import { ActionIcon } from '../../components/action-icon';
import { SearchField } from '../../components/search-field';
import { Button } from '../../components/button';
import { Drawer } from '../../components/overlay';
import { DeactivateDialog } from './deactivate-dialog';
import { applyUserImport, createUser, deactivateUser, downloadUserImportTemplate, dryRunUserImport, listUsers, reactivateUser, resendInvitation, updateUser, userImportErrorReport, userKeys } from './api/users';

type UserForm = { item?: UserResponse };
type ImportResult = Awaited<ReturnType<typeof dryRunUserImport>>;
type RowNote = { id: string; tone: 'status' | 'error'; text: string };
type UserAction = { kind: 'create'; input: CreateUserDto } | { kind: 'update'; id: string; input: UpdateUserDto } | { kind: 'deactivate'; id: string; input: DeactivateUserDto } | { kind: 'reactivate'; id: string } | { kind: 'invite'; id: string };

const columns = 'lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_8rem_auto] lg:items-center lg:gap-3';

function ManagerSelect({ person }: { person?: UserResponse }) {
  const t = useTranslations('UsersAdmin');
  const [value, setValue] = useState(person?.manager?.id ?? '');
  const managers = useInfiniteQuery({
    queryKey: [...userKeys.all, 'manager-options'],
    initialPageParam: '',
    queryFn: ({ pageParam }) => listUsers({ status: 'ACTIVE', ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: page => page.nextCursor,
    retry: false,
  });
  const options = new Map<string, string>();
  // Keep the stored assignment even if it is outside the loaded pages or access scope.
  if (person?.manager) options.set(person.manager.id, person.manager.name);
  for (const page of managers.data?.pages ?? []) {
    for (const candidate of page.items) {
      if (candidate.status !== 'ACTIVE' || candidate.id === person?.id) continue;
      const detail = candidate.employeeCode || candidate.email;
      options.set(candidate.id, detail ? candidate.name + ' (' + detail + ')' : candidate.name);
    }
  }

  return <fieldset className="mt-5">
    <legend className="text-sm font-semibold">{t('reporting')}</legend>
    <label className="mt-3 block text-sm font-semibold" htmlFor="person-manager">{t('manager')}</label>
    <select id="person-manager" name="managerId" className="mt-1 form-control w-full" value={value} onChange={event => setValue(event.target.value)}>
      <option value="">{t('noManager')}</option>
      {Array.from(options, ([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
    {managers.isFetching && <p role="status" className="mt-2 text-sm">{t('loadingManagers')}</p>}
    {managers.isError && <p role="alert" className="mt-2 text-sm">{t('managerError')}</p>}
    {(managers.isError || managers.hasNextPage) && <Button type="button" disabled={managers.isFetching}
      onClick={() => { void (managers.hasNextPage ? managers.fetchNextPage() : managers.refetch()); }}>
      {t(managers.isError ? 'retryManagers' : 'moreManagers')}
    </Button>}
  </fieldset>;
}

export function UsersAdminScreen() {
  const nav = useTranslations('Navigation');
  const t = useTranslations('UsersAdmin');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<UserForm | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserResponse | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [fileError, setFileError] = useState('');
  const [importError, setImportError] = useState('');
  const [notice, setNotice] = useState('');
  const [blocker, setBlocker] = useState('');
  const [rowNote, setRowNote] = useState<RowNote | null>(null);
  const filters = useMemo(() => ({ ...(query.trim() ? { q: query.trim() } : {}), ...(status ? { status } : {}) }), [query, status]);
  const usersQuery = useQuery({ queryKey: userKeys.list(filters), queryFn: () => listUsers(filters) });
  const users = usersQuery.data?.items ?? [];
  const orgQuery = useQuery({ queryKey: ['org', 'tree'], queryFn: loadOrgTree, enabled: Boolean(form) || Boolean(deactivateTarget), retry: false });
  const activeUsersQuery = useQuery({ queryKey: [...userKeys.all, 'active-reassignment-candidates'], queryFn: () => listUsers({ status: 'ACTIVE' }), enabled: Boolean(deactivateTarget), retry: false });
  const placementOptions = useMemo(() => placementOptionsFrom(orgQuery.data), [orgQuery.data]);
  const selected = form?.item;
  const fullProfile = !selected || selected.view === 'full';

  function safeError(cause: unknown) {
    if (!(cause instanceof ApiError)) return t('requestError');
    const base = cause.status === 403 ? t('permissionDenied') : cause.status === 409 ? t('conflict') : t('requestError');
    const detail = cause.problem?.detail;
    return detail && detail !== base ? `${base} ${detail}` : base;
  }
  async function refresh() { await queryClient.invalidateQueries({ queryKey: userKeys.all }); }
  function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const optional = (key: string) => String(data.get(key) ?? '').trim() || null;
    const common = {
      name: String(data.get('name') ?? '').trim(),
      employeeCode: optional('employeeCode'),
      phone: optional('phone'),
      locale: String(data.get('locale') ?? 'en') as 'en' | 'hi',
      timezone: optional('timezone'),
      siteId: optional('siteId'),
      departmentId: optional('departmentId'),
      teamId: optional('teamId'),
      managerId: optional('managerId'),
    };
    setBlocker(''); setNotice(''); setRowNote(null);
    if (selected?.view === 'limited') {
      const patch = {
        name: common.name,
        ...(common.siteId !== selected.site?.id ? { siteId: common.siteId } : {}),
        ...(common.teamId !== selected.team?.id ? { teamId: common.teamId } : {}),
      };
      mutation.mutate({ kind: 'update', id: selected.id, input: patch as UpdateUserDto });
      return;
    }
    if (selected) {
      const patch = {
        name: common.name,
        employeeCode: common.employeeCode,
        phone: common.phone,
        locale: common.locale,
        timezone: common.timezone,
        ...(common.siteId !== selected.site?.id ? { siteId: common.siteId } : {}),
        ...(common.departmentId !== selected.department?.id ? { departmentId: common.departmentId } : {}),
        ...(common.teamId !== selected.team?.id ? { teamId: common.teamId } : {}),
        ...(common.managerId !== (selected.manager?.id ?? null) ? { managerId: common.managerId } : {}),
      };
      mutation.mutate({ kind: 'update', id: selected.id, input: patch as UpdateUserDto });
    } else mutation.mutate({ kind: 'create', input: { ...common, email: String(data.get('email') ?? '').trim() } as CreateUserDto });
  }
  const mutation = useFormMutation({
    mutationFn: async (action: UserAction) => {
      if (action.kind === 'create') return createUser(action.input);
      if (action.kind === 'update') return updateUser(action.id, action.input);
      if (action.kind === 'deactivate') return deactivateUser(action.id, action.input);
      if (action.kind === 'reactivate') return reactivateUser(action.id);
      if (action.kind === 'invite') { await resendInvitation(action.id); return undefined; }
      return undefined;
    },
    onSuccess: async (_result, action) => {
      setBlocker('');
      setForm(null);
      setDeactivateTarget(null);
      if (action.kind === 'create') setNotice(t('created'));
      else setRowNote({ id: action.id, tone: 'status', text: t(action.kind === 'update' ? 'saved' : action.kind === 'deactivate' ? 'deactivated' : action.kind === 'reactivate' ? 'reactivated' : 'invitationSent') });
      await refresh();
    },
    onError: (cause, action) => {
      setNotice('');
      const message = safeError(cause);
      if (action.kind === 'create' || action.kind === 'update' || action.kind === 'deactivate') setBlocker(message);
      else setRowNote({ id: action.id, tone: 'error', text: message });
    },
  });
  const importMutation = useFormMutation({
    mutationFn: async () => {
      if (!importFile) throw new Error(t('chooseFile'));
      return dryRunUserImport(importFile);
    },
    onSuccess: (result) => { setImportResult(result); setImportError(''); },
    onError: (cause) => { setImportError(cause instanceof Error ? cause.message : t('requestError')); },
  });
  const applyMutation = useFormMutation({
    mutationFn: async () => {
      if (!importFile || !importResult?.planId) throw new Error(t('runDryRunFirst'));
      return applyUserImport(importFile, importResult.planId);
    },
    onSuccess: async (result) => { setImportResult(null); setImportFile(null); setNotice(t('importApplied', { count: result.createdCount })); setImportError(''); await refresh(); },
    onError: (cause) => setImportError(cause instanceof Error ? cause.message : t('requestError')),
  });
  const planReady = Boolean(importResult && importResult.errors.length === 0 && importResult.planId);

  function download(content: string, filename: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fetchAndDownloadErrorReport() {
    if (!importFile) return;
    try { download(await userImportErrorReport(importFile), 'users-import-errors.csv'); setImportError(t('reportReady')); }
    catch { setImportError(t('requestError')); }
  }

  function openInvite() { setForm({}); setBlocker(''); setNotice(''); }
  function placement(person: UserResponse) {
    const parts = [person.site?.name, person.view === 'full' ? person.department?.name : undefined, person.team?.name].filter(Boolean);
    return parts.length ? parts.join(' · ') : '—';
  }
  function expiry(value: string | null) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return t('planExpires', { when: format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' }) });
  }

  return <section aria-labelledby="users-title">
    <PageHeader id="users-title" title={t('title')} description={t('description')} navigation={<AdminLocalNav current="people" />} />
    {notice && <Feedback className="mt-4">{notice}</Feedback>}
    <div className="people-filters">
      <SearchField label={t('search')} value={query} onChange={setQuery} maxLength={100} />
      <label className="block text-sm font-semibold">{t('status')}<select value={status} onChange={(event) => setStatus(event.target.value)} className="form-control mt-1 w-full font-normal lg:min-w-40"><option value="">{t('allStatuses')}</option><option value="INVITED">{t('invited')}</option><option value="ACTIVE">{t('active')}</option><option value="DEACTIVATED">{t('deactivatedStatus')}</option></select></label>
      <Button variant="primary" onClick={openInvite}><ActionIcon name="invite" inline />{t('invite')}</Button>
    </div>
    <div className="mt-5" role="table" aria-label={t('title')}>
      <div className={`hidden border-b border-rule px-1 py-2 text-xs font-semibold text-ink-muted lg:grid ${columns}`} role="row">
        <span role="columnheader">{t('name')}</span>
        <span role="columnheader">{t('placement')}</span>
        <span role="columnheader">{t('status')}</span>
        <span role="columnheader">{t('actions')}</span>
      </div>
      {users.map((person) => <div key={person.id} role="row" className={`border-b border-rule py-3 ${columns}`}>
        <Field label={t('name')}><span className="font-semibold">{person.name}</span>{person.view === 'full' && person.email ? <span className="block text-sm text-ink-muted">{person.email}</span> : person.view === 'limited' ? <span className="block text-sm text-ink-muted">{t('limited')}</span> : null}</Field>
        <Field label={t('placement')}><span className="text-sm">{placement(person)}</span></Field>
        <Field label={t('status')}><span className="text-sm">{t(person.status === 'INVITED' ? 'invited' : person.status === 'ACTIVE' ? 'active' : 'deactivatedStatus')}</span></Field>
        <div className="mt-2 lg:mt-0" role="cell">
          <span className="text-xs font-semibold text-ink-muted lg:sr-only">{t('actions')}</span>
          <div className="mt-1 flex flex-wrap gap-2 lg:mt-0 lg:justify-end">
            <Button onClick={() => { setForm({ item: person }); setBlocker(''); }}>{t('edit')}</Button>
            {person.status === 'INVITED' && person.view === 'full' && <Button disabled={mutation.isPending} onClick={() => mutation.mutate({ kind: 'invite', id: person.id })}>{t('resend')}</Button>}
            {person.status === 'DEACTIVATED' ? <Button disabled={mutation.isPending} onClick={() => mutation.mutate({ kind: 'reactivate', id: person.id })}>{t('reactivate')}</Button> : <Button variant="danger" disabled={mutation.isPending} onClick={() => { setBlocker(''); setNotice(''); setDeactivateTarget(person); }}>{t('deactivate')}</Button>}
          </div>
          {rowNote?.id === person.id && <Feedback tone={rowNote.tone === 'error' ? 'error' : 'status'} className="mt-2">{rowNote.text}</Feedback>}
        </div>
      </div>)}
    </div>
    {usersQuery.isLoading && <Feedback className="mt-4">{t('loading')}</Feedback>}
    {usersQuery.isError && <Feedback tone="error" className="mt-4">{safeError(usersQuery.error)}</Feedback>}
    {!usersQuery.isLoading && users.length === 0 && <Feedback tone="empty" className="mt-4">{t('empty')}</Feedback>}
    {usersQuery.data?.nextCursor && <button type="button" className="min-h-11 py-3 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-signal" onClick={async () => { try { const cursor = usersQuery.data?.nextCursor; if (!cursor) return; const page = await listUsers({ ...filters, cursor }); queryClient.setQueryData(userKeys.list(filters), { items: [...users, ...page.items], nextCursor: page.nextCursor }); } catch { setNotice(''); setRowNote(null); setBlocker(t('requestError')); } }}>{t('moreResults')}</button>}
    <section className="mt-10 border-t border-rule pt-6" aria-labelledby="import-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="import-title" className="section-title">{t('importTitle')}</h2><p className="mt-2 max-w-[70ch] text-sm text-ink-muted">{t('importHint')}</p></div>
      </div>
      <div className="mt-5"><h3 className="text-sm font-semibold">{t('stepUpload')}</h3><div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"><label className="block min-w-0 max-w-[var(--field-id)] flex-1 text-sm font-semibold">{t('csvFile')}<input type="file" accept=".csv,text/csv" disabled={importMutation.isPending || applyMutation.isPending}
        aria-invalid={fileError ? true : undefined} aria-describedby={fileError ? 'csv-file-error' : undefined}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0] ?? null;
          const oversized = file && file.size > 2 * 1024 * 1024;
          setFileError(oversized ? t('csvTooLarge') : '');
          setImportFile(oversized ? null : file);
          setImportResult(null);
          setImportError('');
        }} className="mt-2 block h-11 w-full cursor-pointer border border-rule bg-paper text-sm font-normal text-ink file:me-3 file:h-full file:cursor-pointer file:border-0 file:border-e file:border-rule file:bg-surface file:px-4 file:font-semibold file:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" />
        {fileError && <span role="alert" id="csv-file-error" className="field-error">{fileError}</span>}
      </label><Button onClick={async () => { try { download(await downloadUserImportTemplate(), 'users-import-template.csv'); } catch { setImportError(t('requestError')); } }}>{t('downloadTemplate')}</Button></div></div>
      <div className="mt-5"><h3 className="text-sm font-semibold">{t('stepCheck')}</h3><Button className="mt-3" disabled={!importFile || importMutation.isPending || applyMutation.isPending} onClick={() => importMutation.mutate()}>{t(importMutation.isPending ? 'checkingFile' : 'dryRun')}</Button></div>
      <div className="mt-5"><h3 className="text-sm font-semibold">{t('stepReview')}</h3>
        {importError && <Feedback tone="error" className="mt-3">{importError}</Feedback>}
        {!importResult && <p className="mt-2 text-sm text-ink-muted">{t('awaitingReview')}</p>}
        {importResult?.errors.length ? <div className="mt-3"><p className="text-sm text-flagged">{t('invalidRowsBlockApply')}</p><Button className="mt-2" onClick={fetchAndDownloadErrorReport}>{t('downloadErrors')}</Button><ul className="mt-3 divide-y divide-rule">{importResult.errors.map((row, index) => <li key={`${row.row}-${row.column}-${index}`} className="py-2 text-sm"><span className="font-semibold">{t('rowColumn', { row: row.row, column: row.column })}</span>: {row.message}</li>)}</ul></div> : null}
        {importResult && <div className="mt-3"><h4 className="font-semibold">{t('dryRunSummary', { rows: importResult.rowCount })}</h4>{expiry(importResult.planExpiresAt) && <p className="mt-1 text-sm text-ink-muted">{expiry(importResult.planExpiresAt)}</p>}{importResult.errors.length === 0 && <p className="mt-2 text-sm text-ink-muted">{t('validRows', { count: importResult.plan.length })}</p>}</div>}
      </div>
      <div className="mt-5"><h3 className="text-sm font-semibold">{t('stepApply')}</h3>{planReady && <Button variant="primary" className="mt-3" disabled={applyMutation.isPending} onClick={() => applyMutation.mutate()}>{t(applyMutation.isPending ? 'applying' : 'applyImport')}</Button>}</div>
    </section>
    {deactivateTarget && <DeactivateDialog person={deactivateTarget} t={t} problem={blocker} candidates={(activeUsersQuery.data?.items ?? []).filter((person) => person.view === 'full' && person.status === 'ACTIVE').map((person) => ({ id: person.id, name: person.name }))} onCancel={() => { setDeactivateTarget(null); setBlocker(''); }} onConfirm={(input) => mutation.mutate({ kind: 'deactivate', id: deactivateTarget.id, input })} pending={mutation.isPending} />}
    {form && <Drawer titleId="user-form-title" onClose={() => { if (!mutation.isPending) { setForm(null); setBlocker(''); } }} pending={mutation.isPending}>
      <form onSubmit={submitUser}>
        <h2 id="user-form-title" className="font-display text-section font-semibold">{selected ? t('editTitle') : t('inviteTitle')}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t('formHint')}</p>
        {blocker && <Feedback tone="error" className="mt-3">{blocker}</Feedback>}
        {orgQuery.isLoading && <p role="status" className="mt-3 text-sm text-ink-muted">{t('placementLoading')}</p>}
        {orgQuery.isError && <p role="alert" className="mt-3 text-sm text-flagged">{t('placementLoadError')}</p>}
        <fieldset className="mt-5"><legend className="text-sm font-semibold">{t('identity')}</legend><div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">{t('name')}<ValidatedInput name="name" required maxLength={200} defaultValue={selected?.name ?? ''} className="mt-1 form-control w-full font-normal" /></label>
          {fullProfile && <label className="text-sm font-semibold">{t('email')}<ValidatedInput name="email" type="email" required disabled={Boolean(selected)} defaultValue={selected?.email ?? ''} className="mt-1 form-control w-full font-normal" /></label>}
          {fullProfile && <label className="text-sm font-semibold">{t('phone')}<ValidatedInput name="phone" type="tel" pattern="[+][1-9][0-9]{1,14}" defaultValue={selected?.phone ?? ''} className="mt-1 form-control w-full font-normal" /></label>}
          {fullProfile && <label className="text-sm font-semibold">{t('locale')}<select name="locale" defaultValue={selected?.locale ?? 'en'} className="mt-1 form-control w-full font-normal"><option value="en">{nav('english')}</option><option value="hi">{nav('hindi')}</option></select></label>}
        </div></fieldset>
        <fieldset className="mt-5"><legend className="text-sm font-semibold">{t('employment')}</legend><div className="mt-3 grid gap-4 sm:grid-cols-2">
          {fullProfile && <label className="text-sm font-semibold">{t('employeeCode')}<input name="employeeCode" defaultValue={selected?.employeeCode ?? ''} className="mt-1 form-control w-full font-normal" /></label>}
          {fullProfile && <label className="text-sm font-semibold">{t('timezone')}<TimezoneSelect initial={selected ? selected.timezone ?? null : undefined} inheritLabel={t('timezoneHint')} className="mt-1 form-control w-full font-normal" /></label>}
          {(['siteId', 'departmentId', 'teamId'] as const).filter((field) => fullProfile || field !== 'departmentId').map((field) => {
            const kind = field.replace('Id', '') as 'site' | 'department' | 'team';
            const options = placementOptions[kind];
            const current = selected?.[kind]?.id ?? '';
            return <label key={field} className="text-sm font-semibold">{t(field)}<select key={`${field}-${orgQuery.isSuccess ? 'ready' : 'pending'}`} name={field} defaultValue={current} disabled={orgQuery.isLoading || (orgQuery.isError && !current)} className="mt-1 form-control w-full font-normal"><option value="">{t('noPlacement')}</option>{!options.some((option) => option.id === current) && current && <option value={current}>{t('currentPlacement')}</option>}{options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>;
          })}
        </div></fieldset>
        {fullProfile && <ManagerSelect key={selected?.id} person={selected} />}
        <div className="mt-6 flex justify-end gap-2"><Button disabled={mutation.isPending} onClick={() => { setForm(null); setBlocker(''); }}>{t('cancel')}</Button><Button type="submit" variant="primary" disabled={mutation.isPending}>{t(mutation.isPending ? 'saving' : 'save')}</Button></div>
      </form>
    </Drawer>}
  </section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0" role="cell"><span className="text-xs font-semibold text-ink-muted lg:sr-only">{label}</span><div className="mt-1 lg:mt-0">{children}</div></div>;
}

function placementOptionsFrom(tree: OrgTreeResponse | undefined) {
  if (!tree) return { site: [], department: [], team: [] };
  const departments: Array<{ id: string; name: string }> = [];
  const teams: Array<{ id: string; name: string }> = [];
  const visit = (nodes: OrgTreeResponse['departments']) => nodes.forEach((node) => { departments.push({ id: node.id, name: node.name }); teams.push(...node.teams.map((team) => ({ id: team.id, name: team.name }))); visit(node.departments); });
  visit(tree.departments);
  const treeTeams = tree.teams.map((team) => ({ id: team.id, name: team.name }));
  const allTeams = [...treeTeams, ...teams];
  return { site: [...tree.sites, ...tree.legalEntities.flatMap((entity) => entity.sites)].filter((site, index, all) => all.findIndex((candidate) => candidate.id === site.id) === index), department: departments, team: allTeams.filter((team, index) => allTeams.findIndex((candidate) => candidate.id === team.id) === index) };
}
