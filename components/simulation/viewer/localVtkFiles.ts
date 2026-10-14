/** Browser-only file contract; no uploaded bytes leave this workbench tab. */
export interface LocalVtkGeometry {
  name: string;
  points: Float32Array;
  polys: Uint32Array;
  lines: Uint32Array;
  verts: Uint32Array;
  scalarName: string | null;
  scalars: Float32Array | null;
}

const MAX_POINTS = 2_000_000;
const MAX_CELLS = 2_000_000;

const BINARY_TYPE: Record<string, { bytes: number; read: (view: DataView, offset: number) => number }> = {
  float: { bytes: 4, read: (view, offset) => view.getFloat32(offset, false) },
  double: { bytes: 8, read: (view, offset) => view.getFloat64(offset, false) },
  int: { bytes: 4, read: (view, offset) => view.getInt32(offset, false) },
  unsigned_int: { bytes: 4, read: (view, offset) => view.getUint32(offset, false) },
  short: { bytes: 2, read: (view, offset) => view.getInt16(offset, false) },
  unsigned_short: { bytes: 2, read: (view, offset) => view.getUint16(offset, false) },
  char: { bytes: 1, read: (view, offset) => view.getInt8(offset) },
  unsigned_char: { bytes: 1, read: (view, offset) => view.getUint8(offset) },
};

/** Converts the supported big-endian legacy binary arrays into the ASCII parser's contract. */
export function decodeLegacyVtk(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let position = 0;
  const readLine = () => {
    const start = position;
    while (position < bytes.length && bytes[position] !== 10) position += 1;
    const end = bytes[position - 1] === 13 ? position - 1 : position;
    const line = decoder.decode(bytes.subarray(start, end));
    if (position < bytes.length) position += 1;
    return line;
  };
  const header = [readLine(), readLine(), readLine()];
  if (header[2].trim().toUpperCase() !== 'BINARY') return decoder.decode(bytes);
  const output = [header[0], header[1], 'ASCII'];
  let pointDataCount = 0;
  let pendingScalar: { count: number; type: string } | null = null;
  const view = new DataView(buffer);

  while (position < bytes.length) {
    const line = readLine();
    if (!line.trim()) continue;
    output.push(line);
    const fields = line.trim().split(/\s+/);
    const keyword = fields[0].toUpperCase();
    if (keyword === 'POINT_DATA') pointDataCount = readCount(fields[1], 'POINT_DATA', MAX_POINTS);
    if (keyword === 'CELL_DATA') throw new Error('BINARY VTK의 CELL_DATA 배열은 지원되지 않습니다.');
    if (keyword === 'SCALARS' && pointDataCount === 0) throw new Error('BINARY VTK의 SCALARS 배열 위치가 올바르지 않습니다.');
    if (keyword === 'SCALARS') pendingScalar = {
      count: pointDataCount * (fields[3] ? readCount(fields[3], 'SCALARS', 16) : 1),
      type: fields[2]?.toLowerCase(),
    };

    let count = 0;
    let type = 'int';
    if (keyword === 'POINTS') { count = readCount(fields[1], 'POINTS', MAX_POINTS) * 3; type = fields[2]?.toLowerCase(); }
    else if (['X_COORDINATES', 'Y_COORDINATES', 'Z_COORDINATES'].includes(keyword)) { count = readCount(fields[1], keyword, MAX_POINTS); type = fields[2]?.toLowerCase(); }
    else if (['POLYGONS', 'TRIANGLE_STRIPS', 'LINES', 'VERTICES', 'CELLS'].includes(keyword)) count = readCount(fields[2], keyword, MAX_CELLS * 16);
    else if (keyword === 'CELL_TYPES') count = readCount(fields[1], keyword, MAX_CELLS);
    else if (keyword === 'LOOKUP_TABLE' && pendingScalar) { count = pendingScalar.count; type = pendingScalar.type; pendingScalar = null; }
    else if (keyword === 'FIELD' || keyword === 'VECTORS' || keyword === 'NORMALS' || keyword === 'TEXTURE_COORDINATES') {
      throw new Error(`BINARY VTK의 ${keyword} 배열은 지원되지 않습니다.`);
    }
    if (count === 0) continue;
    const format = BINARY_TYPE[type];
    if (!format) throw new Error(`BINARY VTK의 ${type} 자료형은 지원되지 않습니다.`);
    const end = position + count * format.bytes;
    if (end > bytes.length) throw new Error('BINARY VTK 배열이 중간에 끝났습니다.');
    const values = new Array<string>(count);
    for (let index = 0; index < count; index += 1) values[index] = String(format.read(view, position + index * format.bytes));
    output.push(values.join(' '));
    position = end;
    while (position < bytes.length && (bytes[position] === 10 || bytes[position] === 13)) position += 1;
  }
  return output.join('\n');
}

