import { create } from 'xmlbuilder2';
import { createRectilinearVtkGeometry, resolveLocalVtkReferences, type LocalVtkField, type LocalVtkGeometry } from './localVtkFiles';

const MAX_VALUES = 16_000_000;
const MAX_POINTS = 2_000_000;
const INTEGER_RANGES: Record<string, [number, number]> = {
  Int8: [-128, 127], UInt8: [0, 255], Int16: [-32768, 32767], UInt16: [0, 65535],
  Int32: [-2147483648, 2147483647], UInt32: [0, 4294967295],
  Int64: [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER], UInt64: [0, Number.MAX_SAFE_INTEGER],
};

function children(element: Element, tag: string): Element[] {
  return Array.from(element.childNodes).filter(node => node.nodeType === 1 && (node as Element).tagName === tag) as Element[];
}

/** Uses the same XML DOM implementation already shipped with vtk.js, including in Web Workers. */
function parseDocument(xml: string, type: 'RectilinearGrid' | 'PRectilinearGrid'): Element {
  if (xml.length > 128 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY|<AppendedData\b/i.test(xml)) {
    throw new Error('XML 크기와 형식을 확인하세요. 외부 선언 없이 ASCII VTR/PVTR 파일을 선택하세요.');
  }
  let tags = 0;
  for (let offset = xml.indexOf('<'); offset >= 0; offset = xml.indexOf('<', offset + 1)) if (++tags > 8192) throw new Error('한 XML 파일의 구조 항목은 8192개 이하로 선택하세요.');
  let root: Element;
  try { root = create(xml).root().node as unknown as Element; }
  catch { throw new Error('VTR/PVTR XML 문서의 닫는 태그와 속성을 확인하세요.'); }
  if (root.tagName !== 'VTKFile' || root.getAttribute('type') !== type || children(root, type).length !== 1) {
    throw new Error(type + ' 형식의 VTK XML 파일을 선택하세요.');
  }
  return root;
}

function extent(value: string | null): number[] {
  const values = value?.trim().split(/\s+/).map(Number) ?? [];
  if (values.length !== 6 || values.some(number => !Number.isSafeInteger(number) || Math.abs(number) > 100_000_000)
    || [0, 2, 4].some(index => values[index + 1] < values[index])) throw new Error('XML 격자의 Extent 범위를 확인하세요.');
  const count = [0, 2, 4].reduce((total, index) => total * (values[index + 1] - values[index] + 1), 1);
  if (count > MAX_POINTS) throw new Error('한 프레임의 전체 점은 200만 개 이하로 선택하세요.');
  return values;
}

function components(array: Element): number {
  const count = Number(array.getAttribute('NumberOfComponents') ?? '1');
  if (!Number.isInteger(count) || count < 1 || count > 16) throw new Error('XML 배열의 성분 수는 1–16이어야 합니다.');
  return count;
}

/** Validates tuples/types before allocating, preserving decimal precision instead of casting to Float32. */
function numbers(array: Element, expected: number, budget: { remaining: number }): number[] {
  if ((array.getAttribute('format') ?? 'ascii') !== 'ascii' || children(array, 'DataArray').length) {
    throw new Error('이 파일은 ASCII XML 배열로 내보내어 선택하세요.');
  }
  if (!Number.isSafeInteger(expected) || expected < 1 || expected > budget.remaining) throw new Error('한 프레임의 필드 값은 1600만 개 이하로 선택하세요.');
  budget.remaining -= expected;
  const type = array.getAttribute('type') ?? '';
  if (!['Float32', 'Float64'].includes(type) && !INTEGER_RANGES[type]) throw new Error('XML 숫자 배열의 자료형을 확인하세요.');
  const result: number[] = [];
  for (const match of (array.textContent ?? '').matchAll(/\S+/g)) {
    if (result.length >= expected || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(match[0])) throw new Error('XML 배열의 값과 선언된 개수가 일치해야 합니다.');
    const value = Number(match[0]);
    const range = INTEGER_RANGES[type];
    if (!Number.isFinite(value) || (type === 'Float32' && Math.abs(value) > 3.4028234663852886e38) || (range && (!Number.isSafeInteger(value) || value < range[0] || value > range[1]))) {
      throw new Error('XML 배열의 숫자 정밀도와 유효 범위를 확인하세요.');
    }
    result.push(value);
  }
  if (result.length !== expected) throw new Error('XML 배열의 값과 선언된 개수가 일치해야 합니다.');
  const tuples = array.getAttribute('NumberOfTuples');
  if (tuples !== null && Number(tuples) * components(array) !== expected) throw new Error('XML 배열의 튜플 개수가 일치해야 합니다.');
  return result;
}

