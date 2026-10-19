import {
  ApiError,
  authFetch,
  createApiErrorFromResponse,
} from '../apiClient';
import { withVisualizationContentRetry, withVisualizationLoadDeadline, type VisualizationRetryBudget } from './visualizationContentRetry';

export type VisualizationContentManifestFormat = 'snake_case' | 'camelCase';
export type VisualizationContentFileRole = 'pvtr' | 'vtr_piece';

export interface VisualizationContentManifestFile {
  fileRole: VisualizationContentFileRole;
  filename: string;
  offsetBytes: number;
  sizeBytes: number;
  contentEncoding: 'utf-8';
  mediaType: 'application/xml';
}

export interface VisualizationContentManifest {
  contentVersion: string;
  chunkSizeBytes: number;
  totalSizeBytes: number;
  totalChunks: number;
  files: VisualizationContentManifestFile[];
}

export interface LoadedVisualizationContentFile extends VisualizationContentManifestFile {
  content: string;
}

export interface LoadedVisualizationContent<
  TManifest extends VisualizationContentManifest = VisualizationContentManifest,
> {
  manifest: TManifest;
  rootFile: LoadedVisualizationContentFile;
  pieceFiles: LoadedVisualizationContentFile[];
}

interface LoadedVisualizationContentChunk {
  bytes: Uint8Array;
  start: number;
  end: number;
}

interface LoadChunkedVisualizationContentOptions<
  TManifest extends VisualizationContentManifest,
> {
  loadManifest: (signal: AbortSignal) => Promise<TManifest>;
  buildChunkPath: (
    manifest: TManifest,
    chunkNumber: number,
  ) => string;
  priority?: 'high' | 'low' | 'auto';
  signal?: AbortSignal;
  retryBudget?: VisualizationRetryBudget;
}

export const VISUALIZATION_CONTENT_SNAPSHOT_RESTART_LIMIT = 1;
export const VISUALIZATION_CONTENT_MAX_CONCURRENT_REQUESTS = 8;
const VISUALIZATION_CONTENT_MIN_CHUNK_SIZE_BYTES = 64 * 1024;
const VISUALIZATION_CONTENT_MAX_FILES = 16_384;
const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

function contractError(message = '시각화 content manifest 응답 형식이 올바르지 않습니다.') {
  return new Error(message);
}

export function normalizeVisualizationContentManifest(
  payload: unknown,
  format: VisualizationContentManifestFormat,
): VisualizationContentManifest {
  if (!isRecord(payload)) throw contractError();

  const contentVersion = format === 'snake_case'
    ? payload.content_version
    : payload.contentVersion;
  const chunkSizeBytes = format === 'snake_case'
    ? payload.chunk_size_bytes
    : payload.chunkSizeBytes;
  const totalSizeBytes = format === 'snake_case'
    ? payload.total_size_bytes
    : payload.totalSizeBytes;
  const totalChunks = format === 'snake_case'
    ? payload.total_chunks
    : payload.totalChunks;
  const totalFiles = format === 'snake_case'
    ? payload.total_files
    : payload.totalFiles;

  if (
    typeof contentVersion !== 'string'
    || !SHA256_HEX_PATTERN.test(contentVersion)
    || !isPositiveInteger(chunkSizeBytes)
    || chunkSizeBytes < VISUALIZATION_CONTENT_MIN_CHUNK_SIZE_BYTES
    || !isPositiveInteger(totalSizeBytes)
    || !isPositiveInteger(totalChunks)
    || !isPositiveInteger(totalFiles)
    || totalFiles > VISUALIZATION_CONTENT_MAX_FILES
    || !Array.isArray(payload.files)
    || payload.files.length !== totalFiles
  ) {
    throw contractError();
  }

  const files = payload.files.map((item): VisualizationContentManifestFile => {
    if (!isRecord(item)) throw contractError();

    const fileRole = format === 'snake_case' ? item.file_role : item.fileRole;
    const offsetBytes = format === 'snake_case' ? item.offset_bytes : item.offsetBytes;
    const sizeBytes = format === 'snake_case' ? item.size_bytes : item.sizeBytes;
    const contentEncoding = format === 'snake_case'
      ? item.content_encoding
      : item.contentEncoding;
    const mediaType = format === 'snake_case' ? item.media_type : item.mediaType;

    if (
      (fileRole !== 'pvtr' && fileRole !== 'vtr_piece')
      || typeof item.filename !== 'string'
      || item.filename.trim().length === 0
      || !isNonNegativeInteger(offsetBytes)
      || !isPositiveInteger(sizeBytes)
      || contentEncoding !== 'utf-8'
      || mediaType !== 'application/xml'
    ) {
      throw contractError();
    }

    return {
      fileRole,
      filename: item.filename,
      offsetBytes,
      sizeBytes,
      contentEncoding,
      mediaType,
    };
  });

  const filesByOffset = [...files].sort((left, right) => left.offsetBytes - right.offsetBytes);
  const parallelRoots = files.filter(file => file.fileRole === 'pvtr');
  // A standalone immutable VTR keeps its original role and bytes. Multiple unrooted pieces remain ambiguous.
  const rootFiles = parallelRoots.length ? parallelRoots : (files.length === 1 ? files : []);
  let expectedOffset = 0;

  filesByOffset.forEach(file => {
    if (file.offsetBytes !== expectedOffset) throw contractError();
    expectedOffset += file.sizeBytes;
  });

  if (
    rootFiles.length !== 1
    || rootFiles[0].offsetBytes !== 0
    || expectedOffset !== totalSizeBytes
  ) {
    throw contractError();
  }

  return {
    contentVersion,
    chunkSizeBytes,
    totalSizeBytes,
    totalChunks,
    files,
  };
}

