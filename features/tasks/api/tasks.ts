'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../../lib/api/http';
import type {
  BoardResponse,
  CreateTaskStatusDto,
  CreateTaskDto,
  MoveTaskDto,
  TaskActivityPageResponse,
  TaskChangeResponse,
  TaskPageResponse,
  TaskResponse,
  TaskStatusResponse,
  TaskWatcherPageResponse,
  TasksControllerListData,
  UpdateTaskStatusDto,
  UpdateTaskDto,
} from '../../../lib/api/generated/types.gen';

export type { TaskActivityPageResponse, TaskWatcherPageResponse } from '../../../lib/api/generated/types.gen';

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (filters: TasksControllerListData['query']) => [...taskKeys.lists(), filters] as const,
  mine: (filters: TasksControllerListData['query']) => [...taskKeys.all, 'mine', filters] as const,
  detail: (taskId: string) => [...taskKeys.all, 'detail', taskId] as const,
  board: (filters: Partial<TaskFilters> = {}) => [...taskKeys.all, 'board', filters] as const,
  boardColumn: (statusId: string, cursor?: string | null, limit?: string) => [...taskKeys.all, 'board-column', statusId, { cursor, limit }] as const,
  statuses: (includeInactive = false) => [...taskKeys.all, 'statuses', ...(includeInactive ? ['all'] : [])] as const,
  calendar: (filters: TasksControllerListData['query']) => [...taskKeys.all, 'calendar', filters] as const,
  activity: (taskId: string) => [...taskKeys.all, 'activity', taskId] as const,
  watchers: (taskId: string) => [...taskKeys.all, 'watchers', taskId] as const,
  comments: (taskId: string) => [...taskKeys.all, 'comments', taskId] as const,
};

type TaskFilters = NonNullable<TasksControllerListData['query']>;

function queryString(filters: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) query.set(key, value);
  }
  return query.size ? `?${query.toString()}` : '';
}

export async function fetchTasks(filters: TaskFilters = {}): Promise<TaskPageResponse> {
  return apiRequest<TaskPageResponse>(`/api/v1/tasks${queryString(filters)}` as `/api/v1/${string}`);
}

export async function fetchMyTasks(filters: TaskFilters = {}): Promise<TaskPageResponse> {
  return apiRequest<TaskPageResponse>(`/api/v1/tasks/mine${queryString(filters)}` as `/api/v1/${string}`);
}

export async function fetchTask(taskId: string): Promise<TaskResponse> {
  return apiRequest<TaskResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}`);
}

export async function fetchTaskBoard(filters: Partial<TaskFilters> = {}): Promise<BoardResponse> {
  return apiRequest<BoardResponse>(`/api/v1/tasks/board${queryString(filters)}` as `/api/v1/${string}`);
}

export async function fetchTaskBoardColumn(statusId: string, filters: { cursor?: string; limit?: string } = {}): Promise<TaskPageResponse> {
  const params = new URLSearchParams();
  if (filters.cursor) params.set('cursor', filters.cursor);
  if (filters.limit) params.set('limit', filters.limit);
  const suffix = params.size ? `?${params.toString()}` : '';
  return apiRequest<TaskPageResponse>(`/api/v1/tasks/board/${encodeURIComponent(statusId)}${suffix}`);
}

export async function fetchTaskStatuses(includeInactive = false): Promise<TaskStatusResponse[]> {
  return apiRequest<TaskStatusResponse[]>(`/api/v1/task-statuses${includeInactive ? '?includeInactive=true' : ''}`);
}

export const createTaskStatus = (input: CreateTaskStatusDto) => apiRequest<TaskStatusResponse>('/api/v1/task-statuses', { method: 'POST', body: input });
export const updateTaskStatus = (id: string, input: UpdateTaskStatusDto) => apiRequest<TaskStatusResponse>(`/api/v1/task-statuses/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const deactivateTaskStatus = (id: string) => apiRequest<TaskStatusResponse>(`/api/v1/task-statuses/${encodeURIComponent(id)}`, { method: 'DELETE' });

