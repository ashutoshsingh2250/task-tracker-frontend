import type { SessionResponse, MoveTaskDto, UpdateTaskDto, TaskChangeResponse } from '../../lib/api/generated/types.gen';
import { ApiError, apiRequest } from '../../lib/api/http';

type Owner = Pick<SessionResponse, 'tenantId' | 'userId'>;
export type Change = { taskId: string; key: string; created: number; failed?: boolean } & (
  { action: 'edit'; input: UpdateTaskDto } | { action: 'move'; input: MoveTaskDto }
);

async function transaction<T>(owner: Owner, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  if (!owner?.userId || !owner.tenantId) throw new Error('session-required');
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('task-edits-' + JSON.stringify([owner.tenantId, owner.userId]), 1);
    open.onupgradeneeded = () => open.result.createObjectStore('changes', { keyPath: 'key' });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('changes', mode);
      const request = run(tx.objectStore('changes'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function pending(owner: Owner): Promise<Change[]> {
  const items = await transaction<Change[]>(owner, 'readonly', store => store.getAll());
  return items.sort((a, b) => a.created - b.created);
}

export const discard = (owner: Owner, key: string) => transaction(owner, 'readwrite', store => store.delete(key));

async function send(item: Change) {
  const move = item.action === 'move';
  const result = await apiRequest<TaskChangeResponse>(`/api/v1/tasks/${encodeURIComponent(item.taskId)}${move ? '/move' : ''}`, {
    method: move ? 'POST' : 'PATCH', body: item.input, headers: { 'Idempotency-Key': item.key },
  });
  window.dispatchEvent(new Event('pwa-action'));
  return result;
}

export async function saveChange(owner: Owner, change: Pick<Change, 'taskId'> & (
  { action: 'edit'; input: UpdateTaskDto } | { action: 'move'; input: MoveTaskDto }
)) {
  const item = { ...change, key: crypto.randomUUID(), created: Date.now() };
  if (navigator.onLine) {
    try { return await send(item); }
    catch (error) { if (!(error instanceof TypeError)) throw error; }
  }
  await transaction(owner, 'readwrite', store => store.add(item));
  window.dispatchEvent(new Event('task-queued'));
  return null;
}

export async function flush(owner: Owner, items: Change[]) {
  let changed = false;
  for (const item of items) {
    if (item.failed) continue;
    const session = await apiRequest<SessionResponse>('/api/v1/auth/session');
    if (session.tenantId !== owner.tenantId || session.userId !== owner.userId) break;
    try {
      await send(item);
      changed = true;
      await discard(owner, item.key);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500 || [401, 408, 429].includes(error.status)) throw error;
      await transaction(owner, 'readwrite', store => store.put({ ...item, failed: true }));
    }
  }
  return changed;
}
