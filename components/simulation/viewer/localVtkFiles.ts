/** Browser preview contract. Original files leave the tab only through explicit result persistence. */
export interface LocalVtkGeometry {
  name: string;
  points: Float64Array;
  polys: Uint32Array;
  lines: Uint32Array;
  verts: Uint32Array;
  scalarName: string | null;
  scalars: Float64Array | null;
  fields: LocalVtkField[];
  cellSourceIds: Uint32Array;
  physicalTime: number | null;
  /** Exact structured indices from XML; used only to verify parallel piece identity. */
  gridExtent?: number[];
}

export interface LocalVtkField {
  name: string;
  association: 'point' | 'cell';
  components: number;
  numericType?: string;
  values: Float64Array;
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

/** Converts declared big-endian binary blocks without interpreting payload bytes as headers. */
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
  let tupleCount: number | null = null;
  let pendingScalar: { count: number; type: string } | null = null;
  let totalValues = 0;
  const view = new DataView(buffer);
  const readBlock = (count: number, type: string, color = false) => {
    totalValues += count;
    if (totalValues > 24_000_000) throw new Error('한 파일의 배열 값은 2400만 개 이하로 선택하세요.');
    const format = BINARY_TYPE[type];
    if (!format) throw new Error('BINARY VTK의 ' + type + ' 자료형은 지원되지 않습니다.');
    const end = position + count * format.bytes;
    if (end > bytes.length) throw new Error('BINARY VTK 배열이 중간에 끝났습니다.');
    const values = new Array<string>(count);
    for (let index = 0; index < count; index += 1) {
      const value = format.read(view, position + index * format.bytes);
      values[index] = String(color ? value / 255 : value);
    }
    output.push(values.join(' ')); position = end;
    if (bytes[position] === 13) position += 1;
    if (bytes[position] === 10) position += 1;
  };
  while (position < bytes.length) {
    const line = readLine();
    if (!line.trim()) continue;
    output.push(line);
    const fields = line.trim().split(/\s+/), keyword = fields[0].toUpperCase();
    if (keyword === 'POINT_DATA' || keyword === 'CELL_DATA') tupleCount = readCount(fields[1], keyword, MAX_POINTS);
    else if (keyword === 'SCALARS') {
      if (tupleCount === null) throw new Error('BINARY VTK의 SCALARS 데이터 위치를 먼저 선언하세요.');
      const components = fields[3] ? readCount(fields[3], keyword, 4) : 1;
      if (!components) throw new Error('SCALARS 성분 개수는 양수여야 합니다.');
      pendingScalar = { count: tupleCount * components, type: fields[2]?.toLowerCase() };
    } else if (keyword === 'POINTS') readBlock(readCount(fields[1], keyword, MAX_POINTS) * 3, fields[2]?.toLowerCase());
    else if (['X_COORDINATES', 'Y_COORDINATES', 'Z_COORDINATES'].includes(keyword)) readBlock(readCount(fields[1], keyword, MAX_POINTS), fields[2]?.toLowerCase());
    else if (['POLYGONS', 'TRIANGLE_STRIPS', 'LINES', 'VERTICES', 'CELLS'].includes(keyword)) readBlock(readCount(fields[2], keyword, MAX_CELLS * 16), 'int');
    else if (keyword === 'CELL_TYPES') readBlock(readCount(fields[1], keyword, MAX_CELLS), 'int');
    else if (keyword === 'LOOKUP_TABLE' && pendingScalar) {
      readBlock(pendingScalar.count, pendingScalar.type); pendingScalar = null;
    } else if (keyword === 'FIELD') {
      const arrays = readCount(fields[2], keyword, 256);
      for (let index = 0; index < arrays; index += 1) {
        let declaration = readLine();
        while (!declaration.trim() && position < bytes.length) declaration = readLine();
        output.push(declaration);
        const parts = declaration.trim().split(/\s+/);
        const components = readCount(parts[1], 'FIELD 성분', 16), tuples = readCount(parts[2], 'FIELD 튜플', MAX_POINTS);
        if (!components) throw new Error('FIELD 성분 개수는 양수여야 합니다.');
        readBlock(components * tuples, parts[3]?.toLowerCase());
      }
    } else if (['VECTORS', 'NORMALS', 'TENSORS', 'TEXTURE_COORDINATES', 'COLOR_SCALARS'].includes(keyword)) {
      if (tupleCount === null) throw new Error(keyword + '의 데이터 위치를 먼저 선언하세요.');
      const variable = keyword === 'TEXTURE_COORDINATES' || keyword === 'COLOR_SCALARS';
      const components = variable ? readCount(fields[2], keyword, 4) : keyword === 'TENSORS' ? 9 : 3;
      if (!components) throw new Error(keyword + ' 성분 개수는 양수여야 합니다.');
      readBlock(tupleCount * components, keyword === 'COLOR_SCALARS' ? 'unsigned_char' : fields[variable ? 3 : 2]?.toLowerCase(), keyword === 'COLOR_SCALARS');
    } else if (!['DATASET', 'DIMENSIONS', 'ORIGIN', 'SPACING', 'ASPECT_RATIO'].includes(keyword)) {
      throw new Error('BINARY VTK 항목 ' + keyword + '의 형식을 확인하세요.');
    }
  }
  if (pendingScalar) throw new Error('SCALARS의 LOOKUP_TABLE 선언과 배열을 확인하세요.');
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

function readTypedValues(tokens: string[], cursor: { index: number }, count: number, label: string, type: string): number[] {
  const normalized = type?.toLowerCase();
  if (!(normalized in BINARY_TYPE) && !['bit', 'long', 'unsigned_long', 'long_long', 'unsigned_long_long'].includes(normalized)) {
    throw new Error(label + ': 숫자 배열 자료형을 확인하세요.');
  }
  const values = readValues(tokens, cursor, count, label);
  if (!['float', 'double'].includes(normalized) && values.some(value => !Number.isSafeInteger(value) || (normalized.startsWith('unsigned_') && value < 0) || (normalized === 'bit' && value !== 0 && value !== 1))) {
    throw new Error(label + ': 정수 값 또는 정밀도 범위를 확인하세요.');
  }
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
  target.push(indices.length);
  for (const index of indices) target.push(index);
}

/** Produces boundary cells for any plane orientation while retaining original cell identities. */
function addStructuredSurface(polys: number[], lines: number[], verts: number[], dimensions: number[], sources: { polys: number[]; lines: number[]; verts: number[] }): void {
  const [nx, ny] = dimensions;
  const pointIndex = (position: number[]) => position[0] + nx * (position[1] + ny * position[2]);
  const cellDimensions = dimensions.map(value => Math.max(1, value - 1));
  const cellIndex = (position: number[]) => position[0] + cellDimensions[0] * (position[1] + cellDimensions[1] * position[2]);
  const activeAxes = dimensions.flatMap((size, axis) => size > 1 ? [axis] : []);
  const pointCount = dimensions.reduce((a, b) => a * b, 1);
  if (activeAxes.length === 0) { verts.push(1, 0); sources.verts.push(0); return; }
  if (activeAxes.length === 1) {
    const axis = activeAxes[0];
    for (let i = 0; i < dimensions[axis] - 1; i += 1) {
      const position = [0, 0, 0]; position[axis] = i;
      const next = [...position]; next[axis] += 1;
      appendCell(lines, [pointIndex(position), pointIndex(next)], pointCount);
      sources.lines.push(cellIndex(position));
    }
    return;
  }
  for (let normal = 0; normal < 3; normal += 1) {
    const axes = [0, 1, 2].filter(axis => axis !== normal);
    if (axes.some(axis => dimensions[axis] === 1)) continue;
    const planes = dimensions[normal] === 1 ? [0] : [0, dimensions[normal] - 1];
    for (const plane of planes) for (let second = 0; second < dimensions[axes[1]] - 1; second += 1) {
      for (let first = 0; first < dimensions[axes[0]] - 1; first += 1) {
        const position = [0, 0, 0]; position[normal] = plane; position[axes[0]] = first; position[axes[1]] = second;
        const positions = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
          const corner = [...position]; corner[axes[0]] += a; corner[axes[1]] += b; return pointIndex(corner);
        });
        appendCell(polys, positions, pointCount);
        position[normal] = Math.max(0, plane - 1);
        sources.polys.push(cellIndex(position));
      }
    }
  }
}

