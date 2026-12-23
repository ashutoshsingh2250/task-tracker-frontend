'use client';

import { saveChange } from '../features/tasks/offline';
import type { SessionResponse } from '../lib/api/generated/types.gen';

import { ActionLink, Button } from './button';
import { EmptyState, Feedback } from './page-surface';
import { useAuthMe } from './use-auth-me';

import { useMemo, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ApiError } from '../lib/api/http';
import { fetchTasks, fetchTaskBoardColumn, taskKeys, useTaskBoard } from '../features/tasks/api/tasks';
import type { BoardColumnResponse, BoardResponse, TaskSummaryResponse } from '../lib/api/generated/types.gen';
import { PriorityMark, StatusMark } from './status-priority';

function dueLabel(dueAt: string | null, format: ReturnType<typeof useFormatter>, noDueDate: string) {
  if (!dueAt) return noDueDate;
  return format.dateTime(new Date(dueAt), { dateStyle: 'medium', timeStyle: 'short' });
}

function TaskLink({ task, columns = false }: { task: TaskSummaryResponse; columns?: boolean }) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  const title = <Link href={`/tasks/${encodeURIComponent(task.id)}`} className="min-w-0 break-words font-medium underline-offset-4 hover:underline">{task.title}</Link>;
  const status = <StatusMark category={category}>{task.status.name}</StatusMark>;
  const priority = <PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} label={t(`priority_${task.priority}`)} />;
  const due = <time className={task.overdue ? 'tabular-nums text-flagged sm:text-end' : 'tabular-nums text-ink-muted sm:text-end'} dateTime={task.dueAt ?? undefined}>{task.overdue ? <span className="me-2 inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block size-1.5 border border-current" />{t('overdue')}</span> : null}{dueLabel(task.dueAt, format, t('noDueDate'))}</time>;
  if (columns) {
    return <li className="border-b border-rule px-2 py-3 text-sm sm:grid sm:grid-cols-[minmax(0,1fr)_9rem_8rem_11rem] sm:items-center sm:gap-3">
      {title}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 sm:contents">{status}{priority}{due}</div>
    </li>;
  }
  return <li className="flex min-h-14 flex-wrap items-center gap-3 border-b border-rule px-2 py-2 text-sm hover:bg-surface sm:flex-nowrap">
    <span className="min-w-0 basis-full sm:basis-auto sm:flex-1">{title}</span>
    {priority}
    <span className="hidden sm:inline">{status}</span>
    {due}
  </li>;
}

