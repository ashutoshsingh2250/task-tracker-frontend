'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { decideRegularization, getDayMap, getPunchSelfieUrl, regularizationKeys, reviewPunch, teamKeys, useAttendanceRegister, useFlaggedPunches, useLiveBoard, usePendingRegularizations } from '../../features/attendance/team-api';
import type { RegisterEntryResponse as RegisterRow } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { Button } from '../button';
import { Dialog } from '../overlay';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

type TeamView = 'live' | 'register' | 'review' | 'corrections';
const punchFlags = ['LOW_ACCURACY', 'OUTSIDE_GEOFENCE', 'CLOCK_SKEW', 'IMPOSSIBLE_TRAVEL', 'STATIC_LOCATION', 'MOCK_SUSPECTED', 'OFFLINE_SYNC'] as const;
type PunchFlag = (typeof punchFlags)[number];

function attendanceError(error: unknown, t: ReturnType<typeof useTranslations<'Team'>>) {
  return error instanceof ApiError && error.status === 403 ? t('accessDenied') : t('requestError');
}

function dateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function statusKey(status: RegisterRow['status']) {
  return `status_${status}` as const;
}

function isPunchFlag(flag: string): flag is PunchFlag {
  return (punchFlags as readonly string[]).includes(flag);
}

function flagText(flags: string[], t: ReturnType<typeof useTranslations<'Team'>>) {
  if (!flags.length) return t('noFlags');
  return flags.map((flag) => (isPunchFlag(flag) ? t(`flag_${flag}`) : flag)).join(', ');
}

const quietAction = 'min-h-11 px-1 text-sm font-semibold text-heading underline underline-offset-4 disabled:opacity-55';
const viewButton = 'min-h-11 border px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal';

function Columns({ from = 'sm', className, labels }: { from?: 'sm' | 'lg'; className: string; labels: string[] }) {
  const shown = from === 'lg' ? 'hidden lg:grid' : 'hidden sm:grid';
  return (
    <div className={`register-head mt-4 gap-3 border-b border-rule pb-2 text-meta font-semibold text-ink-muted ${shown} ${className}`}>
      {labels.map((label) => <span key={label}>{label}</span>)}
    </div>
  );
}

function Field({ label, from = 'sm', children, className = '' }: { label: string; from?: 'sm' | 'lg'; children: ReactNode; className?: string }) {
  const hidden = from === 'lg' ? 'lg:hidden' : 'sm:hidden';
  return <p className={`min-w-0 ${className}`}><span className={`me-1 text-meta text-ink-muted ${hidden}`}>{label}</span>{children}</p>;
}

