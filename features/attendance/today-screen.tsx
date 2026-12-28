'use client';

import { Button } from '../../components/button';
import { WorkDialog } from '../../components/work-dialog';
import { ChevronsRight } from 'lucide-react';
import { iconSize, iconStrokeWidth } from '../../components/icons';
import { Feedback, PageHeader } from '../../components/page-surface';

import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { leaveTypeName, useLeaveBalances } from '../leave/api';
import { SlideTrack } from '../../components/slide-track';
import { ApiError, apiRequest } from '../../lib/api/http';
import type { AttendanceDayResponse, MyContextResponse, MyScheduleResponse, OfflinePunchDto, OfflineSyncResponse, PunchResultResponse, SelfieUploadResponse, SessionResponse, TodayResponse } from '../../lib/api/generated/types.gen';
import { listQueuedPunches, queueCapture, removeQueuedPunches, SNAPSHOT_KEY, type AttendanceSnapshot } from '../../lib/offline-punch-queue';
import { TodayWork } from './today-work';
import { AttendanceTimeline } from './attendance-timeline';
import { collectPosition } from './collect-position';
import { SelfieCapture } from './selfie-capture';

type TodayData = Omit<TodayResponse, 'punchState'> & {
  punchState: (Pick<AttendanceDayResponse, 'status' | 'workedMinutes' | 'firstIn' | 'lastOut'> & { lastOut: string | null }) | null;
};

function locationErrorCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'number' ? error.code : undefined;
}

function getPunchError(error: unknown, t: ReturnType<typeof useTranslations<'Today'>>) {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      const code = error.problem?.type?.split(':').at(-1);
      if (code === 'already-checked-in') return t('alreadyCheckedIn');
      if (code === 'not-checked-in') return t('notCheckedIn');
      return t('punchStateChanged');
    }
    if (error.problem?.type?.endsWith(':selfie-required')) return t('selfieRequiredPrompt');
    if (error.status === 403) {
      const code = error.problem?.type?.split(':').at(-1);
      if (code === 'consent-required') return t('punchConsentRequired');
      if (code === 'permission-denied' || code === 'out-of-scope') return t('punchPermissionDenied');
      return t('punchNotAllowed');
    }
    return error.message;
  }
  if (error instanceof Error && error.message === 'location-insecure-context') return t('locationInsecureContext');
  if (error instanceof Error && error.message === 'location-unavailable') return t('locationUnavailable');
  const positionErrorCode = locationErrorCode(error);
  if (positionErrorCode === 1) return t('locationDenied');
  if (positionErrorCode === 3) return t('locationTimedOut');
  if (positionErrorCode === 2) return t('locationUnavailable');
  if (error instanceof Error && error.message === 'offline-queue-full') return t('offlineQueueFull');
  return t('connectionError');
}

function getDeviceId() {
  try {
    const current = window.localStorage.getItem('task-tracker-device-id');
    if (current) return current;
    const created = crypto.randomUUID();
    window.localStorage.setItem('task-tracker-device-id', created);
    return created;
  } catch { return crypto.randomUUID(); }
}

