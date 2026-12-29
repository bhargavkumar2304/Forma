/**
 * Tiny key-value persistence. In the installed Android / iOS app the save is a file in the app's own
 * data folder, with browser storage as a second copy. In a browser: IndexedDB, then localStorage.
 */
import { clearNativeValue, readNativeValue, writeNativeValue } from '../native';

const DB_NAME = 'forma';
const STORE = 'kv';
const LS_PREFIX = 'forma:';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed to open'));
    request.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      }),
  );
}

export async function loadValue<T>(key: string): Promise<T | null> {
  const fromFile = await readNativeValue<T>(key);
  if (fromFile !== null) return fromFile;
  try {
    const value = await run<unknown>('readonly', (s) => s.get(key));
    if (value !== undefined && value !== null) return value as T;
  } catch {
    // fall through to localStorage
  }
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Returns whether it was saved. `binary` values, such as pictures in a browser, only fit in IndexedDB. */
export async function saveValue(key: string, value: unknown, binary = false): Promise<boolean> {
  if (!binary) await writeNativeValue(key, value);
  try {
    await run('readwrite', (s) => s.put(value, key));
    return true;
  } catch {
    // fall through to localStorage
  }
  if (binary) return false;
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    // Storage is full or blocked: the app keeps working in memory.
    return false;
  }
}

export async function clearValue(key: string): Promise<void> {
  await clearNativeValue(key);
  try {
    await run('readwrite', (s) => s.delete(key));
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(LS_PREFIX + key);
  } catch {
    // ignore
  }
}
