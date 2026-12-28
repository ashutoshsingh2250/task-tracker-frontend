'use client';

import { TaskExpand } from '../task-expand';
import { WorkDialog } from '../work-dialog';

import { ActionIcon } from '../action-icon';
import { Button, IconButton } from '../button';
import { Feedback, PageHeader, TableFrame } from '../page-surface';
import { BottomSheet } from '../overlay';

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

function useNarrowFilters() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return narrow;
}

function contextText(context: unknown) {
  if (typeof context === 'string') return context;
  if (!context || typeof context !== 'object') return '';
  return Object.values(context).filter((value) => typeof value === 'string' || typeof value === 'number').map(String).join(' · ');
}

export function ReportsScreen() {
  const t = useTranslations('Reports');
  const queryClient = useQueryClient();
  const narrow = useNarrowFilters();
  const [type, setType] = useState<ReportType>('attendance-register');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [intervalDays, setIntervalDays] = useState('30');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<'export' | 'schedule' | null>(null);
  function openAction(value: typeof action) {
    setProblem('');
    setNotice('');
    setAction(value);
  }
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
  const exportMutation = useMutation({ mutationFn: (format: ExportFormat) => requestExport(type, format, params), onSuccess: async () => { setAction(null); setProblem(''); setNotice(t('exportQueued')); await queryClient.invalidateQueries({ queryKey: reportKeys.exports }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });
  const scheduleMutation = useMutation({ mutationFn: () => createSchedule(type, 'CSV', Number(intervalDays), params), onSuccess: async () => { setAction(null); setProblem(''); setNotice(t('scheduleCreated')); await queryClient.invalidateQueries({ queryKey: reportKeys.schedules }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });
  const cancelMutation = useMutation({ mutationFn: cancelSchedule, onSuccess: async () => { setNotice(t('scheduleCancelled')); await queryClient.invalidateQueries({ queryKey: reportKeys.schedules }); }, onError: (error) => setProblem(errorMessage(error, t('requestError'))) });
  const needsFilters = reportParamKeys[type].some((key) => key === 'from' || key === 'to' || key === 'year');
  const windowText = params.from && params.to ? `${params.from} – ${params.to}` : params.year ? String(params.year) : '';

  useEffect(() => {
    if (!exports.data?.some((item) => item.status === 'QUEUED' || item.status === 'RUNNING')) return;
    const timer = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: reportKeys.exports }), 3000);
    return () => window.clearTimeout(timer);
  }, [exports.data, queryClient]);

  function filters() {
    return <>
      {reportParamKeys[type].includes('from') && <DateInput label={t('from')} value={from} onChange={setFrom} />}
      {reportParamKeys[type].includes('to') && <DateInput label={t('to')} value={to} onChange={setTo} />}
      {reportParamKeys[type].includes('year') && <label className="text-sm font-semibold">{t('year')}<input type="number" min={2000} max={2100} value={year} onChange={(event) => setYear(event.target.value)} className="mt-2 form-control w-28" /></label>}
    </>;
  }

  return <div className="operations reports-work" aria-labelledby="reports-title">
    <PageHeader id="reports-title" title={t('title')} description={t('description')} />
    {!action && (notice || problem) && <Feedback tone={problem ? 'error' : 'status'} className="mt-4">{problem || notice}</Feedback>}
    <div className="report-controls">
      <div className="report-type"><label htmlFor="report-type" className="text-sm font-semibold">{t('report')}</label><select id="report-type" value={type} onChange={(event) => setType(event.target.value as ReportType)} className="mt-2 form-control w-full">{reportTypes.map((item) => <option key={item} value={item}>{t(labels[item])}</option>)}</select></div>
      {needsFilters && (narrow
        ? <IconButton aria-label={t('filters')} aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}>
          <ActionIcon name="filters" />
        </IconButton>
        : filters())}
      <Button aria-haspopup="dialog" onClick={() => openAction('schedule')} disabled={!valid}>{t('scheduleTitle')}</Button>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => openAction('export')} disabled={!valid}><ActionIcon name="download" inline />{t('exportReport')}</Button>
    </div>
    {!report.data && windowText && <p className="mt-2 text-sm tabular-nums text-ink-muted">{windowText}</p>}
    {!valid && <p className="mt-2 text-sm text-ink-muted">{t('invalidRange')}</p>}
    {report.isLoading && <Feedback className="mt-4">{t('loading')}</Feedback>}
    {report.isError && <Feedback tone="error" className="mt-4">{errorMessage(report.error, t('requestError'))}</Feedback>}
    {report.data && <div className="mt-6">
      <h2 className="section-title">{report.data.title}</h2>
      {report.data.type === 'attendance-register' && <ShiftSummary rows={report.data.rows} headers={report.data.headers} />}
      {(contextText(report.data.context) || windowText) && <p className="mt-1 text-sm text-ink-muted">{contextText(report.data.context) || windowText}</p>}
      <TableFrame className="mt-4" label={report.data.title}>
        <table className="w-full min-w-max border-collapse text-sm">
          <caption className="sr-only">{report.data.title}</caption>
          <thead className="sticky top-0 bg-surface"><tr className="text-ink-muted">{report.data.headers.map((header, index) => <th key={header} scope="col" className={`whitespace-nowrap px-3 py-3 font-medium ${numericColumn(report.data.rows, index) ? 'text-end' : 'text-start'}`}>{report.data.type === 'attendance-register' && shiftHeaders[header] ? t(shiftHeaders[header]) : header}</th>)}</tr></thead>
          <tbody>{report.data.rows.length ? report.data.rows.map((row, rowIndex) => {
            const taskId = report.data.taskIds?.[rowIndex];
            const taskColumn = report.data.type === 'overdue-tasks' ? 0 : report.data.type === 'timesheet-utilization' ? 1 : -1;
            return <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex} className={`whitespace-nowrap px-3 py-3 tabular-nums ${typeof cell === 'number' ? 'text-end' : 'text-start'}`}>
              {report.data.headers[cellIndex] === 'Shift type' && cell ? t(cell === 'Flexible' ? 'flexKind' : 'fixedKind') : String(cell ?? '—')}
              {taskId && cellIndex === taskColumn && <TaskExpand task={{ id: taskId, title: String(cell) }} />}
            </td>)}</tr>;
          }) : <tr><td colSpan={report.data.headers.length} className="px-3 py-8 text-center text-ink-muted">{t('empty')}</td></tr>}</tbody>
        </table>
      </TableFrame>
    </div>}
    {action && <WorkDialog label={t(action === 'export' ? 'exportReport' : 'scheduleTitle')} close={() => openAction(null)}
      busy={exportMutation.isPending || scheduleMutation.isPending}>
      <h2>{t(action === 'export' ? 'exportReport' : 'scheduleTitle')}</h2>
      <p className="my-4 font-semibold">{t(labels[type])} {windowText}</p>
      {problem && <Feedback tone="error">{problem}</Feedback>}
      {action === 'export' ?
      <div role="group" aria-label={t('exports')} className="flex flex-wrap gap-2">
        {formats.map((item) => <Button key={item} onClick={() => exportMutation.mutate(item)} disabled={exportMutation.isPending || !valid}>{t('exportFormat', { format: item })}</Button>)}
      </div>
 :       <SchedulePanel t={t} intervalDays={intervalDays} setIntervalDays={setIntervalDays} onCreate={() => scheduleMutation.mutate()} busy={scheduleMutation.isPending || !valid} />}
    </WorkDialog>}
    <div className="report-history">
    <section aria-labelledby="exports-title" className="export-history">
      <h2 id="exports-title" className="section-title">{t('exports')}</h2>
      <HistoryFeedback query={exports} />
      {exports.isSuccess && <ul className="mt-4 ruled-list">
        {exports.data.slice(0, 10).map((item) => <ExportRow key={item.id} item={item} t={t} />)}
        {!exports.data.length && <li className="py-4 text-sm text-ink-muted">{t('noExports')}</li>}
      </ul>}
    </section>
    <section className="schedule-history">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">{t('scheduled')}</h2>
      </div>

      <HistoryFeedback query={schedules} />
      {schedules.isSuccess && <ul className="mt-4">{schedules.data.map((schedule) => <li key={schedule.id} className="py-3 text-sm"><div className="flex items-start justify-between gap-3"><span className="font-semibold">{t(labels[schedule.type as ReportType] ?? 'unknownReport')}</span><button type="button" className="min-h-11 px-1 text-sm font-semibold underline underline-offset-4" onClick={() => cancelMutation.mutate(schedule.id)} disabled={cancelMutation.isPending}>{t('cancel')}</button></div><p className="mt-1 text-ink-muted">{t('everyDays', { count: schedule.intervalDays })}</p></li>)}{!schedules.data?.length && <li className="py-4 text-sm text-ink-muted">{t('noSchedules')}</li>}</ul>}
    </section>
    </div>
    <BottomSheet open={narrow && filtersOpen} titleId="report-filters-title" onClose={() => setFiltersOpen(false)}>
      <h2 id="report-filters-title" className="font-display text-section font-bold">{t('filters')}</h2>
      <div className="mt-4 flex flex-wrap items-end gap-3">{filters()}</div>
      <Button variant="primary" className="mt-4" onClick={() => setFiltersOpen(false)}>{t('applyFilters')}</Button>
    </BottomSheet>
  </div>;
}

