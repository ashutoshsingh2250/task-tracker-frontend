'use client';

import { ActionLink, Button } from './button';
import { EmptyState, Feedback } from './page-surface';
import { useAuthMe } from './use-auth-me';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ApiError } from '../lib/api/http';
import { fetchTasks, fetchTaskBoard, fetchTaskBoardColumn, moveTask, taskKeys, useTaskBoard } from '../features/tasks/api/tasks';
import type { BoardColumnResponse, BoardResponse, TaskSummaryResponse } from '../lib/api/generated/types.gen';
import { PriorityMark, StatusMark } from './status-priority';

function dueLabel(dueAt: string | null, format: ReturnType<typeof useTranslations<'Tasks'>>) {
  if (!dueAt) return format('noDueDate');
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(dueAt));
}

function TaskLink({ task, columns = false }: { task: TaskSummaryResponse; columns?: boolean }) {
  const t = useTranslations('Tasks');
  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  const title = <Link href={`/tasks/${encodeURIComponent(task.id)}`} className="min-w-0 break-words font-medium underline-offset-4 hover:underline">{task.title}</Link>;
  const status = <StatusMark category={category}>{task.status.name}</StatusMark>;
  const priority = <PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} label={t(`priority_${task.priority}`)} />;
  const due = <time className={task.overdue ? 'tabular-nums text-flagged sm:text-end' : 'tabular-nums text-ink-muted sm:text-end'} dateTime={task.dueAt ?? undefined}>{task.overdue ? <span className="me-2 inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block size-1.5 border border-current" />{t('overdue')}</span> : null}{dueLabel(task.dueAt, t)}</time>;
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
    mutationFn: ({ taskId, statusId, afterTaskId, version }: { taskId: string; statusId: string; afterTaskId: string | null; version: number }) => moveTask(taskId, { statusId, afterTaskId, version }),
    onSuccess: async () => {
      setBoardMoveError(false);
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
    onError: async () => {
      setBoardMoveError(true);
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
  const calendarQuery = useQuery({ queryKey: taskKeys.calendar({ ...filters, dueFrom: calendarBounds.start, dueTo: calendarBounds.end }), queryFn: () => fetchTasks({ ...filters, dueFrom: calendarBounds.start, dueTo: calendarBounds.end, sort: 'dueAt' }), enabled: layout === 'calendar' });
  const statusesQuery = useQuery({ queryKey: taskKeys.statuses(), queryFn: () => fetchTaskBoard(filters).then((board) => board.columns.map((column) => column.status)), enabled: layout === 'board' });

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
    {layout === 'board' && <><div className="mt-4 flex items-center justify-between gap-3 md:hidden"><Button data-testid="board-next-columns" onClick={() => setBoardColumnOffset((offset) => Math.min(offset + 1, Math.max(0, (boardQuery.data?.columns.length ?? 1) - 1)))}>{t('nextColumn')}</Button><span className="text-sm text-ink-muted">{boardQuery.data?.columns.length ? `${boardColumnOffset + 1} / ${boardQuery.data.columns.length}` : ''}</span></div><section data-testid="board-viewport" aria-label={t('board')} className="mt-3 -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">{boardMoveError && <p role="alert" className="w-full flex-none border-s-2 border-flagged bg-surface px-4 py-3 text-sm sm:col-span-full">{t('moveFailed')}</p>}{boardQuery.isPending || statusesQuery.isPending ? <p className="text-sm text-ink-muted">{t('loading')}</p> : boardQuery.isError ? <ErrorNotice error={boardQuery.error} /> : statusesQuery.isError ? <ErrorNotice error={statusesQuery.error} /> : boardQuery.data.columns.map((column, index) => <div key={column.status.id} className={`w-[min(84vw,24rem)] flex-none snap-start sm:w-auto sm:min-w-0 ${index === boardColumnOffset ? '' : 'max-sm:hidden'}`}><BoardColumn column={column} boardFilters={filters} movePending={moveMutation.isPending} onMove={(task, statusId, afterTaskId) => moveMutation.mutate({ taskId: task.id, statusId, afterTaskId, version: task.version })} onLoadMore={async (statusId, cursor) => {
      const key = taskKeys.boardColumn(statusId, cursor, '50');
      const page = await queryClient.fetchQuery({ queryKey: key, queryFn: () => fetchTaskBoardColumn(statusId, { cursor, limit: '50' }) });
      queryClient.setQueryData(taskKeys.board(filters), (current: BoardResponse | undefined) => current ? ({ ...current, columns: current.columns.map((item) => item.status.id === statusId ? { ...item, items: [...item.items, ...page.items], nextCursor: page.nextCursor } : item) }) : current);
      setBoardColumnOffset(0);
    }} /></div>)}</section></>}
    {layout === 'calendar' && <section aria-label={t('calendar')} className="mt-5"><div className="flex flex-wrap items-center justify-center gap-3 border-b border-rule py-3"><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('previousMonth')}</button><h2 aria-live="polite" className="min-w-40 text-center font-semibold">{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(calendarMonth)}</h2><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('nextMonth')}</button></div><MonthGrid month={calendarMonth} tasks={calendarQuery.data?.items ?? []} />{calendarQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : calendarQuery.isError ? <ErrorNotice error={calendarQuery.error} /> : calendarQuery.data.items.length ? <div className="mt-4 divide-y divide-rule">{Object.entries(calendarQuery.data.items.reduce<Record<string, TaskSummaryResponse[]>>((grouped, task) => { const day = task.dueAt ? new Date(task.dueAt).toLocaleDateString() : t('noDueDate'); (grouped[day] ??= []).push(task); return grouped; }, {})).map(([day, tasks]) => <section key={day} className="py-2"><h3 className="px-2 py-2 text-sm font-semibold">{day}</h3><ul>{tasks.map((task) => <TaskLink key={task.id} task={task} />)}</ul></section>)}</div> : <Feedback tone="empty" className="mt-4">{t('calendarEmpty')}</Feedback>}</section>}
  </div>;
}


