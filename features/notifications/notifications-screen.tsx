'use client';

import { Dialog } from '../../components/overlay';

import { Feedback, PageHeader } from '../../components/page-surface';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api/http';
import { Button } from '../../components/button';
import { getNotificationPreferences, getPushConfig, listNotificationFailures, listNotifications, markNotificationRead, registerPushSubscription, removePushSubscription, updateNotificationPreferences, type NotificationItem } from './api/notifications';

type SessionMe = { permissions?: string[] };

function dayKey(value: string | undefined) {
  if (!value) return 'unknown';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function isRead(item: NotificationItem) {
  return item.readAt !== undefined ? Boolean(item.readAt) : Boolean(item.read);
}

function errorText(error: unknown, denied: string, fallback: string) {
  return error instanceof ApiError && error.status === 403 ? denied : fallback;
}

export function NotificationsScreen() {
  const t = useTranslations('Notifications');
  const closeText = useTranslations('Tasks');
  const format = useFormatter();
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => typeof window === 'undefined' || !('Notification' in window) ? 'unsupported' : Notification.permission);
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: listNotifications });
  const preferences = useQuery({ queryKey: ['notifications', 'preferences'], queryFn: getNotificationPreferences });
  const pushConfig = useQuery({ queryKey: ['notifications', 'push-config'], queryFn: getPushConfig });
  const me = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<SessionMe>('/api/v1/auth/me') });
  const canReviewFailures = me.data?.permissions?.includes('settings:write') === true;
  const failures = useQuery({ queryKey: ['notifications', 'failures'], queryFn: listNotificationFailures, enabled: canReviewFailures });
  const markRead = useMutation({ mutationFn: markNotificationRead, onSuccess: async () => { await client.invalidateQueries({ queryKey: ['notifications'] }); }, onError: (cause) => setError(errorText(cause, t('accessDenied'), t('requestError'))) });
  const savePreferences = useMutation({ mutationFn: updateNotificationPreferences, onSuccess: async () => { setNotice(t('preferencesSaved')); await client.invalidateQueries({ queryKey: ['notifications', 'preferences'] }); }, onError: (cause) => setError(errorText(cause, t('accessDenied'), t('requestError'))) });
  const canPush = pushConfig.data?.enabled !== false && pushConfig.data?.publicKey !== null;
  const currentPreferences = preferences.data ?? {};

  function dayLabel(value: string | undefined) {
    if (!value) return t('unknownDate');
    const date = new Date(value);
    if (Number.isNaN(date.valueOf())) return value;
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diff = Math.round((start - day) / 86400000);
    if (diff === 0) return t('today');
    if (diff === 1) return t('yesterday');
    return format.dateTime(date, { dateStyle: 'medium' });
  }

  function timeLabel(value: string | undefined) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? value : format.dateTime(date, { timeStyle: 'short', hourCycle: 'h23' });
  }

  const groups: { key: string; label: string; items: NotificationItem[] }[] = [];
  for (const item of notifications.data ?? []) {
    if (unreadOnly && isRead(item)) continue;
    const key = dayKey(item.createdAt);
    const last = groups.at(-1);
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: dayLabel(item.createdAt), items: [item] });
  }

  async function enablePush() {
    setError('');
    setNotice('');
    if (!canPush || !('serviceWorker' in navigator) || !('PushManager' in window)) { setError(t('pushUnavailable')); return; }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') { setError(t('pushPermissionDenied')); return; }
      const registration = await navigator.serviceWorker.ready;
      const key = pushConfig.data?.publicKey ?? pushConfig.data?.vapidPublicKey;
      if (!key) { setError(t('pushUnavailable')); return; }
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const json = subscription.toJSON();
      await registerPushSubscription({ endpoint: json.endpoint, expirationTime: json.expirationTime, keys: json.keys });
      setNotice(t('pushEnabled'));
      savePreferences.mutate({ ...currentPreferences, push: true });
    } catch (cause) { setError(errorText(cause, t('accessDenied'), t('requestError'))); }
  }

  async function disablePush() {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const json = subscription.toJSON();
        await removePushSubscription({ endpoint: json.endpoint });
        await subscription.unsubscribe();
      }
      savePreferences.mutate({ ...currentPreferences, push: false });
      setNotice(t('pushDisabled'));
    } catch (cause) { setError(errorText(cause, t('accessDenied'), t('requestError'))); }
  }

  function updateChannel(channel: 'email' | 'push', enabled: boolean) {
    savePreferences.mutate({ ...currentPreferences, [channel]: enabled });
  }

  return <section className="operations inbox-work" aria-labelledby="notifications-title">
    <PageHeader id="notifications-title" title={t('title')} description={t('description')} />
    {!showPreferences && error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    {!showPreferences && notice && <p role="status" className="mt-4 text-sm text-ink-muted">{notice}</p>}
    <div className="mt-6">
      <section aria-labelledby="inbox-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="inbox-title" className="section-title">{t('inbox')}</h2>
          <div className="flex flex-wrap gap-2">
            <Button aria-haspopup="dialog" onClick={() => { setError(''); setNotice(''); setShowPreferences(true); }}>{t('preferences')}</Button>
            <Button onClick={() => notifications.refetch()}>{t('refresh')}</Button>
          </div>
        </div>
        <label className="unread-filter">
          <input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />
          {t('onlyUnread')}
        </label>
        {notifications.isLoading ? <Feedback className="mt-4">{t('loading')}</Feedback> : notifications.isError ? <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback> : groups.length ? <div className="mt-4">{groups.map((group) => <section key={group.key} aria-labelledby={`inbox-${group.key}`} className="mt-6 first:mt-0"><h3 id={`inbox-${group.key}`} className="text-sm font-semibold text-ink-muted">{group.label}</h3><ol className="mt-2 ruled-list">{group.items.map((item) => {
          const read = isRead(item);
          return <li key={item.id} data-unread={!read} className="flex items-start justify-between gap-4 border-b border-rule py-4 last:border-b-0">
            <div className="min-w-0">
              {!read && <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary"><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />{t('unread')}</p>}
              <p className="font-semibold">{item.title ?? item.type ?? t('notification')}</p>
              <p className="mt-1 text-sm text-ink-muted">{item.body ?? item.message ?? ''}</p>
              <p className="mt-2 text-xs tabular-nums text-ink-muted">{timeLabel(item.createdAt)}</p>
            </div>
            {!read && <Button onClick={() => markRead.mutate(item.id)} disabled={markRead.isPending}>{t('markRead')}</Button>}
          </li>;
        })}</ol></section>)}</div> : <Feedback tone="empty" className="mt-4">{t(unreadOnly ? 'noneUnread' : 'empty')}</Feedback>}
      </section>
      {showPreferences && <Dialog className="review-popup" titleId="preferences-title" pending={savePreferences.isPending} onClose={() => setShowPreferences(false)}>
        <h2 id="preferences-title" className="section-title">{t('preferences')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('preferencesHint')}</p>
        <div className="mt-4 space-y-3">
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={currentPreferences.email !== false} onChange={(event) => updateChannel('email', event.target.checked)} />{t('email')}</label>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={currentPreferences.push === true} onChange={(event) => updateChannel('push', event.target.checked)} />{t('push')}</label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {permission === 'granted' && currentPreferences.push === true ? <Button onClick={disablePush}>{t('disablePush')}</Button> : <Button variant="primary" onClick={enablePush} disabled={!canPush}>{t('enablePush')}</Button>}
          {permission === 'unsupported' && <p className="self-center text-sm text-ink-muted">{t('pushUnavailable')}</p>}
        </div>
        <p className="mt-3 text-xs text-ink-muted">{t('iosHint')}</p>
        {error && <Feedback tone="error">{error}</Feedback>}
        {notice && <Feedback>{notice}</Feedback>}
        <Button className="mt-4" disabled={savePreferences.isPending} onClick={() => setShowPreferences(false)}>{closeText('closePopup')}</Button>
      </Dialog>}
    </div>
    {canReviewFailures && <section className="mt-8 border-t border-rule pt-6" aria-labelledby="failures-title">
      <h2 id="failures-title" className="section-title">{t('failures')}</h2>
      {failures.isLoading ? <Feedback className="mt-4">{t('loading')}</Feedback> : failures.isError ? <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback> : failures.data?.length ? <ul className="mt-4 ruled-list">{failures.data.map((failure, index) => <li key={failure.id ?? `${failure.notificationId}-${index}`} className="py-3 text-sm"><span className="font-semibold">{failure.channel ?? t('unknownChannel')}</span><span className="ms-2 text-ink-muted">{failure.errorClass ?? t('unknownFailure')} {timeLabel(failure.occurredAt)}</span></li>)}</ul> : <p className="mt-3 text-sm text-ink-muted">{t('noFailures')}</p>}
    </section>}
  </section>;
}
