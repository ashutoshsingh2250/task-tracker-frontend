import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { flush, pending, saveChange } from '../../features/tasks/offline';

const owner = { tenantId: 'tenant', userId: 'one' };
const change = { action: 'edit' as const, taskId: 'task', input: { version: 1, title: 'Edit' } };
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps edits isolated and stops replay when the user changes', async () => {
  const other = { ...owner, userId: 'two' };
  await saveChange(owner, change);
  expect(await pending(other)).toEqual([]);
  expect(await pending({ ...owner, tenantId: 'other' })).toEqual([]);
  const fetcher = vi.fn().mockResolvedValue(Response.json(other));
  vi.stubGlobal('fetch', fetcher);
  await flush(owner, await pending(owner));
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await pending(owner)).toHaveLength(1);
});

it('reuses the key after a network failure and retains conflicts for review', async () => {
  await saveChange(owner, change);
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(owner)).mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce(Response.json(owner)).mockResolvedValueOnce(Response.json({}, { status: 409 }));
  vi.stubGlobal('fetch', fetcher);
  const [first] = await pending(owner);
  await expect(flush(owner, [first])).rejects.toThrow();
  await flush(owner, await pending(owner));
  for (const i of [1, 3]) expect(fetcher.mock.calls[i][1].headers['Idempotency-Key']).toBe(first.key);
  expect((await pending(owner))[0].failed).toBe(true);
});
