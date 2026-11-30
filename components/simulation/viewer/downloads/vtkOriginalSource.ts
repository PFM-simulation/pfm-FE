import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import type { VtkRequestCache } from '../VtkRequestCache';
import { loadExportContent } from './vtkDataSources';
import { selectDownloadTimesteps, type DownloadSource } from './downloadTypes';
import { safeArchivePath, ZipStore } from './zipStore';

function fileBytes(content: string, encoding: string): Uint8Array<ArrayBuffer> {
  if (encoding === 'base64') return Uint8Array.from(atob(content), character => character.charCodeAt(0));
  if (['utf-8', 'utf8', 'text'].includes(encoding.toLowerCase())) return new TextEncoder().encode(content);
  throw new Error('원본 VTK 인코딩을 확인할 수 없습니다.');
}

export function appendOriginalVtk(zip: ZipStore, content: ResultFieldTimestepContentResponse, fieldDirectory?: string): void {
  const prefix = `timestep_${content.timestep}/${fieldDirectory ? `${safeArchivePath(fieldDirectory)}/` : ''}`;
  const rootName = safeArchivePath(content.filename);
  const root = fileBytes(content.content, content.content_encoding);
  if (root.length !== content.size_bytes || content.piece_files.length !== content.total_piece_files) throw new Error('원본 VTK 파일이 완전하지 않습니다.');
  if (content.total_piece_files || rootName.toLowerCase().endsWith('.pvtr')) {
    const xml = new DOMParser().parseFromString(new TextDecoder().decode(root), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('PVTR 파일을 읽을 수 없습니다.');
    const sources = Array.from(xml.querySelectorAll('Piece[Source]'), piece => safeArchivePath(piece.getAttribute('Source')!));
    if (sources.length !== content.total_piece_files || new Set(sources).size !== sources.length) throw new Error('PVTR piece 목록이 일치하지 않습니다.');
    const rootDirectory = rootName.includes('/') ? rootName.slice(0, rootName.lastIndexOf('/') + 1) : '';
    const used = new Set<number>();
    for (const source of sources) {
      const matches = content.piece_files.map((file, index) => ({ file, index })).filter(({ file }) => file.filename === source || file.filename === `${rootDirectory}${source}` || file.filename === source.split('/').at(-1));
      if (matches.length !== 1 || used.has(matches[0].index)) throw new Error('PVTR Source에 대응하는 VTR piece를 확인할 수 없습니다.');
      const { file, index } = matches[0]; used.add(index);
      const bytes = fileBytes(file.content, file.content_encoding);
      if (bytes.length !== file.size_bytes) throw new Error('VTR piece 길이가 일치하지 않습니다.');
      zip.add(`${prefix}${rootDirectory}${source}`, bytes);
    }
  }
  zip.add(prefix + rootName, root);
}

export function createOriginalVtkSource(cache: VtkRequestCache, resultId: string, field: string, supplementalFields: string[] = []): DownloadSource {
  const fields = [...new Set([field, ...supplementalFields])];
  return { id: 'vtk:zip', label: `원본 VTK · ${fields.join(' + ')} · ZIP`, description: '선택한 출력 번호와 field별 PVTR 및 모든 VTR piece를 원본 파일로 저장합니다.',
    rangeKey: `vtk:${resultId}:${field}`,
    async loadCatalog(signal) {
      const catalog = await cache.getTimesteps(resultId, field, { refresh: true, forceLabelRefresh: true });
      signal.throwIfAborted(); return { timesteps: [...catalog.timesteps], label: 'VTK output label' };
    },
    async download(catalog, range, signal, progress) {
      const steps = selectDownloadTimesteps(catalog.timesteps, { from: range.from, to: range.to });
      const zip = new ZipStore();
      for (const [index, step] of steps.entries()) {
        for (const sourceField of fields) {
          progress(`${index + 1} / ${steps.length} timestep · ${sourceField} 원본 VTK 읽는 중`);
          const content = await loadExportContent(cache, resultId, sourceField, step, signal);
          signal.throwIfAborted(); appendOriginalVtk(zip, content, fields.length > 1 ? sourceField : undefined);
        }
      }
      signal.throwIfAborted();
      return { blob: zip.finish(), contentType: 'application/zip', filename: `vtk_${fields.join('_').replace(/[^a-zA-Z0-9_-]/g, '_')}_${resultId}_${range.from}_${range.to}.zip` };
    },
  };
}