export function TodayScreen() {
  const t = useTranslations('Today');
  const controls = useTranslations('Controls');
  const teamT = useTranslations('Team');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [punchGeneration, setPunchGeneration] = useState(0);
  const [locating, setLocating] = useState(false);
  const [consentRequired, setConsentRequired] = useState(false);
  const [selfieRequired, setSelfieRequired] = useState(false);
  const taskText = useTranslations('Tasks');
  const [shiftOpen, setShiftOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selfieKey, setSelfieKey] = useState<string | null>(null);

  const capture = useRef<AbortController | null>(null);
  const [review, setReview] = useState<{ type: 'IN' | 'OUT'; position: GeolocationPosition } | null>(null);
  useEffect(() => () => capture.current?.abort(), []);

  const session = queryClient.getQueryData<SessionResponse>(['auth', 'session']);
  const owner = session?.userId && session.tenantId ? session.tenantId + '/' + session.userId : undefined;
  const [lastQueued, setLastQueued] = useState<'IN' | 'OUT'>();
  const syncingRef = useRef(false);
  const refreshQueue = useCallback(async () => {
    try {
      if (!owner) return;
      const items = await listQueuedPunches(Date.now(), owner);
      setPendingCount(items.length);
      setLastQueued(items.at(-1)?.type);
    } catch {
      setProblem(t('offlineStorageUnavailable'));
    }
  }, [owner, t]);

  const syncQueue = useCallback(async () => {
    if (!navigator.onLine || !owner || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const items = await listQueuedPunches(Date.now(), owner);
      if (!items.length) return;
      setSyncing(true);
      setProblem('');
      let serverTime = '';
      let synced = 0;
      let refused = 0;
      for (let index = 0; index < items.length; index += 20) {
        const batch = items.slice(index, index + 20);
        const body = { items: batch.map(({ idempotencyKey, type, lat, lng, accuracyM, selfieKey, capturedAt, deviceId, sequence, signature }) => ({
          idempotencyKey,
          punch: { type, lat, lng, accuracyM, ...(selfieKey ? { selfieKey } : {}) } satisfies OfflinePunchDto,
          capturedAt,
          device: { deviceId, sequence, signature },
        })) };
        const current = await apiRequest<SessionResponse>('/api/v1/auth/session');
        if (current.tenantId + '/' + current.userId !== owner) return;
        const result = await apiRequest<OfflineSyncResponse>('/api/v1/attendance/punches/sync', { method: 'POST', body });
        const last = result.results.at(-1)?.punch;
        if (last) serverTime = format.dateTime(new Date(last.serverTime), { dateStyle: 'medium', timeStyle: 'short' });
        const accepted = result.results.filter((item) => item.punch && !item.error).map((item) => item.idempotencyKey);
        refused += result.results.length - accepted.length;
        synced += accepted.length;
        await removeQueuedPunches(accepted);
        setPendingCount((count) => Math.max(0, count - accepted.length));
      }
      if (refused) setProblem(t('syncNeedsReview', { count: refused }));
      else if (synced) setNotice(t('syncComplete', { count: synced }) + ' ' + serverTime);
      await refreshQueue();
      if (synced) {
        void queryClient.invalidateQueries({ queryKey: ['reports', 'today'] });
        void queryClient.invalidateQueries({ queryKey: ['attendance', 'my-schedule'] });
      }
    } catch (error) {
      setProblem(t('syncFailed', { detail: error instanceof ApiError ? error.message : t('connectionError') }));
      await refreshQueue();
    } finally { syncingRef.current = false; setSyncing(false); }
  }, [format, owner, queryClient, refreshQueue, t]);

  useEffect(() => {
    const updateOnline = () => {
      setIsOnline(navigator.onLine);
      void refreshQueue();
      if (navigator.onLine) void syncQueue();
    };
    const initial = window.setTimeout(updateOnline, 0);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('focus', updateOnline);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('focus', updateOnline);
    };
  }, [refreshQueue, syncQueue]);

  const leaveBalances = useLeaveBalances();
  const todayQuery = useQuery({ queryKey: ['reports', 'today'], refetchOnWindowFocus: true, queryFn: () => apiRequest<TodayData>('/api/v1/reports/today') });
  const scheduleQuery = useQuery({ refetchInterval: (query) => query.state.data?.flexible ? 30_000 : false, queryKey: ['attendance', 'my-schedule'], queryFn: () => apiRequest<MyScheduleResponse>('/api/v1/attendance/me/schedule') });
  const contextQuery = useQuery({ queryKey: ['users', 'my-context'], queryFn: () => apiRequest<MyContextResponse>('/api/v1/users/me/context') });
  const [retryAfterLocationError, setRetryAfterLocationError] = useState(false);
  const policyKey = session && contextQuery.data
    ? ['attendance', 'accuracy-threshold', session.tenantId, session.userId, contextQuery.data.site?.id ?? null]
    : undefined;
  const threshold = todayQuery.data?.accuracyThresholdM;
  useEffect(() => {
    if (session && contextQuery.data && threshold !== undefined) {
      queryClient.setQueryData(['attendance', 'accuracy-threshold', session.tenantId, session.userId, contextQuery.data.site?.id ?? null], threshold);
    }
  }, [queryClient, session, contextQuery.data, threshold]);

  useEffect(() => {
    const today = todayQuery.data;
    if (!today || !owner) return;
    const snapshot: AttendanceSnapshot = {
      owner, date: today.date, threshold: today.accuracyThresholdM,
      status: today.punchSession.open ? 'checkedIn' : today.punchState?.lastOut ? 'checkedOut' : 'notPunched',
    };
    try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot)); } catch { /* Online attendance still works. */ }
  }, [owner, todayQuery.data]);

  const punchMutation = useMutation({
    networkMode: 'always',
    mutationFn: async ({ type, approved }: { type: 'IN' | 'OUT'; approved?: GeolocationPosition }) => {
      const controller = capture.current!;
      const target = threshold ?? (policyKey && queryClient.getQueryData<number>(policyKey));
      setLocating(!approved);
      const position = approved ?? await collectPosition(target, controller.signal);
      controller.signal.throwIfAborted();
      if (!approved && (target === undefined || position.coords.accuracy > target)) {
        setReview({ type, position });
        return { needsReview: true as const };
      }
      setReview(null);
      setLocating(false);
      const capturedAt = new Date(position.timestamp).toISOString();
      const idempotencyKey = crypto.randomUUID();
      const deviceId = getDeviceId();
      const payload = { type, lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: position.coords.accuracy, clientTime: capturedAt, idempotencyKey, deviceId, ...(selfieKey ? { selfieKey } : {}) };
      try {
        if (!navigator.onLine) throw new Error('network-unavailable');
        return await apiRequest<PunchResultResponse>('/api/v1/attendance/punch', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: payload });
      } catch (error) {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) throw error;
        if (!owner) throw new Error('offline-storage-unavailable');
        await queueCapture(owner, type, position, idempotencyKey, selfieKey ?? undefined);
        setLastQueued(type);
        return { queued: true as const };
      }
    },
    onSuccess: (result) => {
      setProblem('');
      if ('needsReview' in result) return;
      setSelfieKey(null);
      if ('queued' in result) { setNotice(t('punchQueued')); void refreshQueue(); return; }
      window.dispatchEvent(new Event('pwa-action'));
      queryClient.setQueryData<TodayData>(['reports', 'today'], (current) => current
        ? { ...current, punchState: { status: result.day.status, workedMinutes: result.day.workedMinutes, firstIn: result.day.firstIn, lastOut: result.day.lastOut }, punchSession: result.punchSession }
        : current);
      queryClient.setQueryData<MyScheduleResponse>(['attendance', 'my-schedule'], (current) => current && current.workDate === result.day.workDate
        ? {
          ...current,
          day: { status: result.day.status, firstIn: result.day.firstIn, lastOut: result.day.lastOut, workedMinutes: result.day.workedMinutes },
          punches: [...current.punches.filter((punch) => punch.id !== result.punch.id), {
            id: result.punch.id,
            type: result.punch.type,
            occurredAt: result.punch.serverTime,
            status: result.punch.status,
            flags: result.punch.flags,
          }].sort((left, right) => left.occurredAt.localeCompare(right.occurredAt)),
        }
        : current);
      const punchType = result.punch.type === 'IN' ? t('checkIn') : t('checkOut');
      const punchTime = format.dateTime(new Date(result.punch.serverTime), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: contextQuery.data?.site?.timezone });
      if (result.punch.status === 'REJECTED') {
        const reason = result.punch.rejectionReason === 'OUTSIDE_GEOFENCE'
          ? t('rejectionOutsideGeofence')
          : result.punch.rejectionReason === 'NO_ACTIVE_GEOFENCE' ? t('rejectionNoGeofence') : t('unknownReason');
        setProblem(t('punchRejected', { reason }));
      } else if (result.punch.status === 'FLAGGED') {
        const flagLabels = result.punch.flags.map((flag) => teamT(`flag_${flag}`));
        setNotice(t('punchFlagged', { type: punchType, time: punchTime, flags: flagLabels.join(', ') || t('unknownReason') }));
      } else {
        setNotice(t('punchSaved', { type: punchType, time: punchTime }));
      }
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'my-schedule'] });
    },
    onError: (error: unknown) => {
      if (error instanceof ApiError && error.status === 409) {
        const code = error.problem?.type?.split(':').at(-1);
        if (code === 'already-checked-in' || code === 'not-checked-in') {
          queryClient.setQueryData<TodayData>(['reports', 'today'], (current) => current
            ? { ...current, punchSession: { open: code === 'already-checked-in', startedAt: code === 'already-checked-in' ? current.punchSession.startedAt : null } }
            : current);
        }
        void queryClient.invalidateQueries({ queryKey: ['reports', 'today'] });
        void queryClient.invalidateQueries({ queryKey: ['attendance', 'my-schedule'] });
      }
      setNotice('');
      setRetryAfterLocationError(locationErrorCode(error) !== undefined || (error instanceof Error && error.message.startsWith('location-')));
      setConsentRequired(error instanceof ApiError && error.problem?.type?.endsWith(':consent-required') === true);
      setSelfieRequired(error instanceof ApiError && error.problem?.type?.endsWith(':selfie-required') === true);
      setProblem(error instanceof Error && error.message === 'offline-storage-unavailable' ? t('offlineStorageUnavailable') : getPunchError(error, t));
    },
    onSettled: () => { capture.current = null; setLocating(false); setPunchGeneration((generation) => generation + 1); },
  });

  function startPunch(type: 'IN' | 'OUT', approved?: GeolocationPosition) {
    if (capture.current) return;
    const remaining = scheduleQuery.data?.flexible?.remainingMinutes;
    if (type === 'OUT' && !approved && remaining && !window.confirm(t('flexWarn', { minutes: remaining }))) return;
    capture.current = new AbortController();
    setRetryAfterLocationError(false);
    setReview(null);
    setProblem('');
    setNotice('');
    setConsentRequired(false);
    setSelfieRequired(false);
    punchMutation.mutate({ type, approved });
  }

  if (!todayQuery.data || !contextQuery.data) {
    const loading = todayQuery.isPending || contextQuery.isPending;
    return <>
      <PageHeader title={t('title')} />
      <div className="mt-6 space-y-3">
        {loading ? <Feedback>{t('loading')}</Feedback> : <>
          <Feedback tone="error">{t('loadError')}</Feedback>
          <Button pending={todayQuery.isFetching || contextQuery.isFetching} onClick={() => {
            if (!todayQuery.data) void todayQuery.refetch();
            if (!contextQuery.data) void contextQuery.refetch();
          }}>{controls('retry')}</Button>
        </>}
      </div>
    </>;
  }

  const data = todayQuery.data;
  const progress = scheduleQuery.data?.flexible;
  const context = contextQuery.data;
  const leaveYear = Number(data.date.slice(0, 4));
  const personalLeave = leaveBalances.data?.pages.flatMap((page) => page.items).filter((balance) => balance.year === leaveYear) ?? [];
  const openSession = data.punchSession.open;
  const nextAction = (lastQueued ? lastQueued === 'IN' : openSession) ? 'OUT' : 'IN';
  const sessionTime = openSession ? data.punchSession.startedAt : data.punchState?.lastOut ?? data.punchState?.firstIn ?? null;
  const timezone = context.site?.timezone;
  const date = new Date(`${data.date}T12:00:00`);
  const dateLabel = format.dateTime(date, { weekday: 'short', day: 'numeric', month: 'short', ...(timezone ? { timeZone: timezone } : {}) });
  const time = (value: string) => format.dateTime(new Date(value), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(timezone ? { timeZone: timezone } : {}) });

  async function uploadSelfie(image: Blob) {
    const upload = await apiRequest<SelfieUploadResponse>('/api/v1/attendance/selfie-uploads', { method: 'POST' });
    if (image.size > upload.maxBytes) throw new Error('selfie-too-large');
    const response = await fetch(upload.uploadUrl, {
      method: upload.method,
      headers: Object.fromEntries(Object.entries(upload.headers).map(([key, value]) => [key, String(value)])),
      body: image,
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('selfie-upload-failed');
    setSelfieKey(upload.key);
    setSelfieRequired(false);
    setCameraOpen(false);
    setProblem('');
    setNotice(t('selfieReady'));
  }

  const syncStatus = <>
          {notice && <Feedback className="mt-3">{notice}</Feedback>}
          {pendingCount > 0 && <p role="status" className="mt-3 text-sm text-ink-muted">{syncing ? t('syncingPunches', { count: pendingCount }) : t('pendingPunches', { count: pendingCount })}</p>}
          {!isOnline && <p className="mt-3 text-sm text-ink-muted">{t('offlineReady')}</p>}
          {pendingCount > 0 && isOnline && !syncing && <Button onClick={() => void syncQueue()} className="mt-3">{t('syncNow')}</Button>}
  </>;

  return (
    <div className="today-page">
      <PageHeader title={t('title')} description={<>{dateLabel}{context.site?.name && ' / ' + context.site.name}</>} actions={
        <div className="shift-receipt">
          <div>
            <strong><span>{openSession ? t('checkedIn') : data.punchState?.lastOut ? t('checkedOut') : t('notPunched')}</span> {sessionTime && <time>{time(sessionTime)}</time>}</strong>
            {progress ? <>
              <p>{t('flexProgress', { worked: progress.workedMinutes, required: progress.requiredMinutes, remaining: progress.remainingMinutes })}</p>
              <progress className="w-full" aria-label={t('worked')} max={progress.requiredMinutes} value={Math.min(progress.workedMinutes, progress.requiredMinutes)} />
              {progress.expectedOut && <p>{t('flexFinish', { time: format.dateTime(new Date(progress.expectedOut), { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: scheduleQuery.data?.timezone }) })}</p>}
            </> : <p>{format.number(Math.floor((data.punchState?.workedMinutes ?? 0) / 60), { minimumIntegerDigits: 2 })}:{format.number((data.punchState?.workedMinutes ?? 0) % 60, { minimumIntegerDigits: 2 })} {t('worked')}</p>}
            <button type="button" aria-haspopup="dialog" className="underline" onClick={() => setShiftOpen(true)}>{taskText('shiftDetails')}</button>
          </div>
          <button type="button" className="punch-launch" aria-haspopup="dialog" onClick={() => setShiftOpen(true)}>
            <span><ChevronsRight aria-hidden size={iconSize.action} strokeWidth={iconStrokeWidth} /></span>{t(nextAction === 'IN' ? 'sliderIn' : 'sliderOut')}
          </button>
        </div>
      } />
      <div className="grid gap-4">
        <section aria-label={t('attendance')} className="attendance-notices">
          {shiftOpen && <WorkDialog label={t('attendance')} busy={punchMutation.isPending || locating}
            close={() => { setCameraOpen(false); setShiftOpen(false); }}>
            <h2>{t('attendance')}</h2>
          {scheduleQuery.isPending ? <Feedback>{t('loadingSchedule')}</Feedback> : scheduleQuery.isError ? <Feedback tone="error">{t('scheduleUnavailable')}</Feedback> : scheduleQuery.data && <AttendanceTimeline schedule={scheduleQuery.data} />}
          <SlideTrack accessibleLabel={t(nextAction === 'IN' ? 'sliderIn' : 'sliderOut')} key={punchGeneration} busyLabel={t(nextAction === 'IN' ? 'checkingIn' : 'checkingOut')} busy={punchMutation.isPending} disabled={Boolean(review)} label={t(nextAction === 'IN' ? 'slideToCheckIn' : 'slideToCheckOut')} handleLabel={t(nextAction === 'IN' ? 'handleIn' : 'handleOut')} onComplete={() => startPunch(nextAction)} />
          {review && <div className="my-3">
            <Feedback>{t('locationReview', { accuracy: Math.ceil(review.position.coords.accuracy) })}</Feedback>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={() => startPunch(nextAction)}>{t('retryLocation')}</Button>
              <Button variant="primary" onClick={() => startPunch(review.type, review.position)}>{t('submitForReview')}</Button>
            </div>
          </div>}
          {locating && <p role="status" className="mt-3 text-sm text-ink-muted">{t('gettingLocation')}</p>}
          <p className="mt-3 text-sm text-ink-muted">{t('locationHelp')}</p>
          {context.geofences.length === 0 && <p className="mt-3 text-sm text-ink-muted">{t('noFenceNote')}</p>}
          {problem && <Feedback tone="error" className="mt-3">{problem}{consentRequired && <Link href="/consent?returnTo=%2Ftoday" className="mt-2 block w-fit font-semibold underline underline-offset-4">{t('reviewConsent')}</Link>}</Feedback>}
          {retryAfterLocationError && <Button onClick={() => startPunch(nextAction)}>{t('retryLocation')}</Button>}
          {selfieRequired && !cameraOpen && <div className="mt-3 border-y border-rule py-4"><p className="text-sm leading-6 text-ink-muted">{t('selfiePromptBody')}</p><Button variant="primary" className="mt-3" onClick={() => setCameraOpen(true)}>{t('takeSelfie')}</Button></div>}
          {selfieRequired && cameraOpen && <SelfieCapture onCapture={uploadSelfie} onCancel={() => setCameraOpen(false)} />}
          {syncStatus}
          </WorkDialog>}
          {!shiftOpen && syncStatus}
          {data.flaggedCount > 0 && <p className="mt-4 text-sm text-flagged">{t('flaggedCount', { count: data.flaggedCount })}</p>}
        </section>
        <section className="min-w-0" aria-labelledby="tasks-heading">
          <TodayWork key={owner} owner={owner} tasks={data.dueTasks} starting={data.startingTasks} timezone={timezone ?? undefined} schedule={scheduleQuery.data} asOf={data.asOf} time={time} />
          <div className="mt-8 flex items-center justify-between gap-3 border-b border-rule">
          <h2 className="section-title">{t('leave')}</h2>
          <Link href="/leave" className="shell-action inline-flex items-center">{t('viewLeave')}</Link>
        </div>
        {leaveBalances.isError ? <p className="py-4 text-secondary text-ink-muted">{t('leaveUnavailable')}</p>
          : leaveBalances.isPending ? <p className="py-4 text-secondary text-ink-muted">{t('loading')}</p>
          : personalLeave.length ? <ul className="divide-y divide-rule">
            {personalLeave.map((item) => <li key={item.leaveTypeId} className="flex min-h-14 items-center justify-between gap-4 py-3 text-secondary">
              <span className="min-w-0 break-words font-medium">{leaveTypeName(item.leaveType, t('unknownLeaveType'))}</span>
              <span className="shrink-0 tabular-nums text-ink-muted">{t('daysRemaining', { count: item.availableDays })}</span>
            </li>)}
          </ul> : <p className="py-4 text-secondary text-ink-muted">{t('noLeave')}</p>}</section>
      </div>
    </div>
  );
}
