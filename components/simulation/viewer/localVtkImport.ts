import { normalizeLocalVtkPath } from './localVtkFiles';
import type { LocalVtkSeries } from './localVtkSeries';
import { pvtrReferences, resolvePvtrPieces } from './localVtkXml';

function safePath(value: string): string {
  if (!value || /[\u0000-\u001f\u007f\\]/.test(value) || value.split('/').some(part => !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,199}$/.test(part) || part.includes('..'))) {
    throw new Error('업로드 파일은 상위 폴더 이동이 없는 상대 경로로 선택하세요.');
  }
  const path = normalizeLocalVtkPath(value);
  if (path !== value || path.length > 240 || !/\.(pvtr|vtr)$/.test(path)) throw new Error('저장할 VTR/PVTR 파일의 상대 경로를 확인하세요.');
  return path;
}

export const canImportVtkSeries = (series: LocalVtkSeries): boolean => series.frames.length > 0
  && series.frames.every(frame => /\.pvtr$/i.test(frame.name)
    || (frame.files.length === 1 && /\.vtr$/i.test(frame.name)));

/** Prepares original bytes, assigning canonical paths to flat-picker pieces without modifying XML. */
export async function prepareVtkResultImport(series: LocalVtkSeries, signal?: AbortSignal) {
  if (!canImportVtkSeries(series)) throw new Error('서버 분석·저장은 XML VTR/PVTR로 제공됩니다. 각 VTR을 별도 프레임으로 선택하세요.');
  if (series.frames.length > 64) throw new Error('저장할 프레임은 한 번에 64개 이하로 선택하세요.');
  const files = new Map<string, File>();
  const frames: Array<{ outputTimestep: number; rootFile: string }> = [];
  const add = (path: string, file: File) => {
    const key = safePath(path);
    if (files.has(key) && files.get(key) !== file) throw new Error(key + ': 서로 다른 파일이 같은 경로를 사용합니다.');
    files.set(key, file);
  };
  for (const [outputTimestep, frame] of series.frames.entries()) {
    signal?.throwIfAborted();
    const rootFile = safePath(frame.name);
    const root = frame.files[0];
    if (frame.files.length > 128 || frame.files.reduce((size, file) => size + file.size, 0) > 32 * 1024 * 1024) {
      throw new Error('저장할 한 프레임은 32 MiB·128개 파일 이하로 선택하세요.');
    }
    add(rootFile, root);
    if (/\.pvtr$/i.test(rootFile)) {
      const xml = await root.text();
      signal?.throwIfAborted();
      const references = pvtrReferences(xml);
      const pieces = resolvePvtrPieces(xml, rootFile, frame.files);
      const parent = rootFile.replace(/[^/]*$/, '');
      references.forEach((reference, index) => {
        safePath(reference);
        add(parent + reference, pieces[index]);
      });
    }
    // Output ordinal is an index, never physical seconds inferred from a name.
    frames.push({ outputTimestep, rootFile });
  }
  if (files.size > 512 || [...files.values()].reduce((size, file) => size + file.size, 0) > 256 * 1024 * 1024) {
    throw new Error('한 번에 저장할 파일은 256 MiB·512개 이하로 선택하세요.');
  }
  return { frames, files: [...files].map(([path, file]) => ({ path, file })) };
}
