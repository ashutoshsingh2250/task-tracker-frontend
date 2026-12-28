'use client';

import { ArrowUpDown, CalendarDays, Columns3, List } from 'lucide-react';
import { TaskExpand } from './task-expand';
import { saveChange } from '../features/tasks/offline';
import type { SessionResponse } from '../lib/api/generated/types.gen';

import { useTaskLink } from './task-popup';
import { ActionIcon } from './action-icon';
import { SearchField } from './search-field';
import { ActionLink, Button, IconButton } from './button';
import { EmptyState, Feedback, PageHeader } from './page-surface';
import { useAuthMe } from './use-auth-me';

import { useMemo, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ApiError } from '../lib/api/http';
import { fetchTasks, fetchTaskBoardColumn, taskKeys, useTaskBoard } from '../features/tasks/api/tasks';
import type { BoardColumnResponse, BoardResponse, TaskSummaryResponse } from '../lib/api/generated/types.gen';
import { PriorityMark, StatusMark } from './status-priority';

function dueLabel(dueAt: string | null, format: ReturnType<typeof useFormatter>, noDueDate: string) {
  if (!dueAt) return noDueDate;
  return format.dateTime(new Date(dueAt), { dateStyle: 'medium', timeStyle: 'short' });
}

function groupSeries(items: TaskSummaryResponse[]) {
  const groups = new Map<string, TaskSummaryResponse[]>();
  for (const task of items) {
    const key = task.recurrenceSourceId ?? task.id;
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  return [...groups.entries()];
}

function SeriesRow({ items, partial }: { items: TaskSummaryResponse[]; partial: boolean }) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const master = items.find((item) => item.recurrenceRule);
  const parts = new Map((master?.recurrenceRule ?? '').replace(/^RRULE:/i, '').toUpperCase().split(';').map((pair) => {
    const [key, value] = pair.split('=');
    return [key, value] as const;
  }));
  const count = Number(parts.get('INTERVAL') ?? 1);
  const frequency = parts.get('FREQ');
  const cadence = frequency === 'WEEKLY' ? t('repeatWeekly', { count }) : frequency === 'MONTHLY' ? t('repeatMonthly', { count })
    : frequency === 'DAILY' ? t('repeatDaily', { count }) : t('recurringTask');
  const weekdays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const days = parts.get('BYDAY')?.split(',').map((day) =>
    format.dateTime(new Date(Date.UTC(2024, 0, 1 + weekdays.indexOf(day))), { weekday: 'short', timeZone: 'UTC' }),
  ).join(', ') ?? parts.get('BYMONTHDAY');
  const deadline = (task: TaskSummaryResponse) => task.dueAt ? Date.parse(task.dueAt) : Infinity;
  const ordered = [...items].sort((a, b) => deadline(a) - deadline(b));
  const open = ordered.filter((task) => task.status.category !== 'DONE');
  const next = open.find((task) => !task.overdue && task.dueAt) ?? open[0];
  const late = open.filter((task) => task.overdue).length;
  return <li>
    <details>
      <summary className="cursor-pointer px-2 py-3 text-sm hover:bg-surface">
        <strong className="break-words">{master?.title ?? items[0].title}</strong>
        <span className="mt-1 flex flex-wrap justify-between gap-x-4 gap-y-1 ps-4 text-ink-muted">
          <span>{cadence}{days && ', ' + days}, {t(partial ? 'loadedSeries' : 'seriesCount', { count: items.length })}</span>
          {late > 0 && <span className="text-flagged">{t('overdue')} ({late})</span>}
          <span className="tabular-nums">{!next ? t('allFinished') : !next.dueAt ? t('noDueDate') :
            t(next.overdue ? 'lastDue' : 'nextDue', { date: dueLabel(next.dueAt, format, '') })}</span>
        </span>
      </summary>
      <ul className="border-s-2 border-ink ps-2">{ordered.map((task) => <TaskLink key={task.id} task={task} />)}</ul>
    </details>
  </li>;
}

const viewIcons = { list: List, board: Columns3, calendar: CalendarDays };

