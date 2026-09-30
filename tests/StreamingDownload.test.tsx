import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { encodeDownloadChunks, DOWNLOAD_CHUNK_BYTES } from '@/lib/downloads/chunks';
import { openDownloadFile, type DownloadFileSink } from '@/lib/downloads/browserFile';
import { streamDownloadSelection, type SelectedDownload } from '@/components/simulation/viewer/downloads/downloadSelection';
import { useSidebarDownload } from '@/components/simulation/viewer/downloads/useSidebarDownload';
import { copyDownloadBytes } from '@/lib/api/downloadTransport';
import { VtkExportWorkerClient } from '@/components/simulation/viewer/downloads/vtkExportWorkerClient';

const text = new TextEncoder();
const signal = () => new AbortController().signal;
function sink() {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  return { chunks, write: vi.fn(async (chunk: Uint8Array<ArrayBuffer>) => { chunks.push(chunk.slice()); }), close: vi.fn(async () => {}), abort: vi.fn(async () => {}) };
}
function item(name = '통계.csv'): SelectedDownload {
  return { source: { id: name, label: name, description: '', loadCatalog: vi.fn(async () => ({ timesteps: [0], label: 'VTK' })),
    download: vi.fn(), stream: { filename: () => name, write: vi.fn(async (_catalog, _range, _signal, _progress, write) => {
      for (const chunk of encodeDownloadChunks(['열,값\r\n', '한글,"quoted\nline"\r\n'])) await write(chunk);
    }) } }, catalog: { timesteps: [0], label: 'VTK' }, range: { from: 0, to: 0 } };
}
const collected = (target: ReturnType<typeof sink>) => Buffer.concat(target.chunks.map(chunk => Buffer.from(chunk)));
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(window, 'showSaveFilePicker'); });

