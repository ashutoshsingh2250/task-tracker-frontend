'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { decideRegularization, getDayMap, getPunchSelfieUrl, regularizationKeys, reviewPunch, teamKeys, useAttendanceRegister, useFlaggedPunches, useLiveBoard, usePendingRegularizations } from '../../features/attendance/team-api';
import type { RegisterEntryResponse as RegisterRow } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Feedback, PageHeader, TableFrame } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

function attendanceError(error: unknown, t: ReturnType<typeof useTranslations<'Team'>>) {
  return error instanceof ApiError && error.status === 403 ? t('accessDenied') : t('requestError');
}

function dateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function statusKey(status: RegisterRow['status']) {
  return `status_${status}` as const;
}

export function TeamScreen() {
  const t = useTranslations('Team');
  const format = useFormatter();
  const client = useQueryClient();
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 6);
  const [from, setFrom] = useState(() => dateInput(start));
  const [to, setTo] = useState(() => dateInput(today));
  const registerError = from > to || (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) > 61 * 86400000;
  const board = useLiveBoard();
  const register = useAttendanceRegister(from, to, !registerError);
  const profile = useAuthMe();
  const canReview = profile.data?.permissions.includes('attendance:approve') === true;
  const flags = useFlaggedPunches(canReview);
  const corrections = usePendingRegularizations(canReview);
  const [comment, setComment] = useState<Record<string, string>>({});
  const [correctionComment, setCorrectionComment] = useState<Record<string, string>>({});
  const [confirmReplace, setConfirmReplace] = useState<Record<string, boolean>>({});
  const [dayMap, setDayMap] = useState<Awaited<ReturnType<typeof getDayMap>> | null>(null);
  const [dayMapSelection, setDayMapSelection] = useState<{ userId: string; workDate: string } | null>(null);
  const [dayMapError, setDayMapError] = useState('');
  const [dayMapPending, setDayMapPending] = useState(false);
  const [selfie, setSelfie] = useState<{ punchId: string; url: string; expiresAt: string } | null>(null);
  const [selfiePending, setSelfiePending] = useState('');
  const [selfieError, setSelfieError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const review = useMutation({
    mutationFn: ({ punchId, decision }: { punchId: string; decision: 'ACKNOWLEDGED' | 'REJECTED' }) =>
      reviewPunch(punchId, { decision, comment: comment[punchId]?.trim() ?? '' }),
    onSuccess: async (_, variables) => {
      setComment((current) => ({ ...current, [variables.punchId]: '' }));
      setFeedback(t(variables.decision === 'ACKNOWLEDGED' ? 'acknowledged' : 'rejected'));
      setError('');
      await Promise.all([
        client.invalidateQueries({ queryKey: teamKeys.all }),
        client.invalidateQueries({ queryKey: ['reports', 'today'] }),
      ]);
    },
    onError: (cause) => {
      setError(cause instanceof ApiError && cause.status === 409 ? t('staleReview') : t('requestError'));
      setFeedback('');
    },
  });
  const decideCorrection = useMutation({
    mutationFn: ({ requestId, action }: { requestId: string; action: 'approve' | 'reject' }) => {
      const note = correctionComment[requestId]?.trim() ?? '';
      return decideRegularization(requestId, action, action === 'reject' || note ? { comment: note } : {});
    },
    onSuccess: async (_, variables) => {
      setCorrectionComment((current) => ({ ...current, [variables.requestId]: '' }));
      setConfirmReplace((current) => ({ ...current, [variables.requestId]: false }));
      setFeedback(t(variables.action === 'approve' ? 'correctionApproved' : 'correctionRejected'));
      setError('');
      await Promise.all([
        client.invalidateQueries({ queryKey: regularizationKeys.pending }),
        client.invalidateQueries({ queryKey: teamKeys.all }),
      ]);
    },
    onError: (cause) => {
      setError(cause instanceof ApiError && cause.status === 409 ? t('staleReview') : t('requestError'));
      setFeedback('');
    },
  });
  useEffect(() => {
    if (!selfie) return;
    const timer = window.setTimeout(() => setSelfie(null), Math.max(0, new Date(selfie.expiresAt).getTime() - Date.now()));
    return () => window.clearTimeout(timer);
  }, [selfie]);

  async function showDayMap(userId: string, workDate: string) {
    setDayMap(null);
    setDayMapError('');
    setDayMapPending(true);
    setDayMapSelection({ userId, workDate });
    try {
      setDayMap(await getDayMap(userId, workDate));
    } catch {
      setDayMapError(t('requestError'));
    } finally {
      setDayMapPending(false);
    }
  }

  async function requestSelfie(punchId: string) {
    setSelfie(null);
    setSelfieError('');
    setSelfiePending(punchId);
    try {
      const result = await getPunchSelfieUrl(punchId);
      setSelfie({ punchId, url: result.url, expiresAt: result.expiresAt });
    } catch {
      setSelfieError(t('selfieError'));
    } finally {
      setSelfiePending('');
    }
  }

  const boardItems = board.data?.pages.flatMap((page) => page.items) ?? [];
  const registerItems = register.data?.pages.flatMap((page) => page.items) ?? [];
  const flaggedItems = flags.data?.pages.flatMap((page) => page.items) ?? [];
  const correctionItems = corrections.data?.pages.flatMap((page) => page.items) ?? [];
  const registerByDate = new Map<string, RegisterRow[]>();
  for (const row of registerItems) registerByDate.set(row.workDate, [...(registerByDate.get(row.workDate) ?? []), row]);

  return <>
    <PageHeader title={t('title')} description={t('description')} />
    {error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    {feedback && <Feedback className="mt-4">{feedback}</Feedback>}

    <section className="mt-7" aria-labelledby="team-live-heading">
      <h2 id="team-live-heading" className="mb-3 text-section font-bold">{t('live')}</h2>
      {board.isPending ? <Feedback>{t('loading')}</Feedback> : board.isError ? <Feedback tone="error">{attendanceError(board.error, t)}</Feedback> : boardItems.length === 0 ? <Feedback tone="empty">{t('noLive')}</Feedback> : <>
        <TableFrame label={t('live')}>
          <table className="w-full min-w-[34rem] border-collapse text-start text-secondary">
            <thead><tr className="border-b border-rule text-start text-meta text-ink-muted"><th className="px-3 py-2 text-start">{t('person')}</th><th className="px-3 py-2 text-start">{t('site')}</th><th className="px-3 py-2 text-start">{t('checkedIn')}</th><th className="px-3 py-2 text-start">{t('flag')}</th></tr></thead>
            <tbody>{boardItems.map((row) => <tr key={row.userId} className="border-b border-rule"><td className="px-3 py-3 font-semibold">{row.name}{row.employeeCode ? <span className="ms-2 text-meta text-ink-muted">{row.employeeCode}</span> : null}</td><td className="px-3 py-3">{row.siteName ?? t('unknownSite')}</td><td className="px-3 py-3">{format.dateTime(new Date(row.lastPunchAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}</td><td className="px-3 py-3">{row.flagged ? t('yes') : t('no')}</td></tr>)}</tbody>
          </table>
        </TableFrame>
        {board.hasNextPage && <Button className="mt-3" disabled={board.isFetchingNextPage} onClick={() => void board.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>

    <section className="mt-8" aria-labelledby="team-register-heading">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="team-register-heading" className="text-section font-bold">{t('register')}</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-meta font-semibold">{t('from')}<input className="min-h-11 rounded-panel border border-rule bg-surface px-3 text-secondary" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
          <label className="grid gap-1 text-meta font-semibold">{t('to')}<input className="min-h-11 rounded-panel border border-rule bg-surface px-3 text-secondary" type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
        </div>
      </div>
      {registerError ? <Feedback tone="error">{t('invalidRange')}</Feedback> : register.isPending ? <Feedback>{t('loading')}</Feedback> : register.isError ? <Feedback tone="error">{attendanceError(register.error, t)}</Feedback> : registerItems.length === 0 ? <Feedback tone="empty">{t('noRegister')}</Feedback> : <>
        <TableFrame label={t('register')}>
          <table className="w-full min-w-[44rem] border-collapse text-start text-secondary">
            <thead><tr className="border-b border-rule text-meta text-ink-muted"><th className="px-3 py-2 text-start">{t('date')}</th><th className="px-3 py-2 text-start">{t('person')}</th><th className="px-3 py-2 text-start">{t('status')}</th><th className="px-3 py-2 text-start">{t('firstIn')}</th><th className="px-3 py-2 text-start">{t('lastOut')}</th><th className="px-3 py-2 text-end">{t('worked')}</th></tr></thead>
            <tbody>{[...registerByDate.entries()].sort(([a], [b]) => b.localeCompare(a)).flatMap(([date, rows]) => rows.map((row) => <tr key={row.id} className="border-b border-rule"><td className="px-3 py-3">{format.dateTime(new Date(`${date}T00:00:00`), { dateStyle: 'medium', timeZone: 'UTC' })}</td><td className="px-3 py-3 font-semibold">{row.user.name}</td><td className="px-3 py-3">{t(statusKey(row.status))}</td><td className="px-3 py-3">{row.firstIn ? format.dateTime(new Date(row.firstIn), { timeStyle: 'short', hourCycle: 'h23' }) : '—'}</td><td className="px-3 py-3">{row.lastOut ? format.dateTime(new Date(row.lastOut), { timeStyle: 'short', hourCycle: 'h23' }) : '—'}</td><td className="px-3 py-3 text-end">{format.number(row.workedMinutes / 60, { maximumFractionDigits: 1 })} {t('hours')}</td></tr>))}</tbody>
          </table>
        </TableFrame>
        {register.hasNextPage && <Button className="mt-3" disabled={register.isFetchingNextPage} onClick={() => void register.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>

    <section className="mt-8" aria-labelledby="team-review-heading">
      <h2 id="team-review-heading" className="mb-3 text-section font-bold">{t('review')}</h2>
      {!canReview ? <Feedback tone="empty">{t('reviewUnavailable')}</Feedback> : flags.isPending ? <Feedback>{t('loading')}</Feedback> : flags.isError ? <Feedback tone="error">{t('requestError')}</Feedback> : flaggedItems.length === 0 ? <Feedback tone="empty">{t('noFlagged')}</Feedback> : <ul className="ruled-list">
        {flaggedItems.map((punch) => <li key={punch.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
          <div><p className="font-semibold">{punch.user.name}, {t(punch.type === 'IN' ? 'checkIn' : 'checkOut')}</p><p className="mt-1 text-meta text-ink-muted">{format.dateTime(new Date(punch.serverTime), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}{punch.site?.name ? `, ${punch.site.name}` : ''}</p><p className="mt-1 text-secondary">{punch.flags.join(', ')}</p><div className="mt-2 flex flex-wrap gap-2">{punch.workDate && <Button disabled={dayMapPending && dayMapSelection?.userId === punch.user.id && dayMapSelection.workDate === punch.workDate} onClick={() => void showDayMap(punch.user.id, punch.workDate!)}>{t('viewDayMap')}</Button>}{punch.hasSelfie && <Button disabled={selfiePending === punch.id} onClick={() => void requestSelfie(punch.id)}>{selfiePending === punch.id ? t('loading') : t('requestSelfie')}</Button>}</div>{selfie?.punchId === punch.id && <p className="mt-2 text-meta"><a className="ledger-link" href={selfie.url} target="_blank" rel="noopener noreferrer">{t('openSelfie')}</a> {t('selfieExpires', { time: format.dateTime(new Date(selfie.expiresAt), { timeStyle: 'short', hourCycle: 'h23' }) })}</p>}{selfieError && <p role="alert" className="mt-2 text-meta text-flagged">{selfieError}</p>}</div>
          <div className="grid content-start gap-2"><label className="grid gap-1 text-meta font-semibold">{t('reviewComment')}<input className="min-h-11 rounded-panel border border-rule bg-surface px-3 text-secondary" maxLength={500} minLength={3} value={comment[punch.id] ?? ''} onChange={(event) => setComment((current) => ({ ...current, [punch.id]: event.target.value }))} /></label><div className="flex flex-wrap gap-2"><Button variant="primary" disabled={review.isPending || (comment[punch.id]?.trim().length ?? 0) < 3} onClick={() => review.mutate({ punchId: punch.id, decision: 'ACKNOWLEDGED' })}>{t('acknowledge')}</Button><Button variant="danger" disabled={review.isPending || (comment[punch.id]?.trim().length ?? 0) < 3} onClick={() => review.mutate({ punchId: punch.id, decision: 'REJECTED' })}>{t('reject')}</Button></div></div>
        </li>)}
        {flags.hasNextPage && <li className="py-3"><Button disabled={flags.isFetchingNextPage} onClick={() => void flags.fetchNextPage()}>{t('loadMore')}</Button></li>}
      </ul>}
      {dayMapSelection && <section aria-labelledby="day-map-heading" className="mt-4 border-y border-rule py-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 id="day-map-heading" className="text-secondary font-bold">{t('dayMap')}</h3><Button onClick={() => { setDayMapSelection(null); setDayMap(null); setDayMapError(''); }}>{t('closeDayMap')}</Button></div>{dayMapPending ? <Feedback className="mt-3">{t('loading')}</Feedback> : dayMapError ? <Feedback tone="error" className="mt-3">{dayMapError}</Feedback> : dayMap && <><p className="mt-2 text-meta text-ink-muted">{t('dayMapTimezone', { timezone: dayMap.timezone })}</p><ul className="ruled-list mt-3">{dayMap.punches.map((punch) => <li key={punch.id} className="py-3"><p className="font-semibold">{t(punch.type === 'IN' ? 'checkIn' : 'checkOut')}, {format.dateTime(new Date(punch.serverTime), { timeStyle: 'short', hourCycle: 'h23' })}, {t(`punchStatus_${punch.status}`)}</p>{punch.position && <p className="mt-1 text-meta text-ink-muted">{t('coordinates', { lat: format.number(punch.position.lat, { maximumFractionDigits: 6 }), lng: format.number(punch.position.lng, { maximumFractionDigits: 6 }) })}</p>}<p className="mt-1 text-meta text-ink-muted">{punch.flags.join(', ') || t('noFlags')}</p></li>)}</ul><h4 className="mt-4 text-secondary font-semibold">{t('geofences')}</h4><ul className="ruled-list mt-2">{dayMap.geofences.map((fence) => <li key={fence.id} className="py-2 text-secondary">{fence.name}, {t('coordinates', { lat: format.number(fence.center.lat, { maximumFractionDigits: 6 }), lng: format.number(fence.center.lng, { maximumFractionDigits: 6 }) })}, {t('radiusMetres', { count: fence.radiusM })}</li>)}</ul></>}</section>}
    </section>

    <section className="mt-8" aria-labelledby="team-corrections-heading">
      <h2 id="team-corrections-heading" className="mb-3 text-section font-bold">{t('corrections')}</h2>
      {!canReview ? <Feedback tone="empty">{t('reviewUnavailable')}</Feedback> : corrections.isPending ? <Feedback>{t('loading')}</Feedback> : corrections.isError ? <Feedback tone="error">{t('requestError')}</Feedback> : correctionItems.length === 0 ? <Feedback tone="empty">{t('noCorrections')}</Feedback> : <ul className="ruled-list">
        {correctionItems.map((request) => <li key={request.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
          <div className="min-w-0"><p className="font-semibold">{request.requester.name}, {format.dateTime(new Date(`${request.workDate}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</p><p className="mt-1 text-secondary">{t(`correction_${request.correctionType}`)}</p><p className="mt-1 break-words text-secondary">{t('reasonLabel')} {request.reason}</p><p className="mt-2 text-meta text-ink-muted">{t('proposedTimes', { start: format.dateTime(new Date(request.proposedIn), { timeStyle: 'short', hourCycle: 'h23' }), end: format.dateTime(new Date(request.proposedOut), { timeStyle: 'short', hourCycle: 'h23' }) })}</p><p className="mt-2 text-meta text-ink-muted">{t('punchesOnDate', { count: request.punches.length })}</p>{request.supersedesRequestId && <Feedback tone="error" className="mt-3">{t('supersedesWarning')}</Feedback>}</div>
          <div className="grid content-start gap-2"><label className="grid gap-1 text-meta font-semibold">{t('correctionComment')}<textarea className="min-h-20 rounded-panel border border-rule bg-surface p-3 text-secondary" maxLength={500} value={correctionComment[request.id] ?? ''} onChange={(event) => setCorrectionComment((current) => ({ ...current, [request.id]: event.target.value }))} /></label>{request.supersedesRequestId && <label className="flex min-h-11 items-center gap-2 text-meta"><input type="checkbox" checked={confirmReplace[request.id] ?? false} onChange={(event) => setConfirmReplace((current) => ({ ...current, [request.id]: event.target.checked }))} />{t('confirmReplace')}</label>}<div className="flex flex-wrap gap-2"><Button variant="primary" disabled={decideCorrection.isPending || (Boolean(request.supersedesRequestId) && !confirmReplace[request.id])} onClick={() => decideCorrection.mutate({ requestId: request.id, action: 'approve' })}>{t('approveCorrection')}</Button><Button variant="danger" disabled={decideCorrection.isPending || (correctionComment[request.id]?.trim().length ?? 0) < 3} onClick={() => decideCorrection.mutate({ requestId: request.id, action: 'reject' })}>{t('rejectCorrection')}</Button></div></div>
        </li>)}
        {corrections.hasNextPage && <li className="py-3"><Button disabled={corrections.isFetchingNextPage} onClick={() => void corrections.fetchNextPage()}>{t('loadMore')}</Button></li>}
      </ul>}
    </section>
  </>;
}