function appendedCellCount(values: number[], start: number): number {
  let count = 0;
  for (let index = start; index < values.length; index += values[index] + 1) count += 1;
  return count;
}

function addUnstructuredCell(polys: number[], lines: number[], verts: number[], ids: number[], type: number, pointCount: number): void {
  const fixedSizes: Record<number, number> = { 1: 1, 3: 2, 5: 3, 8: 4, 9: 4, 10: 4, 11: 8, 12: 8, 13: 6, 14: 5 };
  const minimum = type === 2 ? 1 : type === 4 ? 2 : 3;
  if (fixedSizes[type] !== undefined ? ids.length !== fixedSizes[type] : ids.length < minimum) {
    throw new Error('셀 타입과 꼭짓점 수가 일치하지 않습니다.');
  }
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

/** Reads every supported point/cell array and verifies the complete legacy dataset. */
export function parseLegacyVtkText(name: string, text: string): LocalVtkGeometry {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^#\s*vtk\s+DataFile\s+Version\s+/i.test(lines[0] ?? '')) throw new Error(name + ': VTK 헤더가 없습니다.');
  if (lines[2]?.trim().toUpperCase() !== 'ASCII') throw new Error(name + ': ASCII VTK 또는 BINARY 디코딩이 필요합니다.');
  const tokens = lines.slice(3).join(' ').trim().split(/\s+/);
  const cursor = { index: 0 };
  if (tokens[cursor.index++]?.toUpperCase() !== 'DATASET') throw new Error(name + ': DATASET 선언이 없습니다.');
  const datasetType = tokens[cursor.index++]?.toUpperCase();
  const polys: number[] = [], cellLines: number[] = [], verts: number[] = [];
  const sources = { polys: [] as number[], lines: [] as number[], verts: [] as number[] };
  const groupCounts = { VERTICES: 0, LINES: 0, POLYGONS: 0, TRIANGLE_STRIPS: 0 };
  const seenTopology = new Set<string>();
  let points: number[] = [];
  let dimensions: number[] | null = null;
  let origin = [0, 0, 0], spacing = [1, 1, 1];
  const coordinates: Record<string, number[]> = {};
  let cells: number[][] = [], cellTypes: number[] = [];
  const fields: LocalVtkField[] = [];
  const declaredCounts: Partial<Record<'point' | 'cell', number>> = {};
  let association: 'point' | 'cell' | null = null;
  let physicalTime: number | null = null;
  let attributeValueCount = 0;

  const readArray = (fieldName: string, components: number, count: number, attach: boolean, type: string) => {
    if (components < 1) throw new Error(fieldName + ': 성분 개수는 양수여야 합니다.');
    attributeValueCount += count * components;
    if (attributeValueCount > 16_000_000) throw new Error('한 파일의 필드 값은 1600만 개 이하로 선택하세요.');
    const values = new Float64Array(readTypedValues(tokens, cursor, count * components, fieldName, type));
    if (!association && /^(TIME|TimeValue)$/i.test(fieldName) && count === 1 && components === 1) physicalTime = values[0];
    if (attach && association && count > 0) {
      if (fields.some(field => field.name === fieldName && field.association === association)) {
        throw new Error(fieldName + ': 같은 위치에 중복된 필드 이름이 있습니다.');
      }
      fields.push({ name: fieldName, association, components, values });
    }
  };

  while (cursor.index < tokens.length) {
    const keyword = tokens[cursor.index++].toUpperCase();
    if (keyword === 'POINT_DATA' || keyword === 'CELL_DATA') {
      association = keyword === 'POINT_DATA' ? 'point' : 'cell';
      if (declaredCounts[association] !== undefined) throw new Error(keyword + ' 선언이 중복되었습니다.');
      declaredCounts[association] = readCount(tokens[cursor.index++], keyword, MAX_POINTS);
    } else if (keyword === 'SCALARS') {
      if (!association) throw new Error('SCALARS 앞에 POINT_DATA 또는 CELL_DATA를 선언하세요.');
      const fieldName = tokens[cursor.index++]; const type = tokens[cursor.index++];
      const components = tokens[cursor.index]?.toUpperCase() === 'LOOKUP_TABLE'
        ? 1 : readCount(tokens[cursor.index++], 'SCALARS', 4);
      if (tokens[cursor.index++]?.toUpperCase() !== 'LOOKUP_TABLE' || !tokens[cursor.index++]) throw new Error('SCALARS의 LOOKUP_TABLE 선언을 확인하세요.');
      readArray(fieldName, components, declaredCounts[association]!, true, type);
    } else if (['VECTORS', 'NORMALS', 'TENSORS', 'TEXTURE_COORDINATES', 'COLOR_SCALARS'].includes(keyword)) {
      if (!association) throw new Error(keyword + '의 데이터 위치를 먼저 선언하세요.');
      const fieldName = tokens[cursor.index++];
      const components = keyword === 'TEXTURE_COORDINATES' || keyword === 'COLOR_SCALARS'
        ? readCount(tokens[cursor.index++], keyword, 4) : keyword === 'TENSORS' ? 9 : 3;
      const type = keyword === 'COLOR_SCALARS' ? 'float' : tokens[cursor.index++];
      readArray(fieldName, components, declaredCounts[association]!, true, type);
    } else if (keyword === 'FIELD') {
      cursor.index += 1;
      const count = readCount(tokens[cursor.index++], 'FIELD', 256);
      for (let index = 0; index < count; index += 1) {
        const fieldName = tokens[cursor.index++];
        const components = readCount(tokens[cursor.index++], 'FIELD 성분', 16);
        const tuples = readCount(tokens[cursor.index++], 'FIELD 튜플', MAX_POINTS);
        const type = tokens[cursor.index++];
        readArray(fieldName, components, tuples, association !== null && tuples === declaredCounts[association], type);
      }
    } else if (keyword === 'DIMENSIONS') {
      dimensions = readValues(tokens, cursor, 3, keyword).map(value => readCount(String(value), keyword, MAX_POINTS));
      if (dimensions.some(value => value < 1) || dimensions.reduce((a, b) => a * b, 1) > MAX_POINTS) throw new Error('격자 크기가 지원 범위를 벗어났습니다.');
    } else if (keyword === 'ORIGIN') origin = readValues(tokens, cursor, 3, keyword);
    else if (keyword === 'SPACING' || keyword === 'ASPECT_RATIO') spacing = readValues(tokens, cursor, 3, keyword);
    else if (keyword === 'POINTS') {
      if (points.length) throw new Error('POINTS 선언이 중복되었습니다.');
      const count = readCount(tokens[cursor.index++], keyword, MAX_POINTS); const type = tokens[cursor.index++];
      points = readTypedValues(tokens, cursor, count * 3, keyword, type);
    } else if (['X_COORDINATES', 'Y_COORDINATES', 'Z_COORDINATES'].includes(keyword)) {
      if (coordinates[keyword]) throw new Error('좌표 배열이 중복되었습니다.');
      const count = readCount(tokens[cursor.index++], keyword, MAX_POINTS); const type = tokens[cursor.index++];
      coordinates[keyword] = readTypedValues(tokens, cursor, count, keyword, type);
    } else if (['POLYGONS', 'TRIANGLE_STRIPS', 'LINES', 'VERTICES', 'CELLS'].includes(keyword)) {
      if (seenTopology.has(keyword)) throw new Error(keyword + ' 선언이 중복되었습니다.');
      seenTopology.add(keyword);
      const count = readCount(tokens[cursor.index++], keyword, MAX_CELLS);
      const total = readCount(tokens[cursor.index++], keyword + ' 길이', MAX_CELLS * 16);
      const begin = cursor.index;
      const read = readCells(tokens, cursor, count, keyword);
      if (cursor.index - begin !== total) throw new Error(keyword + ': 선언된 연결 목록 길이가 실제 데이터와 다릅니다.');
      if (keyword === 'CELLS') cells = read;
      else {
        groupCounts[keyword as keyof typeof groupCounts] = count;
        read.forEach((ids, index) => {
          if (keyword === 'TRIANGLE_STRIPS') {
            for (let vertex = 2; vertex < ids.length; vertex += 1) {
              appendCell(polys, [ids[vertex - 2], ids[vertex - 1], ids[vertex]], points.length / 3);
              sources.polys.push(-index - 1);
            }
          } else {
            const key = keyword === 'LINES' ? 'lines' : keyword === 'VERTICES' ? 'verts' : 'polys';
            appendCell(key === 'lines' ? cellLines : key === 'verts' ? verts : polys, ids, points.length / 3);
            sources[key].push(index);
          }
        });
      }
    } else if (keyword === 'CELL_TYPES') {
      const count = readCount(tokens[cursor.index++], keyword, MAX_CELLS);
      cellTypes = readValues(tokens, cursor, count, keyword);
    } else throw new Error(name + ': VTK 항목 ' + keyword + '의 형식을 확인하세요.');
  }

  let originalCellCount = 0;
  if (['STRUCTURED_POINTS', 'STRUCTURED_GRID', 'RECTILINEAR_GRID'].includes(datasetType)) {
    if (!dimensions) throw new Error(name + ': 격자 크기가 없습니다.');
    const [nx, ny, nz] = dimensions;
    const axes = ['X_COORDINATES', 'Y_COORDINATES', 'Z_COORDINATES'].map(axis => coordinates[axis]);
    if (datasetType === 'STRUCTURED_POINTS' || datasetType === 'RECTILINEAR_GRID') {
      if (datasetType === 'RECTILINEAR_GRID' && axes.some((axis, index) => !axis || axis.length !== dimensions![index])) {
        throw new Error(name + ': 좌표 배열이 격자와 일치하지 않습니다.');
      }
      for (let z = 0; z < nz; z += 1) for (let y = 0; y < ny; y += 1) for (let x = 0; x < nx; x += 1) {
        points.push(
          datasetType === 'RECTILINEAR_GRID' ? axes[0][x] : origin[0] + x * spacing[0],
          datasetType === 'RECTILINEAR_GRID' ? axes[1][y] : origin[1] + y * spacing[1],
          datasetType === 'RECTILINEAR_GRID' ? axes[2][z] : origin[2] + z * spacing[2],
        );
      }
    }
    if (points.length !== nx * ny * nz * 3) throw new Error(name + ': 점 개수가 격자와 일치하지 않습니다.');
    addStructuredSurface(polys, cellLines, verts, dimensions, sources);
    originalCellCount = dimensions.reduce((total, size) => total * Math.max(1, size - 1), 1);
  } else if (datasetType === 'UNSTRUCTURED_GRID') {
    if (cells.length !== cellTypes.length) throw new Error(name + ': 셀 타입 개수가 일치하지 않습니다.');
    cells.forEach((ids, index) => {
      const begins = { polys: polys.length, lines: cellLines.length, verts: verts.length };
      addUnstructuredCell(polys, cellLines, verts, ids, cellTypes[index], points.length / 3);
      for (const [key, values] of [['polys', polys], ['lines', cellLines], ['verts', verts]] as const) {
        const added = appendedCellCount(values, begins[key]);
        for (let count = 0; count < added; count += 1) sources[key].push(index);
      }
    });
    originalCellCount = cells.length;
  } else if (datasetType === 'POLYDATA') {
    originalCellCount = Object.values(groupCounts).reduce((a, b) => a + b, 0);
    sources.lines = sources.lines.map(index => index + groupCounts.VERTICES);
    const offset = groupCounts.VERTICES + groupCounts.LINES;
    sources.polys = sources.polys.map(index => index < 0 ? offset + groupCounts.POLYGONS - index - 1 : offset + index);
  } else throw new Error(name + ': ' + datasetType + ' 데이터셋 형식을 확인하세요.');

  if (points.length === 0) throw new Error(name + ': 표시할 점이 없습니다.');
  if (points.some(value => !Number.isFinite(value))) throw new Error(name + ': 좌표 계산 범위를 확인하세요.');
  if (declaredCounts.point !== undefined && declaredCounts.point !== points.length / 3) throw new Error(name + ': POINT_DATA 개수가 점 개수와 일치하지 않습니다.');
  if (declaredCounts.cell !== undefined && declaredCounts.cell !== originalCellCount) throw new Error(name + ': CELL_DATA 개수가 셀 개수와 일치하지 않습니다.');
  if (polys.length === 0 && cellLines.length === 0 && verts.length === 0) {
    for (let index = 0; index < points.length / 3; index += 1) { verts.push(1, index); sources.verts.push(0); }
  }
  const first = fields.find(field => field.association === 'point');
  const scalars = first ? Float64Array.from({ length: points.length / 3 }, (_, index) => first.values[index * first.components]) : null;
  return {
    name, points: new Float64Array(points), polys: new Uint32Array(polys), lines: new Uint32Array(cellLines), verts: new Uint32Array(verts),
    fields, cellSourceIds: new Uint32Array([...sources.verts, ...sources.lines, ...sources.polys]), physicalTime,
    scalarName: first?.name ?? null, scalars,
  };
}

export function normalizeLocalVtkPath(path: string): string {
  if (/^(\/|\\|[A-Za-z][A-Za-z0-9+.-]*:)/.test(path)) throw new Error('조각 경로는 선택한 폴더 안의 상대 경로여야 합니다.');
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) throw new Error('조각 경로가 선택한 폴더를 벗어났습니다.');
      parts.pop();
    } else parts.push(segment);
  }
  return parts.join('/');
}

