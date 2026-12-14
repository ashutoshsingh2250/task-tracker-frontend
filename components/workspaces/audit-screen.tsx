'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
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

  return <main className="mx-auto min-h-dvh max-w-7xl px-4 pb-16 pt-6 text-ink sm:px-7" aria-labelledby="audit-title">
    <header className="border-b border-rule pb-5"><h1 id="audit-title" className="font-display text-title font-bold">{t('title')}</h1><p className="mt-1 max-w-2xl text-sm text-ink-muted">{t('description')}</p></header>
    <section aria-labelledby="filters-title" className="border-b border-rule py-5"><h2 id="filters-title" className="font-display text-section font-semibold">{t('filters')}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Filter label={t('from')} value={filters.from ?? ''} onChange={(value) => updateFilter('from', value)} type="date" />
      <Filter label={t('to')} value={filters.to ?? ''} onChange={(value) => updateFilter('to', value)} type="date" />
      <Filter label={t('actorId')} value={filters.actorId ?? ''} onChange={(value) => updateFilter('actorId', value)} />
      <label className="text-sm font-semibold">{t('actorType')}<select value={filters.actorType ?? ''} onChange={(event) => updateFilter('actorType', event.target.value)} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal"><option value="">{t('allActors')}</option><option value="USER">{t('user')}</option><option value="SYSTEM">{t('system')}</option><option value="API_KEY">{t('apiKey')}</option></select></label>
      <Filter label={t('action')} value={filters.action ?? ''} onChange={(value) => updateFilter('action', value)} />
      <Filter label={t('entityType')} value={filters.entityType ?? ''} onChange={(value) => updateFilter('entityType', value)} />
      <Filter label={t('entityId')} value={filters.entityId ?? ''} onChange={(value) => updateFilter('entityId', value)} />
    </div><div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" onClick={clearFilters} className="min-h-11 border border-rule px-4 text-sm font-semibold hover:bg-surface">{t('clear')}</button>{!valid && <p role="alert" className="border-s-2 border-flagged ps-3 text-sm text-flagged">{t('invalidRange')}</p>}</div></section>
    {page.isPending && <p className="py-8 text-sm text-ink-muted">{t('loading')}</p>}
    {page.isError && <p role="alert" className="mt-5 border-s-2 border-flagged ps-3 text-sm text-flagged">{errorMessage(page.error, t('requestError'))}</p>}
    {page.data && <><AuditTable records={page.data.items} t={t} /><nav aria-label={t('pagination')} className="mt-4 flex justify-end">{page.data.nextCursor && <button type="button" onClick={() => setCursor(page.data?.nextCursor ?? undefined)} className="min-h-11 border border-rule px-4 text-sm font-semibold hover:bg-surface">{t('next')}</button>}</nav></>}
    {page.data && !page.data.items.length && <p className="border-y border-rule py-8 text-center text-sm text-ink-muted">{t('empty')}</p>}
    <AuditExports t={t} items={exports.data ?? []} onExport={() => exportMutation.mutate()} busy={exportMutation.isPending} />
    {(notice || problem) && <p role={problem ? 'alert' : 'status'} className={`mt-6 border-s-2 ps-3 text-sm ${problem ? 'border-flagged text-flagged' : 'border-in-field text-in-field'}`}>{problem || notice}</p>}
  </main>;
}

function Filter({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: 'text' | 'date' }) { return <label className="text-sm font-semibold">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>; }

function AuditTable({ records, t }: { records: AuditRecord[]; t: ReturnType<typeof useTranslations<'Audit'>> }) {
  return <div className="mt-6 overflow-x-auto border-y border-rule"><table className="w-full min-w-[850px] border-collapse text-sm"><caption className="sr-only">{t('title')}</caption><thead className="sticky top-0 bg-surface"><tr className="border-b border-rule text-ink-muted"><th scope="col" className="px-3 py-3 text-start font-medium">{t('when')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('actor')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('action')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('entity')}</th><th scope="col" className="px-3 py-3 text-start font-medium">{t('details')}</th></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="border-b border-rule last:border-0 align-top"><td className="whitespace-nowrap px-3 py-3 tabular-nums">{new Date(record.createdAt).toLocaleString()}</td><td className="px-3 py-3">{record.actorType}{record.actorId ? <span className="block text-xs text-ink-muted">{record.actorId}</span> : null}</td><td className="px-3 py-3 font-semibold">{record.action}</td><td className="px-3 py-3">{record.entityType}<span className="block text-xs text-ink-muted">{record.entityId}</span></td><td className="max-w-sm whitespace-pre-wrap break-words px-3 py-3 text-xs text-ink-muted">{JSON.stringify({ before: record.before, after: record.after })}</td></tr>)}</tbody></table></div>;
}

function AuditExports({ t, items, onExport, busy }: { t: ReturnType<typeof useTranslations<'Audit'>>; items: Array<{ id: string; status: string; createdAt?: string }>; onExport: () => void; busy: boolean }) {
  return <section aria-labelledby="audit-exports-title" className="mt-8 border-t border-rule pt-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="audit-exports-title" className="font-display text-section font-semibold">{t('exports')}</h2><p className="mt-1 text-sm text-ink-muted">{t('exportHint')}</p></div><button type="button" onClick={onExport} disabled={busy} className="min-h-11 border border-rule px-4 text-sm font-semibold hover:bg-surface">{busy ? t('exporting') : t('exportCsv')}</button></div><ul className="mt-4 divide-y divide-rule border-y border-rule">{items.map((item) => <AuditExportRow key={item.id} item={item} t={t} />)}{!items.length && <li className="py-4 text-sm text-ink-muted">{t('noExports')}</li>}</ul></section>;
}

function AuditExportRow({ item, t }: { item: { id: string; status: string; createdAt?: string }; t: ReturnType<typeof useTranslations<'Audit'>> }) {
  const detail = useQuery({ queryKey: auditKeys.export(item.id), queryFn: () => getAuditExport(item.id), refetchInterval: item.status === 'QUEUED' || item.status === 'RUNNING' ? 3000 : false });
  const current = detail.data ?? item;
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="font-semibold">{t('csv')}</span><span className="ms-2 text-ink-muted">{current.status}</span>{item.createdAt && <span className="ms-2 text-xs text-ink-muted">{new Date(item.createdAt).toLocaleString()}</span>}</span>{current.status === 'READY' && detail.data?.url ? <a href={detail.data.url} className="min-h-11 border border-rule px-3 py-2 font-semibold hover:bg-surface">{t('download')}</a> : <span className="text-ink-muted">{current.status === 'FAILED' ? t('exportFailed') : t('processing')}</span>}</li>;
}

function errorMessage(error: unknown, fallback: string) { return error instanceof ApiError ? error.message : fallback; }