function readCount(value: string | undefined, label: string, maximum: number): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0 || count > maximum) {
    throw new Error(`${label} 개수가 지원 범위를 벗어났습니다.`);
  }
  return count;
}

function readNumber(tokens: string[], cursor: { index: number }, label: string): number {
  const value = Number(tokens[cursor.index++]);
  if (!Number.isFinite(value)) throw new Error(`${label} 데이터가 올바르지 않습니다.`);
  return value;
}

function readValues(tokens: string[], cursor: { index: number }, count: number, label: string): number[] {
  const values = new Array<number>(count);
  for (let index = 0; index < count; index += 1) values[index] = readNumber(tokens, cursor, label);
  return values;
}

function readCells(tokens: string[], cursor: { index: number }, count: number, label: string): number[][] {
  const cells: number[][] = [];
  for (let index = 0; index < count; index += 1) {
    const length = readCount(tokens[cursor.index++], label, MAX_POINTS);
    cells.push(readValues(tokens, cursor, length, label));
  }
  return cells;
}

function appendCell(target: number[], indices: number[], pointCount: number): void {
  if (indices.some(index => !Number.isInteger(index) || index < 0 || index >= pointCount)) {
    throw new Error('셀의 점 인덱스가 올바르지 않습니다.');
  }
  target.push(indices.length, ...indices);
}

function addStructuredSurface(polys: number[], dimensions: number[]): void {
  const [nx, ny, nz] = dimensions;
  const index = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  for (let z = 0; z < nz - 1; z += 1) {
    for (let y = 0; y < ny - 1; y += 1) {
      if (nx > 1) {
        appendCell(polys, [index(0, y, z), index(0, y + 1, z), index(0, y + 1, z + 1), index(0, y, z + 1)], nx * ny * nz);
        appendCell(polys, [index(nx - 1, y, z), index(nx - 1, y, z + 1), index(nx - 1, y + 1, z + 1), index(nx - 1, y + 1, z)], nx * ny * nz);
      }
    }
    for (let x = 0; x < nx - 1; x += 1) {
      if (ny > 1) {
        appendCell(polys, [index(x, 0, z), index(x, 0, z + 1), index(x + 1, 0, z + 1), index(x + 1, 0, z)], nx * ny * nz);
        appendCell(polys, [index(x, ny - 1, z), index(x + 1, ny - 1, z), index(x + 1, ny - 1, z + 1), index(x, ny - 1, z + 1)], nx * ny * nz);
      }
    }
  }
  for (let y = 0; y < ny - 1; y += 1) {
    for (let x = 0; x < nx - 1; x += 1) {
      if (nz > 1) {
        appendCell(polys, [index(x, y, 0), index(x + 1, y, 0), index(x + 1, y + 1, 0), index(x, y + 1, 0)], nx * ny * nz);
        appendCell(polys, [index(x, y, nz - 1), index(x, y + 1, nz - 1), index(x + 1, y + 1, nz - 1), index(x + 1, y, nz - 1)], nx * ny * nz);
      } else {
        appendCell(polys, [index(x, y, 0), index(x + 1, y, 0), index(x + 1, y + 1, 0), index(x, y + 1, 0)], nx * ny * nz);
      }
    }
  }
}

