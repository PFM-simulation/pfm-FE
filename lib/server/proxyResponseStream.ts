/** Couples the upstream reader lifetime to downstream consumption and cancellation. */
export function proxyResponseStream(body: ReadableStream<Uint8Array>, signal: AbortSignal, finish: () => void): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', abort);
    finish();
  };
  const abort = () => { void reader.cancel(signal.reason).catch(() => {}); };
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        signal.throwIfAborted();
        const { done, value } = await reader.read();
        signal.throwIfAborted();
        if (done) { cleanup(); reader.releaseLock(); controller.close(); }
        else controller.enqueue(value);
      } catch (error) {
        cleanup();
        await reader.cancel(error).catch(() => {});
        reader.releaseLock();
        controller.error(error);
      }
    },
    async cancel(reason) {
      cleanup();
      await reader.cancel(reason).catch(() => {});
      reader.releaseLock();
    },
  });
}
