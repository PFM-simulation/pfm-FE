import { ApiError } from '@/lib/apiClient';
import { downloadIntegratedData, streamIntegratedData, getIntegratedDataTimesteps, type IntegratedDataTimestepPage } from '@/lib/api/integratedData';
import { downloadContractError } from '@/lib/api/downloadTransport';
import { csvIntervalSuffix, selectDownloadTimesteps, type DownloadSource } from './downloadTypes';

/** Traverse one immutable catalog. A rejected cursor restarts that snapshot once, never changes it. */
export async function loadIntegratedCatalog(jobId: string, signal: AbortSignal): Promise<IntegratedDataTimestepPage> {
  let first: IntegratedDataTimestepPage | undefined;
  let cursor: string | undefined;
  let steps: number[] = [];
  const seen = new Set<string>();
  let restarted = false;
  for (;;) {
    signal.throwIfAborted();
    let page: IntegratedDataTimestepPage;
    try {
      page = await getIntegratedDataTimesteps(jobId, { limit: 1000, snapshotId: first?.snapshotId, cursor }, signal);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409
        && ['INTEGRATED_DATA_SNAPSHOT_CHANGED', 'INTEGRATED_DATA_SNAPSHOT_EXPIRED'].includes(error.code) && !restarted) {
        first = undefined; cursor = undefined; steps = []; seen.clear(); restarted = true; continue;
      }
      if (error instanceof ApiError && error.status === 422 && error.code === 'INTEGRATED_DATA_CURSOR_INVALID' && first && cursor && !restarted) {
        cursor = undefined; steps = []; seen.clear(); restarted = true; continue;
      }
      throw error;
    }
    first ??= page;
    if (page.snapshotExpiresAt !== first.snapshotExpiresAt || page.totalTimesteps !== first.totalTimesteps
      || page.minTimestep !== first.minTimestep || page.maxTimestep !== first.maxTimestep
      || page.vtkTimestepRelation !== first.vtkTimestepRelation
      || (steps.length && page.timesteps[0] <= steps[steps.length - 1])) throw downloadContractError();
    steps.push(...page.timesteps);
    if (steps.length > first.totalTimesteps) throw downloadContractError();
    if (!page.nextCursor) {
      if (steps.length !== first.totalTimesteps) throw downloadContractError();
      return { ...first, timesteps: steps, nextCursor: null };
    }
    if (seen.has(page.nextCursor)) throw downloadContractError();
    seen.add(page.nextCursor);
    cursor = page.nextCursor;
  }
}

export function createIntegratedDataSource(jobId: string): DownloadSource {
  return {
    id: 'integrated', rangeKey: `integrated:${jobId}`, label: 'Integrated data · CSV',
    supportsCsvInterval: true,
    description: 'integrated_data.csv의 NNNN(solver step) 범위입니다. VTK 출력 번호와 다를 수 있습니다.',
    async loadCatalog(signal) {
      const integrated = await loadIntegratedCatalog(jobId, signal);
      return { timesteps: integrated.timesteps, label: 'solver step (NNNN)', integrated };
    },
    stream: {
      filename: range => `integrated_data_${range.from}_${range.to}${csvIntervalSuffix(range)}.csv`,
      async write(catalog, range, signal, progress, write) {
        selectDownloadTimesteps(catalog.timesteps, range);
        if (!catalog.integrated) throw downloadContractError();
        if (Date.parse(catalog.integrated.snapshotExpiresAt) <= Date.now()) {
          throw new ApiError(409, { error: { code: 'INTEGRATED_DATA_SNAPSHOT_EXPIRED', message: '목록이 만료되었습니다. 새 목록에서 범위를 다시 확인해 주세요.' } });
        }
        await streamIntegratedData(jobId, { snapshotId: catalog.integrated.snapshotId, fromTimestep: range.from, toTimestep: range.to,
          ...(range.interval !== undefined ? { timestepInterval: range.interval } : {}) }, signal, write,
          bytes => progress(`${(bytes / 1024 / 1024).toFixed(1)} MiB 저장 중`));
      },
    },
    async download(catalog, range, signal, progress) {
      selectDownloadTimesteps(catalog.timesteps, range);
      if (!catalog.integrated) throw downloadContractError();
      if (Date.parse(catalog.integrated.snapshotExpiresAt) <= Date.now()) {
        throw new ApiError(409, { error: { code: 'INTEGRATED_DATA_SNAPSHOT_EXPIRED', message: '목록이 만료되었습니다. 새 목록에서 범위를 다시 확인해 주세요.' } });
      }
      return downloadIntegratedData(jobId, { snapshotId: catalog.integrated.snapshotId, fromTimestep: range.from, toTimestep: range.to,
        ...(range.interval !== undefined ? { timestepInterval: range.interval } : {}) }, signal,
        bytes => progress(`${(bytes / 1024 / 1024).toFixed(1)} MiB 수신 중`));
    },
  };
}