function readTime(elements: Element[], budget: { remaining: number }): number | null {
  const values = elements.flatMap(element => children(element, 'FieldData')).flatMap(element => children(element, 'DataArray'))
    .filter(array => /^(time|timevalue)$/i.test(array.getAttribute('Name') ?? ''))
    .map(array => {
      if (components(array) !== 1) throw new Error('원본 시간값은 단일 숫자여야 합니다.');
      return numbers(array, 1, budget)[0];
    });
  if (values.some(value => value !== values[0])) throw new Error('한 XML 조각의 원본 시간값이 서로 다릅니다.');
  return values[0] ?? null;
}

/** Decodes rectilinear XML without deriving phase meaning, units or physical time from filenames. */
export function parseLocalVtr(name: string, xml: string): LocalVtkGeometry[] {
  const root = parseDocument(xml, 'RectilinearGrid');
  const grid = children(root, 'RectilinearGrid')[0];
  const whole = extent(grid.getAttribute('WholeExtent'));
  const pieces = children(grid, 'Piece');
  if (!pieces.length || pieces.length > 128) throw new Error('한 VTR 파일은 1–128개 조각으로 선택하세요.');
  const budget = { remaining: MAX_VALUES };
  let totalPoints = 0;
  return pieces.map((piece, pieceIndex) => {
    const range = extent(piece.getAttribute('Extent'));
    if ([0, 2, 4].some(axis => range[axis] < whole[axis] || range[axis + 1] > whole[axis + 1])) throw new Error('XML 조각이 전체 격자 범위를 벗어났습니다.');
    const dimensions = [0, 2, 4].map(axis => range[axis + 1] - range[axis] + 1);
    const pointCount = dimensions.reduce((total, length) => total * length, 1);
    totalPoints += pointCount;
    if (totalPoints > MAX_POINTS) throw new Error('한 프레임의 전체 점은 200만 개 이하로 선택하세요.');
    const coordinates = children(piece, 'Coordinates');
    const arrays = coordinates.length === 1 ? children(coordinates[0], 'DataArray') : [];
    if (arrays.length !== 3) throw new Error('XML 격자의 X·Y·Z 좌표 배열을 확인하세요.');
    const axes = arrays.map((array, axis) => {
      if (components(array) !== 1) throw new Error('좌표 배열은 단일 성분이어야 합니다.');
      const values = numbers(array, dimensions[axis], budget);
      if (values.some((value, index) => index > 0 && value <= values[index - 1])) throw new Error('격자 좌표는 순서대로 증가해야 합니다.');
      return values;
    });
    const fields: LocalVtkField[] = [];
    for (const [tag, association, tuples] of [
      ['PointData', 'point', pointCount],
      ['CellData', 'cell', dimensions.reduce((total, length) => total * Math.max(1, length - 1), 1)],
    ] as const) {
      const containers = children(piece, tag);
      if (containers.length > 1) throw new Error(tag + ' 선언이 중복되었습니다.');
      for (const array of containers.flatMap(element => children(element, 'DataArray'))) {
        const fieldName = array.getAttribute('Name') ?? '';
        if (!fieldName || fieldName.length > 256 || fields.some(field => field.name === fieldName && field.association === association)) {
          throw new Error('XML 필드 이름의 누락 또는 중복을 확인하세요.');
        }
        const count = components(array);
        fields.push({ name: fieldName, association, components: count, numericType: array.getAttribute('type') ?? '', values: Float64Array.from(numbers(array, tuples * count, budget)) });
      }
    }
    if (fields.some(field => field.name === 'vtkGhostType' && field.values.some(value => value !== 0))) {
      throw new Error('숨김·중복 ghost 항목이 제거된 격자로 내보내어 선택하세요. 원본 값을 중복해 표시하지 않도록 확인합니다.');
    }
    return { ...createRectilinearVtkGeometry(pieces.length === 1 ? name : name + ' · ' + (pieceIndex + 1), axes, fields, readTime([root, grid, piece], budget)), gridExtent: range };
  });
}

