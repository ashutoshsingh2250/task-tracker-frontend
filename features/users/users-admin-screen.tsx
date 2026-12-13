'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import type { CreateUserDto, DeactivateUserDto, OrgTreeResponse, UpdateUserDto, UserResponse } from '../../lib/api/generated/types.gen';
import { loadOrgTree } from '../org/api/org';
import { ApiError } from '../../lib/api/http';
import { Button } from '../../components/button';
import { DeactivateDialog } from './deactivate-dialog';
import { applyUserImport, createUser, deactivateUser, downloadUserImportTemplate, dryRunUserImport, listUsers, reactivateUser, resendInvitation, updateUser, userImportErrorReport, userKeys } from './api/users';

type UserForm = { item?: UserResponse };
type ImportResult = Awaited<ReturnType<typeof dryRunUserImport>>;

export function UsersAdminScreen() {
  const t = useTranslations('UsersAdmin');
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<UserForm | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserResponse | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const filters = useMemo(() => ({ ...(query.trim() ? { q: query.trim() } : {}), ...(status ? { status } : {}) }), [query, status]);
  const usersQuery = useQuery({ queryKey: userKeys.list(filters), queryFn: () => listUsers(filters) });
  const users = usersQuery.data?.items ?? [];
  const orgQuery = useQuery({ queryKey: ['org', 'tree'], queryFn: loadOrgTree, enabled: Boolean(form) || Boolean(deactivateTarget), retry: false });
  const activeUsersQuery = useQuery({ queryKey: [...userKeys.all, 'active-reassignment-candidates'], queryFn: () => listUsers({ status: 'ACTIVE' }), enabled: Boolean(deactivateTarget), retry: false });
  const placementOptions = useMemo(() => {
    const tree = orgQuery.data;
    if (!tree) return { site: [], department: [], team: [] };
    const departments: Array<{ id: string; name: string }> = [];
    const teams: Array<{ id: string; name: string }> = [];
    const visit = (nodes: OrgTreeResponse['departments']) => nodes.forEach((node) => { departments.push({ id: node.id, name: node.name }); teams.push(...node.teams.map((team) => ({ id: team.id, name: team.name }))); visit(node.departments); });
    visit(tree.departments);
    const treeTeams = tree.teams.map((team) => ({ id: team.id, name: team.name }));
    const allTeams = [...treeTeams, ...teams];
    return { site: [...tree.sites, ...tree.legalEntities.flatMap((entity) => entity.sites)].filter((site, index, all) => all.findIndex((candidate) => candidate.id === site.id) === index), department: departments, team: allTeams.filter((team, index) => allTeams.findIndex((candidate) => candidate.id === team.id) === index) };
  }, [orgQuery.data]);
  const selected = form?.item;

  function safeError(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 403) return t('permissionDenied');
    if (cause instanceof ApiError && cause.status === 409) return t('conflict');
    return t('requestError');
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
    setError(''); setNotice('');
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
        ...(common.managerId !== selected.manager?.id ? { managerId: common.managerId } : {}),
      };
      mutation.mutate({ kind: 'update', id: selected.id, input: patch as UpdateUserDto });
    } else mutation.mutate({ kind: 'create', input: { ...common, email: String(data.get('email') ?? '').trim() } as CreateUserDto });
  }
  const mutation = useMutation({
    mutationFn: async (action: { kind: 'create'; input: CreateUserDto } | { kind: 'update'; id: string; input: UpdateUserDto } | { kind: 'deactivate'; id: string; input: DeactivateUserDto } | { kind: 'reactivate'; id: string } | { kind: 'invite'; id: string }) => {
      if (action.kind === 'create') return createUser(action.input);
      if (action.kind === 'update') return updateUser(action.id, action.input);
      if (action.kind === 'deactivate') return deactivateUser(action.id, action.input);
      if (action.kind === 'reactivate') return reactivateUser(action.id);
      if (action.kind === 'invite') { await resendInvitation(action.id); return undefined; }
      return undefined;
    },
    onSuccess: async (_result, action) => {
      setForm(null); setDeactivateTarget(null); setError(''); setNotice(t(action.kind === 'create' ? 'created' : action.kind === 'update' ? 'saved' : action.kind === 'deactivate' ? 'deactivated' : action.kind === 'reactivate' ? 'reactivated' : 'invitationSent'));
      await refresh();
    },
    onError: (cause) => { setNotice(''); setError(safeError(cause)); },
  });
  const importMutation = useMutation({
    mutationFn: async () => {
      if (!importFile) throw new Error(t('chooseFile'));
      return dryRunUserImport(importFile);
    },
    onSuccess: (result) => { setImportResult(result); setImportError(''); },
    onError: (cause) => { setImportError(cause instanceof Error ? cause.message : t('requestError')); },
  });
  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!importFile || !importResult?.planId) throw new Error(t('runDryRunFirst'));
      return applyUserImport(importFile, importResult.planId);
    },
    onSuccess: async (result) => { setImportResult(null); setImportFile(null); setNotice(t('importApplied', { count: result.createdCount })); setImportError(''); await refresh(); },
    onError: (cause) => setImportError(cause instanceof Error ? cause.message : t('requestError')),
  });

  function download(content: string, filename: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fetchAndDownloadErrorReport() {
    if (!importFile) return;
    try { download(await userImportErrorReport(importFile), 'users-import-errors.csv'); setImportError(t('reportReady')); }
    catch { setImportError(t('requestError')); }
  }

  return <section className="px-4 py-6 text-ink sm:px-7" aria-labelledby="users-title">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5"><div><Link href="/" className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{t('backToAdmin')}</Link><h1 id="users-title" className="font-display text-title font-bold">{t('title')}</h1><p className="mt-2 max-w-[70ch] text-sm leading-6 text-ink-muted">{t('description')}</p></div><Button variant="primary" onClick={() => { setForm({}); setError(''); }}>{t('invite')}</Button></header>
    {error && <p role="alert" className="mt-3 border-s-2 border-flagged bg-surface px-3 py-2 text-sm text-flagged">{error}</p>}{notice && <p role="status" className="mt-3 text-sm text-ink-muted">{notice}</p>}
    <div className="mt-5 flex flex-wrap items-end gap-3"><label className="block text-sm font-semibold">{t('search')}<input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} className="mt-1 h-11 w-full min-w-60 border border-rule bg-paper px-3 font-normal" /></label><label className="block text-sm font-semibold">{t('status')}<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-11 min-w-40 border border-rule bg-paper px-3 font-normal"><option value="">{t('allStatuses')}</option><option value="INVITED">{t('invited')}</option><option value="ACTIVE">{t('active')}</option><option value="DEACTIVATED">{t('deactivatedStatus')}</option></select></label></div>
    <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[42rem] border-collapse text-start text-sm"><thead><tr className="border-y border-rule text-ink-muted"><th className="py-3 pe-4 text-start font-semibold">{t('name')}</th><th className="py-3 pe-4 text-start font-semibold">{t('email')}</th><th className="py-3 pe-4 text-start font-semibold">{t('employeeCode')}</th><th className="py-3 pe-4 text-start font-semibold">{t('status')}</th><th className="py-3 text-start font-semibold">{t('actions')}</th></tr></thead><tbody className="divide-y divide-rule">{users.map((person) => <tr key={person.id}><td className="py-3 pe-4"><span className="font-semibold">{person.name}</span>{person.site && <span className="block text-xs text-ink-muted">{person.site.name}</span>}</td><td className="py-3 pe-4">{person.email ?? t('limited')}</td><td className="py-3 pe-4">{person.employeeCode ?? '—'}</td><td className="py-3 pe-4">{t(person.status === 'INVITED' ? 'invited' : person.status === 'ACTIVE' ? 'active' : 'deactivatedStatus')}</td><td className="py-2"><div className="flex flex-wrap gap-1"><Button onClick={() => setForm({ item: person })}>{t('edit')}</Button>{person.status === 'INVITED' && person.view === 'full' && <Button disabled={mutation.isPending} onClick={() => mutation.mutate({ kind: 'invite', id: person.id })}>{t('resend')}</Button>}{person.status === 'DEACTIVATED' ? <Button disabled={mutation.isPending} onClick={() => mutation.mutate({ kind: 'reactivate', id: person.id })}>{t('reactivate')}</Button> : <Button variant="danger" disabled={mutation.isPending} onClick={() => { setError(''); setNotice(''); setDeactivateTarget(person); }}>{t('deactivate')}</Button>}</div></td></tr>)}</tbody></table>
      {usersQuery.isLoading && <p role="status" className="py-5 text-sm text-ink-muted">{t('loading')}</p>}{usersQuery.isError && <p role="alert" className="py-5 text-sm text-flagged">{safeError(usersQuery.error)}</p>}{!usersQuery.isLoading && users.length === 0 && <p className="border-b border-rule py-6 text-sm text-ink-muted">{t('empty')}</p>}{usersQuery.data?.nextCursor && <button type="button" className="min-h-11 py-3 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-signal" onClick={async () => { try { const cursor = usersQuery.data?.nextCursor; if (!cursor) return; const page = await listUsers({ ...filters, cursor }); queryClient.setQueryData(userKeys.list(filters), { items: [...users, ...page.items], nextCursor: page.nextCursor }); } catch { setError(t('requestError')); } }}>{t('moreResults')}</button>}</div>
    <section className="mt-10 border-t border-rule pt-6" aria-labelledby="import-title"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="import-title" className="font-display text-section font-semibold">{t('importTitle')}</h2><p className="mt-2 max-w-[70ch] text-sm text-ink-muted">{t('importHint')}</p></div><Button onClick={async () => { try { download(await downloadUserImportTemplate(), 'users-import-template.csv'); } catch { setImportError(t('requestError')); } }}>{t('downloadTemplate')}</Button></div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><label className="block min-w-0 flex-1 text-sm font-semibold">{t('csvFile')}<input type="file" accept=".csv,text/csv" onChange={(event) => { setImportFile(event.target.files?.[0] ?? null); setImportResult(null); setImportError(''); }} className="mt-2 block h-11 w-full cursor-pointer border border-rule bg-paper text-sm font-normal text-ink file:me-3 file:h-full file:cursor-pointer file:border-0 file:border-e file:border-rule file:bg-surface file:px-4 file:font-semibold file:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" /></label><Button className="w-full shrink-0 sm:w-auto" disabled={!importFile || importMutation.isPending || applyMutation.isPending} onClick={() => importMutation.mutate()}>{t(importMutation.isPending ? 'checkingFile' : 'dryRun')}</Button></div>
      {importError && <p role="alert" className="mt-3 text-sm text-flagged">{importError}</p>}
      {importResult?.errors.length ? <div className="mt-3 border-y border-flagged py-3"><p className="text-sm text-flagged">{t('invalidRowsBlockApply')}</p><Button className="mt-2" onClick={fetchAndDownloadErrorReport}>{t('downloadErrors')}</Button></div> : null}
      {importResult && <div className="mt-4 border-y border-rule py-4"><h3 className="font-semibold">{t('dryRunSummary', { rows: importResult.rowCount })}</h3>{importResult.errors.length > 0 ? <ul className="mt-3 divide-y divide-rule">{importResult.errors.map((row, index) => <li key={`${row.row}-${row.column}-${index}`} className="py-2 text-sm"><span className="font-semibold">{t('rowColumn', { row: row.row, column: row.column })}</span>: {row.message}</li>)}</ul> : <><p className="mt-2 text-sm text-ink-muted">{t('validRows', { count: importResult.plan.length })}</p><Button variant="primary" disabled={applyMutation.isPending} onClick={() => applyMutation.mutate()} className="mt-3">{t(applyMutation.isPending ? 'applying' : 'applyImport')}</Button></>}</div>}
    </section>
    {deactivateTarget && <DeactivateDialog person={deactivateTarget} t={t} candidates={(activeUsersQuery.data?.items ?? []).filter((person) => person.view === 'full' && person.status === 'ACTIVE').map((person) => ({ id: person.id, name: person.name }))} onCancel={() => setDeactivateTarget(null)} onConfirm={(input) => mutation.mutate({ kind: 'deactivate', id: deactivateTarget.id, input })} pending={mutation.isPending} />}
    {form && <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"><form role="dialog" aria-modal="true" aria-labelledby="user-form-title" onSubmit={submitUser} className="max-h-[90dvh] w-full max-w-2xl overflow-auto border border-rule bg-paper p-5 sm:p-7"><h2 id="user-form-title" className="font-display text-section font-semibold">{selected ? t('editTitle') : t('inviteTitle')}</h2>      {orgQuery.isLoading && <p role="status" className="text-sm text-ink-muted">{t('placementLoading')}</p>}
      {orgQuery.isError && <p role="alert" className="text-sm text-flagged">{t('placementLoadError')}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">{t('name')}<input name="name" required maxLength={200} defaultValue={selected?.name ?? ''} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
          <label className="text-sm font-semibold">{t('email')}<input name="email" type="email" required disabled={Boolean(selected)} defaultValue={selected?.email ?? ''} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
          <label className="text-sm font-semibold">{t('employeeCode')}<input name="employeeCode" defaultValue={selected?.employeeCode ?? ''} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
          <label className="text-sm font-semibold">{t('phone')}<input name="phone" type="tel" defaultValue={selected?.phone ?? ''} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
          <label className="text-sm font-semibold">{t('locale')}<select name="locale" defaultValue={selected?.locale ?? 'en'} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="en">English</option><option value="hi">हिन्दी</option></select></label>
          <label className="text-sm font-semibold">{t('timezone')}<input name="timezone" defaultValue={selected?.timezone ?? ''} placeholder={t('timezoneHint')} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
          {(['siteId', 'departmentId', 'teamId'] as const).map((field) => {
            const kind = field.replace('Id', '') as 'site' | 'department' | 'team';
            const options = placementOptions[kind];
            const current = selected?.[kind]?.id ?? '';
            return <label key={field} className="text-sm font-semibold">{t(field)}<select name={field} defaultValue={current} disabled={orgQuery.isLoading || (orgQuery.isError && !current)} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('noPlacement')}</option>{!options.some((option) => option.id === current) && current && <option value={current}>{t('currentPlacement')}</option>}{options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>;
          })}
          <label className="text-sm font-semibold">{t('managerId')}<input name="managerId" defaultValue={selected?.manager?.id ?? ''} placeholder={t('managerIdHint')} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
        </div><div className="mt-6 flex justify-end gap-2"><Button onClick={() => setForm(null)}>{t('cancel')}</Button><Button type="submit" variant="primary" disabled={mutation.isPending}>{t(mutation.isPending ? 'saving' : 'save')}</Button></div></form></div>}
  </section>;
}