/** Resolves exact local paths for both legacy and XML parallel manifests. */
export function resolveLocalVtkReferences(manifestName: string, references: string[], files: File[], extension: 'vtk' | 'vtr'): File[] {
  const directory = normalizeLocalVtkPath(manifestName).replace(/[^/]*$/, '');
  const resolved = references.map(reference => {
    if (!reference || !reference.toLowerCase().endsWith('.' + extension) || /^(\/|\\|[A-Za-z][A-Za-z0-9+.-]*:)/.test(reference)) {
      throw new Error(manifestName + ': 로컬 조각의 상대 경로를 확인하세요.');
    }
    const path = normalizeLocalVtkPath(directory + reference);
    const exact = files.filter(file => normalizeLocalVtkPath(file.webkitRelativePath || file.name) === path);
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) throw new Error(reference + ': 같은 경로의 조각이 중복되었습니다.');
    const candidates = files.filter(file => !file.webkitRelativePath && file.name === path.split('/').pop());
    if (candidates.length === 1) return candidates[0];
    throw new Error(reference + ' 조각을 찾을 수 없습니다. 메타 파일과 모든 조각을 함께 선택하세요.');
  });
  if (new Set(resolved).size !== resolved.length) throw new Error(manifestName + ': 같은 조각을 중복 참조하고 있습니다.');
  return resolved;
}