export async function fetchTaskActivity(taskId: string): Promise<TaskActivityPageResponse> {
  return apiRequest<TaskActivityPageResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}/activity`);
}

export async function fetchTaskWatchers(taskId: string): Promise<TaskWatcherPageResponse> {
  return apiRequest<TaskWatcherPageResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}/watchers`);
}

export type TaskComment = { id: string; taskId: string; authorId: string | null; body: string; mentionedUserIds: string[]; deletedAt: string | null; createdAt: string; updatedAt: string };
export type TaskAttachment = { id: string; taskId: string; fileName: string; contentType: string; sizeBytes: number; objectKey: string; uploadUrl: string | null; uploadedById: string; deletedAt: string | null; createdAt: string; updatedAt: string };

export async function fetchTaskComments(taskId: string): Promise<{ items: TaskComment[]; nextCursor: string | null }> {
  return apiRequest(`/api/v1/tasks/${encodeURIComponent(taskId)}/comments`);
}

export async function fetchTaskAttachments(taskId: string): Promise<TaskAttachment[]> {
  return apiRequest(`/api/v1/tasks/${encodeURIComponent(taskId)}/attachments`);
}

export async function addTaskWatcher(taskId: string, userId: string) {
  return apiRequest(`/api/v1/tasks/${encodeURIComponent(taskId)}/watchers`, { method: 'POST', body: { userId } });
}

export async function removeTaskWatcher(taskId: string, userId: string) {
  return apiRequest(`/api/v1/tasks/${encodeURIComponent(taskId)}/watchers/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export async function createTaskComment(taskId: string, body: { body: string }) {
  return apiRequest<TaskComment>(`/api/v1/tasks/${encodeURIComponent(taskId)}/comments`, { method: 'POST', body });
}

export async function createTaskAttachment(taskId: string, body: { fileName: string; contentType: string; sizeBytes: number }) {
  return apiRequest<TaskAttachment>(`/api/v1/tasks/${encodeURIComponent(taskId)}/attachments/url`, { method: 'POST', body });
}

export async function createTask(input: CreateTaskDto): Promise<TaskChangeResponse> {
  return apiRequest<TaskChangeResponse>('/api/v1/tasks', { method: 'POST', body: input });
}

export async function updateTask(taskId: string, input: UpdateTaskDto): Promise<TaskChangeResponse> {
  return apiRequest<TaskChangeResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}`, { method: 'PATCH', body: input });
}

export async function moveTask(taskId: string, input: MoveTaskDto): Promise<TaskChangeResponse> {
  return apiRequest<TaskChangeResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}/move`, { method: 'POST', body: input });
}

export async function archiveTask(taskId: string, version: number): Promise<TaskChangeResponse> {
  return apiRequest<TaskChangeResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}?version=${version}`, { method: 'DELETE' });
}

export async function restoreTask(taskId: string, version: number): Promise<TaskChangeResponse> {
  return apiRequest<TaskChangeResponse>(`/api/v1/tasks/${encodeURIComponent(taskId)}/restore`, { method: 'POST', body: { version } });
}

export function useTasks(filters: TaskFilters = {}) {
  return useQuery({ queryKey: taskKeys.list(filters), queryFn: () => fetchTasks(filters) });
}

export function useTask(taskId: string) {
  return useQuery({ queryKey: taskKeys.detail(taskId), queryFn: () => fetchTask(taskId), enabled: Boolean(taskId) });
}

export function useMyTasks(filters: TaskFilters = {}) {
  return useQuery({ queryKey: taskKeys.mine(filters), queryFn: () => fetchMyTasks(filters) });
}

export function useTaskBoard(filters: Partial<TaskFilters> = {}) {
  return useQuery({ queryKey: taskKeys.board(filters), queryFn: () => fetchTaskBoard(filters) });
}

export function useTaskBoardColumn(statusId: string, filters: { cursor?: string; limit?: string } = {}) {
  return useQuery({ queryKey: taskKeys.boardColumn(statusId, filters.cursor, filters.limit), queryFn: () => fetchTaskBoardColumn(statusId, filters), enabled: Boolean(statusId) });
}

export function useTaskStatuses() {
  return useQuery({ queryKey: taskKeys.statuses(), queryFn: () => fetchTaskStatuses() });
}