export function TaskWorkspace({ initialView = 'list' }: { initialView?: 'list' | 'board' | 'calendar' }) {
  const t = useTranslations('Tasks');
  const profile = useAuthMe();
  const canCreate = profile.data?.permissions?.includes('tasks:write') === true;
  const queryClient = useQueryClient();
  const session = queryClient.getQueryData<SessionResponse>(['auth', 'session']);
  const [layout, setLayout] = useState<'list' | 'board' | 'calendar'>(initialView);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'' | 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('');
  const [sort, setSort] = useState<'-createdAt' | 'dueAt' | '-dueAt' | 'priority' | '-priority'>('-createdAt');
  const [boardMoveError, setBoardMoveError] = useState(false);
  const [boardColumnOffset, setBoardColumnOffset] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const calendarBounds = useMemo(() => calendarRange(calendarMonth), [calendarMonth]);
  const filters = useMemo(() => ({ q: query.trim() || undefined, priority: priority || undefined, sort, limit: '50', archived: 'exclude' as const }), [priority, query, sort]);
  const filtersActive = query.trim().length > 0 || priority !== '' || sort !== '-createdAt';
  const clearFilters = () => { setQuery(''); setPriority(''); setSort('-createdAt'); };
  const listQuery = useInfiniteQuery({
    queryKey: taskKeys.list(filters),
    queryFn: ({ pageParam }) => fetchTasks({ ...filters, cursor: pageParam ?? undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const boardQuery = useTaskBoard(filters);
  const moveMutation = useMutation({
    networkMode: 'always',
    mutationFn: ({ taskId, statusId, afterTaskId, version }: { taskId: string; statusId: string; afterTaskId: string | null; version: number }) => saveChange(session!, { taskId, action: 'move', input: { statusId, afterTaskId, version } }),
    onSuccess: async (result) => {
      setBoardMoveError(false);
      if (!result) return;
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
    onError: async () => {
      setBoardMoveError(true);
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
  const calendarQuery = useQuery({ queryKey: taskKeys.calendar({ ...filters, dueFrom: calendarBounds.start, dueTo: calendarBounds.end }), queryFn: () => fetchTasks({ ...filters, dueFrom: calendarBounds.start, dueTo: calendarBounds.end, sort: 'dueAt' }), enabled: layout === 'calendar' });
  const format = useFormatter();
  const boardColumns = (boardQuery.data?.columns ?? []).filter((column) => column.status.active);
  const columnIndex = Math.min(boardColumnOffset, Math.max(0, boardColumns.length - 1));

  const viewToggle = <div role="group" aria-label={t('view')} className="flex h-11 border border-rule">{(['list', 'board', 'calendar'] as const).map((value) => <button key={value} type="button" aria-pressed={layout === value} onClick={() => setLayout(value)} className={`min-h-11 px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${layout === value ? 'bg-primary text-on-primary' : 'bg-surface text-ink'}`}>{t(value)}</button>)}</div>;
  const listItems = listQuery.data?.pages.flatMap((page) => page.items) ?? [];
  return <div>
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="font-display text-title font-bold tracking-display [overflow-wrap:anywhere]">{t('title')}</h1>
          {viewToggle}
        </div>
        <p className="mt-2 max-w-[70ch] text-secondary leading-6 text-ink-muted">{t('intro')}</p>
      </div>
      {canCreate && <ActionLink href="/tasks/new" variant="primary">{t('createTask')}</ActionLink>}
    </header>
    <div className="grid items-end gap-3 border-b border-rule py-4 sm:grid-cols-[minmax(0,1fr)_11rem_12rem_auto]">
      <label className="grid gap-1 text-sm">{t('search')}<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="form-control h-11 w-full" /></label>
      <label className="grid gap-1 text-sm">{t('priority')}<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="form-control h-11"><option value="">{t('allPriorities')}</option>{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
      <label className="grid gap-1 text-sm">{t('sort')}<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="form-control h-11"><option value="-createdAt">{t('newest')}</option><option value="dueAt">{t('dueSoonest')}</option><option value="-dueAt">{t('dueLatest')}</option><option value="priority">{t('priorityLowest')}</option><option value="-priority">{t('priorityHighest')}</option></select></label>
      {filtersActive && <div className="grid gap-1 text-sm"><span aria-hidden="true" className="invisible">{t('clearFilters')}</span><Button className="h-11" onClick={clearFilters}>{t('clearFilters')}</Button></div>}
    </div>
    {layout === 'list' && <section aria-label={t('list')} className="mt-2"><div className="hidden border-b border-rule px-2 py-2 text-xs font-semibold text-ink-muted sm:grid sm:grid-cols-[minmax(0,1fr)_9rem_8rem_11rem] sm:gap-3"><span>{t('task')}</span><span>{t('status')}</span><span>{t('priority')}</span><span className="text-end">{t('dueDate')}</span></div>{listQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : listQuery.isError ? <ErrorNotice error={listQuery.error} /> : listItems.length ? <ul>{listItems.map((task) => <TaskLink key={task.id} task={task} columns />)}</ul> : <div className="mt-4">{filtersActive ? <EmptyState action={<Button onClick={clearFilters}>{t('clearFilters')}</Button>}>{t('noMatches')}</EmptyState> : <EmptyState action={canCreate ? <ActionLink href="/tasks/new" variant="primary">{t('createTask')}</ActionLink> : undefined}>{t('noTasks')}</EmptyState>}</div>}{listQuery.hasNextPage && <Button onClick={() => void listQuery.fetchNextPage()} disabled={listQuery.isFetchingNextPage} className="mt-4">{listQuery.isFetchingNextPage ? t('loading') : t('more')}</Button>}</section>}
    {layout === 'board' && <>
      {boardColumns.length > 1 && <div className="mt-4 flex items-center justify-between gap-3 min-[640px]:hidden">
        <Button onClick={() => setBoardColumnOffset((offset) => Math.max(0, offset - 1))} disabled={columnIndex === 0}>{t('previousColumn')}</Button>
        <span className="text-sm tabular-nums text-ink-muted">{t('columnPosition', { current: columnIndex + 1, total: boardColumns.length })}</span>
        <Button data-testid="board-next-columns" onClick={() => setBoardColumnOffset((offset) => Math.min(offset + 1, boardColumns.length - 1))} disabled={columnIndex >= boardColumns.length - 1}>{t('nextColumn')}</Button>
      </div>}
      {boardMoveError && <p role="alert" className="mt-3 border-s-2 border-flagged bg-surface px-4 py-3 text-sm">{t('moveFailed')}</p>}
      {boardQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : boardQuery.isError ? <ErrorNotice error={boardQuery.error} /> : boardColumns.length === 0 ? <div className="mt-4">{filtersActive ? <EmptyState action={<Button onClick={clearFilters}>{t('clearFilters')}</Button>}>{t('noMatches')}</EmptyState> : <EmptyState>{t('noTasks')}</EmptyState>}</div> : <section data-testid="board-viewport" aria-label={t('board')} className="mt-3 min-w-0 overflow-x-auto pb-3"><div className="flex gap-4">{boardColumns.map((column, index) => <div key={column.status.id} className={`w-full shrink-0 min-[640px]:w-72 ${index === columnIndex ? '' : 'max-[639px]:hidden'}`}><BoardColumn column={column} boardFilters={filters} movePending={moveMutation.isPending} onMove={(task, statusId, afterTaskId) => moveMutation.mutate({ taskId: task.id, statusId, afterTaskId, version: task.version })} onLoadMore={async (statusId, cursor) => {
        const key = taskKeys.boardColumn(statusId, cursor, '50');
        const page = await queryClient.fetchQuery({ queryKey: key, queryFn: () => fetchTaskBoardColumn(statusId, { cursor, limit: '50' }) });
        queryClient.setQueryData(taskKeys.board(filters), (current: BoardResponse | undefined) => current ? ({ ...current, columns: current.columns.map((item) => item.status.id === statusId ? { ...item, items: [...item.items, ...page.items], nextCursor: page.nextCursor } : item) }) : current);
      }} /></div>)}</div></section>}
    </>}
    {layout === 'calendar' && <section aria-label={t('calendar')} className="mt-5"><div className="flex flex-wrap items-center justify-center gap-3 border-b border-rule py-3"><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('previousMonth')}</button><h2 aria-live="polite" className="min-w-40 text-center font-semibold">{format.dateTime(calendarMonth, { month: 'long', year: 'numeric' })}</h2><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('nextMonth')}</button></div><MonthGrid month={calendarMonth} tasks={calendarQuery.data?.items ?? []} />{calendarQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : calendarQuery.isError ? <ErrorNotice error={calendarQuery.error} /> : calendarQuery.data.items.length ? <div className="mt-4 divide-y divide-rule">{agendaGroups(calendarQuery.data.items, t('noDueDate'), format).map((group) => <section key={group.key} className="py-2"><h3 className="px-2 py-2 text-sm font-semibold">{group.label}</h3><ul>{group.tasks.map((task) => <TaskLink key={task.id} task={task} columns />)}</ul></section>)}</div> : <Feedback tone="empty" className="mt-4">{t('calendarEmpty')}</Feedback>}</section>}
  </div>;
}


function MonthGrid({ month, tasks }: { month: Date; tasks: TaskSummaryResponse[] }) {
  const format = useFormatter();
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const blanks = new Date(year, monthIndex, 1).getDay();
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const marked = new Set(tasks.flatMap((task) => {
    if (!task.dueAt) return [];
    const due = new Date(task.dueAt);
    return due.getFullYear() === year && due.getMonth() === monthIndex ? [due.getDate()] : [];
  }));
  const cells = [...Array.from({ length: blanks }, () => null), ...Array.from({ length: days }, (_, index) => index + 1)];
  const sunday = new Date(2026, 0, 4);
  return (
    <div className="mt-4">
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-muted">{Array.from({ length: 7 }, (_, index) => <span key={index}>{format.dateTime(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + index), { weekday: 'narrow' })}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1 text-center text-sm">
        {cells.map((day, index) => <div key={`${year}-${monthIndex}-${index}`} className={`grid h-11 place-items-center rounded-control ${day && marked.has(day) ? 'bg-primary-subtle font-semibold text-ink' : 'text-ink-muted'}`}>{day ?? ''}</div>)}
      </div>
    </div>
  );
}

function agendaGroups(tasks: TaskSummaryResponse[], undatedLabel: string, format: ReturnType<typeof useFormatter>) {
  const dated = new Map<number, { key: string; label: string; tasks: TaskSummaryResponse[] }>();
  const undated: TaskSummaryResponse[] = [];
  for (const task of tasks) {
    if (!task.dueAt) { undated.push(task); continue; }
    const due = new Date(task.dueAt);
    const stamp = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
    const group = dated.get(stamp);
    if (group) group.tasks.push(task);
    else dated.set(stamp, { key: String(stamp), label: format.dateTime(due, { weekday: 'short', day: 'numeric', month: 'short' }), tasks: [task] });
  }
  const groups = [...dated.entries()].sort(([left], [right]) => left - right).map(([, group]) => group);
  if (undated.length) groups.push({ key: 'undated', label: undatedLabel, tasks: undated });
  return groups;
}

function BoardColumn({ column, boardFilters, movePending, onMove, onLoadMore }: { column: BoardColumnResponse; boardFilters: Record<string, string | undefined>; movePending: boolean; onMove: (task: TaskSummaryResponse, statusId: string, afterTaskId: string | null) => void; onLoadMore: (statusId: string, cursor: string) => Promise<void> }) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const [loadingMore, setLoadingMore] = useState(false);
  const [problem, setProblem] = useState(false);
  const otherColumns = (useTaskBoard(boardFilters).data?.columns ?? []).filter((item) => item.status.active);
  const statuses = otherColumns.map((item) => item.status);
  const moveTaskFromColumn = (task: TaskSummaryResponse, value: string) => {
    const [statusId, afterTaskId] = value.split('|');
    if (statusId) onMove(task, statusId, afterTaskId || null);
  };
  return <section aria-label={`${column.status.name}, ${column.items.length}`} className="min-w-0 border border-rule bg-surface">
    <h2 className="flex items-center justify-between gap-3 border-b border-rule px-3 py-2 text-sm font-semibold"><span className="min-w-0 break-words">{column.status.name}</span><span className="shrink-0 font-normal tabular-nums text-ink-muted">{column.items.length}</span></h2>
    {column.items.length === 0 ? <p className="px-3 py-4 text-sm text-ink-muted">{t('emptyColumn')}</p> : <ul>{column.items.map((task, index) => <li key={task.id} className="border-b border-rule px-3 py-3">
      <Link href={`/tasks/${encodeURIComponent(task.id)}`} className="break-words font-medium underline-offset-4 hover:underline">{task.title}</Link>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} label={t(`priority_${task.priority}`)} />
        <time className={task.overdue ? 'text-xs tabular-nums text-flagged' : 'text-xs tabular-nums text-ink-muted'} dateTime={task.dueAt ?? undefined}>{task.overdue ? <span className="me-1 inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block size-1.5 border border-current" />{t('overdue')}</span> : null}{dueLabel(task.dueAt, format, t('noDueDate'))}</time>
      </div>
      <label className="sr-only" htmlFor={`move-${task.id}`}>{t('moveTask')}</label>
      <select id={`move-${task.id}`} aria-label={`${t('moveTask')}: ${task.title}`} disabled={movePending} value="" onChange={(event) => moveTaskFromColumn(task, event.target.value)} className="form-control mt-3 w-full text-xs">
        <option value="">{t('moveTask')}</option>
        {statuses.flatMap((status) => {
          const target = otherColumns.find((item) => item.status.id === status.id);
          const candidates = (target?.items ?? []).filter((item) => item.id !== task.id);
          return [<option key={`${status.id}|top`} value={`${status.id}|`}>{`${status.name} · ${t('topOfColumn')}`}</option>, ...candidates.map((item) => <option key={`${status.id}|${item.id}`} value={`${status.id}|${item.id}`}>{`${status.name} · ${t('afterTask')}: ${item.title}`}</option>)];
        })}
      </select>
      <span className="sr-only">{index + 1}</span>
    </li>)}</ul>}
    {problem && <p role="alert" className="py-2 text-sm text-flagged">{t('moveFailed')}</p>}
    {column.nextCursor && <button type="button" disabled={loadingMore} onClick={async () => { setLoadingMore(true); setProblem(false); try { await onLoadMore(column.status.id, column.nextCursor!); } catch { setProblem(true); } finally { setLoadingMore(false); } }} className="min-h-11 py-2 text-sm underline disabled:opacity-60">{loadingMore ? t('loading') : t('moreColumnItems')}</button>}
  </section>;
}

function calendarRange(month: Date) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
}

function ErrorNotice({ error }: { error: unknown }) {
  const t = useTranslations('Tasks');
  const message = error instanceof ApiError && error.status === 403 ? t('forbidden') : error instanceof ApiError && error.status === 404 ? t('unavailable') : t('requestError');
  return <p role="alert" className="my-4 border-s-2 border-flagged bg-surface px-4 py-3 text-sm">{message}</p>;
}
