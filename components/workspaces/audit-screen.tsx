'use client';

import { ActionIcon } from '../action-icon';
import { Button, IconButton } from '../button';
import { AdminLocalNav } from '../admin-local-nav';
import { Feedback, PageHeader, TableFrame } from '../page-surface';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { ApiError } from '../../lib/api/http';
import { auditFiltersValid, auditKeys, getAuditExport, listAudit, listAuditExports, requestAuditExport, type AuditFilters, type AuditRecord } from '../../features/audit/api/audit';

const emptyFilters: AuditFilters = {};

export function AuditScreen() {
  const t = useTranslations('Audit');
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AuditFilters>(emptyFilters);
  const [cursor, setCursor] = useState<string>();
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const valid = auditFiltersValid(filters);
  const page = useQuery({ queryKey: auditKeys.list(filters, cursor), queryFn: () => listAudit(filters, cursor), enabled: valid, refetchOnWindowFocus: false });
  const exports = useQuery({ queryKey: auditKeys.exports, queryFn: listAuditExports, refetchOnWindowFocus: false });
  const exportMutation = useMutation({ mutationFn: () => requestAuditExport(filters), onSuccess: async () => { setProblem(''); setNotice(t('exportQueued')); await queryClient.invalidateQueries({ queryKey: auditKeys.exports }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });

  useEffect(() => {
    if (!exports.data?.some((item) => item.status === 'QUEUED' || item.status === 'RUNNING')) return;
    const timer = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: auditKeys.exports }), 3000);
    return () => window.clearTimeout(timer);
  }, [exports.data, queryClient]);

  function updateFilter(key: keyof AuditFilters, value: string) {
    setCursor(undefined);
    setFilters((current) => ({ ...current, [key]: value || undefined }));
    setNotice('');
    setProblem('');
  }

  function clearFilters() {
    setCursor(undefined);
    setFilters(emptyFilters);
    setNotice('');
    setProblem('');
  }

  return <div aria-labelledby="audit-title">
    <PageHeader id="audit-title" title={t('title')} description={t('description')} navigation={<AdminLocalNav current="audit" />} />
    <section aria-labelledby="filters-title" className="border-b border-rule py-5"><h2 id="filters-title" className="section-title">{t('filters')}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Filter label={t('from')} value={filters.from ?? ''} onChange={(value) => updateFilter('from', value)} type="date" />
      <Filter label={t('to')} value={filters.to ?? ''} onChange={(value) => updateFilter('to', value)} type="date" />
      <Filter label={t('actorId')} value={filters.actorId ?? ''} onChange={(value) => updateFilter('actorId', value)} />
      <label className="text-sm font-semibold">{t('actorType')}<select value={filters.actorType ?? ''} onChange={(event) => updateFilter('actorType', event.target.value)} className="mt-2 form-control w-full font-normal"><option value="">{t('allActors')}</option><option value="USER">{t('user')}</option><option value="SYSTEM">{t('system')}</option><option value="API_KEY">{t('apiKey')}</option></select></label>
      <Filter label={t('action')} value={filters.action ?? ''} onChange={(value) => updateFilter('action', value)} />
      <Filter label={t('entityType')} value={filters.entityType ?? ''} onChange={(value) => updateFilter('entityType', value)} />
      <Filter label={t('entityId')} value={filters.entityId ?? ''} onChange={(value) => updateFilter('entityId', value)} />
    </div><div className="mt-4 flex flex-wrap items-center gap-3"><Button onClick={clearFilters}>{t('clear')}</Button>{!valid && <p role="alert" className="border-s-2 border-flagged ps-3 text-sm text-flagged">{t('invalidRange')}</p>}</div></section>
    {page.isPending && <Feedback className="mt-4">{t('loading')}</Feedback>}
    {page.isError && <Feedback tone="error" className="mt-5">{errorMessage(page.error, t('requestError'))}</Feedback>}
    {page.data && <><AuditTable records={page.data.items} t={t} /><nav aria-label={t('pagination')} className="mt-4 flex justify-end">{page.data.nextCursor && <IconButton aria-label={t('next')} onClick={() => setCursor(page.data?.nextCursor ?? undefined)}><ActionIcon name="next" /></IconButton>}</nav></>}
    {page.data && !page.data.items.length && <Feedback tone="empty" className="mt-4">{t('empty')}</Feedback>}
    <AuditExports t={t} items={exports.data ?? []} onExport={() => exportMutation.mutate()} busy={exportMutation.isPending} />
    {(notice || problem) && <Feedback tone={problem ? 'error' : 'status'} className="mt-6">{problem || notice}</Feedback>}
  </div>;
}

