import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { TodayScreen } from '../../features/attendance/today-screen';
import en from '../../messages/en.json';

afterEach(cleanup);
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
const today = {
  asOf: '2026-12-13T03:30:00.000Z',
  date: '2026-12-13',
  punchState: { status: 'PRESENT', workedMinutes: 125, firstIn: '2026-12-13T02:00:00.000Z', lastOut: null },
  flaggedCount: 2,
  dueTasks: [{ id: 'task-1', title: 'Check loading bay', dueAt: '2026-12-13T11:00:00.000Z', priority: 'HIGH' }],
  leave: [{ type: 'Annual leave', balance: 12, used: 3, remaining: 99 }],
};
const leave = { items: [{ leaveTypeId: 'annual', year: 2026, leaveType: { name: 'Annual leave' }, availableDays: 9 }], nextCursor: null };
const context = {
  site: { id: 'site-1', name: 'North site', address: null, timezone: 'Asia/Kolkata' },
  team: null,
  managerName: null,
  geofences: [{ id: 'fence-1', name: 'Main site', center: { lat: 18.52, lng: 73.85 }, radiusM: 200 }],
};
const schedule = {
  workDate: '2026-12-13', timezone: 'Asia/Kolkata',
  shift: { id: 'shift-1', name: 'Day shift', startTime: '09:00', endTime: '17:00', breakMinutes: 30, graceMinutes: 10, workingDays: ['SUN'] },
  day: null,
  punches: [{ id: 'punch-1', type: 'IN' as const, occurredAt: '2026-12-13T03:35:00.000Z', status: 'ACCEPTED' as const, flags: [] }],
};
function response(data: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } }));
}
function renderToday() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><TodayScreen /></QueryClientProvider></NextIntlClientProvider>);
}

describe('TodayScreen', () => {
  beforeEach(() => fetchMock.mockReset());

  it('shows the scoped day, task, leave, and attendance data', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input).includes('/reports/today')) return response(today);
      if (String(input).includes('/leave/balances/mine')) return response(leave);
      if (String(input).includes('/attendance/me/schedule')) return response(schedule);
      return response(context);
    });
    renderToday();
    expect(await screen.findByText('Attendance')).toBeVisible();
    expect(screen.getByText('07:30')).toBeVisible();
    expect(screen.getByText('Checked in')).toBeVisible();
    expect(screen.getByText('Check loading bay')).toBeVisible();
    expect(await screen.findByText('9 days available')).toBeVisible();
    expect(screen.getByText('2 flagged punches need review')).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Shift timeline' })).toBeVisible();
    expect(screen.getByText(/Day shift, 09:00–17:00/)).toBeVisible();
    expect(screen.getByText('check-in')).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Check out' })).toBeVisible();
  });

  it('submits a geolocated punch only after the slide threshold', async () => {
    const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 18.52, longitude: 73.85, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'ACCEPTED', flags: [], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, replayed: false }, 201);
      return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
    });
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Recorded check-in at 07:30.')).toBeVisible();
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(postCall?.[0]).toBe('/api/v1/attendance/punch');
    const payload = JSON.parse(String(postCall?.[1]?.body));
    expect(payload).toMatchObject({ type: 'IN', lat: 18.52, lng: 73.85, accuracyM: 10 });
    expect(postCall?.[1]?.headers).toMatchObject({ 'Idempotency-Key': payload.idempotencyKey });
    if (originalOnLine) Object.defineProperty(navigator, 'onLine', originalOnLine);
  });

  it('explains when a low-accuracy punch was saved for review', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 19.2953, longitude: 72.8501, accuracy: 187 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'FLAGGED', flags: ['LOW_ACCURACY'], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, replayed: false }, 201);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Recorded check-in at 07:30, but it needs review: Low accuracy.')).toBeVisible();
  });

  it('explains a server-rejected punch without exposing the policy code', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 19.2953, longitude: 72.8501, accuracy: 187 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'REJECTED', flags: ['OUTSIDE_GEOFENCE'], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: 'OUTSIDE_GEOFENCE' }, day: {}, replayed: false }, 201);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Punch was not accepted: your position was outside the worksite geofence.');
  });

  it('links to the app consent form when the API reports missing attendance consent', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 19.2953, longitude: 72.8501, accuracy: 187 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ type: 'urn:task-tracker:problem:consent-required', title: 'Accept location consent first', detail: 'Accept the location consent first.', status: 403 }, 403);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Accept the attendance location notice before recording a punch.');
    expect(screen.getByRole('link', { name: 'Review and accept location consent' })).toHaveAttribute('href', '/consent?returnTo=%2Ftoday');
  });

  it('retries a laptop location timeout with network-based location', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const positionError = { code: 3, message: 'Timed out', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError;
    const getCurrentPosition = vi.fn((success: PositionCallback, failure: PositionErrorCallback, options?: PositionOptions) => {
      if (options?.enableHighAccuracy) failure(positionError);
      else success({ coords: { latitude: 18.52, longitude: 73.85, accuracy: 75 }, timestamp: Date.now() } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'ACCEPTED', serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, replayed: false }, 201);
      return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
    });

    const user = userEvent.setup();
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Recorded check-in at 07:30.')).toBeVisible();
    expect(getCurrentPosition.mock.calls.map(([, , options]) => options?.enableHighAccuracy)).toEqual([true, false]);
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({ lat: 18.52, lng: 73.85, accuracyM: 75 });
  });

  it('stores a punch captured offline and syncs it with the original capture time', async () => {
    const user = userEvent.setup();
    const previousOnline = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    const previousIndexedDB = globalThis.indexedDB;
    globalThis.indexedDB = new IDBFactory();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 18.52, longitude: 73.85, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (String(input).includes('/attendance/punches/sync')) {
        const request = JSON.parse(String(init?.body));
        return response({ results: request.items.map((item: { idempotencyKey: string }) => ({ idempotencyKey: item.idempotencyKey, replayed: false, punch: { type: 'IN', status: 'FLAGGED', serverTime: '2026-12-13T02:00:00.000Z' }, day: {} })) });
      }
      return response({ punch: { type: 'IN', status: 'ACCEPTED', serverTime: '2026-12-13T02:00:00.000Z' }, day: {}, replayed: false }, 201);
    });
    renderToday();
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    await screen.findByText('1 punch is waiting to sync');
    expect(await screen.findByText('Saved on this phone. Will sync when you’re online.')).toBeVisible();
    const onlineDescriptor = previousOnline ?? { configurable: true, value: true };
    Object.defineProperty(navigator, 'onLine', { ...onlineDescriptor, value: true });
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/attendance/punches/sync'))).toBe(true));
    expect(await screen.findByText(/Synced 1 punch\./)).toBeVisible();
    const syncCall = fetchMock.mock.calls.find(([input]) => String(input).includes('/attendance/punches/sync'));
    const body = JSON.parse(String(syncCall?.[1]?.body));
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ punch: { type: 'IN', lat: 18.52, lng: 73.85 }, device: { sequence: 1 } });
    expect(body.items[0].capturedAt).toEqual(expect.any(String));
    globalThis.indexedDB = previousIndexedDB;
  });
});