function addUnstructuredCell(polys: number[], lines: number[], verts: number[], ids: number[], type: number, pointCount: number): void {
  const faces: number[][] = [];
  switch (type) {
    case 1: case 2: appendCell(verts, ids, pointCount); return;
    case 3: case 4: appendCell(lines, ids, pointCount); return;
    case 5: case 7: case 9: appendCell(polys, ids, pointCount); return;
    case 6:
      for (let index = 2; index < ids.length; index += 1) appendCell(polys, [ids[index - 2], ids[index - 1], ids[index]], pointCount);
      return;
    case 8: appendCell(polys, [ids[0], ids[1], ids[3], ids[2]], pointCount); return;
    case 10: faces.push([0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]); break;
    case 11: faces.push([0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [1, 5, 7, 3], [3, 7, 6, 2], [2, 6, 4, 0]); break;
    case 12: faces.push([0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]); break;
    case 13: faces.push([0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]); break;
    case 14: faces.push([0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]); break;
    default: throw new Error(`VTK 셀 타입 ${type}은 지원되지 않습니다.`);
  }
  for (const face of faces) {
    if (face.some(position => position >= ids.length)) throw new Error('셀의 꼭짓점 수가 올바르지 않습니다.');
    appendCell(polys, face.map(position => ids[position]), pointCount);
  }
}

/** Parses the geometry and first point scalar of a legacy ASCII VTK data set. */
export function parseLegacyVtkText(name: string, text: string): LocalVtkGeometry {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^#\s*vtk\s+DataFile\s+Version\s+/i.test(lines[0] ?? '')) throw new Error(`${name}: VTK 헤더가 없습니다.`);
  if (lines[2]?.trim().toUpperCase() !== 'ASCII') throw new Error(`${name}: 현재 ASCII VTK 파일만 지원합니다.`);
  const tokens = lines.slice(3).join(' ').trim().split(/\s+/);
  const cursor = { index: 0 };
  if (tokens[cursor.index++] !== 'DATASET') throw new Error(`${name}: DATASET 선언이 없습니다.`);
  const datasetType = tokens[cursor.index++]?.toUpperCase();
  const polys: number[] = [];
  const cellLines: number[] = [];
  const verts: number[] = [];
  let points: number[] = [];
  let dimensions: number[] | null = null;
  let origin = [0, 0, 0];
  let spacing = [1, 1, 1];
  const coordinates: number[][] = [];
  let cells: number[][] = [];
  let cellTypes: number[] = [];
  let scalarName: string | null = null;
  let scalars: Float32Array | null = null;
  let pointDataCount = 0;

  while (cursor.index < tokens.length) {
    const keyword = tokens[cursor.index++].toUpperCase();
    if (keyword === 'DIMENSIONS') {
      dimensions = readValues(tokens, cursor, 3, 'DIMENSIONS').map(value => readCount(String(value), 'DIMENSIONS', MAX_POINTS));
      if (dimensions.some(value => value < 1) || dimensions.reduce((a, b) => a * b, 1) > MAX_POINTS) throw new Error('격자 크기가 지원 범위를 벗어났습니다.');
    } else if (keyword === 'ORIGIN') origin = readValues(tokens, cursor, 3, 'ORIGIN');
    else if (keyword === 'SPACING' || keyword === 'ASPECT_RATIO') spacing = readValues(tokens, cursor, 3, 'SPACING');
    else if (keyword === 'POINTS') {
      const count = readCount(tokens[cursor.index++], 'POINTS', MAX_POINTS);
      cursor.index += 1; // legacy numeric type
      points = readValues(tokens, cursor, count * 3, 'POINTS');
    } else if (['X_COORDINATES', 'Y_COORDINATES', 'Z_COORDINATES'].includes(keyword)) {
      const count = readCount(tokens[cursor.index++], keyword, MAX_POINTS);
      cursor.index += 1;
      coordinates.push(readValues(tokens, cursor, count, keyword));
    } else if (['POLYGONS', 'TRIANGLE_STRIPS', 'LINES', 'VERTICES', 'CELLS'].includes(keyword)) {
      const count = readCount(tokens[cursor.index++], keyword, MAX_CELLS);
      cursor.index += 1; // total list length
      const read = readCells(tokens, cursor, count, keyword);
      if (keyword === 'CELLS') cells = read;
      else for (const ids of read) {
        if (keyword === 'TRIANGLE_STRIPS') {
          for (let index = 2; index < ids.length; index += 1) appendCell(polys, [ids[index - 2], ids[index - 1], ids[index]], points.length / 3);
        } else appendCell(keyword === 'LINES' ? cellLines : keyword === 'VERTICES' ? verts : polys, ids, points.length / 3);
      }
    } else if (keyword === 'CELL_TYPES') {
      const count = readCount(tokens[cursor.index++], 'CELL_TYPES', MAX_CELLS);
      cellTypes = readValues(tokens, cursor, count, 'CELL_TYPES');
    } else if (keyword === 'POINT_DATA') {
      pointDataCount = readCount(tokens[cursor.index++], 'POINT_DATA', MAX_POINTS);
    } else if (keyword === 'SCALARS' && pointDataCount > 0 && !scalars) {
      scalarName = tokens[cursor.index++];
      cursor.index += 1; // scalar numeric type
      let components = 1;
      if (tokens[cursor.index]?.toUpperCase() !== 'LOOKUP_TABLE') components = readCount(tokens[cursor.index++], 'SCALARS', 16);
      if (tokens[cursor.index]?.toUpperCase() === 'LOOKUP_TABLE') cursor.index += 2;
      const values = readValues(tokens, cursor, pointDataCount * components, 'SCALARS');
      scalars = new Float32Array(pointDataCount);
      for (let index = 0; index < pointDataCount; index += 1) scalars[index] = values[index * components];
      break;
    } else if (keyword === 'CELL_DATA' || keyword === 'FIELD' || keyword === 'VECTORS' || keyword === 'NORMALS' || keyword === 'TEXTURE_COORDINATES') {
      break; // Geometry is complete; unsupported attributes must not be read as geometry.
    } else {
      throw new Error(`${name}: 지원되지 않는 VTK 항목 ${keyword}입니다.`);
    }
  }

  if (datasetType === 'STRUCTURED_POINTS' || datasetType === 'STRUCTURED_GRID' || datasetType === 'RECTILINEAR_GRID') {
    if (!dimensions) throw new Error(`${name}: 격자 크기가 없습니다.`);
    const [nx, ny, nz] = dimensions;
    if (datasetType === 'STRUCTURED_POINTS' || datasetType === 'RECTILINEAR_GRID') {
      if (datasetType === 'RECTILINEAR_GRID' && (coordinates.length !== 3 || coordinates.some((axis, i) => axis.length !== dimensions![i]))) {
        throw new Error(`${name}: 좌표 배열이 격자와 일치하지 않습니다.`);
      }
      for (let z = 0; z < nz; z += 1) for (let y = 0; y < ny; y += 1) for (let x = 0; x < nx; x += 1) {
        points.push(
          datasetType === 'RECTILINEAR_GRID' ? coordinates[0][x] : origin[0] + x * spacing[0],
          datasetType === 'RECTILINEAR_GRID' ? coordinates[1][y] : origin[1] + y * spacing[1],
          datasetType === 'RECTILINEAR_GRID' ? coordinates[2][z] : origin[2] + z * spacing[2],
        );
      }
    }
    if (points.length !== nx * ny * nz * 3) throw new Error(`${name}: 점 개수가 격자와 일치하지 않습니다.`);
    addStructuredSurface(polys, dimensions);
  } else if (datasetType === 'UNSTRUCTURED_GRID') {
    if (cells.length !== cellTypes.length) throw new Error(`${name}: 셀 타입 개수가 일치하지 않습니다.`);
    cells.forEach((ids, index) => addUnstructuredCell(polys, cellLines, verts, ids, cellTypes[index], points.length / 3));
  } else if (datasetType !== 'POLYDATA') {
    throw new Error(`${name}: ${datasetType} 데이터셋은 지원되지 않습니다.`);
  }

  if (points.length === 0) throw new Error(`${name}: 표시할 점이 없습니다.`);
  if (polys.length === 0 && cellLines.length === 0 && verts.length === 0) {
    for (let index = 0; index < points.length / 3; index += 1) verts.push(1, index);
  }
  if (scalars && scalars.length !== points.length / 3) throw new Error(`${name}: scalar 개수가 점 개수와 일치하지 않습니다.`);
  return { name, points: new Float32Array(points), polys: new Uint32Array(polys), lines: new Uint32Array(cellLines), verts: new Uint32Array(verts), scalarName, scalars };
}

function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return parts.join('/').toLowerCase();
}

