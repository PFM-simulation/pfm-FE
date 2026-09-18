import { getChatImageStorageScope, readStoredChatImage, writeStoredChatImage, deleteStoredChatImages, type ChatImageStorageScope } from './chatImageStorage';
import { fetchChatImage, revalidateChatImage, type ChatImage } from './api/chatImages';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from './authSessionEvents';
import { subscribeChatImagesDeleted } from './chatImageEvents';

const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 16;
const ACCESS_LIFETIME_MS = 60_000;

interface CachedImage {
  key: string;
  sessionId: string;
  reservedBytes: number;
  controller: AbortController;
  promise: Promise<string>;
  objectUrl: string | null;
  consumers: Map<symbol, () => void>;
  lastUsed: number;
  storageScope: ChatImageStorageScope | null;
  storageKey: string;
  image: ChatImage;
  lastValidatedAt: number;
  validationFlight: Promise<void> | null;
  validationTimer: ReturnType<typeof setTimeout> | null;
}

export interface ChatImageLease {
  originalUrl: Promise<string>;
  isValid: () => boolean;
  release: () => void;
}

const images = new Map<string, CachedImage>();
let reservedBytes = 0;

function discard(entry: CachedImage): void {
  if (images.get(entry.key) !== entry) return;
  images.delete(entry.key);
  reservedBytes -= entry.reservedBytes;
  entry.controller.abort(new DOMException('Image access ended', 'AbortError'));
  if (entry.validationTimer) clearTimeout(entry.validationTimer);
  if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
  entry.consumers.forEach(invalidate => invalidate());
  entry.consumers.clear();
}

function scheduleValidation(entry: CachedImage): void {
  if (entry.validationTimer) clearTimeout(entry.validationTimer);
  entry.validationTimer = null;
  if (images.get(entry.key) !== entry || entry.consumers.size === 0 || !entry.objectUrl) return;
  entry.validationTimer = setTimeout(() => {
    entry.validationTimer = null;
    void validateAccess(entry).then(() => scheduleValidation(entry)).catch(() => undefined);
  }, Math.max(0, ACCESS_LIFETIME_MS - (Date.now() - entry.lastValidatedAt)));
}

function validateAccess(entry: CachedImage): Promise<void> {
  if (entry.validationFlight) return entry.validationFlight;
  if (images.get(entry.key) !== entry || entry.controller.signal.aborted) {
    return Promise.reject(new DOMException('Image access ended', 'AbortError'));
  }
  if (Date.now() - entry.lastValidatedAt < ACCESS_LIFETIME_MS) return Promise.resolve();
  entry.validationFlight = revalidateChatImage(entry.image, entry.controller.signal).then(() => {
    if (images.get(entry.key) !== entry || entry.controller.signal.aborted) {
      throw new DOMException('Image access ended', 'AbortError');
    }
    entry.lastValidatedAt = Date.now();
  }).catch(error => {
    void deleteStoredChatImages(entry.storageScope, entry.sessionId, entry.storageKey);
    discard(entry);
    throw error;
  }).finally(() => { entry.validationFlight = null; });
  return entry.validationFlight;
}

// Browser background throttling must not postpone access checks after returning to the tab.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    for (const entry of images.values()) {
      if (entry.consumers.size > 0 && entry.objectUrl) {
        void validateAccess(entry).then(() => scheduleValidation(entry)).catch(() => undefined);
      }
    }
  });
}

function makeRoom(byteSize: number): void {
  const idle = [...images.values()].filter(entry => entry.consumers.size === 0)
    .sort((left, right) => left.lastUsed - right.lastUsed);
  while ((reservedBytes + byteSize > MAX_CACHE_BYTES || images.size >= MAX_CACHE_ENTRIES) && idle.length) {
    discard(idle.shift());
  }
  if (reservedBytes + byteSize > MAX_CACHE_BYTES || images.size >= MAX_CACHE_ENTRIES) {
    throw new Error('Image memory is busy. Close an expanded image and try again.');
  }
}

subscribeAuthSessionChanged(() => [...images.values()].forEach(discard));
subscribeChatImagesDeleted(sessionId => {
  void deleteStoredChatImages(getChatImageStorageScope(), sessionId);
  [...images.values()].filter(entry => entry.sessionId === sessionId).forEach(discard);
});

/** Share the exact original across visible consumers; retain idle originals within the memory budget and cancel orphaned transfers. */
export function acquireChatImage(
  sessionId: string,
  image: ChatImage,
  sessionEpoch: number,
  invalidate: () => void,
): ChatImageLease {
  if (sessionEpoch !== getAuthSessionEpoch()) throw new DOMException('Auth session changed', 'AbortError');
  const key = `${sessionEpoch}:${sessionId}:${image.assetId}:${image.byteSize}:${image.mimeType}`;
  let entry = images.get(key);
  if (!entry) {
    makeRoom(image.byteSize);
    const controller = new AbortController();
    const storageScope = getChatImageStorageScope();
    const storageKey = `${sessionId}:${image.assetId}:${image.byteSize}:${image.mimeType}`;
    entry = { key, sessionId, reservedBytes: image.byteSize, controller,
      promise: null, objectUrl: null, consumers: new Map(), lastUsed: Date.now(), storageScope, storageKey,
      image, lastValidatedAt: 0, validationFlight: null, validationTimer: null };
    const pendingEntry = entry;
    images.set(key, entry);
    reservedBytes += image.byteSize;
    entry.promise = (async () => {
      const stored = await readStoredChatImage(storageScope, storageKey);
      if (controller.signal.aborted) throw controller.signal.reason;
      if (stored && stored.size === image.byteSize && stored.type === image.mimeType) {
        try {
          await revalidateChatImage(image, controller.signal);
          return stored;
        } catch (error) {
          await deleteStoredChatImages(storageScope, sessionId, storageKey);
          throw error;
        }
      }
      const blob = await fetchChatImage(image, controller.signal);
      await writeStoredChatImage(storageScope, storageKey, sessionId, blob, controller.signal);
      return blob;
    })().then(blob => {
      if (controller.signal.aborted || sessionEpoch !== getAuthSessionEpoch() || images.get(key) !== pendingEntry) {
        throw new DOMException('Image access ended', 'AbortError');
      }
      pendingEntry.objectUrl = URL.createObjectURL(blob);
      pendingEntry.lastValidatedAt = Date.now();
      scheduleValidation(pendingEntry);
      return pendingEntry.objectUrl;
    }).catch(error => {
      discard(pendingEntry);
      throw error;
    });
  }
  const consumer = Symbol('chat-image');
  entry.consumers.set(consumer, invalidate);
  const retainedEntry = entry;
  let released = false;
  return {
    originalUrl: entry.promise.then(async objectUrl => {
      await validateAccess(retainedEntry);
      scheduleValidation(retainedEntry);
      return objectUrl;
    }),
    isValid: () => images.get(key) === retainedEntry && !retainedEntry.controller.signal.aborted,
    release: () => {
      if (released) return;
      released = true;
      retainedEntry.consumers.delete(consumer);
      if (images.get(key) !== retainedEntry || retainedEntry.consumers.size > 0) return;
      if (retainedEntry.validationTimer) clearTimeout(retainedEntry.validationTimer);
      retainedEntry.validationTimer = null;
      retainedEntry.lastUsed = Date.now();
      if (!retainedEntry.objectUrl) discard(retainedEntry);
    },
  };
}
