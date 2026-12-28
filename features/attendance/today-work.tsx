'use client';

import { ActionLink } from '../../components/button';
import { ActionIcon } from '../../components/action-icon';
import { TaskExpand } from '../../components/task-expand';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useTaskLink } from '../../components/task-popup';
import { useAuthMe } from '../../components/use-auth-me';
import type { MyScheduleResponse, TaskSummaryResponse, TodayStartingTask, TodayTask } from '../../lib/api/generated/types.gen';
import { fetchTasks, taskKeys, fetchTaskStatuses } from '../tasks/api/tasks';
import { saveChange } from '../tasks/offline';
import { ApiError } from '../../lib/api/http';
import type { SessionResponse } from '../../lib/api/generated/types.gen';
import { deadlinePosition } from './timeline';

type Props = {
  owner?: string;
  tasks: TodayTask[];
  starting?: TodayStartingTask[];
  timezone?: string;
  schedule?: MyScheduleResponse;
  asOf: string;
  time: (value: string) => string;
};

export function TodayWork({ owner, tasks, starting = [], timezone, schedule, asOf, time }: Props) {
  const format = useFormatter();
  const t = useTranslations('Today');
  const taskText = useTranslations('Tasks');
  const profile = useAuthMe();
  const taskLink = useTaskLink();
  const client = useQueryClient();
  const session = client.getQueryData<SessionResponse>(['auth', 'session']);
  const canEdit = Boolean(session && profile.data?.permissions?.includes('tasks:write'));
  const options = useQuery({ queryKey: taskKeys.statuses(), queryFn: () => fetchTaskStatuses(), enabled: Boolean(owner) });
  const [notice, setNotice] = useState('');
  const update = useMutation({
    networkMode: 'always',
    mutationFn: ({ task, statusId }: { task: TaskSummaryResponse; statusId: string }) =>
      saveChange(session!, { taskId: task.id, action: 'edit', input: { version: task.version, statusId } }),
    onMutate: () => setNotice(''),
    onSuccess: async (result) => {
      if (!result) {
        setNotice(t('waitingSync'));
        return;
      }
      const warning = result.warnings?.find((item) => item.code === 'open-subtasks');
      setNotice(warning ? taskText('openSubtasksWarning', { count: warning.openSubtaskCount }) : taskText('saved'));
      await Promise.all([
        client.invalidateQueries({ queryKey: taskKeys.all }),
        client.invalidateQueries({ queryKey: ['reports', 'today'] }),
      ]);
    },
    onError: (error) => {
      const conflict = error instanceof ApiError && error.status === 409;
      setNotice(taskText(conflict ? 'conflict' : error instanceof ApiError && error.status === 403 ? 'forbidden' : 'requestError'));
      if (conflict) void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
  const key = owner && 'task-tracker.today.layout/' + owner;
  const [layout, setLayout] = useState(() => {
    try {
      return key && localStorage.getItem(key) === 'ruler' ? 'ruler' : 'desk';
    } catch {
      return 'desk';
    }
  });
  function choose(value: string) {
    setLayout(value);
    try {
      if (key) localStorage.setItem(key, value);
    } catch {
      // Keep this session usable even when browser storage is blocked.
    }
  }

  const ordered = [
    ...tasks.map((task) => ({ ...task, at: task.dueAt, starts: false })),
    ...starting.map((task) => ({ ...task, at: task.startAt, starts: true })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  // Start-only tasks can have a later deadline or none at all.
  const filters = starting.length ? { limit: '100' } : { dueFrom: ordered[0]?.at, dueTo: ordered.at(-1)?.at, limit: '100' };
  const statuses = useQuery({
    queryKey: [...taskKeys.list(filters), 'today', owner, ordered.map((task) => task.id)],
    enabled: Boolean(owner && ordered.length),
    retry: false,
    queryFn: async () => {
      const found = new Map<string, TaskSummaryResponse>();
      const ids = new Set(ordered.map((task) => task.id));
      let cursor: string | undefined;
      do {
        const page = await fetchTasks({ ...filters, cursor });
        for (const item of page.items) if (ids.has(item.id)) found.set(item.id, item);
        cursor = page.nextCursor ?? undefined;
      } while (cursor && found.size < ids.size);
      return found;
    },
  });
  const entries = ordered.map((task) => {
    const record = statuses.data?.get(task.id);
    const status = record?.status;
    const position = schedule && deadlinePosition(schedule, task.at);
    return { ...task, record, status, position };
  });
  const overdue = entries.filter((task) => !task.starts && Date.parse(task.at) < Date.parse(asOf));
  const rows = entries.filter((task) => task.starts || Date.parse(task.at) >= Date.parse(asOf));
  const starts = rows.filter((task) => task.starts);
  const due = rows.filter((task) => !task.starts);
  const active = Array.isArray(options.data) ? options.data.filter((status) => status.active).sort((a, b) => a.position - b.position) : [];
  const lanes = new Map<string, { name: string; items: typeof entries }>();
  for (const status of active) lanes.set(status.id, { name: status.name, items: [] });
  for (const item of entries) {
    const id = item.status?.id ?? 'unknown';
    const lane = lanes.get(id);
    if (lane) lane.items.push(item);
    else lanes.set(id, { name: item.status?.name ?? t(statuses.isFetching ? 'loading' : 'unknownStatus'), items: [item] });
  }
  const snapshot = schedule && deadlinePosition(schedule, asOf);
  function entry(row: typeof rows[number]) {
    const record = row.record;
    const late = !row.starts && Date.parse(row.at) < Date.parse(asOf);
    const priority = record?.priority ?? row.priority;
    const priorityText = priority === 'HIGH' || priority === 'URGENT' || priority === 'MEDIUM' || priority === 'LOW' ? taskText(`priority_${priority}`) : priority;
    return <article key={row.id} className="work-entry" data-active={row.status?.category === 'IN_PROGRESS'}>
      <div className="work-meta">
        {layout === 'desk' && <small data-priority={priority}>{priorityText}</small>}
        <time dateTime={row.at}>
          {late && layout === 'desk' && <small className="block text-flagged">{taskText('overdue')}</small>}
          {late && <small className="block text-flagged">{format.dateTime(new Date(row.at), { day: 'numeric', month: 'short', year: 'numeric', timeZone: timezone })}</small>}
          {layout === 'desk' ? t(row.starts ? 'startTimeLabel' : 'dueTime', { time: time(row.at) }) : time(row.at)}
          {layout === 'ruler' && !late && row.position === null && <small className="block">{t('outsideShift')}</small>}
        </time>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1"><Link {...taskLink(row.id)} className="min-w-0 break-words"><strong>{row.title}</strong></Link><TaskExpand task={row} /></div>
      {layout === 'desk' && record?.assigneeId && record.assigneeId === session?.userId && <small>{t('assignedYou')}</small>}
      <span className="work-stub">
        {layout === 'desk' && <small>{taskText('status')}</small>}
        {canEdit && record && active.length ?
          <select aria-label={taskText('status') + ', ' + row.title} value={record.status.id} disabled={update.isPending}
            onChange={(event) => update.mutate({ task: record, statusId: event.target.value })}>
            {active.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select> : row.status?.name ?? t(statuses.isFetching ? 'loading' : 'unknownStatus')}
      </span>
    </article>;
  }

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 id="tasks-heading" className="sr-only">{t('tasks')}</h2>
      <div role="group" aria-labelledby="tasks-heading" className="flex border border-ink">
        {(['desk', 'ruler'] as const).map((value) => <button type="button" key={value} aria-pressed={layout === value}
          className="min-h-11 px-3 text-sm font-semibold hover:underline aria-pressed:bg-ink aria-pressed:text-paper" onClick={() => choose(value)}>
          <svg aria-hidden="true" className="view-symbol" viewBox="0 0 20 20">
            <path fill="currentColor" d={value === 'desk' ? 'M2 3h4v13H2zM8 3h4v9H8zM14 3h4v6h-4z' : 'M1 12h18v2H1zM2 5h2v6H2zM9 2h2v9H9zM16 5h2v6h-2z'} />
          </svg>
          {t(value)}
        </button>)}
      </div>
      {profile.data?.permissions?.includes('tasks:write') && <ActionLink variant="primary" {...taskLink('new')}><ActionIcon name="create" inline />{taskText('newTask')}</ActionLink>}
    </div>
    {layout === 'desk' && <div className="lane-toolbar">
      <strong>{schedule?.shift && (schedule.flexible ? t('flexLabel', { name: schedule.shift.name }) : t('shiftWindow', { name: schedule.shift.name, start: schedule.shift.startTime, end: schedule.shift.endTime }))}</strong>
      {lanes.size > 0 && <select className="lane-picker" aria-label={t('jumpLane')} onChange={(event) => {
        const target = document.getElementById('lane-' + event.target.value);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'start' });
      }}>
        {Array.from(lanes, ([id, lane]) => <option key={id} value={id}>{lane.name}</option>)}
      </select>}
    </div>}
    {notice && <p className="mb-3" role={update.isError ? 'alert' : 'status'}>{notice}</p>}
    {layout === 'ruler' && overdue.length > 0 && <section className="work-ruler mb-6">
      <h3 className="section-title mb-2 text-flagged">{taskText('overdue')}</h3>
      {overdue.map(entry)}
    </section>}
    {!entries.length && <p>{t('noTasks')}</p>}
    {layout === 'desk' && lanes.size > 0 && <div className="work-lanes">
      {Array.from(lanes, ([id, lane]) => (
        <section key={id} tabIndex={-1} id={'lane-' + id} className="bg-primary-subtle p-4">
          <h3 className="flex justify-between gap-2 pb-1 font-display text-lg font-semibold">
            {lane.name}<span>{lane.items.length}</span>
          </h3>
          {lane.items.map(entry)}
        </section>
      ))}
    </div>}
    {rows.length > 0 && layout === 'ruler' &&
      <div className="work-ruler">
        {!schedule?.flexible && schedule?.shift && <div className="border-t-2 border-ink bg-primary-subtle px-5 py-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><strong>{t(starts.length ? 'taskTimes' : 'deadlines')}</strong>{t('snapshot', { time: time(asOf) })}</div>
          <div aria-hidden="true" className="relative my-5 h-0.5 bg-ink">
            {Array.from({ length: 33 }, (_, index) => <i key={index} className="absolute top-0 border-s border-ink" style={{ left: index * 100 / 32 + '%', height: index % 4 ? 5 : 10 }} />)}
            {rows.map((item) => item.position != null && <span key={item.id} className={`absolute -top-1 size-2.5 -translate-x-1/2 ${item.starts ? 'rounded-full border-2 border-ink bg-surface' : 'rotate-45 bg-ink'}`} style={{ left: item.position + '%' }} />)}
            {snapshot != null && <span className="absolute -top-3 h-6 w-1 bg-primary" style={{ left: snapshot + '%' }} />}
          </div>
          <div className="flex justify-between font-mono"><span>{schedule.shift.startTime}</span><span>{schedule.shift.endTime}</span></div>
        </div>}
        {due.length > 0 && <h3 className="section-title my-4">{t('dueToday')}</h3>}
        {due.map(entry)}
        {starts.length > 0 && <h3 className="section-title my-4">{t('startsToday')}</h3>}
        {starts.map(entry)}
      </div>}
  </>;
}
