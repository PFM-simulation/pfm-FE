import type { BinaryDownload } from '@/lib/api/http';
import { rangeForSource, selectDownloadTimesteps, type DownloadCatalog, type DownloadRange, type DownloadSource } from './downloadTypes';
import type { DownloadFileSink } from '@/lib/downloads/browserFile';
import { DOWNLOAD_CHUNK_BYTES, writeDownloadChunk } from '@/lib/downloads/chunks';
import { DOWNLOAD_MAX_BYTES, downloadSizeError } from '@/lib/api/downloadTransport';
import { StreamingZip } from './streamingZip';
import { ZipStore } from './zipStore';

export interface SelectedDownload {
  source: DownloadSource;
  catalog: DownloadCatalog;
  range: DownloadRange;
}

/** Retain the failing source so snapshot recovery never reloads an unrelated catalog. */
export class DownloadSelectionError extends Error {
  constructor(public readonly source: DownloadSource, public readonly failure: unknown) {
    super(`Failed to prepare ${source.label}`);
    this.name = 'DownloadSelectionError';
  }
}

/** Prepare files sequentially and publish once; failures/cancellation never expose a partial ZIP. */
export async function downloadSelection(
  selection: SelectedDownload[], signal: AbortSignal, progress: (message: string) => void,
): Promise<BinaryDownload> {
  selection = selection.map(item => ({ ...item, range: rangeForSource(item.source, item.range) }));
  validateDownloadSelection(selection);
  const zip = new ZipStore();
  for (const [index, { source, catalog, range }] of selection.entries()) {
    signal.throwIfAborted();
    const prefix = `${index + 1} / ${selection.length}개 파일 · ${source.label}`;
    progress(`${prefix} 준비 중`);
    try {
      const file = await source.download(catalog, range, signal, message => progress(`${prefix} · ${message}`));
      signal.throwIfAborted();
      if (selection.length === 1) return file;
      const bytes = new Uint8Array(await file.blob.arrayBuffer());
      signal.throwIfAborted();
      // Numbered folders preserve even identical filenames from different analysis cards.
      zip.add(`${String(index + 1).padStart(2, '0')}/${file.filename}`, bytes);
    } catch (failure) {
      throw new DownloadSelectionError(source, failure);
    }
  }
  signal.throwIfAborted();
  return { blob: zip.finish(), filename: 'visualization_data.zip', contentType: 'application/zip' };
}

/** Preflight runs before opening a file picker or starting any remote work. */
export function validateDownloadSelection(selection: SelectedDownload[]): void {
  if (!selection.length) throw new Error('다운로드할 파일을 선택해 주세요.');
  // Validate the entire batch before the first remote read or Worker allocation.
  for (const item of selection) {
    if (item.source.unavailableReason) throw new DownloadSelectionError(item.source, new Error(item.source.unavailableReason));
    selectDownloadTimesteps(item.catalog.timesteps, rangeForSource(item.source, item.range));
  }
}

/** Commit only after all files succeed; abort discards the writable temporary file on failure. */
export async function streamDownloadSelection(
  selection: SelectedDownload[], sink: DownloadFileSink, signal: AbortSignal, progress: (message: string) => void,
): Promise<void> {
  selection = selection.map(item => ({ ...item, range: rangeForSource(item.source, item.range) }));
  let bytesWritten = 0;
  const abort = () => { void sink.abort(signal.reason).catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    validateDownloadSelection(selection); signal.throwIfAborted();
    const write = async (bytes: Uint8Array<ArrayBuffer>): Promise<void> => {
      if (bytesWritten + bytes.length > DOWNLOAD_MAX_BYTES) throw downloadSizeError();
      await writeDownloadChunk(chunk => sink.write(chunk), bytes, signal);
      bytesWritten += bytes.length;
    };
    const zip = selection.length > 1 ? new StreamingZip(write) : null;
    for (const [index, { source, catalog, range }] of selection.entries()) {
      signal.throwIfAborted();
      const prefix = `${index + 1} / ${selection.length}개 파일 · ${source.label}`;
      const report = (message: string) => progress(`${prefix} · ${message}`);
      try {
        if (source.stream) {
          const produce = (emit: typeof write) => source.stream!.write(catalog, range, signal, report, emit);
          if (zip) await zip.add(`${String(index + 1).padStart(2, '0')}/${source.stream.filename(range)}`, produce);
          else await produce(write);
        } else {
          // Non-CSV formats still prepare one bounded Blob, never the entire outer archive.
          const file = await source.download(catalog, range, signal, report);
          signal.throwIfAborted();
          const produce = async (emit: typeof write) => {
            for (let offset = 0; offset < file.blob.size; offset += DOWNLOAD_CHUNK_BYTES) {
              signal.throwIfAborted();
              await emit(new Uint8Array(await file.blob.slice(offset, offset + DOWNLOAD_CHUNK_BYTES).arrayBuffer()));
            }
          };
          if (zip) await zip.add(`${String(index + 1).padStart(2, '0')}/${file.filename}`, produce);
          else await produce(write);
        }
      } catch (failure) { throw new DownloadSelectionError(source, failure); }
    }
    if (zip) await zip.finish();
    signal.throwIfAborted();
    await sink.close();
  } catch (error) {
    await sink.abort(error).catch(() => {});
    throw error;
  } finally { signal.removeEventListener('abort', abort); }
}
