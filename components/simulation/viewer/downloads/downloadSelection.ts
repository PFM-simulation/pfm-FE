import type { BinaryDownload } from '@/lib/api/http';
import { selectDownloadTimesteps, type DownloadCatalog, type DownloadRange, type DownloadSource } from './downloadTypes';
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
  if (!selection.length) throw new Error('다운로드할 파일을 선택해 주세요.');
  // Validate the entire batch before the first remote read or Worker allocation.
  for (const item of selection) {
    if (item.source.unavailableReason) throw new DownloadSelectionError(item.source, new Error(item.source.unavailableReason));
    selectDownloadTimesteps(item.catalog.timesteps, item.range);
  }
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