function parsePositiveIntegerHeader(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return isPositiveInteger(parsed) ? parsed : null;
}

function parseContentRange(value: string | null) {
  const match = value?.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
  if (!match) return null;

  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (
    !isNonNegativeInteger(start)
    || !isNonNegativeInteger(end)
    || !isPositiveInteger(total)
    || end < start
  ) {
    return null;
  }

  return { start, end, total };
}

async function loadVisualizationChunk(
  path: string,
  manifest: VisualizationContentManifest,
  chunkNumber: number,
  priority?: 'high' | 'low' | 'auto',
  signal?: AbortSignal,
  retryBudget?: VisualizationRetryBudget,
): Promise<LoadedVisualizationContentChunk> {
  return withVisualizationContentRetry(async requestSignal => {
    const response = await authFetch(path, { priority, signal: requestSignal });
    if (!response.ok) throw await createApiErrorFromResponse(response);

    const contentType = response.headers.get('Content-Type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    const responseVersion = response.headers.get('X-Content-Version');
    const responseChunkNumber = parsePositiveIntegerHeader(
      response.headers.get('X-Chunk-Number'),
    );
    const responseTotalChunks = parsePositiveIntegerHeader(
      response.headers.get('X-Total-Chunks'),
    );
    const contentRange = parseContentRange(response.headers.get('Content-Range'));
    // Fetch already decodes gzip. Ranges describe logical bytes, while Content-Length
    // may still describe the compressed wire payload; never decompress a second time.
    const bytes = new Uint8Array(await response.arrayBuffer());

    if (
      contentType !== 'application/octet-stream'
      || responseVersion !== manifest.contentVersion
      || responseChunkNumber !== chunkNumber
      || responseTotalChunks !== manifest.totalChunks
      || !contentRange
      || contentRange.total !== manifest.totalSizeBytes
      || contentRange.end >= manifest.totalSizeBytes
      || bytes.byteLength === 0
      || bytes.byteLength !== contentRange.end - contentRange.start + 1
    ) {
      throw contractError('시각화 content chunk 응답 형식이 올바르지 않습니다.');
    }

    return {
      bytes,
      start: contentRange.start,
      end: contentRange.end,
    };
  }, signal, retryBudget);
}

/**
 * Manifest snapshot의 chunk를 제한된 worker 수로 요청하고, 응답은 chunk
 * 번호의 byte range 순서로만 확정한다. 하나가 실패하면 나머지 요청을
 * 서로 다른 snapshot이나 부분 stream이 조립 단계에 도달하지 않게 한다.
 */
async function loadVisualizationChunksInParallel<
  TManifest extends VisualizationContentManifest,
>(
  manifest: TManifest,
  buildChunkPath: LoadChunkedVisualizationContentOptions<TManifest>['buildChunkPath'],
  priority?: 'high' | 'low' | 'auto',
  signal?: AbortSignal,
  retryBudget?: VisualizationRetryBudget,
): Promise<Uint8Array> {
  const stream = new Uint8Array(manifest.totalSizeBytes);
  const chunkAbortController = new AbortController();
  const forwardCallerAbort = () => chunkAbortController.abort(signal?.reason);

  if (signal?.aborted) {
    forwardCallerAbort();
  } else {
    signal?.addEventListener('abort', forwardCallerAbort, { once: true });
  }

  try {
    const chunkRanges: Array<{ start: number; end: number } | null> = Array.from(
      { length: manifest.totalChunks },
      () => null,
    );
    let nextChunkIndex = 0;
    const loadNextChunk = async () => {
      while (true) {
        const chunkIndex = nextChunkIndex;
        nextChunkIndex += 1;

        if (chunkIndex >= manifest.totalChunks) return;

        const chunkNumber = chunkIndex + 1;
        const chunk = await loadVisualizationChunk(
          buildChunkPath(manifest, chunkNumber),
          manifest,
          chunkNumber,
          priority,
          chunkAbortController.signal,
          retryBudget,
        );

        if (chunk.start + chunk.bytes.byteLength > stream.byteLength) {
          throw contractError('시각화 content chunk 크기가 manifest와 일치하지 않습니다.');
        }

        stream.set(chunk.bytes, chunk.start);
        chunkRanges[chunkIndex] = {
          start: chunk.start,
          end: chunk.end,
        };
      }
    };
    const workerCount = Math.min(
      VISUALIZATION_CONTENT_MAX_CONCURRENT_REQUESTS,
      manifest.totalChunks,
    );

    await Promise.all(Array.from({ length: workerCount }, () => loadNextChunk()));
    let expectedStart = 0;

    for (const chunkRange of chunkRanges) {
      if (chunkRange === null || chunkRange.start !== expectedStart) {
        throw contractError('시각화 content chunk 범위가 manifest와 일치하지 않습니다.');
      }
      expectedStart = chunkRange.end + 1;
    }

    if (expectedStart !== manifest.totalSizeBytes) {
      throw contractError('시각화 content 전체 크기가 manifest와 일치하지 않습니다.');
    }

    return stream;
  } catch (error) {
    chunkAbortController.abort(error);
    throw error;
  } finally {
    signal?.removeEventListener('abort', forwardCallerAbort);
  }
}

function decodeVisualizationFiles<TManifest extends VisualizationContentManifest>(
  manifest: TManifest,
  stream: Uint8Array,
): LoadedVisualizationContent<TManifest> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = manifest.files.map((file): LoadedVisualizationContentFile => ({
    ...file,
    content: decoder.decode(stream.subarray(
      file.offsetBytes,
      file.offsetBytes + file.sizeBytes,
    )),
  }));
  const rootFile = files.find(file => file.fileRole === 'pvtr') ?? (files.length === 1 ? files[0] : undefined);
  if (!rootFile) throw contractError();

  return {
    manifest,
    rootFile,
    pieceFiles: files.filter(file => file !== rootFile && file.fileRole === 'vtr_piece'),
  };
}

function isSnapshotConflict(error: unknown): boolean {
  return error instanceof ApiError
    ? error.status === 409
    : isRecord(error) && error.status === 409;
}

export async function loadChunkedVisualizationContent<
  TManifest extends VisualizationContentManifest,
>({
  loadManifest,
  buildChunkPath,
  priority,
  signal,
  retryBudget = { used: 0 },
}: LoadChunkedVisualizationContentOptions<TManifest>): Promise<LoadedVisualizationContent<TManifest>> {
  return withVisualizationLoadDeadline(async loadSignal => {
    let snapshotRestarts = 0;

    while (true) {
      const manifest = await loadManifest(loadSignal);

      try {
        const stream = await loadVisualizationChunksInParallel(
          manifest,
          buildChunkPath,
          priority,
          loadSignal,
          retryBudget,
        );

        return decodeVisualizationFiles(manifest, stream);
      } catch (error) {
        if (
          !isSnapshotConflict(error)
          || snapshotRestarts >= VISUALIZATION_CONTENT_SNAPSHOT_RESTART_LIMIT
        ) {
          throw error;
        }
        snapshotRestarts += 1;
      }
    }
  }, signal, retryBudget);
}
