'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { MyScheduleResponse } from '../../lib/api/generated/types.gen';
import { timelinePunches, timelineShiftBand, type TimelinePunchTone } from './timeline';

const markerTone: Record<TimelinePunchTone, string> = {
  in: 'bg-in-field',
  out: 'bg-ink',
  late: 'bg-late',
  flagged: 'bg-flagged',
};

function statusLabel(status: string, t: ReturnType<typeof useTranslations<'Today'>>) {
  if (status === 'FLAGGED') return t('timelineFlagged');
  if (status === 'REJECTED') return t('timelineRejected');
  return t('timelineAccepted');
}

export function AttendanceTimeline({ schedule }: { schedule: MyScheduleResponse }) {
  const t = useTranslations('Today');
  const format = useFormatter();
  const markers = timelinePunches(schedule);
  const band = timelineShiftBand(schedule);
  const localTime = (value: string) => format.dateTime(new Date(value), {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: schedule.timezone,
  });

  if (!!schedule.flexible && schedule.shift && markers.length === 0) {
    return <p className="mt-4 text-sm text-ink-muted">{t('noShift')}</p>;
  }

  return <section aria-labelledby="shift-timeline-heading" className="mt-6">
    <h3 id="shift-timeline-heading" className="mb-2 text-secondary font-bold">{t('shiftTimeline')}</h3>
    <p className="sr-only">{t('timelineAccessible', { count: markers.length })}</p>
    {schedule.shift
      ? <p className="text-meta text-ink-muted">{(schedule.flexible ? t('flexLabel', { name: schedule.shift.name }) : t('shiftWindow', { name: schedule.shift.name, start: schedule.shift.startTime, end: schedule.shift.endTime }))}{schedule.shift.breakMinutes > 0 ? `, ${t('shiftBreak', { count: schedule.shift.breakMinutes })}` : ''}</p>
      : <p className="text-meta text-ink-muted">{t('noShift')}</p>}
    {markers.length > 0 && <div className="relative mt-3 h-11 overflow-hidden border border-rule bg-surface">
      {band && <span aria-hidden="true" className="absolute inset-y-0 bg-ink-muted/20" style={band} />}
      {markers.map((marker) => <button
        key={marker.id}
        type="button"
        className="absolute top-0 z-10 flex h-11 w-11 -translate-x-1/2 items-center justify-center"
        style={{ left: `${marker.position}%` }}
        aria-label={t('timelineMarker', { action: t(marker.type === 'IN' ? 'checkIn' : 'checkOut'), time: localTime(marker.occurredAt), status: statusLabel(marker.status, t) })}
      >
        <span aria-hidden="true" className={marker.tone === 'flagged' ? `h-3 w-3 ${markerTone[marker.tone]}` : `h-7 w-0.5 ${markerTone[marker.tone]}`} />
      </button>)}
    </div>}
    {schedule.shift && markers.length > 0 && <div className="mt-1 flex justify-between gap-3 text-meta tabular-nums text-ink-muted"><span>{schedule.shift.startTime}</span><span>{schedule.shift.endTime}</span></div>}
    {markers.length > 0 && <ul aria-label={t('timelinePunchList')} className="ruled-list mt-3">
      {markers.map((marker) => <li key={marker.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-secondary">
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={`h-3 w-3 shrink-0 ${markerTone[marker.tone]}`} />
          <span>{t(marker.type === 'IN' ? 'checkIn' : 'checkOut')}</span>
        </span>
        <span className="shrink-0 text-meta tabular-nums text-ink-muted">{localTime(marker.occurredAt)}, {statusLabel(marker.status, t)}</span>
      </li>)}
    </ul>}
  </section>;
}
