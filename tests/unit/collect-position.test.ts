import { afterEach, expect, it, vi } from 'vitest';
import { collectPosition } from '../../features/attendance/collect-position';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function readings(...accuracy: number[]) {
  vi.useFakeTimers();
  const request = vi.fn((success: PositionCallback) => {
    const value = accuracy.length > 1 ? accuracy.shift()! : accuracy[0];
    success({ coords: { accuracy: value }, timestamp: Date.now() } as GeolocationPosition);
  });
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: request } });
  return request;
}

it('finishes immediately at the site threshold and stops sampling', async () => {
  const request = readings(1000, 70, 5);
  const result = collectPosition(70, new AbortController().signal);
  await vi.advanceTimersByTimeAsync(10_000);
  expect((await result).coords.accuracy).toBe(70);
  expect(request).toHaveBeenCalledTimes(2);
});

it('keeps the best coarse reading and starts fresh on retry', async () => {
  readings(1000, 720, 940);
  const result = collectPosition(100, new AbortController().signal);
  await vi.advanceTimersByTimeAsync(10_000);
  expect((await result).coords.accuracy).toBe(720);
  readings(15);
  expect((await collectPosition(100, new AbortController().signal)).coords.accuracy).toBe(15);
});

it('cancels a capture without submitting the last reading', async () => {
  const request = readings(500);
  const controller = new AbortController();
  const result = collectPosition(undefined, controller.signal);
  controller.abort();
  await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  await vi.advanceTimersByTimeAsync(10_000);
  expect(request).toHaveBeenCalledTimes(1);
});
