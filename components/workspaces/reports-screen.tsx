'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/api/http';
import { cancelSchedule, createSchedule, fetchExportStatus, fetchReport, listExports, listSchedules, reportKeys, reportParamKeys, reportParamsValid, reportTypes, requestExport, type ExportFormat, type ReportParams, type ReportType } from '../../features/reports/api/reports';

const formats: ExportFormat[] = ['CSV', 'XLSX', 'PDF'];
const labels: Record<ReportType, string> = {
  'attendance-register': 'attendanceRegister',
  'late-early': 'lateEarly',
  overtime: 'overtime',
  'leave-balances': 'leaveBalances',
  'task-completion': 'taskCompletion',
  'overdue-tasks': 'overdueTasks',
  'timesheet-utilization': 'timesheetUtilization',
};

export function ReportsScreen() {
  const t = useTranslations('Reports');
  const queryClient = useQueryClient();
  const [type, setType] = useState<ReportType>('attendance-register');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [intervalDays, setIntervalDays] = useState('30');
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const params = useMemo<ReportParams>(() => {
    const next: ReportParams = {};
    if (reportParamKeys[type].includes('from') && from) next.from = from;
    if (reportParamKeys[type].includes('to') && to) next.to = to;
    if (reportParamKeys[type].includes('year') && year) next.year = Number(year);
    return next;
  }, [from, to, type, year]);
  const valid = reportParamsValid(type, params);
  const report = useQuery({ queryKey: reportKeys.view(type, params), queryFn: () => fetchReport(type, params), enabled: valid });
  const exports = useQuery({ queryKey: reportKeys.exports, queryFn: listExports });
  const schedules = useQuery({ queryKey: reportKeys.schedules, queryFn: listSchedules });
  const exportMutation = useMutation({ mutationFn: (format: ExportFormat) => requestExport(type, format, params), onSuccess: async () => { setProblem(''); setNotice(t('exportQueued')); await queryClient.invalidateQueries({ queryKey: reportKeys.exports }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });
  const scheduleMutation = useMutation({ mutationFn: () => createSchedule(type, 'CSV', Number(intervalDays), params), onSuccess: async () => { setProblem(''); setNotice(t('scheduleCreated')); await queryClient.invalidateQueries({ queryKey: reportKeys.schedules }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });
  const cancelMutation = useMutation({ mutationFn: cancelSchedule, onSuccess: async () => { setNotice(t('scheduleCancelled')); await queryClient.invalidateQueries({ queryKey: reportKeys.schedules }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });

  useEffect(() => {
    if (!exports.data) return;
    const active = exports.data.some((item) => item.status === 'QUEUED' || item.status === 'RUNNING');
    if (!active) return;
    const timer = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: reportKeys.exports }), 3000);
    return () => window.clearTimeout(timer);
  }, [exports.data, queryClient]);

  return <main className="mx-auto min-h-dvh max-w-7xl px-4 pb-16 pt-6 text-ink sm:px-7" aria-labelledby="reports-title">
    <header className="border-b border-rule pb-5"><h1 id="reports-title" className="font-display text-title font-bold">{t('title')}</h1><p className="mt-1 max-w-2xl text-sm text-ink-muted">{t('description')}</p></header>
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="report-view-title" className="min-w-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-rule pb-5"><label className="min-w-56 flex-1 text-sm font-semibold">{t('report')}<select value={type} onChange={(event) => setType(event.target.value as ReportType)} className="mt-2 h-11 w-full border border-rule bg-paper px-3">{reportTypes.map((item) => <option key={item} value={item}>{t(labels[item])}</option>)}</select></label>{reportParamKeys[type].includes('from') && <DateInput label={t('from')} value={from} onChange={setFrom} />}{reportParamKeys[type].includes('to') && <DateInput label={t('to')} value={to} onChange={setTo} />}{reportParamKeys[type].includes('year') && <label className="text-sm font-semibold">{t('year')}<input type="number" min={2000} max={2100} value={year} onChange={(event) => setYear(event.target.value)} className="mt-2 h-11 w-28 border border-rule bg-paper px-3" /></label>}</div>
        {!valid && <p className="mt-4 border-s-2 border-flagged ps-3 text-sm text-flagged">{t('invalidRange')}</p>}
        {report.isPending && <p className="py-8 text-sm text-ink-muted">{t('loading')}</p>}
        {report.isError && <p role="alert" className="mt-5 border-s-2 border-flagged ps-3 text-sm text-flagged">{errorMessage(report.error, t('requestError'))}</p>}
        {report.data && <div className="mt-6"><h2 id="report-view-title" className="font-display text-section font-semibold">{report.data.title}</h2>{report.data.context && <p className="mt-1 text-sm text-ink-muted">{String(report.data.context)}</p>}<div className="mt-4 overflow-x-auto border-y border-rule"><table className="w-full min-w-max border-collapse text-sm"><caption className="sr-only">{report.data.title}</caption><thead className="sticky top-0 bg-surface"><tr className="border-b border-rule text-start text-ink-muted">{report.data.headers.map((header) => <th key={header} scope="col" className="whitespace-nowrap px-3 py-3 text-start font-medium">{header}</th>)}</tr></thead><tbody>{report.data.rows.length ? report.data.rows.map((row, rowIndex) => <tr key={rowIndex} className="border-b border-rule last:border-0">{row.map((cell, cellIndex) => <td key={cellIndex} className="whitespace-nowrap px-3 py-3 tabular-nums">{String(cell ?? '—')}</td>)}</tr>) : <tr><td colSpan={report.data.headers.length} className="px-3 py-8 text-center text-ink-muted">{t('empty')}</td></tr>}</tbody></table></div></div>}
        <ExportPanel t={t} items={exports.data ?? []} onExport={(format) => exportMutation.mutate(format)} busy={exportMutation.isPending} />
      </section>
      <aside className="space-y-8 border-t border-rule pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"><SchedulePanel t={t} intervalDays={intervalDays} setIntervalDays={setIntervalDays} onCreate={() => scheduleMutation.mutate()} busy={scheduleMutation.isPending} /><section aria-labelledby="schedule-list-title"><h2 id="schedule-list-title" className="border-b border-rule pb-3 font-display text-section font-semibold">{t('scheduled')}</h2><ul className="divide-y divide-rule">{(schedules.data ?? []).map((schedule) => <li key={schedule.id} className="py-3 text-sm"><div className="flex items-start justify-between gap-3"><span className="font-semibold">{t(labels[schedule.type as ReportType] ?? 'unknownReport')}</span><button type="button" className="min-h-11 text-xs underline underline-offset-4" onClick={() => cancelMutation.mutate(schedule.id)} disabled={cancelMutation.isPending}>{t('cancel')}</button></div><p className="mt-1 text-ink-muted">{t('everyDays', { count: schedule.intervalDays })}</p></li>)}{!schedules.data?.length && <li className="py-4 text-sm text-ink-muted">{t('noSchedules')}</li>}</ul></section></aside>
    </div>{(notice || problem) && <p role={problem ? 'alert' : 'status'} className={`mt-6 border-s-2 ps-3 text-sm ${problem ? 'border-flagged text-flagged' : 'border-in-field'}`}>{problem || notice}</p>}
  </main>;
}

function ExportPanel({ t, items, onExport, busy }: { t: ReturnType<typeof useTranslations<'Reports'>>; items: Array<{ id: string; reportType: string; format: string; status: string; createdAt: string }>; onExport: (format: ExportFormat) => void; busy: boolean }) {
  const status = useQueryClient();
  return <section aria-labelledby="exports-title" className="mt-8 border-t border-rule pt-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="exports-title" className="font-display text-section font-semibold">{t('exports')}</h2><div className="flex flex-wrap gap-2">{formats.map((item) => <button key={item} type="button" onClick={() => onExport(item)} disabled={busy} className="min-h-11 border border-rule px-3 text-sm font-semibold hover:bg-surface">{t('exportFormat', { format: item })}</button>)}</div></div><ul className="mt-4 divide-y divide-rule border-y border-rule">{items.slice(0, 10).map((item) => <ExportRow key={item.id} item={item} t={t} queryClient={status} />)}{!items.length && <li className="py-4 text-sm text-ink-muted">{t('noExports')}</li>}</ul></section>;
}

function ExportRow({ item, t, queryClient }: { item: { id: string; reportType: string; format: string; status: string; createdAt: string }; t: ReturnType<typeof useTranslations<'Reports'>>; queryClient: ReturnType<typeof useQueryClient> }) {
  const detail = useQuery({ queryKey: ['reports', 'export', item.id], queryFn: () => fetchExportStatus(item.id), enabled: item.status === 'QUEUED' || item.status === 'RUNNING', refetchInterval: item.status === 'QUEUED' || item.status === 'RUNNING' ? 3000 : false });
  const current = detail.data ?? item;
  const url = typeof detail.data?.url === 'string' ? detail.data.url : null;
  void queryClient;
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="font-semibold">{item.format}</span><span className="ms-2 text-ink-muted">{current.status}</span></span>{current.status === 'READY' && url ? <a href={url} className="min-h-11 border border-rule px-3 py-2 font-semibold hover:bg-surface">{t('download')}</a> : <span className="text-ink-muted">{current.status === 'FAILED' ? t('exportFailed') : t('processing')}</span>}</li>;
}

function SchedulePanel({ t, intervalDays, setIntervalDays, onCreate, busy }: { t: ReturnType<typeof useTranslations<'Reports'>>; intervalDays: string; setIntervalDays: (value: string) => void; onCreate: () => void; busy: boolean }) {
  return <section aria-labelledby="schedule-title"><h2 id="schedule-title" className="font-display text-section font-semibold">{t('scheduleTitle')}</h2><p className="mt-1 text-sm text-ink-muted">{t('scheduleDescription')}</p><label className="mt-4 block text-sm font-semibold">{t('interval')}<input type="number" min={1} max={366} value={intervalDays} onChange={(event) => setIntervalDays(event.target.value)} className="mt-2 h-11 w-full border border-rule bg-paper px-3" /></label><button type="button" onClick={onCreate} disabled={busy || Number(intervalDays) < 1 || Number(intervalDays) > 366} className="mt-3 min-h-11 border border-rule px-3 text-sm font-semibold hover:bg-surface">{busy ? t('saving') : t('schedule')}</button></section>;
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <label className="text-sm font-semibold">{label}<input type="date" value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-11 border border-rule bg-paper px-3" /></label>; }
function errorMessage(error: unknown, fallback: string) { return error instanceof ApiError ? error.message : fallback; }
