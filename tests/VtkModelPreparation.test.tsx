import { afterEach, describe, expect, it, vi } from 'vitest';
import { VtkModelPreparation } from '@/components/simulation/viewer/vtkModelPreparation';
import { buildRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

const xml = '<VTKFile type="RectilinearGrid"><RectilinearGrid><Piece Extent="0 1 0 1 0 0"><PointData><DataArray Name="SI">1 2 3 4</DataArray></PointData><Coordinates><DataArray>0 1</DataArray><DataArray>0 1</DataArray><DataArray>0</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>';
const data = { field: 'SI', timestep: 0, content: xml, piece_files: [], physical_time: null } as unknown as ResultFieldTimestepContentResponse;
const model = buildRectilinearPointCloud(data);
class WorkerStub {
  static instances: WorkerStub[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() { WorkerStub.instances.push(this); }
  finish() { this.onmessage?.({ data: { model } }); }
}
afterEach(() => { vi.unstubAllGlobals(); WorkerStub.instances = []; });

describe('decoded model preparation', () => {
  it('preserves all arrays and metadata in the Worker XML DOM', () => {
    vi.stubGlobal('DOMParser', undefined);
    expect(buildRectilinearPointCloud(data)).toEqual(model);
    expect(() => buildRectilinearPointCloud({ ...data, content: '<broken>' })).toThrow();
  });
  it('keeps inline binary arrays and base64 XML equivalent in both DOM implementations', () => {
    const binary = new Uint8Array(20);
    new DataView(binary.buffer).setUint32(0, 16, true);
    [1, 2, 3, 4].forEach((value, index) => new DataView(binary.buffer).setFloat32(4 + index * 4, value, true));
    const encoded = btoa(String.fromCharCode(...binary));
    const content = xml.replace('<DataArray Name="SI">1 2 3 4</DataArray>',
      `<DataArray Name="SI" type="Float32" format="binary">${encoded}</DataArray>`);
    const source = { ...data, content: btoa(content), content_encoding: 'base64' };
    const expected = buildRectilinearPointCloud(source);
    expect(Array.from(expected.scalars!)).toEqual([1, 2, 3, 4]);
    vi.stubGlobal('DOMParser', undefined);
    expect(buildRectilinearPointCloud(source)).toEqual(expected);
  });
  it('deduplicates source identity, reuses decoded data and separates changed sources/detail', async () => {
    vi.stubGlobal('Worker', WorkerStub);
    const cache = new VtkModelPreparation();
    const first = cache.prepare(data, 200000);
    expect(cache.prepare(data, 200000, 'current')).toBe(first);
    WorkerStub.instances[0].finish();
    expect(await first).toBe(model);
    expect(await cache.prepare(data, 200000)).toBe(model);
    expect(WorkerStub.instances[0].postMessage).toHaveBeenCalledTimes(1);
    expect(cache.get({ ...data }, 200000)).toBeNull();
    expect(cache.get(data, 100)).toBeNull();
    cache.dispose();
    expect(cache.get(data, 200000)).toBeNull();
  });
  it('preempts background parsing for the selected frame and ignores the old completion', async () => {
    vi.stubGlobal('Worker', WorkerStub);
    const cache = new VtkModelPreparation();
    const first = cache.prepare(data, 100).catch(error => error.name);
    const old = WorkerStub.instances[0];
    const current = cache.prepare({ ...data, timestep: 10 }, 100, 'current');
    expect(await first).toBe('AbortError');
    expect(old.terminate).toHaveBeenCalledOnce();
    old.finish();
    expect(cache.get(data, 100)).toBeNull();
    WorkerStub.instances[1].finish();
    expect(await current).toBe(model);
    cache.dispose();
  });
  it('rejects work on close and allows React effect remount to start a new worker', async () => {
    vi.stubGlobal('Worker', WorkerStub);
    const cache = new VtkModelPreparation();
    const first = cache.prepare(data, 100).catch(error => error.name);
    const second = cache.prepare({ ...data }, 100).catch(error => error.name);
    cache.dispose();
    expect(await first).toBe('AbortError');
    expect(await second).toBe('AbortError');
    const retry = cache.prepare(data, 100);
    WorkerStub.instances[1].finish();
    expect(await retry).toBe(model);
    cache.dispose();
  });
  it('surfaces a worker failure and permits a retry', async () => {
    vi.stubGlobal('Worker', WorkerStub);
    const cache = new VtkModelPreparation();
    const failure = cache.prepare(data, 100).catch(error => error.message);
    WorkerStub.instances[0].onerror?.();
    expect(await failure).toContain('Worker');
    const retry = cache.prepare(data, 100);
    WorkerStub.instances[1].finish();
    expect(await retry).toBe(model);
    cache.dispose();
  });
});