function Deadline({ task, timeOnly = false }: { task: TaskSummaryResponse; timeOnly?: boolean }) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const date = task.dueAt ? new Date(task.dueAt) : null;
  return <div className="task-deadline" data-late={task.overdue}>
    {task.overdue && <span>{t('overdue')}</span>}
    {date ? <time dateTime={task.dueAt ?? undefined}>
      {!timeOnly && <>
        <span className="deadline-date">{format.dateTime(date, { dateStyle: 'medium' })}</span>
        <span className="deadline-short">{format.dateTime(date, { dateStyle: 'short' })}</span>
      </>}
      <strong>{format.dateTime(date, { timeStyle: 'short' })}</strong>
    </time> : <span>{t('noDueDate')}</span>}
  </div>;
}

function TaskPriority({ task }: { task: TaskSummaryResponse }) {
  const t = useTranslations('Tasks');
  return <PriorityMark priority={task.priority.toLowerCase() as 'low' | 'medium' | 'high' | 'urgent'} label={t(`priority_${task.priority}`)} />;
}

function TaskLink({ task, agenda = false }: { task: TaskSummaryResponse; agenda?: boolean }) {
  const taskLink = useTaskLink();
  const category = task.status.category === 'DONE' ? 'done' : task.status.category === 'REVIEW' ? 'review' : task.status.category === 'IN_PROGRESS' ? 'progress' : 'todo';
  return <li data-stage={category} className={agenda ? 'agenda-row' : 'register-row'}>
    <Deadline task={task} timeOnly={agenda} />
    <Link {...taskLink(task.id)} className="ruler-title break-words hover:underline">{task.title}</Link>
    <div className="ruler-meta">
      <TaskPriority task={task} />
      <StatusMark category={category}>{task.status.name}</StatusMark>
    </div>
    <TaskExpand task={task} />
  </li>;
}