/** Resolves legacy .pvtk piece references against the selected files. */
export function resolvePvtkPieces(manifest: string, manifestName: string, files: File[]): File[] {
  const document = new DOMParser().parseFromString(manifest, 'application/xml');
  const root = document.documentElement;
  if (root.tagName !== 'File' || !root.getAttribute('version')?.startsWith('pvtk-') || document.querySelector('parsererror')) {
    throw new Error(`${manifestName}: 올바른 PVTK 메타 파일이 아닙니다.`);
  }
  const pieces = [...root.getElementsByTagName('Piece')];
  if (pieces.length === 0) throw new Error(`${manifestName}: 참조된 VTK 조각이 없습니다.`);
  const declaredCount = root.getAttribute('numberOfPieces');
  if (declaredCount !== null && readCount(declaredCount, 'PVTK 조각', MAX_CELLS) !== pieces.length) throw new Error(`${manifestName}: 조각 개수가 일치하지 않습니다.`);
  const directory = manifestName.replace(/[^/]*$/, '');
  return pieces.map(piece => {
    const reference = piece.getAttribute('fileName');
    if (!reference || !/\.vtk$/i.test(reference)) throw new Error(`${manifestName}: 지원되지 않는 조각 경로입니다.`);
    const path = normalizePath(directory + reference);
    const exact = files.find(file => normalizePath(file.webkitRelativePath || file.name) === path);
    if (exact) return exact;
    const basename = path.split('/').pop();
    const candidates = files.filter(file => file.name.toLowerCase() === basename);
    if (candidates.length === 1) return candidates[0];
    throw new Error(`${reference} 조각을 찾을 수 없습니다. PVTK와 모든 VTK 조각을 함께 선택하세요.`);
  });
}

/** Reads local files; when a manifest exists, only its referenced pieces are rendered. */
export async function readLocalVtkFiles(files: File[]): Promise<LocalVtkGeometry[]> {
  const manifests = files.filter(file => /\.pvtk$/i.test(file.name));
  if (manifests.length > 1) throw new Error('한 번에 하나의 PVTK 파일을 선택하세요.');
  const vtkFiles = manifests.length
    ? resolvePvtkPieces(await manifests[0].text(), manifests[0].webkitRelativePath || manifests[0].name, files)
    : files.filter(file => /\.vtk$/i.test(file.name));
  if (vtkFiles.length === 0) throw new Error('VTK 또는 PVTK 파일을 선택하세요.');
  return Promise.all(vtkFiles.map(async file => parseLegacyVtkText(file.name, decodeLegacyVtk(await file.arrayBuffer()))));
}
