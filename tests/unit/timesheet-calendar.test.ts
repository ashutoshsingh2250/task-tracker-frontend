import { expect, it } from 'vitest';
import { addDays, mondayOf } from '../../features/timesheets/calendar';

it('keeps date-only week calculations stable across Sundays and year boundaries', () => {
  expect(mondayOf('2027-01-03')).toBe('2026-12-28');
  expect(mondayOf('2027-01-04')).toBe('2027-01-04');
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
});