export function TeamScreen() {
  const t = useTranslations('Team');
  const format = useFormatter();
  const client = useQueryClient();
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 6);
  const [view, setView] = useState<TeamView>('live');
  const [from, setFrom] = useState(() => dateInput(start));
  const [to, setTo] = useState(() => dateInput(today));
  const registerError = from > to || (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) > 61 * 86400000;
  const board = useLiveBoard();
  const register = useAttendanceRegister(from, to, !registerError);
  const profile = useAuthMe();
  const canReview = profile.data?.permissions.includes('attendance:approve') === true;
  const flags = useFlaggedPunches(canReview && view === 'review');
  const corrections = usePendingRegularizations(canReview && view === 'corrections');
  const [comment, setComment] = useState<Record<string, string>>({});
  const [correctionComment, setCorrectionComment] = useState<Record<string, string>>({});
  const [confirmReplace, setConfirmReplace] = useState<Record<string, boolean>>({});
  const [investigationId, setInvestigationId] = useState<string | null>(null);
  const [correctionId, setCorrectionId] = useState<string | null>(null);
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
      setInvestigationId(null);
      clearSensitive();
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
      setCorrectionId(null);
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

  function clearSensitive() {
    setDayMap(null);
    setDayMapSelection(null);
    setDayMapError('');
    setSelfie(null);
    setSelfieError('');
  }

  function selectView(next: TeamView) {
    setView(next);
    setInvestigationId(null);
    setCorrectionId(null);
    clearSensitive();
  }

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
  const investigated = flaggedItems.find((punch) => punch.id === investigationId) ?? null;
  const selectedCorrection = correctionItems.find((request) => request.id === correctionId) ?? null;
  const registerByDate = new Map<string, RegisterRow[]>();
  for (const row of registerItems) registerByDate.set(row.workDate, [...(registerByDate.get(row.workDate) ?? []), row]);
  const views: { id: TeamView; label: string }[] = [
    { id: 'live', label: t('live') },
    { id: 'register', label: t('register') },
    { id: 'review', label: t('review') },
    { id: 'corrections', label: t('corrections') },
  ];

  return <div className="operations team-work">
    <PageHeader title={t('title')} description={t('description')} />
    {error && <Feedback tone="error" className="mt-4">{error}</Feedback>}
    {feedback && <Feedback className="mt-4">{feedback}</Feedback>}
    <div role="group" aria-label={t('attendanceView')} className="work-switch" >
      {views.map((item) => (
        <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => selectView(item.id)} className={`${viewButton} ${view === item.id ? 'border-primary bg-primary text-on-primary' : 'border-rule bg-surface text-ink'}`}>{item.label}</button>
      ))}
    </div>

    {view === 'live' && <section className="mt-6" aria-labelledby="team-live-heading">
      <h2 id="team-live-heading" className="section-title">{t('live')}</h2>
      {board.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : board.isError ? <Feedback tone="error" className="mt-4">{attendanceError(board.error, t)}</Feedback> : boardItems.length === 0 ? <Feedback tone="empty" className="mt-4">{t('noLive')}</Feedback> : <>
        <Columns className="sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_12rem_5rem]" labels={[t('person'), t('site'), t('checkedIn'), t('flag')]} />
        <ul className="mt-2 sm:mt-0">{boardItems.map((row) => <li key={row.userId} data-flagged={row.flagged} className="grid gap-1 border-b border-rule py-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_12rem_5rem] sm:items-center sm:gap-3">
          <p className="font-semibold">{row.name}{row.employeeCode ? <span className="ms-2 text-meta font-medium text-ink-muted">{row.employeeCode}</span> : null}</p>
          <Field label={t('site')}>{row.siteName ?? t('unknownSite')}</Field>
          <Field label={t('checkedIn')} className="tabular-nums">{format.dateTime(new Date(row.lastPunchAt), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}</Field>
          <Field label={t('flag')}>{row.flagged ? t('yes') : t('no')}</Field>
        </li>)}</ul>
        {board.hasNextPage && <Button className="mt-3" disabled={board.isFetchingNextPage} onClick={() => void board.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>}

    {view === 'register' && <section className="mt-6" aria-labelledby="team-register-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="team-register-heading" className="section-title">{t('register')}</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-meta font-semibold">{t('from')}<input className="form-control" type="date" value={from} max={to} aria-invalid={registerError || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
          <label className="grid gap-1 text-meta font-semibold">{t('to')}<input className="form-control" type="date" value={to} min={from} aria-invalid={registerError || undefined} onChange={(event) => setTo(event.target.value)} /></label>
        </div>
      </div>
      {registerError ? <Feedback tone="error" className="mt-4">{t('invalidRange')}</Feedback> : register.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : register.isError ? <Feedback tone="error" className="mt-4">{attendanceError(register.error, t)}</Feedback> : registerItems.length === 0 ? <Feedback tone="empty" className="mt-4">{t('noRegister')}</Feedback> : <>
        <Columns from="lg" className="lg:grid-cols-[9rem_minmax(0,1.3fr)_8rem_6rem_6rem_6rem]" labels={[t('date'), t('person'), t('status'), t('firstIn'), t('lastOut'), t('worked')]} />
        <ul className="mt-2 lg:mt-0">{[...registerByDate.entries()].sort(([a], [b]) => b.localeCompare(a)).flatMap(([date, rows]) => rows.map((row) => <li key={row.id} className="grid gap-1 border-b border-rule py-3 lg:grid-cols-[9rem_minmax(0,1.3fr)_8rem_6rem_6rem_6rem] lg:items-center lg:gap-3">
          <p className="tabular-nums">{format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</p>
          <Field label={t('person')} from="lg" className="font-semibold">{row.user.name}</Field>
          <Field label={t('status')} from="lg">{t(statusKey(row.status))}</Field>
          <Field label={t('firstIn')} from="lg" className="tabular-nums">{row.firstIn ? format.dateTime(new Date(row.firstIn), { timeStyle: 'short', hourCycle: 'h23' }) : '—'}</Field>
          <Field label={t('lastOut')} from="lg" className="tabular-nums">{row.lastOut ? format.dateTime(new Date(row.lastOut), { timeStyle: 'short', hourCycle: 'h23' }) : '—'}</Field>
          <Field label={t('worked')} from="lg" className="tabular-nums lg:text-end">{format.number(row.workedMinutes / 60, { maximumFractionDigits: 1 })} {t('hours')}</Field>
        </li>))}</ul>
        {register.hasNextPage && <Button className="mt-3" disabled={register.isFetchingNextPage} onClick={() => void register.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>}

    {view === 'review' && <section className="mt-6" aria-labelledby="team-review-heading">
      <h2 id="team-review-heading" className="section-title">{t('review')}</h2>
      {profile.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : !canReview ? <Feedback tone="empty" className="mt-4">{t('reviewUnavailable')}</Feedback> : flags.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : flags.isError ? <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback> : flaggedItems.length === 0 ? <Feedback tone="empty" className="mt-4">{t('noFlagged')}</Feedback> : <>
        <Columns from="lg" className="lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_11rem_minmax(0,1fr)_auto]" labels={[t('person'), t('site'), t('checkedIn'), t('flag'), t('investigate')]} />
        <ul className="mt-2 lg:mt-0">{flaggedItems.map((punch) => <li key={punch.id} className="grid gap-1 border-b border-rule py-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_11rem_minmax(0,1fr)_auto] lg:items-center lg:gap-3">
          <p className="font-semibold">{punch.user.name}, {t(punch.type === 'IN' ? 'checkIn' : 'checkOut')}</p>
          <Field label={t('site')} from="lg">{punch.site?.name ?? t('unknownSite')}</Field>
          <Field label={t('checkedIn')} from="lg" className="tabular-nums">{format.dateTime(new Date(punch.serverTime), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}</Field>
          <Field label={t('flag')} from="lg">{flagText(punch.flags, t)}</Field>
          <button type="button" className={quietAction} onClick={() => { clearSensitive(); setInvestigationId(punch.id); }}>{t('investigate')}</button>
        </li>)}
        </ul>
        {flags.hasNextPage && <Button className="mt-3" disabled={flags.isFetchingNextPage} onClick={() => void flags.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>}

    {view === 'corrections' && <section className="mt-6" aria-labelledby="team-corrections-heading">
      <h2 id="team-corrections-heading" className="section-title">{t('corrections')}</h2>
      {profile.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : !canReview ? <Feedback tone="empty" className="mt-4">{t('reviewUnavailable')}</Feedback> : corrections.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback> : corrections.isError ? <Feedback tone="error" className="mt-4">{t('requestError')}</Feedback> : correctionItems.length === 0 ? <Feedback tone="empty" className="mt-4">{t('noCorrections')}</Feedback> : <>
        <Columns className="sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]" labels={[t('person'), t('status'), t('reviewCorrection')]} />
        <ul className="mt-2 sm:mt-0">{correctionItems.map((request) => <li key={request.id} className="grid gap-1 border-b border-rule py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
          <p className="font-semibold">{request.requester.name}, {format.dateTime(new Date(`${request.workDate}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</p>
          <Field label={t('status')}>{t(`correction_${request.correctionType}`)}</Field>
          <button type="button" className={quietAction} onClick={() => setCorrectionId(request.id)}>{t('reviewCorrection')}</button>
        </li>)}</ul>
        {corrections.hasNextPage && <Button className="mt-3" disabled={corrections.isFetchingNextPage} onClick={() => void corrections.fetchNextPage()}>{t('loadMore')}</Button>}
      </>}
    </section>}

    <Dialog className="review-popup" open={Boolean(investigated)} titleId="investigation-title" pending={review.isPending} onClose={() => { if (!review.isPending) { setInvestigationId(null); clearSensitive(); } }}>
      {investigated && <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="investigation-title" className="font-display text-section font-bold">{investigated.user.name}</h2>
          <Button disabled={review.isPending} onClick={() => { setInvestigationId(null); clearSensitive(); }}>{t('closeReview')}</Button>
        </div>
        <p className="mt-2 text-secondary">{t(investigated.type === 'IN' ? 'checkIn' : 'checkOut')}, {format.dateTime(new Date(investigated.serverTime), { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })}{investigated.site?.name ? `, ${investigated.site.name}` : ''}</p>
        <p className="mt-1 text-secondary">{flagText(investigated.flags, t)}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {investigated.workDate && <Button disabled={dayMapPending && dayMapSelection?.userId === investigated.user.id && dayMapSelection.workDate === investigated.workDate} onClick={() => void showDayMap(investigated.user.id, investigated.workDate!)}>{t('viewDayMap')}</Button>}
          {investigated.hasSelfie && <Button disabled={selfiePending === investigated.id} onClick={() => void requestSelfie(investigated.id)}>{selfiePending === investigated.id ? t('loading') : t('requestSelfie')}</Button>}
        </div>
        {selfie?.punchId === investigated.id && <p className="mt-3 text-meta"><a className="ledger-link" href={selfie.url} target="_blank" rel="noopener noreferrer">{t('openSelfie')}</a> {t('selfieExpires', { time: format.dateTime(new Date(selfie.expiresAt), { timeStyle: 'short', hourCycle: 'h23' }) })}</p>}
        {selfieError && <p role="alert" className="mt-3 text-meta text-flagged">{selfieError}</p>}
        {dayMapSelection && <section aria-labelledby="day-map-heading" className="mt-4 border-y border-rule py-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 id="day-map-heading" className="font-semibold text-heading">{t('dayMap')}</h3><Button onClick={() => { setDayMapSelection(null); setDayMap(null); setDayMapError(''); }}>{t('closeDayMap')}</Button></div>
          {dayMapPending ? <Feedback className="mt-3">{t('loading')}</Feedback> : dayMapError ? <Feedback tone="error" className="mt-3">{dayMapError}</Feedback> : dayMap && <>
            <p className="mt-2 text-meta text-ink-muted">{t('dayMapTimezone', { timezone: dayMap.timezone })}</p>
            <ul className="ruled-list mt-3">{dayMap.punches.map((punch) => <li key={punch.id} className="py-3">
              <p className="font-semibold">{t(punch.type === 'IN' ? 'checkIn' : 'checkOut')}, {format.dateTime(new Date(punch.serverTime), { timeStyle: 'short', hourCycle: 'h23' })}, {t(`punchStatus_${punch.status}`)}</p>
              {punch.position && <p className="mt-1 text-meta text-ink-muted">{t('coordinates', { lat: format.number(punch.position.lat, { maximumFractionDigits: 6 }), lng: format.number(punch.position.lng, { maximumFractionDigits: 6 }) })}</p>}
              <p className="mt-1 text-meta text-ink-muted">{flagText(punch.flags, t)}</p>
            </li>)}</ul>
            <h4 className="mt-4 font-semibold text-heading">{t('geofences')}</h4>
            <ul className="ruled-list mt-2">{dayMap.geofences.map((fence) => <li key={fence.id} className="py-2 text-secondary">{fence.name}, {t('coordinates', { lat: format.number(fence.center.lat, { maximumFractionDigits: 6 }), lng: format.number(fence.center.lng, { maximumFractionDigits: 6 }) })}, {t('radiusMetres', { count: fence.radiusM })}</li>)}</ul>
          </>}
        </section>}
        <div className="mt-4 grid content-start gap-2 border-t border-rule pt-4">
          <label className="grid gap-1 text-meta font-semibold">{t('reviewComment')}<input className="form-control" maxLength={500} minLength={3} value={comment[investigated.id] ?? ''} onChange={(event) => setComment((current) => ({ ...current, [investigated.id]: event.target.value }))} /></label>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={review.isPending || (comment[investigated.id]?.trim().length ?? 0) < 3} onClick={() => review.mutate({ punchId: investigated.id, decision: 'ACKNOWLEDGED' })}>{t('acknowledge')}</Button>
            <Button variant="danger" disabled={review.isPending || (comment[investigated.id]?.trim().length ?? 0) < 3} onClick={() => review.mutate({ punchId: investigated.id, decision: 'REJECTED' })}>{t('reject')}</Button>
          </div>
        </div>
      </>}
    </Dialog>

    <Dialog className="review-popup" open={Boolean(selectedCorrection)} titleId="correction-title" pending={decideCorrection.isPending} onClose={() => { if (!decideCorrection.isPending) setCorrectionId(null); }}>
      {selectedCorrection && <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="correction-title" className="font-display text-section font-bold">{selectedCorrection.requester.name}</h2>
          <Button disabled={decideCorrection.isPending} onClick={() => setCorrectionId(null)}>{t('closeCorrection')}</Button>
        </div>
        <p className="mt-2 text-secondary">{format.dateTime(new Date(`${selectedCorrection.workDate}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}, {t(`correction_${selectedCorrection.correctionType}`)}</p>
        <p className="mt-2 break-words text-secondary">{t('reasonLabel')} {selectedCorrection.reason}</p>
        <p className="mt-2 text-meta text-ink-muted">{t('proposedTimes', { start: format.dateTime(new Date(selectedCorrection.proposedIn), { timeStyle: 'short', hourCycle: 'h23' }), end: format.dateTime(new Date(selectedCorrection.proposedOut), { timeStyle: 'short', hourCycle: 'h23' }) })}</p>
        <p className="mt-2 text-meta text-ink-muted">{t('punchesOnDate', { count: selectedCorrection.punches.length })}</p>
        {selectedCorrection.supersedesRequestId && <Feedback tone="error" className="mt-3">{t('supersedesWarning')}</Feedback>}
        <div className="mt-4 grid content-start gap-2 border-t border-rule pt-4">
          <label className="grid gap-1 text-meta font-semibold">{t('correctionComment')}<textarea className="form-control min-h-20 py-2" maxLength={500} value={correctionComment[selectedCorrection.id] ?? ''} onChange={(event) => setCorrectionComment((current) => ({ ...current, [selectedCorrection.id]: event.target.value }))} /></label>
          {selectedCorrection.supersedesRequestId && <label className="flex min-h-11 items-center gap-2 text-meta"><input type="checkbox" checked={confirmReplace[selectedCorrection.id] ?? false} onChange={(event) => setConfirmReplace((current) => ({ ...current, [selectedCorrection.id]: event.target.checked }))} />{t('confirmReplace')}</label>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={decideCorrection.isPending || (Boolean(selectedCorrection.supersedesRequestId) && !confirmReplace[selectedCorrection.id])} onClick={() => decideCorrection.mutate({ requestId: selectedCorrection.id, action: 'approve' })}>{t('approveCorrection')}</Button>
            <Button variant="danger" disabled={decideCorrection.isPending || (correctionComment[selectedCorrection.id]?.trim().length ?? 0) < 3} onClick={() => decideCorrection.mutate({ requestId: selectedCorrection.id, action: 'reject' })}>{t('rejectCorrection')}</Button>
          </div>
        </div>
      </>}
    </Dialog>
  </div>;
}
