'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api/http';
import { Button } from '../../components/button';
import { getNotificationPreferences, getPushConfig, listNotificationFailures, listNotifications, markNotificationRead, registerPushSubscription, removePushSubscription, updateNotificationPreferences, type NotificationItem } from './api/notifications';

type SessionMe = { permissions?: string[] };
function readableTime(value: string | undefined) { if (!value) return ''; const date = new Date(value); return Number.isNaN(date.valueOf()) ? value : date.toLocaleString(); }
function isRead(item: NotificationItem) { return item.readAt !== undefined ? Boolean(item.readAt) : Boolean(item.read); }
function errorText(error: unknown, fallback: string) { return error instanceof ApiError && error.status === 403 ? 'You do not have access to this notification action.' : fallback; }

export function NotificationsScreen() {
  const t = useTranslations('Notifications');
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => typeof window === 'undefined' || !('Notification' in window) ? 'unsupported' : Notification.permission);
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: listNotifications });
  const preferences = useQuery({ queryKey: ['notifications', 'preferences'], queryFn: getNotificationPreferences });
  const pushConfig = useQuery({ queryKey: ['notifications', 'push-config'], queryFn: getPushConfig });
  const me = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<SessionMe>('/api/v1/auth/me') });
  const failures = useQuery({ queryKey: ['notifications', 'failures'], queryFn: listNotificationFailures, enabled: me.data?.permissions?.includes('settings:write') === true });
  const markRead = useMutation({ mutationFn: markNotificationRead, onSuccess: async () => { await client.invalidateQueries({ queryKey: ['notifications'] }); }, onError: (cause) => setError(errorText(cause, t('requestError'))) });
  const savePreferences = useMutation({ mutationFn: updateNotificationPreferences, onSuccess: async () => { setNotice(t('preferencesSaved')); await client.invalidateQueries({ queryKey: ['notifications', 'preferences'] }); }, onError: (cause) => setError(errorText(cause, t('requestError'))) });
  const canPush = pushConfig.data?.enabled !== false && pushConfig.data?.publicKey !== null;
  const currentPreferences = preferences.data ?? {};

  async function enablePush() {
    setError(''); setNotice('');
    if (!canPush || !('serviceWorker' in navigator) || !('PushManager' in window)) { setError(t('pushUnavailable')); return; }
    try {
      const result = await Notification.requestPermission(); setPermission(result);
      if (result !== 'granted') { setError(t('pushPermissionDenied')); return; }
      const registration = await navigator.serviceWorker.ready;
      const key = pushConfig.data?.publicKey ?? pushConfig.data?.vapidPublicKey;
      if (!key) { setError(t('pushUnavailable')); return; }
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const json = subscription.toJSON();
      await registerPushSubscription({ endpoint: json.endpoint, expirationTime: json.expirationTime, keys: json.keys });
      setNotice(t('pushEnabled')); savePreferences.mutate({ ...currentPreferences, push: true });
    } catch (cause) { setError(errorText(cause, t('requestError'))); }
  }
  async function disablePush() {
    try { const registration = await navigator.serviceWorker.ready; const subscription = await registration.pushManager.getSubscription(); if (subscription) { const json = subscription.toJSON(); await removePushSubscription({ endpoint: json.endpoint }); await subscription.unsubscribe(); } savePreferences.mutate({ ...currentPreferences, push: false }); setNotice(t('pushDisabled')); } catch (cause) { setError(errorText(cause, t('requestError'))); }
  }
  function updateChannel(channel: 'email' | 'push', enabled: boolean) { savePreferences.mutate({ ...currentPreferences, [channel]: enabled }); }

  return <section className="px-4 py-6 sm:px-7" aria-labelledby="notifications-title">
    <header className="border-b border-rule pb-5"><h1 id="notifications-title" className="font-display text-title font-bold">{t('title')}</h1><p className="mt-2 text-sm text-ink-muted">{t('description')}</p></header>
    {error && <p role="alert" className="mt-4 border-s-2 border-flagged bg-surface px-3 py-2 text-sm text-flagged">{error}</p>}{notice && <p role="status" className="mt-4 text-sm text-ink-muted">{notice}</p>}
    <section className="mt-6" aria-labelledby="inbox-title"><div className="flex items-center justify-between"><h2 id="inbox-title" className="font-display text-section font-semibold">{t('inbox')}</h2><Button onClick={() => notifications.refetch()}>{t('refresh')}</Button></div>{notifications.isLoading ? <p className="mt-4 text-sm text-ink-muted">{t('loading')}</p> : notifications.isError ? <p role="alert" className="mt-4 text-sm text-flagged">{t('requestError')}</p> : notifications.data?.length ? <ol className="mt-4 divide-y divide-rule border-y border-rule">{notifications.data.map((item) => <li key={item.id} className={`flex items-start justify-between gap-4 py-4 ${isRead(item) ? '' : 'border-s-2 border-signal ps-3'}`}><div className="min-w-0"><p className="font-semibold">{item.title ?? item.type ?? t('notification')}</p><p className="mt-1 text-sm text-ink-muted">{item.body ?? item.message ?? ''}</p><p className="mt-2 text-xs text-ink-muted">{readableTime(item.createdAt)}</p></div>{!isRead(item) && <Button onClick={() => markRead.mutate(item.id)} disabled={markRead.isPending}>{t('markRead')}</Button>}</li>)}</ol> : <p className="mt-4 border-y border-rule py-6 text-sm text-ink-muted">{t('empty')}</p>}</section>
    <section className="mt-8 border-t border-rule pt-6" aria-labelledby="preferences-title"><h2 id="preferences-title" className="font-display text-section font-semibold">{t('preferences')}</h2><p className="mt-1 text-sm text-ink-muted">{t('preferencesHint')}</p><div className="mt-4 space-y-3"><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={currentPreferences.email !== false} onChange={(event) => updateChannel('email', event.target.checked)} />{t('email')}</label><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={currentPreferences.push === true} onChange={(event) => updateChannel('push', event.target.checked)} />{t('push')}</label></div><div className="mt-5 flex flex-wrap gap-2">{permission === 'granted' && currentPreferences.push === true ? <Button onClick={disablePush}>{t('disablePush')}</Button> : <Button variant="primary" onClick={enablePush} disabled={!canPush}>{t('enablePush')}</Button>}{permission === 'unsupported' && <p className="self-center text-sm text-ink-muted">{t('pushUnavailable')}</p>}</div><p className="mt-3 text-xs text-ink-muted">{t('iosHint')}</p></section>
    {failures.data && <section className="mt-8 border-t border-rule pt-6" aria-labelledby="failures-title"><h2 id="failures-title" className="font-display text-section font-semibold">{t('failures')}</h2>{failures.data.length ? <ul className="mt-4 divide-y divide-rule border-y border-rule">{failures.data.map((failure, index) => <li key={failure.id ?? `${failure.notificationId}-${index}`} className="py-3 text-sm"><span className="font-semibold">{failure.channel ?? t('unknownChannel')}</span><span className="ms-2 text-ink-muted">{failure.errorClass ?? t('unknownFailure')} {readableTime(failure.occurredAt)}</span></li>)}</ul> : <p className="mt-3 text-sm text-ink-muted">{t('noFailures')}</p>}</section>}
  </section>;
}
