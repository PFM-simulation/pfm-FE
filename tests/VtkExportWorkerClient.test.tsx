import { describe, expect, it, vi } from 'vitest';
import { VtkExportWorkerClient } from '@/components/simulation/viewer/downloads/vtkExportWorkerClient';

function fixture() {
  const worker = { onerror: null, onmessageerror: null, onmessage: null, postMessage: vi.fn(), terminate: vi.fn() } as unknown as Worker;
  const controller = new AbortController();
  const client = new VtkExportWorkerClient(worker, controller.signal);
  // Payload contents are covered by the real browser export tests.
  const input = {} as Parameters<VtkExportWorkerClient['calculate']>[0];
  return { worker, controller, client, input };
}

describe('export worker lifetime', () => {
  it('retains a startup failure before model loading finishes', async () => {
    const { worker, client, input } = fixture();
    worker.onerror!(new Event('error') as ErrorEvent);
    await expect(client.calculate(input)).rejects.toThrow('다운로드 분석 작업에 실패했습니다.');
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(worker.terminate).toHaveBeenCalled();
    client.dispose();
  });

  it.each(['onerror', 'onmessageerror'] as const)('rejects pending work on %s and releases handlers', async event => {
    const { worker, client, input } = fixture();
    const pending = client.calculate(input);
    const rejected = expect(pending).rejects.toThrow('다운로드 분석 작업에 실패했습니다.');
    worker[event]!(new Event('error') as ErrorEvent & MessageEvent);
    await rejected;
    expect(worker.onmessage).toBeNull();
    client.dispose();
    expect(worker.onerror).toBeNull();
    expect(worker.onmessageerror).toBeNull();
  });

  it('supports sequential frames and propagates computation errors', async () => {
    const { worker, client, input } = fixture();
    const first = client.calculate(input);
    const result = { blob: new Blob(['csv']), baseline: {} };
    worker.onmessage!(new MessageEvent('message', { data: result }));
    await expect(first).resolves.toEqual(result);
    const second = client.calculate(input);
    const rejected = expect(second).rejects.toThrow('invalid field');
    worker.onmessage!(new MessageEvent('message', { data: { error: 'invalid field' } }));
    await rejected;
    client.dispose();
  });

  it('cancels pending work and prevents posting after cancellation', async () => {
    const { worker, controller, client, input } = fixture();
    const rejected = expect(client.calculate(input)).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    expect(() => client.calculate(input)).toThrow();
    expect(worker.postMessage).toHaveBeenCalledOnce();
    expect(worker.terminate).toHaveBeenCalled();
    client.dispose();
  });

  it('cleans up when postMessage cannot clone the request', async () => {
    const { worker, client, input } = fixture();
    vi.mocked(worker.postMessage).mockImplementation(() => { throw new DOMException('clone failed', 'DataCloneError'); });
    await expect(client.calculate(input)).rejects.toMatchObject({ name: 'DataCloneError' });
    expect(worker.onmessage).toBeNull();
    client.dispose();
  });
});
