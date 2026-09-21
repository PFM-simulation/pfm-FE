/** Shared by browser writers and Workers. No authentication or DOM dependencies. */
export const DOWNLOAD_CHUNK_BYTES = 64 * 1024;
export type DownloadChunkWriter = (chunk: Uint8Array<ArrayBuffer>) => Promise<void>;

/** Incremental UTF-8 encoding; never allocate an encoded copy of the complete CSV. */
export function* encodeDownloadChunks(texts: Iterable<string>): Generator<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  let buffer = new Uint8Array(DOWNLOAD_CHUNK_BYTES), used = 0;
  for (const text of texts) {
    let offset = 0;
    while (offset < text.length) {
      const { read, written } = encoder.encodeInto(text.slice(offset), buffer.subarray(used));
      offset += read; used += written;
      if (used === buffer.length || read === 0) {
        yield buffer.subarray(0, used);
        buffer = new Uint8Array(DOWNLOAD_CHUNK_BYTES); used = 0;
      }
    }
  }
  if (used) yield buffer.subarray(0, used);
}

/** Make cancellation observable even while a slow sink's pending write settles. */
export async function writeDownloadChunk(write: DownloadChunkWriter, bytes: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  let abort!: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason ?? new DOMException('Cancelled', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    for (let offset = 0; offset < bytes.byteLength; offset += DOWNLOAD_CHUNK_BYTES) {
      signal.throwIfAborted();
      await Promise.race([write(bytes.subarray(offset, offset + DOWNLOAD_CHUNK_BYTES)), cancelled]);
    }
    signal.throwIfAborted();
  } finally { signal.removeEventListener('abort', abort); }
}