function numericColumn(rows: Array<Array<string | number | null>>, index: number) {
  const values = rows.map((row) => row[index]).filter((value) => value != null);
  return values.length > 0 && values.every((value) => typeof value === 'number');
}

function HistoryFeedback({ query }: { query: { isPending: boolean; isError: boolean; isFetching: boolean; refetch: () => Promise<unknown> } }) {
  const t = useTranslations('Reports');
  const controls = useTranslations('Controls');
  if (query.isPending) return <Feedback className="mt-4">{t('loading')}</Feedback>;
  if (!query.isError) return null;
  return <>
    <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback>
    <Button className="mt-2" pending={query.isFetching} onClick={() => void query.refetch()}>{controls('retry')}</Button>
  </>;
}

function ExportRow({ item, t }: { item: { id: string; reportType: string; format: string; status: string; createdAt: string }; t: ReturnType<typeof useTranslations<'Reports'>> }) {
  const pending = item.status === 'QUEUED' || item.status === 'RUNNING';
  const detail = useQuery({ queryKey: ['reports', 'export', item.id], queryFn: () => fetchExportStatus(item.id), enabled: pending || item.status === 'READY', refetchInterval: pending ? 3000 : false });
  const current = detail.data?.status ?? item.status;
  const url = typeof detail.data?.url === 'string' ? detail.data.url : '';
  const [expiredUrl, setExpiredUrl] = useState('');
  useEffect(() => {
    if (!url) return;
    const timer = window.setTimeout(() => setExpiredUrl(url), 15 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [url]);
  const link = url && expiredUrl !== url ? url : '';
  const state = current === 'FAILED' ? 'failed' : current === 'READY' && !detail.isLoading ? (link ? 'ready' : 'expired') : 'pending';
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="font-semibold">{item.format}</span><span className="ms-2 text-ink-muted">{state === 'failed' ? t('exportFailed') : state === 'expired' ? t('statusExpired') : state === 'ready' ? t('statusReady') : t('processing')}</span></span>{state === 'ready' && link ? <a href={link} className="inline-flex min-h-11 items-center border border-rule px-3 py-2 font-semibold hover:bg-surface">{t('download')}</a> : null}</li>;
}

function SchedulePanel({ t, intervalDays, setIntervalDays, onCreate, busy }: { t: ReturnType<typeof useTranslations<'Reports'>>; intervalDays: string; setIntervalDays: (value: string) => void; onCreate: () => void; busy: boolean }) {
  return <div className="mt-4"><p className="mt-1 text-sm text-ink-muted">{t('scheduleDescription')}</p><label className="mt-4 block text-sm font-semibold">{t('interval')}<input type="number" min={1} max={366} value={intervalDays} onChange={(event) => setIntervalDays(event.target.value)} className="mt-2 form-control w-full max-w-xs" /></label><Button onClick={onCreate} disabled={busy || Number(intervalDays) < 1 || Number(intervalDays) > 366} className="mt-3">{busy ? t('saving') : t('schedule')}</Button></div>;
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="grid min-w-0 text-sm font-semibold">{label}<input type="date" value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 form-control" /></label>;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

const shiftHeaders: Record<string, string> = {
  'Shift type': 'kind', 'Required (min)': 'required', 'Short (min)': 'short', 'Expected checkout': 'expected', 'Completion (%)': 'completion',
};

function ShiftSummary({ rows, headers }: { rows: unknown[][]; headers: string[] }) {
  const t = useTranslations('Reports');
  const flexible = rows.filter((row) => row[headers.indexOf('Shift type')] === 'Flexible');
  if (!flexible.length) return null;
  const total = (key: string) => flexible.reduce((sum, row) => sum + Number(row[headers.indexOf(key)] ?? 0), 0);
  const counts = {
    flexDays: flexible.length,
    met: flexible.filter((row) => Number(row[headers.indexOf('Worked (min)')]) >= Number(row[headers.indexOf('Required (min)')])).length,
    shortDays: flexible.filter((row) => Number(row[headers.indexOf('Short (min)')]) > 0).length,
    incompleteDays: flexible.filter((row) => row[headers.indexOf('Status')] === 'INCOMPLETE').length,
    shortTotal: total('Short (min)'),
    extraTotal: total('Overtime (min)'),
  };
  return <dl className="my-4 grid grid-cols-2 gap-3 border-y border-rule py-3 md:grid-cols-3">
    {Object.entries(counts).map(([key, value]) => <div key={key}><dt className="text-meta text-ink-muted">{t(key)}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
  </dl>;
}