export function TaskWorkspace({ initialView = 'list' }: { initialView?: 'list' | 'board' | 'calendar' }) {
  const taskLink = useTaskLink();
  const t = useTranslations('Tasks');
  const profile = useAuthMe();
  const canCreate = profile.data?.permissions?.includes('tasks:write') === true;
  const queryClient = useQueryClient();
  const session = queryClient.getQueryData<SessionResponse>(['auth', 'session']);
  const [layout, setLayout] = useState<'list' | 'board' | 'calendar'>(initialView);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'' | 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('');
  const [sort, setSort] = useState<'-createdAt' | 'dueAt' | '-dueAt' | 'priority' | '-priority'>('-createdAt');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);
  const [boardMoveError, setBoardMoveError] = useState(false);
  const [boardColumnOffset, setBoardColumnOffset] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const calendarBounds = useMemo(() => calendarRange(calendarMonth), [calendarMonth]);
  const boardFilters = useMemo(() => ({ q: query.trim() || undefined, priority: priority || undefined, limit: '50', archived: 'exclude' as const }), [priority, query]);
  const filters = { ...boardFilters, sort };
  const filterCount = Number(Boolean(priority)) + Number(layout === 'list' && sort !== '-createdAt');
  const filtersActive = query.trim().length > 0 || priority !== '' || (layout === 'list' && sort !== '-createdAt');
  const clearFilters = () => { setSelectedDay(null); setQuery(''); setPriority(''); setSort('-createdAt'); };
  const listQuery = useInfiniteQuery({
    queryKey: taskKeys.list(filters),
    queryFn: ({ pageParam }) => fetchTasks({ ...filters, cursor: pageParam ?? undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const boardQuery = useTaskBoard(boardFilters);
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
  const range = { ...filters, dueFrom: calendarBounds.start, dueTo: calendarBounds.end, sort: 'dueAt' as const };
  const calendarQuery = useInfiniteQuery({
    queryKey: [...taskKeys.calendar(range), 'agenda'],
    queryFn: ({ pageParam }) => fetchTasks({ ...range, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: layout === 'calendar',
  });
  const monthItems = calendarQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const selectionExists = selectedDay !== null && monthItems.some((task) => task.dueAt && new Date(task.dueAt).setHours(0, 0, 0, 0) === selectedDay);
  const activeDay = selectionExists ? selectedDay : null;
  function changeMonth(offset: number) {
    setSelectedDay(null);
    setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }
  const format = useFormatter();
  const boardColumns = (boardQuery.data?.columns ?? []).filter((column) => column.status.active);
  const columnIndex = Math.min(boardColumnOffset, Math.max(0, boardColumns.length - 1));

  const viewToggle = <div role="group" aria-label={t('view')} className="view-switch">
    {(['list', 'board', 'calendar'] as const).map((value) => {
      const Icon = viewIcons[value];
      return <button key={value} type="button" aria-pressed={layout === value} onClick={() => setLayout(value)}
        className="min-h-11 text-sm hover:underline aria-pressed:bg-ink aria-pressed:text-paper">
        <Icon className="view-symbol" aria-hidden="true" />{t(value)}
      </button>;
    })}
  </div>;
  const listItems = listQuery.data?.pages.flatMap((page) => page.items) ?? [];
  return <div className="task-browser">
    <PageHeader title={t('title')} navigation={viewToggle}
      actions={canCreate && <ActionLink {...taskLink('new')} variant="primary"><ActionIcon name="create" inline />{t('createTask')}</ActionLink>} />
    <div className="task-filters" data-open={filterOpen}>
      <SearchField label={t('search')} value={query} onChange={(value) => { setQuery(value); setSelectedDay(null); }} />
      <IconButton className="filter-toggle" aria-label={filterCount ? `${t('filtersLabel')} (${filterCount})` : t('filtersLabel')}
        aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
        <ActionIcon name="filters" />
        {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
      </IconButton>
      <label className="grid gap-1 text-sm">{t('priority')}<select value={priority} onChange={(event) => { setPriority(event.target.value as typeof priority); setSelectedDay(null); }} className="form-control h-11"><option value="">{t('allPriorities')}</option>{(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => <option key={value} value={value}>{t(`priority_${value}`)}</option>)}</select></label>
      {layout === 'list' && <label className="grid gap-1 text-sm">{t('sort')}<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="form-control h-11"><option value="-createdAt">{t('newest')}</option><option value="dueAt">{t('dueSoonest')}</option><option value="-dueAt">{t('dueLatest')}</option><option value="priority">{t('priorityLowest')}</option><option value="-priority">{t('priorityHighest')}</option></select></label>}
      {filtersActive && <Button onClick={clearFilters}>{t('clearFilters')}</Button>}
    </div>
    {layout === 'list' && <section aria-label={t('list')} className="task-register mt-2"><div className="task-head">
      <span>{t('dueDate')}</span><span>{t('task')}</span><span>{t('priority')}</span><span>{t('status')}</span>
    </div>{listQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : listQuery.isError ? <ErrorNotice error={listQuery.error} /> : listItems.length ? <ul>{groupSeries(listItems).map(([id, items]) =>
      items.length === 1 && !items[0].recurrenceRule && !items[0].recurrenceSourceId
        ? <TaskLink key={id} task={items[0]} />
        : <SeriesRow key={id} items={items} partial={listQuery.hasNextPage} />,
    )}</ul> : <div className="mt-4">{filtersActive ? <EmptyState action={<Button onClick={clearFilters}>{t('clearFilters')}</Button>}>{t('noMatches')}</EmptyState> : <EmptyState action={canCreate ? <ActionLink {...taskLink('new')} variant="primary"><ActionIcon name="create" inline />{t('createTask')}</ActionLink> : undefined}>{t('noTasks')}</EmptyState>}</div>}{listQuery.hasNextPage && <Button onClick={() => void listQuery.fetchNextPage()} disabled={listQuery.isFetchingNextPage} className="mt-4">{listQuery.isFetchingNextPage ? t('loading') : t('more')}</Button>}</section>}
    {layout === 'board' && <>
      {boardColumns.length > 1 && <div className="board-jump mt-4 flex items-center justify-between gap-2 min-[640px]:hidden">
        <IconButton aria-label={t('previousColumn')} onClick={() => setBoardColumnOffset(Math.max(0, columnIndex - 1))} disabled={columnIndex === 0}><ActionIcon name="previous" /></IconButton>
        <select aria-label={t('jumpColumn')} className="form-control w-full" value={columnIndex} onChange={(event) => setBoardColumnOffset(Number(event.target.value))}>
          {boardColumns.map((column, index) => <option key={column.status.id} value={index}>{column.status.name} ({column.items.length}{column.nextCursor ? '+' : ''})</option>)}
        </select>
        <IconButton aria-label={t('nextColumn')} data-testid="board-next-columns" onClick={() => setBoardColumnOffset(columnIndex + 1)} disabled={columnIndex >= boardColumns.length - 1}><ActionIcon name="next" /></IconButton>
        <span className="sr-only" aria-live="polite">{t('columnPosition', { current: columnIndex + 1, total: boardColumns.length })}</span>
      </div>}
      {boardMoveError && <p role="alert" className="mt-3 border-s-2 border-flagged bg-surface px-4 py-3 text-sm">{t('moveFailed')}</p>}
      {boardQuery.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : boardQuery.isError ? <ErrorNotice error={boardQuery.error} /> : boardColumns.length === 0 ? <div className="mt-4">{filtersActive ? <EmptyState action={<Button onClick={clearFilters}>{t('clearFilters')}</Button>}>{t('noMatches')}</EmptyState> : <EmptyState>{t('noTasks')}</EmptyState>}</div> : <section data-testid="board-viewport" aria-label={t('board')} className="mt-3 min-w-0 overflow-x-auto pb-3"><div className="dispatch-lanes">{boardColumns.map((column, index) => <div key={column.status.id} className={`min-w-0 ${index === columnIndex ? '' : 'max-[639px]:hidden'}`}><BoardColumn column={column} otherColumns={boardColumns} movePending={moveMutation.isPending} onMove={(task, statusId, afterTaskId) => moveMutation.mutate({ taskId: task.id, statusId, afterTaskId, version: task.version })} onLoadMore={async (statusId, cursor) => {
        const pageFilters = { ...boardFilters, cursor };
        const key = taskKeys.boardColumn(statusId, pageFilters);
        const page = await queryClient.fetchQuery({ queryKey: key, queryFn: () => fetchTaskBoardColumn(statusId, pageFilters) });
        queryClient.setQueryData(taskKeys.board(boardFilters), (current: BoardResponse | undefined) => current ? ({ ...current, columns: current.columns.map((item) => item.status.id === statusId ? { ...item, items: [...item.items, ...page.items], nextCursor: page.nextCursor } : item) }) : current);
      }} /></div>)}</div></section>}
    </>}
    {layout === 'calendar' && <section aria-label={t('calendar')} className="task-calendar">
      <div>
        <div className="month-heading">
          <IconButton aria-label={t('previousMonth')} onClick={() => changeMonth(-1)}><ActionIcon name="previous" /></IconButton>
          <h2 aria-live="polite">{format.dateTime(calendarMonth, { month: 'long', year: 'numeric' })}</h2>
          <IconButton aria-label={t('nextMonth')} onClick={() => changeMonth(1)}><ActionIcon name="next" /></IconButton>
        </div>
        <div className="flex items-center justify-between">
          <button type="button" className="date-toggle" aria-expanded={datesOpen} onClick={() => setDatesOpen(!datesOpen)}>{t(datesOpen ? 'hideDates' : 'showDates')}</button>
          <button type="button" className="min-h-11 underline" aria-pressed={activeDay === null} onClick={() => setSelectedDay(null)}>{t('allDates')}</button>
        </div>
        <div className={datesOpen ? '' : 'hidden lg:block'}>
          <MonthGrid month={calendarMonth} tasks={monthItems} selected={activeDay} choose={(day) => { setSelectedDay(day); setDatesOpen(false); }} />
        </div>
      </div>
      <div className="min-w-0">
        {calendarQuery.isPending ? <Feedback>{t('loading')}</Feedback> : calendarQuery.isError && !monthItems.length ? <ErrorNotice error={calendarQuery.error} /> :
          monthItems.length ? agendaGroups(monthItems, t('noDueDate'), format)
            .filter((group) => activeDay === null || group.key === String(activeDay))
            .map((group) => <section key={group.key} className="agenda-day">
              <h3>{group.label}<span aria-hidden="true">{group.tasks.length}</span></h3>
              <ul>{group.tasks.map((task) => <TaskLink key={task.id} task={task} agenda />)}</ul>
            </section>) : <Feedback tone="empty">{t('calendarEmpty')}</Feedback>}
        {calendarQuery.isFetchNextPageError && <ErrorNotice error={calendarQuery.error} />}
        {calendarQuery.hasNextPage && <Button className="mt-4" disabled={calendarQuery.isFetchingNextPage} onClick={() => void calendarQuery.fetchNextPage()}>
          {calendarQuery.isFetchingNextPage ? t('loading') : t('more')}
        </Button>}
      </div>
    </section>}
  </div>;
}


function MonthGrid({ month, tasks, selected, choose }: {
  month: Date; tasks: TaskSummaryResponse[]; selected: number | null; choose: (stamp: number) => void;
}) {
  const t = useTranslations('Tasks');
  const format = useFormatter();
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const blanks = new Date(year, monthIndex, 1).getDay();
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const counts = new Map<number, number>();
  for (const task of tasks) {
    if (!task.dueAt) continue;
    const due = new Date(task.dueAt);
    const stamp = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
    counts.set(stamp, (counts.get(stamp) ?? 0) + 1);
  }
  const cells = [...Array.from({ length: blanks }, () => null), ...Array.from({ length: days }, (_, index) => index + 1)];
  const sunday = new Date(2026, 0, 4);
  return (
    <div className="mt-4">
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-muted">{Array.from({ length: 7 }, (_, index) => <span key={index}>{format.dateTime(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + index), { weekday: 'short' })}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1 text-center text-sm">
        {cells.map((day, index) => {
          if (!day) return <span key={index} />;
          const date = new Date(year, monthIndex, day);
          const stamp = date.getTime();
          const count = counts.get(stamp);
          return count ? <button key={index} type="button" className="agenda-date" aria-pressed={selected === stamp}
            aria-label={t('dateCount', { date: format.dateTime(date, { dateStyle: 'full' }), count })} onClick={() => choose(stamp)}>
            {day}<small>{count}</small>
          </button> : <span key={index} className="agenda-date text-ink-muted">{day}</span>;
        })}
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

function BoardColumn({ column, otherColumns, movePending, onMove, onLoadMore }: { column: BoardColumnResponse; otherColumns: BoardColumnResponse[]; movePending: boolean; onMove: (task: TaskSummaryResponse, statusId: string, afterTaskId: string | null) => void; onLoadMore: (statusId: string, cursor: string) => Promise<void> }) {
  const taskLink = useTaskLink();
  const t = useTranslations('Tasks');
  const [loadingMore, setLoadingMore] = useState(false);
  const [problem, setProblem] = useState(false);
  const statuses = otherColumns.map((item) => item.status);
  return <section aria-label={`${column.status.name}, ${column.items.length}`} className="dispatch-column">
    <h2 className="flex items-center justify-between gap-3 px-3 py-2 text-sm font-semibold"><span className="min-w-0 break-words">{column.status.name}</span><span className="shrink-0 font-normal tabular-nums text-ink-muted">{column.items.length}{column.nextCursor ? '+' : ''}</span></h2>
    {column.items.length === 0 ? <p className="px-3 py-4 text-sm text-ink-muted">{t('emptyColumn')}</p> : <ul>{column.items.map((task, index) => <li key={task.id} data-active={column.status.category === 'IN_PROGRESS'} className="dispatch-slip">
      <div className="work-meta">
        <TaskPriority task={task} />
        <Deadline task={task} />
        <TaskExpand task={task} />
      </div>
      <Link {...taskLink(task.id)} className="dispatch-title break-words hover:underline">{task.title}</Link>
      <div className="dispatch-move flex items-center">
        <select aria-label={`${t('status')}: ${task.title}`} disabled={movePending} value={column.status.id}
          onChange={(event) => onMove(task, event.target.value, null)} className="min-h-11 min-w-0 flex-1 bg-transparent px-3">
          {statuses.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}
        </select>
        {column.items.length > 1 && <label className="relative grid size-11 place-items-center border-s border-rule focus-within:outline-2" title={t('moveTask')}>
          <ArrowUpDown size={16} aria-hidden="true" />
          <select aria-label={`${t('moveTask')}: ${task.title}`} disabled={movePending} value={column.items[index - 1]?.id ?? ''}
            onChange={(event) => onMove(task, column.status.id, event.target.value || null)} className="absolute inset-0 size-full cursor-pointer opacity-0">
            <option value="">{t('topOfColumn')}</option>
            {column.items.filter((item) => item.id !== task.id).map((item) => <option key={item.id} value={item.id}>{t('afterTask')}: {item.title}</option>)}
          </select>
        </label>}
      </div>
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
