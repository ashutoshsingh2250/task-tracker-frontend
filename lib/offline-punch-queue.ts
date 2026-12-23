export const OFFLINE_QUEUE_DB = 'task-tracker-offline-punches';
export const OFFLINE_QUEUE_VERSION = 1;
export const OFFLINE_QUEUE_STORE = 'punches';
export const OFFLINE_QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const OFFLINE_QUEUE_MAX_ITEMS = 100;

export type QueuedPunch = {
  idempotencyKey: string;
  owner?: string;
  type: 'IN' | 'OUT';
  lat: number;
  lng: number;
  accuracyM: number;
  selfieKey?: string;
  capturedAt: string;
  deviceId: string;
  sequence: number;
  signature: string;
};

export type QueueResult = { idempotencyKey: string; replayed: boolean; error?: Record<string, unknown> };
type QueueRecord = QueuedPunch & { createdAt: number };
type QueueDevice = { idempotencyKey: string; deviceId: string; sequence: number; privateKey: CryptoKey; publicKey: CryptoKey };
type DeviceMeta = Omit<QueueDevice, 'idempotencyKey'>;

function openNamedDb(name: string, version: number, upgrade: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('offline-storage-unavailable'));
    try {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => upgrade(request.result);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('offline-storage-unavailable'));
      request.onblocked = () => reject(new Error('offline-storage-blocked'));
    } catch (error) { reject(error); }
  });
}

function openQueueDb(): Promise<IDBDatabase> {
  return openNamedDb(OFFLINE_QUEUE_DB, OFFLINE_QUEUE_VERSION, (db) => {
    if (!db.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) db.createObjectStore(OFFLINE_QUEUE_STORE, { keyPath: 'idempotencyKey' });
  });
}

function openMetaDb(): Promise<IDBDatabase> {
  return openNamedDb(`${OFFLINE_QUEUE_DB}-meta`, OFFLINE_QUEUE_VERSION, (db) => {
    if (!db.objectStoreNames.contains('device')) db.createObjectStore('device');
  });
}

function withQueue<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void): Promise<T> {
  return openQueueDb().then((db) => new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(OFFLINE_QUEUE_STORE, mode);
    let value: T;
    transaction.oncomplete = () => { db.close(); resolve(value); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('offline-storage-failed')); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('offline-storage-failed')); };
    operation(transaction.objectStore(OFFLINE_QUEUE_STORE), (result) => { value = result; }, reject);
  }));
}

function withMeta<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void): Promise<T> {
  return openMetaDb().then((db) => new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('device', mode);
    let value: T;
    transaction.oncomplete = () => { db.close(); resolve(value); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('offline-device-storage-failed')); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('offline-device-storage-failed')); };
    operation(transaction.objectStore('device'), (result) => { value = result; }, reject);
  }));
}

export async function listQueuedPunches(now = Date.now(), owner?: string): Promise<QueuedPunch[]> {
  return withQueue('readwrite', (store, resolve, reject) => {
    const request = store.getAll() as IDBRequest<QueueRecord[]>;
    request.onsuccess = () => {
      const records = request.result;
      for (const item of records) {
        const captured = Date.parse(item.capturedAt);
        if (!Number.isFinite(captured) || captured > now || now - captured > OFFLINE_QUEUE_MAX_AGE_MS) store.delete(item.idempotencyKey);
      }
      const items = request.result.filter((item) => {
        const captured = Date.parse(item.capturedAt);
        return item.owner === owner && Number.isFinite(captured) && captured <= now && now - captured <= OFFLINE_QUEUE_MAX_AGE_MS;
      }).sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt));
      resolve(items.map((item) => {
        const queued = { ...item } as QueuedPunch & { createdAt?: number };
        delete queued.createdAt;
        return queued;
      }));
    };
    request.onerror = () => reject(request.error);
  });
}