/** Reuses the existing surface/cell mapping while keeping XML coordinates and values in Float64. */
export function createRectilinearVtkGeometry(name: string, axes: number[][], fields: LocalVtkField[], physicalTime: number | null): LocalVtkGeometry {
  const dimensions = axes.map(axis => axis.length);
  const count = dimensions.reduce((total, length) => total * length, 1);
  if (axes.length !== 3 || dimensions.some(length => length < 1) || count > MAX_POINTS) throw new Error(name + ': 격자 크기를 확인하세요.');
  const points = new Float64Array(count * 3);
  let offset = 0;
  for (const z of axes[2]) for (const y of axes[1]) for (const x of axes[0]) {
    points[offset++] = x; points[offset++] = y; points[offset++] = z;
  }
  const polys: number[] = [], lines: number[] = [], verts: number[] = [];
  const sources = { polys: [] as number[], lines: [] as number[], verts: [] as number[] };
  addStructuredSurface(polys, lines, verts, dimensions, sources);
  const first = fields.find(field => field.association === 'point' && field.name !== 'vtkGhostType');
  return { name, points, polys: new Uint32Array(polys), lines: new Uint32Array(lines), verts: new Uint32Array(verts), fields,
    cellSourceIds: new Uint32Array([...sources.verts, ...sources.lines, ...sources.polys]), physicalTime,
    scalarName: first?.name ?? null, scalars: first ? Float64Array.from({ length: count }, (_, index) => first.values[index * first.components]) : null };
}

