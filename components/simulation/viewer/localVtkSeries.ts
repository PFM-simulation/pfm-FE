import { readLocalVtkFiles, resolvePvtkPieces, type LocalVtkGeometry } from './localVtkFiles';

export interface LocalVtkFrame {
  name: string;
  files: File[];
}

export interface LocalVtkSeries {
  frames: LocalVtkFrame[];
  canCombineFiles: boolean;
}

const MAX_SELECTED_FILES = 2048;
export const MAX_LOCAL_VTK_FRAME_BYTES = 128 * 1024 * 1024;

/** Catalogs files without inventing physical times or mixing parallel pieces with frames. */
export async function createLocalVtkSeries(files: File[], combineFiles = false): Promise<LocalVtkSeries> {
  if (files.length > MAX_SELECTED_FILES) throw new Error('한 번에 2048개 이하의 파일을 선택하세요.');
  const supported = files.filter(file => /\.(p?vtk|p?vtr)$/i.test(file.name));
  const paths = supported.map(file => file.webkitRelativePath || file.name);
  if (new Set(paths).size !== paths.length) throw new Error('같은 경로의 파일이 중복되었습니다. 폴더 선택으로 경로를 구분하세요.');
  const ordered = [...supported].sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'en', { numeric: true }));
  const manifests = ordered.filter(file => /\.(pvtk|pvtr)$/i.test(file.name));
  const frames: LocalVtkFrame[] = [];
  for (const manifest of manifests) {
    if (manifest.size > 1024 * 1024) throw new Error('PVTK 메타 파일은 1 MiB 이하로 선택하세요.');
    const name = manifest.webkitRelativePath || manifest.name;
    const resolve = /\.pvtr$/i.test(manifest.name) ? (await import('./localVtkXml')).resolvePvtrPieces : resolvePvtkPieces;
    const pieces = resolve(await manifest.text(), name, supported);
    frames.push({ name, files: [manifest, ...pieces] });
  }
  if (manifests.length === 0) {
    if (combineFiles && ordered.length) frames.push({ name: ordered.map(file => file.name).join(', '), files: ordered });
    else for (const file of ordered) frames.push({ name: file.webkitRelativePath || file.name, files: [file] });
  }
  if (!frames.length) throw new Error('VTK/PVTK 또는 VTR/PVTR와 참조된 조각을 선택하세요.');
  for (const frame of frames) {
    if (frame.files.reduce((total, file) => total + file.size, 0) > MAX_LOCAL_VTK_FRAME_BYTES) {
      throw new Error(frame.name + ': 한 프레임은 128 MiB 이하로 선택하세요.');
    }
  }
  return { frames, canCombineFiles: manifests.length === 0 && ordered.length > 1 };
}

/** Only the selected frame is decoded, so a series does not allocate every timestep at once. */
export async function readLocalVtkFrame(frame: LocalVtkFrame, signal?: AbortSignal): Promise<LocalVtkGeometry[]> {
  signal?.throwIfAborted();
  // Legacy workers need only pieces. XML keeps its manifest to verify declared versus actual extents.
  const pieces = frame.files.filter(file => /\.(vtk|vtr|pvtr)$/i.test(file.name));
  if (typeof Worker === 'undefined') return readLocalVtkFiles(pieces);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./localVtkDecode.worker.ts', import.meta.url), { type: 'module' });
    const cleanup = () => { worker.terminate(); clearTimeout(timeout); signal?.removeEventListener('abort', abort); };
    const abort = () => { cleanup(); reject(new DOMException('파일 선택이 변경되었습니다.', 'AbortError')); };
    const timeout = setTimeout(() => { cleanup(); reject(new Error('파일 처리 시간을 초과했습니다. 프레임 크기를 줄여 다시 선택하세요.')); }, 60_000);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<{ geometry?: LocalVtkGeometry[]; error?: string }>) => {
      cleanup();
      if (event.data.error) reject(new Error(event.data.error));
      else if (event.data.geometry) resolve(event.data.geometry);
      else reject(new Error('파일 처리 결과를 확인하세요.'));
    };
    worker.onerror = () => { cleanup(); reject(new Error('파일 처리기를 시작하지 못했습니다. 새로고침 후 다시 선택하세요.')); };
    try { worker.postMessage(pieces); } catch (cause) { cleanup(); reject(cause); }
  });
}

/** A selectable field must have the same association and component count in every piece. */
export function commonLocalVtkFields(geometry: LocalVtkGeometry[]): LocalVtkGeometry['fields'] {
  const first = geometry[0]?.fields ?? [];
  return first.filter(field => geometry.every(piece => piece.fields.some(candidate =>
    candidate.name === field.name && candidate.association === field.association && candidate.components === field.components,
  )));
}

export function localVtkFieldKey(field: LocalVtkGeometry['fields'][number]): string {
  return JSON.stringify([field.association, field.name]);
}

/** Extracts one component without converting cell data into interpolated point data. */
export function localVtkFieldValues(geometry: LocalVtkGeometry, key: string, component: number): { values: Float64Array; association: 'point' | 'cell' } | null {
  const field = geometry.fields.find(candidate => localVtkFieldKey(candidate) === key);
  if (!field || !Number.isInteger(component) || component < 0 || component >= field.components) return null;
  const count = field.association === 'point' ? geometry.points.length / 3 : geometry.cellSourceIds.length;
  const values = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    const source = field.association === 'point' ? index : geometry.cellSourceIds[index];
    values[index] = field.values[source * field.components + component];
  }
  return { values, association: field.association };
}

/** Range of the displayed component and surface cells, with no interpolation or inferred units. */
export function localVtkFieldRange(geometry: LocalVtkGeometry[], key: string, component: number): [number, number] | null {
  let minimum = Infinity, maximum = -Infinity;
  for (const piece of geometry) {
    const field = piece.fields.find(candidate => localVtkFieldKey(candidate) === key);
    if (!field || component < 0 || component >= field.components) continue;
    const count = field.association === 'point' ? piece.points.length / 3 : piece.cellSourceIds.length;
    for (let index = 0; index < count; index += 1) {
      const source = field.association === 'point' ? index : piece.cellSourceIds[index];
      const value = field.values[source * field.components + component];
      minimum = Math.min(minimum, value); maximum = Math.max(maximum, value);
    }
  }
  return Number.isFinite(minimum) ? [minimum, maximum] : null;
}