export async function enqueuePunch(item: QueuedPunch): Promise<number> {
  return withQueue('readwrite', (store, resolve, reject) => {
    const countRequest = store.count();
    countRequest.onsuccess = () => {
      const count = countRequest.result;
      const existingRequest = store.get(item.idempotencyKey);
      existingRequest.onsuccess = () => {
        if (!existingRequest.result && count >= OFFLINE_QUEUE_MAX_ITEMS) return reject(new Error('offline-queue-full'));
        const putRequest = store.put({ ...item, createdAt: Date.now() } satisfies QueueRecord);
        putRequest.onsuccess = () => resolve(count + (existingRequest.result ? 0 : 1));
        putRequest.onerror = () => reject(putRequest.error);
      };
      existingRequest.onerror = () => reject(existingRequest.error);
    };
    countRequest.onerror = () => reject(countRequest.error);
  });
}

export async function removeQueuedPunches(keys: string[]): Promise<void> {
  await withQueue('readwrite', (store, resolve) => {
    for (const key of keys) store.delete(key);
    resolve(undefined);
  });
}

export async function readQueueDevice(): Promise<DeviceMeta> {
  const existing = await withMeta('readonly', (store, resolve, reject) => {
    const request = store.get('device');
    request.onsuccess = () => resolve(request.result as DeviceMeta | undefined);
    request.onerror = () => reject(request.error);
  });
  if (typeof existing === 'object' && existing !== null && 'deviceId' in existing) return existing as DeviceMeta;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const created: DeviceMeta = { deviceId: crypto.randomUUID(), sequence: 0, privateKey: pair.privateKey, publicKey: pair.publicKey };
  return withMeta('readwrite', (store, resolve, reject) => {
    const request = store.get('device');
    request.onsuccess = () => {
      if (request.result) return resolve(request.result as DeviceMeta);
      const put = store.put(created, 'device');
      put.onsuccess = () => resolve(created);
      put.onerror = () => reject(put.error);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveQueueSequence(sequence: number): Promise<void> {
  await withMeta('readwrite', (store, resolve, reject) => {
    const request = store.get('device');
    request.onsuccess = () => {
      if (!request.result) return reject(new Error('offline-device-missing'));
      const put = store.put({ ...request.result, sequence }, 'device');
      put.onsuccess = () => resolve(undefined);
      put.onerror = () => reject(put.error);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function signQueuedPunch(device: { privateKey: CryptoKey }, item: Omit<QueuedPunch, 'signature'>): Promise<string> {
  const canonical = {
    idempotencyKey: item.idempotencyKey,
    punch: { type: item.type, lat: item.lat, lng: item.lng, accuracyM: item.accuracyM, ...(item.selfieKey ? { selfieKey: item.selfieKey } : {}) },
    capturedAt: item.capturedAt,
    device: { deviceId: item.deviceId, sequence: item.sequence },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(canonical));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.privateKey, bytes);
  let binary = '';
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export const SNAPSHOT_KEY = 'attendance:last-status';
export type AttendanceSnapshot = { owner: string; status: 'checkedIn' | 'checkedOut' | 'notPunched'; date: string; threshold?: number };

export async function queueCapture(owner: string, type: 'IN' | 'OUT', position: GeolocationPosition, idempotencyKey: string, selfieKey?: string) {
  const device = await readQueueDevice();
  const sequence = await withMeta<number>('readwrite', (store, resolve, reject) => {
    const request = store.get('device');
    request.onsuccess = () => {
      const next = request.result.sequence + 1;
      const write = store.put({ ...request.result, sequence: next }, 'device');
      write.onsuccess = () => resolve(next);
      write.onerror = () => reject(write.error);
    };
    request.onerror = () => reject(request.error);
  });
  const unsigned = {
    owner, type, idempotencyKey, sequence, deviceId: device.deviceId, capturedAt: new Date(position.timestamp).toISOString(),
    lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: position.coords.accuracy, ...(selfieKey ? { selfieKey } : {}),
  };
  await enqueuePunch({ ...unsigned, signature: await signQueuedPunch(device, unsigned) });
}
