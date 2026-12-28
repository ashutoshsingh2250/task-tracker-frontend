import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { TodayScreen } from '../../features/attendance/today-screen';
import en from '../../messages/en.json';

const propertyRestorers: Array<() => void> = [];
afterEach(() => {
  cleanup();
  propertyRestorers.splice(0).forEach((restore) => restore());
});
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
const today = {
  accuracyThresholdM: 200,
  asOf: '2026-12-13T03:30:00.000Z',
  date: '2026-12-13',
  punchState: { status: 'PRESENT', workedMinutes: 125, firstIn: '2026-12-13T02:00:00.000Z', lastOut: null },
  punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' },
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
function renderToday(withSession = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (withSession) client.setQueryData(['auth', 'session'], { tenantId: 'tenant', userId: 'user' });
  return render(<NextIntlClientProvider locale="en" messages={en}><QueryClientProvider client={client}><TodayScreen /></QueryClientProvider></NextIntlClientProvider>);
}

function setTestProperty(target: object, key: PropertyKey, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, writable: true, value });
  propertyRestorers.push(() => {
    if (previous) Object.defineProperty(target, key, previous);
    else Reflect.deleteProperty(target, key);
  });
}

describe('TodayScreen', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    // jsdom lacks the native modal methods. Browser tests cover focus and dismissal.
    setTestProperty(HTMLDialogElement.prototype, 'showModal', function (this: HTMLDialogElement) { this.open = true; });
    setTestProperty(HTMLDialogElement.prototype, 'close', function (this: HTMLDialogElement) { this.open = false; });
  });

  it('submits the current version when changing a handoff status', async () => {
    const review = { id: 'qa', active: true, position: 0, category: 'REVIEW', name: 'Review' };
    const done = { id: 'done', active: true, position: 1, category: 'DONE', name: 'Complete' };
    let sent: unknown;
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/auth/me')) return response({ permissions: ['tasks:write'] });
      if (url.includes('/reports/today')) return response(today);
      if (url.includes('/task-statuses')) return response([review, done]);
      if (url.includes('/tasks?')) return response({ items: [{ id: 'task-1', version: 7, status: sent ? done : review }], nextCursor: null });
      if (init?.method === 'PATCH') {
        sent = JSON.parse(String(init.body));
        return response({ warnings: [] });
      }
      if (url.includes('/attendance/me/schedule')) return response(schedule);
      if (url.includes('/leave/balances/mine')) return response(leave);
      return response(context);
    });
    renderToday(true);
    fireEvent.change(await screen.findByRole('combobox', { name: /Check loading bay/ }), { target: { value: 'done' } });
    await waitFor(() => expect(sent).toEqual({ statusId: 'done', version: 7 }));
    await waitFor(() => expect(screen.getByText('Check loading bay').closest('section')).toHaveAttribute('id', 'lane-done'));
  });

  it('separates overdue work and starts from later deadlines in both layouts', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/reports/today')) return response({
        ...today,
        dueTasks: [...today.dueTasks, { id: 'late', title: 'Late task', dueAt: '2026-12-12T10:00:00Z', priority: 'LOW' }],
        startingTasks: [{ id: 'start', title: 'Begin inspection', startAt: '2026-12-13T10:00:00Z', priority: 'HIGH' }],
      });
      if (url.includes('/tasks?')) return response({ items: [], nextCursor: null });
      if (url.includes('/attendance/me/schedule')) return response(schedule);
      if (url.includes('/leave/balances/mine')) return response(leave);
      return response(context);
    });
    renderToday(true);
    for (const name of ['Handoff desk', 'Shift ruler']) {
      fireEvent.click(await screen.findByRole('button', { name }));
      expect(screen.getByText('Late task').closest('section')).toHaveTextContent('Overdue');
      const start = screen.getByText('Begin inspection');
      if (name === 'Handoff desk') expect(start.closest('article')).toHaveTextContent('Starts ');
      else expect(start.closest('.work-ruler')).toHaveTextContent('Starts today');
      expect(screen.getByText('Check loading bay')).toBeVisible();
    }
    localStorage.removeItem('task-tracker.today.layout/tenant/user');
  });

  it('keeps the desk lanes and shift timeline when the only task starts today and is due tomorrow', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/reports/today')) return response({
        ...today, dueTasks: [],
        startingTasks: [{ id: 'start', title: 'First inspection', startAt: '2026-12-13T18:29:00Z', priority: 'HIGH' }],
      });
      if (url.includes('/task-statuses')) return response([
        { id: 'review', category: 'REVIEW', position: 2, name: 'In review', active: true },
        { id: 'retired', category: 'TODO', position: 0, name: 'Retired', active: false },
        { id: 'todo', category: 'TODO', position: 0, name: 'To do', active: true },
        { id: 'progress', category: 'IN_PROGRESS', position: 1, name: 'In progress', active: true },
        { id: 'done', category: 'DONE', position: 3, name: 'Done', active: true },
      ]);
      if (url.includes('/tasks?')) return response({ items: [{ id: 'start', status: { id: 'todo', category: 'TODO', name: 'To do' } }], nextCursor: null });
      if (url.includes('/attendance/me/schedule')) return response(schedule);
      if (url.includes('/leave/balances/mine')) return response(leave);
      return response(context);
    });
    renderToday(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Handoff desk' }));
    await waitFor(() => expect(screen.getByText('First inspection').closest('section')).toHaveAttribute('id', 'lane-todo'));
    expect(screen.getByText('First inspection').closest('article')).toHaveTextContent('Starts ');
    const lanes = screen.getAllByRole('heading', { level: 3 }).filter((heading) => heading.closest('.work-lanes'));
    expect(lanes.map((heading) => heading.textContent)).toEqual(['To do1', 'In progress0', 'In review0', 'Done0']);
    fireEvent.click(screen.getByRole('button', { name: 'Shift ruler' }));
    expect(await screen.findByText('Task times')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Starts today' })).toBeVisible();
    expect(screen.getByText('First inspection')).toBeVisible();
    expect(screen.queryByText('Due today')).not.toBeInTheDocument();
    localStorage.removeItem('task-tracker.today.layout/tenant/user');
  });

  it('uses real review status and restores the per-user deadline view', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/reports/today')) return response(today);
      if (url.includes('/tasks?')) return response({ items: [{ id: 'task-1', assigneeId: 'team-member', status: { id: 'qa', category: 'REVIEW', name: 'QA review' } }], nextCursor: null });
      if (url.includes('/attendance/me/schedule')) return response(schedule);
      if (url.includes('/leave/balances/mine')) return response(leave);
      return response(context);
    });
    const view = renderToday(true);
    expect((await screen.findByRole('heading', { name: /QA review/ })).closest('section')).toHaveTextContent('Check loading bay');
    fireEvent.click(screen.getByRole('button', { name: 'Shift ruler' }));
    expect(screen.getByText('Task deadlines')).toBeVisible();
    view.unmount();
    renderToday(true);
    expect(await screen.findByRole('button', { name: 'Shift ruler' })).toHaveAttribute('aria-pressed', 'true');
    localStorage.removeItem('task-tracker.today.layout/tenant/user');
  });

  it('shows the scoped day, task, leave, and attendance data', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input).includes('/reports/today')) return response(today);
      if (String(input).includes('/leave/balances/mine')) return response(leave);
      if (String(input).includes('/attendance/me/schedule')) return response(schedule);
      return response(context);
    });
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Shift details' }));
    expect(await screen.findByText('Attendance')).toBeVisible();
    expect(screen.getByText('07:30')).toBeVisible();
    expect(screen.getByText('Checked in')).toBeVisible();
    expect(screen.getByText('Check loading bay')).toBeVisible();
    expect(await screen.findByText('9 days available')).toBeVisible();
    expect(screen.getByText('2 flagged punches need review')).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Shift timeline' })).toBeVisible();
    expect(screen.getByRole('dialog')).toHaveTextContent('Day shift, 09:00–17:00');
    expect(screen.getByText('check-in')).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Check out' })).toBeVisible();
  });

  it('uses the current session even when the day summary also has a last check-out', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input).includes('/reports/today')) return response({
        ...today,
        punchState: { ...today.punchState, lastOut: '2026-12-13T03:00:00.000Z' },
        punchSession: { open: true, startedAt: '2026-12-13T04:00:00.000Z' },
      });
      if (String(input).includes('/leave/balances/mine')) return response(leave);
      if (String(input).includes('/attendance/me/schedule')) return response(schedule);
      return response(context);
    });
    renderToday();
    expect(await screen.findByText('Checked in')).toBeVisible();
    expect(screen.getByText('09:30')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Check out' }));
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
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { id: 'punch-2', type: 'IN', status: 'ACCEPTED', flags: [], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: { workDate: '2026-12-13', status: 'PRESENT', workedMinutes: 0, firstIn: '2026-12-13T02:00:00.000Z', lastOut: null }, punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' }, replayed: false }, 201);
      return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
    });
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Recorded check-in at 07:30.')).toBeVisible();
    expect(screen.getByText('Checked in')).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Check out' })).toBeVisible();
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(postCall?.[0]).toBe('/api/v1/attendance/punch');
    const payload = JSON.parse(String(postCall?.[1]?.body));
    expect(payload).toMatchObject({ type: 'IN', lat: 18.52, lng: 73.85, accuracyM: 10 });
    expect(postCall?.[1]?.headers).toMatchObject({ 'Idempotency-Key': payload.idempotencyKey });
    if (originalOnLine) Object.defineProperty(navigator, 'onLine', originalOnLine);
  });

  it('corrects the slider direction from an already-checked-in conflict', async () => {
    setTestProperty(navigator, 'onLine', true);
    setTestProperty(navigator, 'geolocation', {
      getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 18.52, longitude: 73.85, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition),
    });
    let todayReads = 0;
    fetchMock.mockImplementation((input, init) => {
      const path = String(input);
      if (path.includes('/reports/today')) {
        todayReads += 1;
        return response({ ...today, punchState: todayReads === 1 ? null : { status: 'INCOMPLETE', workedMinutes: 0, firstIn: '2026-12-13T02:00:00.000Z', lastOut: null }, punchSession: { open: todayReads > 1, startedAt: todayReads > 1 ? '2026-12-13T02:00:00.000Z' : null }, dueTasks: [], leave: [], flaggedCount: 0 });
      }
      if (path.includes('/users/me/context')) return response(context);
      if (path.includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (path.includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ type: 'urn:task-tracker:problem:already-checked-in', title: 'Conflict', detail: 'Already checked in.', status: 409 }, 409);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('You are already checked in. The page is now set to check out.')).toBeVisible();
    expect(await screen.findByRole('slider', { name: 'Check out' })).toBeVisible();
    expect(screen.getByText('Checked in')).toBeVisible();
    expect(todayReads).toBeGreaterThan(1);
  });

  it('explains when a low-accuracy punch was saved for review', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 19.2953, longitude: 72.8501, accuracy: 187 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'FLAGGED', flags: ['LOW_ACCURACY'], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' }, replayed: false }, 201);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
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
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'REJECTED', flags: ['OUTSIDE_GEOFENCE'], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: 'OUTSIDE_GEOFENCE' }, day: {}, punchSession: { open: false, startedAt: null }, replayed: false }, 201);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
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
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ type: 'urn:task-tracker:problem:consent-required', title: 'Accept location consent first', detail: 'Accept the location consent first.', status: 403 }, 403);
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
    const slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Accept the attendance location notice before recording a punch.');
    expect(screen.getByRole('link', { name: 'Review and accept location consent' })).toHaveAttribute('href', '/consent?returnTo=%2Ftoday');
  });

  it('opens the camera only after a tap, uploads a captured selfie, then retries the punch with its key', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 18.52, longitude: 73.85, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition) },
    });
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
    setTestProperty(navigator, 'mediaDevices', { getUserMedia });
    setTestProperty(window, 'isSecureContext', true);
    setTestProperty(HTMLVideoElement.prototype, 'srcObject', null);
    setTestProperty(HTMLVideoElement.prototype, 'videoWidth', 640);
    setTestProperty(HTMLVideoElement.prototype, 'videoHeight', 480);
    setTestProperty(HTMLCanvasElement.prototype, 'getContext', () => ({ drawImage: vi.fn() }));
    setTestProperty(HTMLCanvasElement.prototype, 'toBlob', (callback: BlobCallback) => callback(new Blob(['selfie'], { type: 'image/jpeg' })));
    const selfieKey = 'tenants/00000000-0000-4000-8000-000000000000/selfies/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002.jpg';
    const punchBodies: Record<string, unknown>[] = [];
    fetchMock.mockImplementation((input, init) => {
      const path = String(input);
      if (path.includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (path.includes('/users/me/context')) return response(context);
      if (path.includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (path.includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (path.includes('/attendance/selfie-uploads')) return response({ key: selfieKey, uploadUrl: 'https://storage.test/selfie', method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, maxBytes: 2 * 1024 * 1024, expiresAt: '2026-12-13T03:00:00.000Z' }, 201);
      if (path === 'https://storage.test/selfie') return response({}, 200);
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        punchBodies.push(body);
        if (!body.selfieKey) return response({ type: 'urn:task-tracker:problem:selfie-required', title: 'A selfie is required', detail: 'Take a selfie and punch again.', status: 422 }, 422);
        return response({ punch: { type: 'IN', status: 'ACCEPTED', flags: [], serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' }, replayed: false }, 201);
      }
      return response(context);
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
    let slider = await screen.findByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    await user.click(await screen.findByRole('button', { name: 'Take a selfie' }));
    expect(getUserMedia).not.toHaveBeenCalled();
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' }));
    await user.click(screen.getByRole('button', { name: 'Open camera' }));
    expect(await screen.findByText(/Camera access was blocked/)).toBeVisible();
    expect(screen.queryByLabelText('Live camera preview')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open camera' }));
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false, video: expect.any(Object) }));
    const video = screen.getByLabelText('Live camera preview');
    fireEvent.loadedMetadata(video);
    await user.click(screen.getByRole('button', { name: 'Capture and upload selfie' }));
    expect(await screen.findByText('Selfie uploaded. Slide again to record your punch.')).toBeVisible();
    await waitFor(() => expect(stop).toHaveBeenCalled());

    slider = screen.getByRole('slider', { name: 'Check in' });
    slider.focus();
    for (let index = 0; index < 9; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Recorded check-in at 07:30.')).toBeVisible();
    expect(punchBodies).toHaveLength(2);
    expect(punchBodies[1]).toMatchObject({ selfieKey });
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
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (init?.method === 'POST') return response({ punch: { type: 'IN', status: 'ACCEPTED', serverTime: '2026-12-13T02:00:00.000Z', rejectionReason: null }, day: {}, punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' }, replayed: false }, 201);
      return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
    });

    const user = userEvent.setup();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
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
      if (String(input).includes('/reports/today')) return response({ ...today, punchState: null, punchSession: { open: false, startedAt: null }, dueTasks: [], leave: [], flaggedCount: 0 });
      if (String(input).includes('/users/me/context')) return response(context);
      if (String(input).includes('/leave/balances/mine')) return response({ items: [], nextCursor: null });
      if (String(input).includes('/attendance/me/schedule')) return response({ ...schedule, punches: [] });
      if (String(input).includes('/auth/session')) return response({ tenantId: 'tenant', userId: 'user' });
      if (String(input).includes('/attendance/punches/sync')) {
        const request = JSON.parse(String(init?.body));
        return response({ results: request.items.map((item: { idempotencyKey: string }) => ({ idempotencyKey: item.idempotencyKey, replayed: false, punch: { type: 'IN', status: 'FLAGGED', serverTime: '2026-12-13T02:00:00.000Z' }, day: {} })) });
      }
      return response({ punch: { type: 'IN', status: 'ACCEPTED', serverTime: '2026-12-13T02:00:00.000Z' }, day: {}, punchSession: { open: true, startedAt: '2026-12-13T02:00:00.000Z' }, replayed: false }, 201);
    });
    renderToday(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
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
