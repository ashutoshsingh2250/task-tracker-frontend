import type { MySchedulePunchResponse, MyScheduleResponse } from '../../lib/api/generated/types.gen';

export type TimelinePunchTone = 'in' | 'out' | 'late' | 'flagged';

export interface TimelinePunch extends MySchedulePunchResponse {
  position: number;
  tone: TimelinePunchTone;
}

function minuteOfDay(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function localParts(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '0';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    minute: Number(part('hour')) * 60 + Number(part('minute')),
  };
}

function daysBetween(start: string, end: string) {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
}

function scaleFor(schedule: MyScheduleResponse) {
  if (!schedule.shift || schedule.flexible) return { start: 0, duration: 1440, padding: 0 };
  const start = minuteOfDay(schedule.shift.startTime);
  const end = minuteOfDay(schedule.shift.endTime);
  return { start, duration: end <= start ? end + 1440 - start : end - start, padding: 60 };
}

export function timelinePunches(schedule: MyScheduleResponse): TimelinePunch[] {
  const scale = scaleFor(schedule);
  const firstCheckIn = schedule.punches.find((punch) => punch.type === 'IN' && punch.status !== 'REJECTED');
  const total = scale.duration + scale.padding * 2;
  return schedule.punches.map((punch) => {
    const local = localParts(punch.occurredAt, schedule.timezone);
    const elapsed = daysBetween(schedule.workDate, local.date) * 1440 + local.minute - scale.start;
    const position = Math.max(0, Math.min(100, ((elapsed + scale.padding) / total) * 100));
    const isFlagged = punch.status !== 'ACCEPTED' || punch.flags.length > 0;
    const isLate = punch.id === firstCheckIn?.id && Boolean(schedule.shift && schedule.shift.flexWindowMinutes !== 0 && elapsed > minuteOfDay(schedule.shift.startTime) - scale.start + (schedule.shift.flexWindowMinutes ?? 0) + schedule.shift.graceMinutes);
    return {
      ...punch,
      position,
      tone: isFlagged ? 'flagged' : isLate ? 'late' : punch.type === 'IN' ? 'in' : 'out',
    };
  });
}

export function timelineShiftBand(schedule: MyScheduleResponse) {
  if (!schedule.shift || schedule.flexible) return null;
  const scale = scaleFor(schedule);
  const total = scale.duration + scale.padding * 2;
  return {
    left: `${(scale.padding / total) * 100}%`,
    width: `${(scale.duration / total) * 100}%`,
  };
}

export function deadlinePosition(schedule: MyScheduleResponse, timestamp: string) {
  const { start, duration } = scaleFor(schedule);
  const local = localParts(timestamp, schedule.timezone);
  const elapsed = daysBetween(schedule.workDate, local.date) * 1440 + local.minute - start;
  return elapsed < 0 || elapsed > duration ? null : elapsed * 100 / duration;
}