/** Keeps original relative references for durable upload without rewriting the XML bytes. */
export function pvtrReferences(xml: string): string[] {
  const root = parseDocument(xml, 'PRectilinearGrid');
  return children(children(root, 'PRectilinearGrid')[0], 'Piece').map(piece => piece.getAttribute('Source') ?? '');
}

/** A manifest and a different local grid must never be published as the same selected frame. */
export function validatePvtrGeometry(xml: string, files: File[], geometry: LocalVtkGeometry[]): void {
  const root = parseDocument(xml, 'PRectilinearGrid');
  const grid = children(root, 'PRectilinearGrid')[0];
  const pieces = children(grid, 'Piece');
  const expectedFields = (['point', 'cell'] as const).flatMap(association =>
    children(grid, association === 'point' ? 'PPointData' : 'PCellData').flatMap(group => [...children(group, 'PDataArray'), ...children(group, 'DataArray')])
      .map(array => JSON.stringify([association, array.getAttribute('Name'), components(array), array.getAttribute('type')]))).sort();
  if (pieces.length !== geometry.length || files.length !== geometry.length) throw new Error('PVTR의 각 참조에는 하나의 VTR 격자 조각이 필요합니다.');
  pieces.forEach((piece, index) => {
    const actual = geometry[index];
    const actualFields = actual.fields.map(field => JSON.stringify([field.association, field.name, field.components, field.numericType])).sort();
    if (JSON.stringify(actualFields) !== JSON.stringify(expectedFields)) throw new Error('PVTR 필드의 이름·위치·성분·자료형이 VTR 조각과 일치해야 합니다.');
    const expected = extent(piece.getAttribute('Extent'));
    if (actual.name !== (files[index].webkitRelativePath || files[index].name) || expected.some((value, axis) => value !== actual.gridExtent?.[axis])) {
      throw new Error('PVTR 참조의 Extent와 VTR 조각의 격자가 일치해야 합니다.');
    }
  });
}

/** Resolves manifest references against only selected files; no implicit network or disk access. */
export function resolvePvtrPieces(xml: string, name: string, files: File[]): File[] {
  const root = parseDocument(xml, 'PRectilinearGrid');
  const grid = children(root, 'PRectilinearGrid')[0];
  const whole = extent(grid.getAttribute('WholeExtent'));
  const pieces = children(grid, 'Piece');
  if (!pieces.length || pieces.length > 128) throw new Error('한 PVTR 프레임은 1–128개 조각으로 선택하세요.');
  for (const piece of pieces) {
    const range = extent(piece.getAttribute('Extent'));
    if ([0, 2, 4].some(axis => range[axis] < whole[axis] || range[axis + 1] > whole[axis + 1])) throw new Error('PVTR 조각이 전체 격자 범위를 벗어났습니다.');
  }
  return resolveLocalVtkReferences(name, pieces.map(piece => piece.getAttribute('Source') ?? ''), files, 'vtr');
}
