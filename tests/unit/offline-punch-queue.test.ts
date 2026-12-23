import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  enqueuePunch,
  listQueuedPunches,
  OFFLINE_QUEUE_MAX_AGE_MS,
  OFFLINE_QUEUE_MAX_ITEMS,
  readQueueDevice,
  removeQueuedPunches,
  saveQueueSequence,
  signQueuedPunch,
  type QueuedPunch,
} from '../../lib/offline-punch-queue';

function makePunch(overrides: Partial<QueuedPunch> = {}): QueuedPunch {
  return {
    idempotencyKey: crypto.randomUUID(),
    type: 'IN',
    lat: 18.52,
    lng: 73.85,
    accuracyM: 10,
    capturedAt: new Date().toISOString(),
    deviceId: 'device-1',
    sequence: 1,
    signature: 'sig',
    ...overrides,
  };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
afterEach(() => {});

describe('offline punch queue', () => {
  it('isolates accounts and excludes legacy punches without an owner', async () => {
    const mine = makePunch({ owner: 'a/1' });
    await enqueuePunch(mine);
    await enqueuePunch(makePunch({ owner: 'b/1' }));
    await enqueuePunch(makePunch());
    expect(await listQueuedPunches(Date.now(), 'a/1')).toEqual([mine]);
  });

  it('stores punches, orders them by capture time, and removes synced rows', async () => {
    const first = makePunch({ capturedAt: '2026-12-13T09:00:00.000Z', sequence: 1 });
    const second = makePunch({ capturedAt: '2026-12-13T09:01:00.000Z', sequence: 2 });
    expect(await enqueuePunch(second)).toBe(1);
    expect(await enqueuePunch(first)).toBe(2);
    const now = Date.parse(second.capturedAt);
    expect((await listQueuedPunches(now)).map((item) => item.idempotencyKey)).toEqual([first.idempotencyKey, second.idempotencyKey]);
    await removeQueuedPunches([first.idempotencyKey]);
    expect(await listQueuedPunches(now)).toEqual([second]);
  });

  it('deduplicates an idempotency key and expires entries beyond seven days', async () => {
    const capturedAt = '2026-12-01T00:00:00.000Z';
    const item = makePunch({ capturedAt });
    await enqueuePunch(item);
    expect(await enqueuePunch(item)).toBe(1);
    expect(await listQueuedPunches(Date.parse(capturedAt) + OFFLINE_QUEUE_MAX_AGE_MS + 1)).toEqual([]);
  });

  it('caps the number of queued punches', async () => {
    for (let index = 0; index < OFFLINE_QUEUE_MAX_ITEMS; index += 1) {
      await enqueuePunch(makePunch({ capturedAt: new Date().toISOString(), sequence: index + 1 }));
    }
    await expect(enqueuePunch(makePunch())).rejects.toThrow('offline-queue-full');
  });

  it('creates a non-extractable ECDSA device key and signs the documented canonical item', async () => {
    const device = await readQueueDevice();
    expect(device.privateKey.extractable).toBe(false);
    expect(device.deviceId).toBeTruthy();
    const unsigned: Omit<QueuedPunch, 'signature'> = {
      idempotencyKey: crypto.randomUUID(),
      type: 'IN',
      lat: 18.52,
      lng: 73.85,
      accuracyM: 10,
      capturedAt: new Date().toISOString(),
      deviceId: device.deviceId,
      sequence: 1,
    };
    const signature = await signQueuedPunch(device, unsigned);
    expect(signature).toMatch(/^[A-Za-z0-9_-]+$/);
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      device.publicKey,
      Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0)),
      new TextEncoder().encode(JSON.stringify({
        idempotencyKey: unsigned.idempotencyKey,
        punch: { type: unsigned.type, lat: unsigned.lat, lng: unsigned.lng, accuracyM: unsigned.accuracyM },
        capturedAt: unsigned.capturedAt,
        device: { deviceId: unsigned.deviceId, sequence: unsigned.sequence },
      })),
    );
    expect(valid).toBe(true);
    await saveQueueSequence(1);
    expect((await readQueueDevice()).sequence).toBe(1);
  });

  it('fails safely when browser IndexedDB is unavailable', async () => {
    globalThis.indexedDB = undefined as unknown as IDBFactory;
    await expect(listQueuedPunches()).rejects.toThrow('offline-storage-unavailable');
  });
});