function MonthGrid({ month, tasks }: { month: Date; tasks: TaskSummaryResponse[] }) {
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
  return (
    <div className="mt-4 grid grid-cols-7 gap-1 text-center text-sm">
      {cells.map((day, index) => <div key={`${year}-${monthIndex}-${index}`} className={`grid h-11 place-items-center rounded-control ${day && marked.has(day) ? 'bg-primary-subtle font-semibold text-ink' : 'text-ink-muted'}`}>{day ?? ''}</div>)}
    </div>
  );
}

function BoardColumn({ column, boardFilters, movePending, onMove, onLoadMore }: { column: BoardColumnResponse; boardFilters: Record<string, string | undefined>; movePending: boolean; onMove: (task: TaskSummaryResponse, statusId: string, afterTaskId: string | null) => void; onLoadMore: (statusId: string, cursor: string) => Promise<void> }) {
  const t = useTranslations('Tasks');
  const [loadingMore, setLoadingMore] = useState(false);
  const [problem, setProblem] = useState(false);
  const otherColumns = useTaskBoard(boardFilters).data?.columns ?? [];
  const statuses = otherColumns.map((item) => item.status);
  const moveTaskFromColumn = (task: TaskSummaryResponse, value: string) => {
    const [statusId, afterTaskId] = value.split('|');
    if (statusId) onMove(task, statusId, afterTaskId || null);
  };
  return <section aria-label={`${column.status.name}, ${column.items.length}`} className="min-w-0 border-t-2 border-ink-muted">
    <h2 className="flex items-center justify-between border-b border-rule py-3 text-sm font-semibold">{column.status.name}<span className="font-normal tabular-nums text-ink-muted">{column.items.length}</span></h2>
    <ul>{column.items.map((task, index) => <li key={task.id} className="border-b border-rule">
      <TaskLink task={task} />
      <label className="sr-only" htmlFor={`move-${task.id}`}>{t('moveTask')}</label>
      <select id={`move-${task.id}`} aria-label={`${t('moveTask')}: ${task.title}`} disabled={movePending} value="" onChange={(event) => moveTaskFromColumn(task, event.target.value)} className="m-2 min-h-11 max-w-full border border-rule bg-paper px-2 text-xs">
        <option value="">{t('moveTask')}</option>
        {statuses.flatMap((status) => {
          const target = otherColumns.find((item) => item.status.id === status.id);
          const candidates = (target?.items ?? []).filter((item) => item.id !== task.id);
          return [<option key={`${status.id}|top`} value={`${status.id}|`}>{`${status.name} · ${t('topOfColumn')}`}</option>, ...candidates.map((item) => <option key={`${status.id}|${item.id}`} value={`${status.id}|${item.id}`}>{`${status.name} · ${t('afterTask')}: ${item.title}`}</option>)];
        })}
      </select>
      <span className="sr-only">{index + 1}</span>
    </li>)}</ul>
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
