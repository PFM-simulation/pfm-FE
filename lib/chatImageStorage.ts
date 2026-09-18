/** Private Blob storage, scoped to a login session that survives page reloads. */
const SESSION_KEY = 'pfm-chat-image-storage-session-v1';
const DATABASE_PREFIX = 'pfm-chat-images-v1-';
const STORE = 'images';

export interface ChatImageStorageScope {
  databaseName: string;
}

/** A random namespace is not a credential; tokens and image URLs never enter IndexedDB. */
export function getChatImageStorageScope(): ChatImageStorageScope | null {
  try {
    if (typeof indexedDB === 'undefined') return null;
    let identifier = sessionStorage.getItem(SESSION_KEY);
    if (!identifier) {
      identifier = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, identifier);
    }
    return { databaseName: DATABASE_PREFIX + identifier };
  } catch { return null; }
}

/** Rotate synchronously before late requests can write, then remove the old database. */
export function resetChatImageStorage(): void {
  try {
    const identifier = sessionStorage.getItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    if (identifier && typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase(DATABASE_PREFIX + identifier);
    }
  } catch { /* Storage denial must not prevent logout. */ }
}

function isCurrent(scope: ChatImageStorageScope): boolean {
  try { return scope.databaseName === DATABASE_PREFIX + sessionStorage.getItem(SESSION_KEY); }
  catch { return false; }
}

/** Open per operation so logout deletion is not blocked by an idle connection. */
async function openDatabase(scope: ChatImageStorageScope): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isCurrent(scope)) { reject(new Error('Image session ended')); return; }
    const request = indexedDB.open(scope.databaseName, 1);
    let abandoned = false;
    const timeout = setTimeout(() => {
      abandoned = true;
      reject(new Error('Image storage timed out'));
    }, 3000);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'key' });
      store.createIndex('sessionId', 'sessionId');
    };
    request.onerror = () => { clearTimeout(timeout); reject(request.error); };
    request.onblocked = () => {
      clearTimeout(timeout);
      abandoned = true;
      reject(new Error('Image storage blocked'));
    };
    request.onsuccess = () => {
      clearTimeout(timeout);
      const database = request.result;
      database.onversionchange = () => database.close();
      if (abandoned || !isCurrent(scope)) { database.close(); reject(new Error('Image session ended')); }
      else resolve(database);
    };
  });
}

/** Cache failures are misses; the authenticated network remains the source of truth. */
export async function readStoredChatImage(scope: ChatImageStorageScope | null, key: string): Promise<Blob | null> {
  if (!scope) return null;
  let database: IDBDatabase | undefined;
  try {
    database = await openDatabase(scope);
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readonly');
      const request = transaction.objectStore(STORE).get(key);
      transaction.oncomplete = () => resolve(isCurrent(scope) && request.result?.blob instanceof Blob ? request.result.blob : null);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } catch { return null; }
  finally { database?.close(); }
}

/** Commit only while the original consumer/session is valid; quota errors fall back to memory. */
export async function writeStoredChatImage(scope: ChatImageStorageScope | null, key: string, sessionId: string, blob: Blob, signal: AbortSignal): Promise<void> {
  if (!scope || signal.aborted) return;
  let database: IDBDatabase | undefined;
  try {
    database = await openDatabase(scope);
    if (signal.aborted || !isCurrent(scope)) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const abort = () => { try { transaction.abort(); } catch { /* Already complete. */ } };
      signal.addEventListener('abort', abort, { once: true });
      const finish = () => signal.removeEventListener('abort', abort);
      transaction.oncomplete = () => { finish(); resolve(); };
      transaction.onabort = transaction.onerror = () => { finish(); reject(transaction.error); };
      transaction.objectStore(STORE).put({ key, sessionId, blob });
    });
  } catch { /* Includes QuotaExceededError and private-mode storage restrictions. */ }
  finally { database?.close(); }
}

/** Remove a deleted conversation, or an image whose access check failed. */
export async function deleteStoredChatImages(scope: ChatImageStorageScope | null, sessionId: string, key?: string): Promise<void> {
  if (!scope) return;
  let database: IDBDatabase | undefined;
  try {
    database = await openDatabase(scope);
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      if (key) store.delete(key);
      else {
        const request = store.index('sessionId').openCursor(IDBKeyRange.only(sessionId));
        request.onsuccess = () => { const cursor = request.result; if (cursor) { cursor.delete(); cursor.continue(); } };
      }
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } catch { /* Cleanup is best effort when browser storage is unavailable. */ }
  finally { database?.close(); }
}
