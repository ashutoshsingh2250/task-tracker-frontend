'use client';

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

function TaskLink({ task }: { task: TaskSummaryResponse }) {
  const t = useTranslations('Tasks');
  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  return <li className="flex min-h-14 items-center gap-3 border-b border-rule px-2 py-2 text-sm hover:bg-surface">
    <Link href={`/tasks/${encodeURIComponent(task.id)}`} className="min-w-0 flex-1 truncate font-medium underline-offset-4 hover:underline">{task.title}</Link>
    <PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} />
    <span className="hidden sm:inline"><StatusMark category={category}>{task.status.name}</StatusMark></span>
    <time className={task.overdue ? 'w-36 text-end tabular-nums text-flagged' : 'w-36 text-end tabular-nums text-ink-muted'} dateTime={task.dueAt ?? undefined}>{task.overdue ? `${t('overdue')}, ` : ''}{dueLabel(task.dueAt, t)}</time>
  </li>;
}

export function TaskWorkspace({ initialView = 'list' }: { initialView?: 'list' | 'board' | 'calendar' }) {
  const t = useTranslations('Tasks');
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

  return <main className="mx-auto min-h-dvh max-w-6xl px-4 pb-20 pt-8 text-ink sm:px-7">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5"><div><h1 className="font-display text-title font-bold">{t('title')}</h1><p className="mt-2 text-sm text-ink-muted">{t('intro')}</p></div><Link href="/tasks/new" className="inline-flex min-h-11 items-center border border-ink bg-ink px-4 text-sm font-semibold text-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">{t('createTask')}</Link></header>
    <div className="flex flex-wrap items-end gap-3 border-b border-rule py-4">
      <label className="min-w-48 flex-1 text-sm">{t('search')}<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1 h-11 w-full border border-rule bg-paper px-3" /></label>
      <label className="text-sm">{t('priority')}<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="mt-1 h-11 border border-rule bg-paper px-3"><option value="">{t('allPriorities')}</option>{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
      <label className="text-sm">{t('sort')}<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="mt-1 h-11 border border-rule bg-paper px-3"><option value="-createdAt">{t('newest')}</option><option value="dueAt">{t('dueSoonest')}</option><option value="-dueAt">{t('dueLatest')}</option><option value="priority">{t('priorityLowest')}</option><option value="-priority">{t('priorityHighest')}</option></select></label>
      <div role="group" aria-label={t('view')} className="flex border border-rule">{(['list', 'board', 'calendar'] as const).map((value) => <button key={value} type="button" aria-pressed={layout === value} onClick={() => setLayout(value)} className={`min-h-11 px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${layout === value ? 'bg-ink text-surface' : 'bg-surface text-ink'}`}>{t(value)}</button>)}</div>
    </div>
    {layout === 'list' && <section aria-label={t('list')} className="mt-2"><div className="hidden border-b border-rule px-2 py-2 text-xs font-semibold text-ink-muted sm:flex"><span className="flex-1">{t('task')}</span><span className="w-24">{t('priority')}</span><span className="w-36 text-end">{t('dueDate')}</span></div>{listQuery.isPending ? <p className="py-8 text-sm text-ink-muted">{t('loading')}</p> : listQuery.isError ? <ErrorNotice error={listQuery.error} /> : listQuery.data.pages.flatMap((page) => page.items).length ? <ul>{listQuery.data.pages.flatMap((page) => page.items).map((task) => <TaskLink key={task.id} task={task} />)}</ul> : <p className="py-8 text-sm text-ink-muted">{t('empty')}</p>}{listQuery.hasNextPage && <button type="button" onClick={() => void listQuery.fetchNextPage()} disabled={listQuery.isFetchingNextPage} className="mt-4 min-h-11 border border-rule px-4 text-sm font-semibold disabled:opacity-60">{listQuery.isFetchingNextPage ? t('loading') : t('more')}</button>}</section>}
    {layout === 'board' && <><div className="mt-4 flex items-center justify-between gap-3 md:hidden"><button type="button" data-testid="board-next-columns" onClick={() => setBoardColumnOffset((offset) => Math.min(offset + 1, Math.max(0, (boardQuery.data?.columns.length ?? 1) - 1)))} className="min-h-11 border border-rule px-3 text-sm">{t('nextColumn')}</button><span className="text-sm text-ink-muted">{boardQuery.data?.columns.length ? `${boardColumnOffset + 1} / ${boardQuery.data.columns.length}` : ''}</span></div><section data-testid="board-viewport" aria-label={t('board')} className="mt-3 -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">{boardMoveError && <p role="alert" className="w-full flex-none border-s-2 border-flagged bg-surface px-4 py-3 text-sm sm:col-span-full">{t('moveFailed')}</p>}{boardQuery.isPending || statusesQuery.isPending ? <p className="text-sm text-ink-muted">{t('loading')}</p> : boardQuery.isError ? <ErrorNotice error={boardQuery.error} /> : statusesQuery.isError ? <ErrorNotice error={statusesQuery.error} /> : boardQuery.data.columns.map((column, index) => <div key={column.status.id} className={`w-[min(84vw,24rem)] flex-none snap-start sm:w-auto sm:min-w-0 ${index === boardColumnOffset ? '' : 'max-sm:hidden'}`}><BoardColumn column={column} boardFilters={filters} movePending={moveMutation.isPending} onMove={(task, statusId, afterTaskId) => moveMutation.mutate({ taskId: task.id, statusId, afterTaskId, version: task.version })} onLoadMore={async (statusId, cursor) => {
      const key = taskKeys.boardColumn(statusId, cursor, '50');
      const page = await queryClient.fetchQuery({ queryKey: key, queryFn: () => fetchTaskBoardColumn(statusId, { cursor, limit: '50' }) });
      queryClient.setQueryData(taskKeys.board(filters), (current: BoardResponse | undefined) => current ? ({ ...current, columns: current.columns.map((item) => item.status.id === statusId ? { ...item, items: [...item.items, ...page.items], nextCursor: page.nextCursor } : item) }) : current);
      setBoardColumnOffset(0);
    }} /></div>)}</section></>}
    {layout === 'calendar' && <section aria-label={t('calendar')} className="mt-5"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-3"><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('previousMonth')}</button><h2 aria-live="polite" className="font-semibold">{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(calendarMonth)}</h2><button type="button" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="min-h-11 border border-rule px-3 text-sm">{t('nextMonth')}</button></div>{calendarQuery.isPending ? <p className="py-8 text-sm text-ink-muted">{t('loading')}</p> : calendarQuery.isError ? <ErrorNotice error={calendarQuery.error} /> : calendarQuery.data.items.length ? <div className="divide-y divide-rule">{Object.entries(calendarQuery.data.items.reduce<Record<string, TaskSummaryResponse[]>>((grouped, task) => { const day = task.dueAt ? new Date(task.dueAt).toLocaleDateString() : t('noDueDate'); (grouped[day] ??= []).push(task); return grouped; }, {})).map(([day, tasks]) => <section key={day} className="py-2"><h3 className="px-2 py-2 text-sm font-semibold">{day}</h3><ul>{tasks.map((task) => <TaskLink key={task.id} task={task} />)}</ul></section>)}</div> : <p className="py-8 text-sm text-ink-muted">{t('calendarEmpty')}</p>}</section>}
  </main>;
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
