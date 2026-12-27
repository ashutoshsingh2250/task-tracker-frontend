import { describe, expect, it } from 'vitest';
import type { MyScheduleResponse } from '../../lib/api/generated/types.gen';
import { deadlinePosition, timelinePunches, timelineShiftBand } from '../../features/attendance/timeline';

const schedule: MyScheduleResponse = {
  workDate: '2026-12-14', timezone: 'UTC',
  shift: { id: 'shift-1', flexWindowMinutes: null, halfDayPercent: 50, name: 'Night shift', startTime: '22:00', endTime: '06:00', breakMinutes: 30, graceMinutes: 10, workingDays: ['MON'] },
  day: null,
  punches: [
    { id: 'late-in', type: 'IN', occurredAt: '2026-12-14T22:15:00.000Z', status: 'ACCEPTED', flags: [] },
    { id: 'out', type: 'OUT', occurredAt: '2026-12-15T06:00:00.000Z', status: 'ACCEPTED', flags: [] },
    { id: 'flagged', type: 'IN', occurredAt: '2026-12-14T23:00:00.000Z', status: 'FLAGGED', flags: ['OUTSIDE_GEOFENCE'] },
  ],
};

describe('attendance timeline', () => {
  it('does not label unrestricted flexible starts late', () => {
    const flex = { ...schedule, shift: { ...schedule.shift!, flexWindowMinutes: 0 }, flexible: { requiredMinutes: 480, workedMinutes: 0, remainingMinutes: 480, expectedOut: null } };
    expect(timelinePunches(flex)[0].tone).toBe('in');
    expect(timelineShiftBand(flex)).toBeNull();
  });

  it('places deadlines across midnight without moving outside deadlines onto the shift', () => {
    expect(deadlinePosition(schedule, '2026-12-15T02:00:00Z')).toBe(50);
    expect(deadlinePosition(schedule, '2026-12-15T07:00:00Z')).toBeNull();
  });

  it('positions overnight punches along one shift window and identifies late and flagged punches', () => {
    const markers = timelinePunches(schedule);
    expect(markers.map(({ position }) => position)).toEqual([expect.any(Number), expect.any(Number), expect.any(Number)]);
    expect(markers[0].position).toBeLessThan(markers[1].position);
    expect(markers[0].tone).toBe('late');
    expect(markers[1].tone).toBe('out');
    expect(markers[2].tone).toBe('flagged');
  });

  it('places the shift band between its start and end gutters', () => {
    expect(timelineShiftBand(schedule)).toEqual({ left: '10%', width: '80%' });
  });
});