/** Resolves only selected local pieces, with strict case/path identity and no network reads. */
export function resolvePvtkPieces(manifest: string, manifestName: string, files: File[]): File[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(manifest)) throw new Error('PVTK 외부 문서 선언을 제거하고 로컬 조각 파일을 선택하세요.');
  const document = new DOMParser().parseFromString(manifest, 'application/xml');
  const root = document.documentElement;
  if (root.tagName !== 'File' || !root.getAttribute('version')?.startsWith('pvtk-') || document.querySelector('parsererror')) {
    throw new Error(manifestName + ': 올바른 PVTK 메타 파일이 아닙니다.');
  }
  const pieces = [...root.children].filter(element => element.tagName === 'Piece');
  if (pieces.length === 0) throw new Error(manifestName + ': 참조된 VTK 조각이 없습니다.');
  const declaredCount = root.getAttribute('numberOfPieces');
  if (declaredCount !== null && readCount(declaredCount, 'PVTK 조각', 2048) !== pieces.length) throw new Error(manifestName + ': 조각 개수가 일치하지 않습니다.');
  return resolveLocalVtkReferences(manifestName, pieces.map(piece => piece.getAttribute('fileName') || ''), files, 'vtk');
}

/** Decodes one frame sequentially and bounds allocation before reading file contents. */
export async function readLocalVtkFiles(files: File[]): Promise<LocalVtkGeometry[]> {
  if (files.length > 2048 || files.reduce((sum, file) => sum + file.size, 0) > 128 * 1024 * 1024) {
    throw new Error('한 프레임은 2048개 파일, 128 MiB 이하로 선택하세요.');
  }
  const manifests = files.filter(file => /\.(pvtk|pvtr)$/i.test(file.name));
  if (manifests.length > 1) throw new Error('한 프레임에는 하나의 PVTK 파일을 지정하세요.');
  if (manifests.some(file => file.size > 1024 * 1024)) throw new Error('PVTK 메타 파일은 1 MiB 이하로 선택하세요.');
  const xml = files.some(file => /\.p?vtr$/i.test(file.name)) ? await import('./localVtkXml') : null;
  const vtkFiles = manifests.length
    ? (/\.pvtr$/i.test(manifests[0].name) ? xml!.resolvePvtrPieces : resolvePvtkPieces)(await manifests[0].text(), manifests[0].webkitRelativePath || manifests[0].name, files)
    : files.filter(file => /\.(vtk|vtr)$/i.test(file.name));
  if (vtkFiles.length === 0) throw new Error('VTK 또는 PVTK 파일을 선택하세요.');
  const geometry: LocalVtkGeometry[] = [];
  let pointCount = 0;
  let fieldValueCount = 0;
  for (const file of vtkFiles) {
    const parsed = /\.vtr$/i.test(file.name)
      ? xml!.parseLocalVtr(file.webkitRelativePath || file.name, new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      : [parseLegacyVtkText(file.name, decodeLegacyVtk(await file.arrayBuffer()))];
    for (const next of parsed) {
      pointCount += next.points.length / 3;
      fieldValueCount += next.fields.reduce((sum, field) => sum + field.values.length, 0);
      if (fieldValueCount > 16_000_000) throw new Error('한 프레임의 필드 값은 1600만 개 이하로 선택하세요.');
      if (pointCount > MAX_POINTS) throw new Error('한 프레임의 전체 점은 200만 개 이하로 선택하세요.');
      geometry.push(next);
    }
  }
  if (manifests[0] && /\.pvtr$/i.test(manifests[0].name)) {
    xml!.validatePvtrGeometry(await manifests[0].text(), vtkFiles, geometry);
  }
  return geometry;
}
