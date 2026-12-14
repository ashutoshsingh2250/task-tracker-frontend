import { apiRequest } from '../../../lib/api/http';

export type NotificationItem = {
  id: string;
  type?: string;
  title?: string;
  body?: string;
  message?: string;
  createdAt?: string;
  readAt?: string | null;
  read?: boolean;
  data?: Record<string, unknown>;
};

export type NotificationPreferences = {
  email?: boolean;
  push?: boolean;
  [key: string]: unknown;
};

export type PushConfig = { enabled?: boolean; publicKey?: string | null; vapidPublicKey?: string | null };
export type NotificationFailure = { id?: string; channel?: string; errorClass?: string; occurredAt?: string; notificationId?: string };

export async function listNotifications(): Promise<NotificationItem[]> {
  const result = await apiRequest<NotificationItem[] | { items?: NotificationItem[] }>('/api/v1/notifications');
  return Array.isArray(result) ? result : result.items ?? [];
}
export const markNotificationRead = (id: string) => apiRequest<void>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
export const getNotificationPreferences = () => apiRequest<NotificationPreferences>('/api/v1/notifications/preferences');
export const updateNotificationPreferences = (input: NotificationPreferences) => apiRequest<NotificationPreferences>('/api/v1/notifications/preferences', { method: 'PATCH', body: input });
export const getPushConfig = () => apiRequest<PushConfig>('/api/v1/notifications/push/config');
export const registerPushSubscription = (input: Record<string, unknown>) => apiRequest<void>('/api/v1/notifications/push-subscriptions', { method: 'PUT', body: input });
export const removePushSubscription = (input: Record<string, unknown>) => apiRequest<void>('/api/v1/notifications/push-subscriptions', { method: 'DELETE', body: input });
export async function listNotificationFailures(): Promise<NotificationFailure[]> {
  const result = await apiRequest<NotificationFailure[] | { items?: NotificationFailure[] }>('/api/v1/notifications/admin/failures');
  return Array.isArray(result) ? result : result.items ?? [];
}
