import { fetchChatImage, type ChatImage } from './api/chatImages';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from './authSessionEvents';
import { subscribeChatImagesDeleted } from './chatImageEvents';

const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 16;
const IDLE_LIFETIME_MS = 120_000;

interface CachedImage {
  key: string;
  sessionId: string;
  reservedBytes: number;
  controller: AbortController;
  promise: Promise<string>;
  objectUrl: string | null;
  consumers: Map<symbol, () => void>;
  lastUsed: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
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
  if (entry.idleTimer) clearTimeout(entry.idleTimer);
  if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
  entry.consumers.forEach(invalidate => invalidate());
  entry.consumers.clear();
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
  [...images.values()].filter(entry => entry.sessionId === sessionId).forEach(discard);
});

/** Share the exact original across visible consumers; bound idle retention and cancel orphaned transfers. */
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
    entry = { key, sessionId, reservedBytes: image.byteSize, controller,
      promise: null, objectUrl: null, consumers: new Map(), lastUsed: Date.now(), idleTimer: null };
    const pendingEntry = entry;
    images.set(key, entry);
    reservedBytes += image.byteSize;
    entry.promise = fetchChatImage(image, controller.signal).then(blob => {
      if (controller.signal.aborted || sessionEpoch !== getAuthSessionEpoch() || images.get(key) !== pendingEntry) {
        throw new DOMException('Image access ended', 'AbortError');
      }
      pendingEntry.objectUrl = URL.createObjectURL(blob);
      return pendingEntry.objectUrl;
    }).catch(error => {
      discard(pendingEntry);
      throw error;
    });
  }
  if (entry.idleTimer) clearTimeout(entry.idleTimer);
  entry.idleTimer = null;
  const consumer = Symbol('chat-image');
  entry.consumers.set(consumer, invalidate);
  const retainedEntry = entry;
  let released = false;
  return {
    originalUrl: entry.promise,
    isValid: () => images.get(key) === retainedEntry && !retainedEntry.controller.signal.aborted,
    release: () => {
      if (released) return;
      released = true;
      retainedEntry.consumers.delete(consumer);
      if (images.get(key) !== retainedEntry || retainedEntry.consumers.size > 0) return;
      retainedEntry.lastUsed = Date.now();
      if (!retainedEntry.objectUrl) discard(retainedEntry);
      else retainedEntry.idleTimer = setTimeout(() => discard(retainedEntry), IDLE_LIFETIME_MS);
    },
  };
}