describe('bounded CSV file streaming', () => {
  it('preserves UTF-8 bytes and emits at most 64 KiB with multibyte boundary characters', () => {
    const strings = ['a'.repeat(65535) + '😀', '한글'.repeat(100000), '\r\n"quoted\nvalue"'];
    const chunks = [...encodeDownloadChunks(strings)];
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every(chunk => chunk.length > 0 && chunk.length <= DOWNLOAD_CHUNK_BYTES)).toBe(true);
    expect(Buffer.concat(chunks.map(chunk => Buffer.from(chunk)))).toEqual(Buffer.from(strings.join('')));
  });

  it('writes a CSV without using the Blob adapter and commits once', async () => {
    const file = item(), target = sink();
    await streamDownloadSelection([file], target, signal(), vi.fn());
    expect(file.source.download).not.toHaveBeenCalled();
    expect(collected(target).toString()).toBe('열,값\r\n한글,"quoted\nline"\r\n');
    expect(target.close).toHaveBeenCalledOnce(); expect(target.abort).not.toHaveBeenCalled();
  });

  it('produces a standard ZIP readable by an independent CRC-validating reader', async () => {
    const target = sink();
    await streamDownloadSelection([item(), item('통계.csv')], target, signal(), vi.fn());
    const pythonCommand = process.platform === 'win32' ? 'python' : 'python3';
    const result = spawnSync(pythonCommand, ['-X', 'utf8', '-c', 'import sys,io,zipfile,json; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; print(json.dumps({n:z.read(n).decode() for n in z.namelist()},ensure_ascii=False))'], { input: collected(target), timeout: 10000 });
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr?.toString()).toBe(0);
    expect(JSON.parse(result.stdout.toString())).toEqual({ '01/통계.csv': '열,값\r\n한글,"quoted\nline"\r\n', '02/통계.csv': '열,값\r\n한글,"quoted\nline"\r\n' });
    expect(target.chunks.every(chunk => chunk.byteLength <= DOWNLOAD_CHUNK_BYTES)).toBe(true);
  });

  it('never commits an archive when a later CSV fails', async () => {
    const first = item('first.csv'), last = item('last.csv'), target = sink();
    vi.mocked(last.source.stream!.write).mockRejectedValue(new Error('calculation failed'));
    await expect(streamDownloadSelection([first, last], target, signal(), vi.fn())).rejects.toMatchObject({ source: last.source });
    expect(target.write).toHaveBeenCalled(); expect(target.close).not.toHaveBeenCalled(); expect(target.abort).toHaveBeenCalled();
  });

  it('stops generation and aborts the file when a pending sink write is cancelled', async () => {
    const controller = new AbortController(), target = sink();
    let release!: () => void;
    target.write.mockImplementation(() => new Promise<void>(resolve => { release = resolve; }));
    const pending = streamDownloadSelection([item()], target, controller.signal, vi.fn());
    const rejected = expect(pending).rejects.toMatchObject({ failure: expect.objectContaining({ name: 'AbortError' }) });
    await waitFor(() => expect(target.write).toHaveBeenCalledOnce());
    controller.abort(); await rejected; release();
    expect(target.close).not.toHaveBeenCalled(); expect(target.abort).toHaveBeenCalled();
  });

  it('aborts instead of committing when the disk rejects a write', async () => {
    const target = sink(); target.write.mockRejectedValue(new Error('disk full'));
    await expect(streamDownloadSelection([item()], target, signal(), vi.fn())).rejects.toMatchObject({ failure: expect.any(Error) });
    expect(target.close).not.toHaveBeenCalled(); expect(target.abort).toHaveBeenCalledOnce();
  });

  it('splits large HTTP chunks and retains exact-length validation', async () => {
    const payload = text.encode('x'.repeat(200000)), target = sink();
    expect(await copyDownloadBytes(new Response(payload), signal(), 300000, target.write, payload.length)).toBe(payload.length);
    expect(target.chunks.every(chunk => chunk.length <= 65536)).toBe(true);
    expect(collected(target)).toEqual(Buffer.from(payload));
    await expect(copyDownloadBytes(new Response(payload), signal(), 300000, target.write, payload.length + 1)).rejects.toMatchObject({ code: 'DOWNLOAD_CONTRACT_ERROR' });
  });

  it('opens the picker before content work and treats dismissal as cancellation without fallback', async () => {
    const file = item(), picker = vi.fn().mockRejectedValue(new DOMException('Dismissed', 'AbortError'));
    Object.assign(window, { showSaveFilePicker: picker });
    const hook = renderHook(() => useSidebarDownload('job', () => [file.source]));
    act(() => hook.result.current.show()); await waitFor(() => expect(hook.result.current.canDownload).toBe(true));
    await act(() => hook.result.current.download());
    expect(picker).toHaveBeenCalledWith({ suggestedName: '통계.csv' });
    expect(hook.result.current.status).toBe('cancelled');
    expect(file.source.download).not.toHaveBeenCalled(); expect(file.source.stream!.write).not.toHaveBeenCalled();
  });

  it('aborts a late-created writable when the owner cancels while createWritable waits', async () => {
    const controller = new AbortController(), target = sink();
    let resolve!: (sink: DownloadFileSink) => void;
    Object.assign(window, { showSaveFilePicker: vi.fn(async () => ({ createWritable: () => new Promise<DownloadFileSink>(done => { resolve = done; }) })) });
    const pending = openDownloadFile('data.csv', controller.signal);
    await waitFor(() => expect(resolve).toBeDefined());
    controller.abort(); resolve(target);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(target.abort).toHaveBeenCalledOnce(); expect(target.write).not.toHaveBeenCalled();
  });
});

describe('Worker output backpressure', () => {
  it('sends no acknowledgement until the current chunk has been written', async () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() } as unknown as Worker;
    const client = new VtkExportWorkerClient(worker, signal());
    let release!: () => void;
    const write = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
    const pending = client.stream({} as Parameters<typeof client.stream>[0], write);
    const handling = worker.onmessage!(new MessageEvent('message', { data: { chunk: text.encode('CSV') } }));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    release(); await handling;
    expect(worker.postMessage).toHaveBeenLastCalledWith({ ack: true });
    worker.onmessage!(new MessageEvent('message', { data: { done: true, baseline: {} } }));
    await expect(pending).resolves.toEqual({ baseline: {} }); client.dispose();
  });

  it('terminates on cancellation while writing and never acknowledges the late write', async () => {
    const controller = new AbortController(), worker = { postMessage: vi.fn(), terminate: vi.fn() } as unknown as Worker;
    const client = new VtkExportWorkerClient(worker, controller.signal);
    let release!: () => void;
    const pending = client.stream({} as Parameters<typeof client.stream>[0], () => new Promise<void>(resolve => { release = resolve; }));
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    const handling = worker.onmessage!(new MessageEvent('message', { data: { chunk: text.encode('CSV') } }));
    controller.abort(); await rejected; release(); await handling;
    expect(worker.postMessage).toHaveBeenCalledTimes(1); expect(worker.terminate).toHaveBeenCalled(); client.dispose();
  });
});
