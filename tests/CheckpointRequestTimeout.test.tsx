import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJobCheckpoint } from '@/lib/api/jobCheckpoints';

function delayedCheckpoint(status: 'paused' | 'running', delayMs: number) {
  return vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const signal = init?.signal;
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve(new Response(JSON.stringify({
        jobId: 'job', status, checkpoint: null, latest: null,
        canPause: status === 'running', canResume: status === 'paused', reason: null,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }, delayMs);
    signal?.addEventListener('abort', abort, { once: true });
  }));
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('checkpoint control through the real API transport', () => {
  it.each(['pause', 'resume'] as const)('waits for a 93 second %s without repeating the POST', async action => {
    const transport = delayedCheckpoint(action === 'pause' ? 'paused' : 'running', 93_000);
    vi.stubGlobal('fetch', transport);
    const request = requestJobCheckpoint('job', action);
    let settled = false;
    void request.then(() => { settled = true; });

    await vi.advanceTimersByTimeAsync(91_000);
    expect(settled).toBe(false);
    expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);

    expect((await request).status).toBe(action === 'pause' ? 'paused' : 'running');
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][1]?.method).toBe('POST');
  });

  it('retains the shorter deadline for checkpoint GET and does not submit a control request', async () => {
    const transport = delayedCheckpoint('paused', 93_000);
    vi.stubGlobal('fetch', transport);
    const failure = expect(requestJobCheckpoint('job', 'checkpoints')).rejects.toMatchObject({ name: 'TimeoutError' });

    await vi.advanceTimersByTimeAsync(90_000);
    await failure;
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][1]?.method).toBe('GET');
  });

  it('honors caller cancellation while waiting for a long control response', async () => {
    const transport = delayedCheckpoint('paused', 93_000);
    vi.stubGlobal('fetch', transport);
    const controller = new AbortController();
    const failure = expect(requestJobCheckpoint('job', 'pause', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();
    await failure;
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