function Filter({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: 'text' | 'date' }) { return <label className="text-sm font-semibold">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 form-control w-full font-normal" /></label>; }

function AuditTable({ records, t }: { records: AuditRecord[]; t: ReturnType<typeof useTranslations<'Audit'>> }) {
  const locale = useLocale();
  const formatDate = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  return <TableFrame className="mt-6" label={t('title')}><table className="w-full min-w-[850px] border-collapse text-sm"><caption className="sr-only">{t('title')}</caption><thead className="sticky top-0 bg-surface"><tr className="border-b border-rule text-ink-muted"><th scope="col" className="px-3 py-3 text-start font-medium">{t('when')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('actor')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('action')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('entity')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('details')}</th></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="border-b border-rule last:border-0 align-top"><td className="whitespace-nowrap px-3 py-3 tabular-nums"><time dateTime={record.createdAt}>{formatDate(record.createdAt)}</time></td><td className="px-3 py-3">{record.actorType}{record.actorId ? <span className="block text-xs text-ink-muted">{record.actorId}</span> : null}</td><td className="px-3 py-3 font-semibold">{record.action}</td><td className="px-3 py-3">{record.entityType}<span className="block text-xs text-ink-muted">{record.entityId}</span></td><td className="max-w-sm px-3 py-3 text-xs text-ink-muted"><details><summary className="min-h-11 cursor-pointer py-3 font-semibold text-secondary">{t('viewChanges')}</summary><dl className="space-y-2 break-words"><div><dt className="font-semibold">{t('before')}</dt><dd><code className="whitespace-pre-wrap">{JSON.stringify(record.before) ?? t('noValue')}</code></dd></div><div><dt className="font-semibold">{t('after')}</dt><dd><code className="whitespace-pre-wrap">{JSON.stringify(record.after) ?? t('noValue')}</code></dd></div></dl></details></td></tr>)}</tbody></table></TableFrame>;
}

function AuditExports({ t, items, onExport, busy }: { t: ReturnType<typeof useTranslations<'Audit'>>; items: Array<{ id: string; status: string; createdAt?: string }>; onExport: () => void; busy: boolean }) {
  return <section aria-labelledby="audit-exports-title" className="mt-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="audit-exports-title" className="section-title">{t('exports')}</h2><p className="mt-1 text-sm text-ink-muted">{t('exportHint')}</p></div><Button onClick={onExport} disabled={busy}><ActionIcon name="download" inline />{busy ? t('exporting') : t('exportCsv')}</Button></div><ul className="mt-4 ruled-list">{items.map((item) => <AuditExportRow key={item.id} item={item} t={t} />)}{!items.length && <li className="py-4 text-sm text-ink-muted">{t('noExports')}</li>}</ul></section>;
}

function AuditExportRow({ item, t }: { item: { id: string; status: string; createdAt?: string }; t: ReturnType<typeof useTranslations<'Audit'>> }) {
  const locale = useLocale();
  const detail = useQuery({ queryKey: auditKeys.export(item.id), queryFn: () => getAuditExport(item.id), refetchInterval: item.status === 'QUEUED' || item.status === 'RUNNING' ? 3000 : false });
  const current = detail.data ?? item;
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="font-semibold">{t('csv')}</span><span className="ms-2 text-ink-muted">{current.status}</span>{item.createdAt && <time dateTime={item.createdAt} className="ms-2 text-xs text-ink-muted">{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.createdAt))}</time>}</span>{current.status === 'READY' && detail.data?.url ? <a href={detail.data.url} className="min-h-11 border border-rule px-3 py-2 font-semibold hover:bg-surface">{t('download')}</a> : <span className="text-ink-muted">{current.status === 'FAILED' ? t('exportFailed') : t('processing')}</span>}</li>;
}

function errorMessage(error: unknown, fallback: string) { return error instanceof ApiError ? error.message : fallback; }
