import { create } from 'xmlbuilder2';
import type {
  ResultFieldTimestepContentResponse,
  ResultFieldTimestepPieceFile,
} from '@/lib/api/results';
import vtkXMLReader from '@kitware/vtk.js/IO/XML/XMLReader';

const DEFAULT_MAX_POINTS = 200_000;

type ExtentTuple = [number, number, number, number, number, number];

export type VtkPhysicalTimeUnit = 'ns' | 'us' | 'ms' | 's' | 'm';

export interface VtkPhysicalTimeMetadata {
  value: number;
  unit: VtkPhysicalTimeUnit | null;
  source: 'backend' | 'field-data' | 'attribute';
  rawName: string;
}

export interface VtkRectilinearAxisCoordinate {
  gridIndex: number;
  coordinate: number;
}

export interface VtkRectilinearPointCloud {
  /** Display-only composition. Original arrays remain available to analysis/export. */
  displayColors?: Uint8Array;
  interfaceOverlay?: { baseField: string; interfaceField: string; threshold: number; ids: number[]; maskedPointCount: number };
  points: Float32Array;
  scalars: Float32Array | null;
  scalarName: string | null;
  scalarRange: [number, number] | null;
  scalarArrays: VtkScalarArrayView[];
  gridIndices: Int32Array;
  coordinateAxes: [
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
    VtkRectilinearAxisCoordinate[],
  ];
  surfaceCells: Uint32Array;
  bounds: [number, number, number, number, number, number];
  pointCount: number;
  surfaceCellCount: number;
  sourcePointCount: number;
  sampled: boolean;
  dataMode: 'point' | 'cell';
  physicalTime: VtkPhysicalTimeMetadata | null;
}

export interface VtkScalarArrayView {
  name: string;
  values: Float32Array;
  range: [number, number] | null;
}

interface ParsedScalarArray {
  name: string;
  values: number[];
  numberOfComponents: number;
}

interface ParsedPiece {
  x: number[];
  y: number[];
  z: number[];
  gridOffset: [number, number, number];
  scalarArrays: ParsedScalarArray[];
  dataMode: 'point' | 'cell';
  sourcePointCount: number;
}

function decodeXmlText(content: string, encoding: string | null | undefined): string {
  const normalizedEncoding = encoding?.toLowerCase();
  if (!normalizedEncoding || normalizedEncoding === 'utf-8' || normalizedEncoding === 'text') {
    return content;
  }

  if (normalizedEncoding === 'base64') {
    const binary = atob(content);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  throw new Error(`지원하지 않는 VTK XML content encoding입니다: ${encoding}`);
}

/** The parser uses only tag names and direct-child paths, supported by both XML DOMs. */
function selectXmlElements(root: Document | Element, selector: string): Element[] {
  const [parentTag, childTag] = selector.split(' > ');
  const parents = Array.from(root.getElementsByTagName(parentTag));
  if (!childTag) return parents;
  return parents.flatMap(parent => Array.from(parent.childNodes)
    .filter((node): node is Element => node.nodeType === 1 && (node as Element).tagName === childTag));
}

function parseXml(content: string, encoding?: string | null): Document {
  const xml = decodeXmlText(content, encoding);
  // Workers have no browser DOMParser. Use the XML DOM already shipped with vtk.js.
  const doc = typeof DOMParser === 'undefined'
    ? create(xml).node as unknown as Document
    : new DOMParser().parseFromString(xml, 'application/xml');
  const parserError = selectXmlElements(doc, 'parsererror')[0];
  if (parserError) {
    throw new Error('VTK XML 응답을 파싱하지 못했습니다.');
  }
  return doc;
}

function parseExtent(value: string | null): ExtentTuple | null {
  if (!value) return null;
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length !== 6 || parts.some(part => !Number.isFinite(part))) return null;
  return parts as ExtentTuple;
}

function extentSize(extent: ExtentTuple | null): [number, number, number] | null {
  if (!extent) return null;
  return [
    extent[1] - extent[0] + 1,
    extent[3] - extent[2] + 1,
    extent[5] - extent[4] + 1,
  ];
}

function parseInlineBinaryDataArray(element: Element): number[] {
  const vtkFile = element.ownerDocument.documentElement;
  const compressor = vtkFile.getAttribute('compressor') || '';
  const byteOrder = vtkFile.getAttribute('byte_order') || 'LittleEndian';
  const headerType = vtkFile.getAttribute('header_type') || 'UInt32';

  if (compressor && compressor !== 'vtkZLibDataCompressor') {
    throw new Error(`지원하지 않는 VTK compressor입니다: ${compressor}`);
  }

  if (byteOrder !== 'LittleEndian') {
    throw new Error(`지원하지 않는 VTK byte_order입니다: ${byteOrder}`);
  }

  if (headerType !== 'UInt32' && headerType !== 'UInt64') {
    throw new Error(`지원하지 않는 VTK header_type입니다: ${headerType}`);
  }

  try {
    const parsed = vtkXMLReader.processDataArray(
      0,
      element as HTMLElement,
      compressor,
      byteOrder,
      headerType,
      new ArrayBuffer(0),
    );
    const values = Array.from(parsed.values as ArrayLike<number>, Number);

    if (values.some(value => !Number.isFinite(value))) {
      throw new Error('VTK binary DataArray에 유한하지 않은 값이 포함되어 있습니다.');
    }

    return values;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('VTK binary DataArray')) {
      throw error;
    }
    throw new Error('VTK binary DataArray를 디코딩하지 못했습니다.');
  }
}

function parseDataArrayNumbers(element: Element): ParsedScalarArray {
  const format = element.getAttribute('format')?.toLowerCase() || 'ascii';
  const text = (element.textContent || '').trim();
  const textValues = text === '' ? [] : text.split(/\s+/).map(Number);

  if (format !== 'ascii' && format !== 'binary') {
    throw new Error(`지원하지 않는 VTK DataArray format입니다: ${format}`);
  }

  if (format === 'ascii' && textValues.some(value => !Number.isFinite(value))) {
    throw new Error('VTK DataArray에 숫자가 아닌 값이 포함되어 있습니다.');
  }

  if (format === 'binary' && text === '') {
    throw new Error('VTK binary DataArray가 비어 있습니다.');
  }

  // Dohyen returns PVTR/VTR files as UTF-8 XML strings. The DataArray body can
  // be either numeric text with a stale binary marker or standard VTK inline
  // base64 (optionally compressed with vtkZLibDataCompressor).
  const values = format === 'binary' && textValues.some(value => !Number.isFinite(value))
    ? parseInlineBinaryDataArray(element)
    : textValues;

  const numberOfComponents = Number(element.getAttribute('NumberOfComponents') || 1);
  return {
    name: element.getAttribute('Name') || 'values',
    values,
    numberOfComponents: Number.isFinite(numberOfComponents) && numberOfComponents > 0
      ? numberOfComponents
      : 1,
  };
}

function normalizePhysicalTimeUnit(unit: string | null | undefined): VtkPhysicalTimeUnit | null {
  if (!unit) return null;
  const normalized = unit.trim().toLowerCase();
  if (normalized === 'ns' || normalized.startsWith('nanosecond')) return 'ns';
  if (normalized === 'us' || normalized.startsWith('microsecond')) return 'us';
  if (normalized === 'ms' || normalized.startsWith('millisecond')) return 'ms';
  if (normalized === 's' || normalized === 'sec' || normalized.startsWith('second')) return 's';
  if (normalized === 'm' || normalized === 'min' || normalized.startsWith('minute')) return 'm';
  return null;
}

function getFirstAttribute(element: Element, names: string[]): string | null {
  for (const name of names) {
    const value = element.getAttribute(name);
    if (value !== null && value.trim() !== '') return value;
  }
  return null;
}

function inferPhysicalTimeUnit(name: string, explicitUnit: string | null): VtkPhysicalTimeUnit | null {
  const normalizedExplicitUnit = normalizePhysicalTimeUnit(explicitUnit);
  if (normalizedExplicitUnit) return normalizedExplicitUnit;

  const normalizedName = name.toLowerCase();
  if (/(^|[_\s-])ns($|[_\s-])|nanosecond/.test(normalizedName)) return 'ns';
  if (/(^|[_\s-])us($|[_\s-])|microsecond/.test(normalizedName)) return 'us';
  if (/(^|[_\s-])ms($|[_\s-])|millisecond/.test(normalizedName)) return 'ms';
  if (/(^|[_\s-])sec($|[_\s-])|second/.test(normalizedName)) return 's';
  if (/(^|[_\s-])min($|[_\s-])|minute/.test(normalizedName)) return 'm';
  return null;
}

function isPhysicalTimeName(name: string): boolean {
  const compactName = name.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!compactName || compactName === 'timestep' || compactName === 'step') return false;
  const baseName = compactName.replace(
    /(nanoseconds?|microseconds?|milliseconds?|seconds?|minutes?|ns|us|ms|sec|min|s|m)$/,
    '',
  );

  const knownTimeNames = [
    'time',
    'timevalue',
    'vtktimevalue',
    'physicaltime',
    'elapsedtime',
    'simulationtime',
    'realtime',
  ];
  return knownTimeNames.includes(compactName) || knownTimeNames.includes(baseName);
}

function parsePhysicalTimeDataArray(element: Element): VtkPhysicalTimeMetadata | null {
  const rawName = element.getAttribute('Name') || element.getAttribute('name') || '';
  if (!isPhysicalTimeName(rawName)) return null;

  try {
    const parsed = parseDataArrayNumbers(element);
    const value = parsed.values.find(candidate => Number.isFinite(candidate));
    if (value === undefined) return null;

    return {
      value,
      unit: inferPhysicalTimeUnit(rawName, getFirstAttribute(element, ['unit', 'units', 'Unit', 'Units'])),
      source: 'field-data',
      rawName: rawName || parsed.name,
    };
  } catch {
    return null;
  }
}

function findPhysicalTimeAttribute(doc: Document): VtkPhysicalTimeMetadata | null {
  const timeAttributeNames = [
    'TimeValue',
    'time',
    'physical_time',
    'physicalTime',
    'elapsed_time',
    'elapsedTime',
    'simulation_time',
    'simulationTime',
  ];
  const unitAttributeNames = ['TimeUnit', 'time_unit', 'timeUnit', 'unit', 'units', 'Unit', 'Units'];
  const elements = [doc.documentElement, (selectXmlElements(doc, 'RectilinearGrid')[0] ?? null)]
    .filter((element): element is Element => element !== null);

  for (const element of elements) {
    for (const attributeName of timeAttributeNames) {
      const rawValue = element.getAttribute(attributeName);
      if (rawValue === null) continue;

      const value = Number(rawValue);
      if (!Number.isFinite(value)) continue;

      return {
        value,
        unit: inferPhysicalTimeUnit(attributeName, getFirstAttribute(element, unitAttributeNames)),
        source: 'attribute',
        rawName: attributeName,
      };
    }
  }

  return null;
}

function findPhysicalTimeMetadata(docs: Document[]): VtkPhysicalTimeMetadata | null {
  for (const doc of docs) {
    const fieldDataArrays = Array.from(selectXmlElements(doc, 'FieldData > DataArray'));
    for (const fieldDataArray of fieldDataArrays) {
      const metadata = parsePhysicalTimeDataArray(fieldDataArray);
      if (metadata) return metadata;
    }
  }

  for (const doc of docs) {
    const metadata = findPhysicalTimeAttribute(doc);
    if (metadata) return metadata;
  }

  return null;
}

function getBackendPhysicalTimeMetadata(
  response: ResultFieldTimestepContentResponse,
): VtkPhysicalTimeMetadata | null {
  const value = response.physical_time;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  return {
    value,
    unit: normalizePhysicalTimeUnit(response.physical_time_unit),
    source: 'backend',
    rawName: 'physical_time',
  };
}

function firstComponentValues(array: ParsedScalarArray, tupleCount: number): number[] {
  const values: number[] = [];
  const components = array.numberOfComponents;
  for (let index = 0; index < tupleCount; index += 1) {
    values.push(array.values[index * components] ?? 0);
  }
  return values;
}

function findScalarArrays(
  piece: Element,
  sectionName: 'PointData' | 'CellData',
  expectedTupleCount: number,
): ParsedScalarArray[] {
  const section = (selectXmlElements(piece, sectionName)[0] ?? null);
  if (!section) return [];

  const preferredName = section.getAttribute('Scalars');
  const arrays = Array.from(section.children).filter(
    child => child.tagName === 'DataArray',
  );
  const candidates = preferredName
    ? arrays.sort((left, right) => (
        left.getAttribute('Name') === preferredName
          ? -1
          : right.getAttribute('Name') === preferredName
            ? 1
            : 0
      ))
    : arrays;

  return candidates
    .map(candidate => {
      const parsed = parseDataArrayNumbers(candidate);
      const tupleCount = Math.floor(parsed.values.length / parsed.numberOfComponents);
      if (tupleCount < expectedTupleCount) return null;

      return {
        ...parsed,
        values: firstComponentValues(parsed, expectedTupleCount),
        numberOfComponents: 1,
      };
    })
    .filter((array): array is ParsedScalarArray => array !== null);
}

function parseCoordinates(piece: Element): [number[], number[], number[]] {
  const coordinateArrays = Array.from(selectXmlElements(piece, 'Coordinates > DataArray'))
    .map(parseDataArrayNumbers);

  if (coordinateArrays.length < 3) {
    throw new Error('VTR piece에 좌표 DataArray가 부족합니다.');
  }

  return [
    coordinateArrays[0].values,
    coordinateArrays[1].values,
    coordinateArrays[2].values,
  ];
}

/** A field name must identify one array association before any geometry is displayed. */
function requestedAssociation(piece: Element, fieldName: string): 'point' | 'cell' {
  const matches = (['PointData', 'CellData'] as const).flatMap(section =>
    Array.from(selectXmlElements(piece, `${section} > DataArray`))
      .filter(array => array.getAttribute('Name') === fieldName)
      .map(() => section === 'PointData' ? 'point' as const : 'cell' as const));
  if (matches.length !== 1) {
    throw new Error(matches.length
      ? '선택한 필드가 중복되었습니다. PointData·CellData에서 구분되는 필드 이름을 사용하세요.'
      : '선택한 필드가 모든 VTR 조각에 포함되어 있는지 확인하세요.');
  }
  return matches[0];
}

/** This surface renderer has no ghost topology filter; fail before showing hidden/duplicate values. */
function requireVisibleGhosts(piece: Element, pointTuples: number, cellTuples: number): void {
  for (const [section, tuples] of [['PointData', pointTuples], ['CellData', cellTuples]] as const) {
    const arrays = Array.from(selectXmlElements(piece, `${section} > DataArray`))
      .filter(array => array.getAttribute('Name') === 'vtkGhostType');
    if (arrays.length > 1) throw new Error('중복 없는 vtkGhostType 배열을 선택하세요.');
    for (const array of arrays) {
      const parsed = parseDataArrayNumbers(array);
      if (array.getAttribute('type') !== 'UInt8' || Number(array.getAttribute('NumberOfComponents') ?? 1) !== 1
        || parsed.values.length !== tuples || parsed.values.some(value => value !== 0)) {
        throw new Error('이 뷰어에서는 모든 vtkGhostType 값이 0인 원본을 사용하세요. ghost 격자는 별도 표시 처리가 필요합니다.');
      }
    }
  }
}

function parsePieceDocument(doc: Document, fieldName: string): ParsedPiece {
  const piece = (selectXmlElements(doc, 'RectilinearGrid > Piece')[0] ?? null);
  if (!piece) throw new Error('각 VTR 원본에 렌더링할 격자 조각이 필요합니다.');

  const extent = parseExtent(piece.getAttribute('Extent'));
  const sizes = extentSize(extent);
  const [x, y, z] = parseCoordinates(piece);
  const nx = sizes?.[0] ?? x.length;
  const ny = sizes?.[1] ?? y.length;
  const nz = sizes?.[2] ?? z.length;
  const gridOffset: [number, number, number] = [
    extent?.[0] ?? 0,
    extent?.[2] ?? 0,
    extent?.[4] ?? 0,
  ];
  const pointTupleCount = nx * ny * nz;
  const cellTupleCount = Math.max(1, nx - 1) * Math.max(1, ny - 1) * Math.max(1, nz - 1);
  requireVisibleGhosts(piece, pointTupleCount, cellTupleCount);
  const dataMode = requestedAssociation(piece, fieldName);
  const sourcePointCount = dataMode === 'point' ? pointTupleCount : cellTupleCount;
  const scalarArrays = findScalarArrays(piece, dataMode === 'point' ? 'PointData' : 'CellData', sourcePointCount);
  if (!scalarArrays.some(array => array.name === fieldName)) {
    throw new Error('선택한 필드의 배열 값과 격자 개수를 확인하세요.');
  }
  return {
    x,
    y,
    z,
    gridOffset,
    scalarArrays,
    dataMode,
    sourcePointCount,
  };
}

function getRootDocument(response: ResultFieldTimestepContentResponse, required: boolean): Document | null {
  if (!response.content.trim()) {
    if (required) throw new Error('VTK XML 응답이 비어 있습니다.');
    return null;
  }

  try {
    return parseXml(response.content, response.content_encoding);
  } catch (error) {
    if (required) throw error;
    return null;
  }
}

function getPieceDocuments(
  response: ResultFieldTimestepContentResponse,
  rootDocument: Document | null,
): Document[] {
  const pieceFiles: ResultFieldTimestepPieceFile[] = response.piece_files ?? [];
  if (pieceFiles.length === 0) {
    if (!rootDocument) throw new Error('VTK XML 응답이 비어 있습니다.');
    return [rootDocument];
  }

  return pieceFiles.map(piece => parseXml(piece.content, piece.content_encoding));
}

function getCellCenter(values: number[], index: number): number {
  const current = values[index] ?? 0;
  const next = values[index + 1] ?? current;
  return (current + next) / 2;
}

function updateRange(current: [number, number] | null, value: number): [number, number] {
  if (!current) return [value, value];
  return [Math.min(current[0], value), Math.max(current[1], value)];
}

function updateBounds(
  current: [number, number, number, number, number, number] | null,
  x: number,
  y: number,
  z: number,
): [number, number, number, number, number, number] {
  if (!current) return [x, x, y, y, z, z];
  return [
    Math.min(current[0], x),
    Math.max(current[1], x),
    Math.min(current[2], y),
    Math.max(current[3], y),
    Math.min(current[4], z),
    Math.max(current[5], z),
  ];
}

function gridKey(i: number, j: number, k: number): string {
  return `${i}:${j}:${k}`;
}

function uniqueSorted(values: number[]): number[] {
  return Array.from(new Set(values)).sort((left, right) => left - right);
}

function getStructuredSamplingStrides(
  dimensions: [number, number, number],
  linearSampleStep: number,
): [number, number, number] {
  const activeAxisCount = dimensions.filter(dimension => dimension > 1).length;
  if (linearSampleStep <= 1 || activeAxisCount === 0) return [1, 1, 1];

  const activeAxisStride = Math.max(
    1,
    Math.ceil(linearSampleStep ** (1 / activeAxisCount)),
  );
  return dimensions.map(dimension => (
    dimension > 1 ? activeAxisStride : 1
  )) as [number, number, number];
}

function shouldKeepStructuredIndex(index: number, dimension: number, stride: number): boolean {
  return index === 0 || index === dimension - 1 || index % stride === 0;
}

function createSurfaceCellsFromGridIndices(gridIndices: number[]): Uint32Array {
  const pointByGridIndex = new Map<string, number>();
  const iValues: number[] = [];
  const jValues: number[] = [];
  const kValues: number[] = [];

  for (let pointId = 0; pointId < gridIndices.length / 3; pointId += 1) {
    const offset = pointId * 3;
    const i = gridIndices[offset] ?? 0;
    const j = gridIndices[offset + 1] ?? 0;
    const k = gridIndices[offset + 2] ?? 0;

    pointByGridIndex.set(gridKey(i, j, k), pointId);
    iValues.push(i);
    jValues.push(j);
    kValues.push(k);
  }

  const uniqueI = uniqueSorted(iValues);
  const uniqueJ = uniqueSorted(jValues);
  const uniqueK = uniqueSorted(kValues);
  const cells: number[] = [];
  const seenCells = new Set<string>();

  const addQuad = (pointIds: Array<number | undefined>) => {
    if (pointIds.some(pointId => pointId === undefined)) return;

    const ids = pointIds as number[];
    const dedupeKey = [...ids].sort((left, right) => left - right).join(':');
    if (seenCells.has(dedupeKey)) return;

    seenCells.add(dedupeKey);
    cells.push(4, ids[0], ids[1], ids[2], ids[3]);
  };

  const addXzQuads = (j: number) => {
    for (let iIndex = 0; iIndex < uniqueI.length - 1; iIndex += 1) {
      for (let kIndex = 0; kIndex < uniqueK.length - 1; kIndex += 1) {
        const i0 = uniqueI[iIndex];
        const i1 = uniqueI[iIndex + 1];
        const k0 = uniqueK[kIndex];
        const k1 = uniqueK[kIndex + 1];
        addQuad([
          pointByGridIndex.get(gridKey(i0, j, k0)),
          pointByGridIndex.get(gridKey(i1, j, k0)),
          pointByGridIndex.get(gridKey(i1, j, k1)),
          pointByGridIndex.get(gridKey(i0, j, k1)),
        ]);
      }
    }
  };

  const addXyQuads = (k: number) => {
    for (let iIndex = 0; iIndex < uniqueI.length - 1; iIndex += 1) {
      for (let jIndex = 0; jIndex < uniqueJ.length - 1; jIndex += 1) {
        const i0 = uniqueI[iIndex];
        const i1 = uniqueI[iIndex + 1];
        const j0 = uniqueJ[jIndex];
        const j1 = uniqueJ[jIndex + 1];
        addQuad([
          pointByGridIndex.get(gridKey(i0, j0, k)),
          pointByGridIndex.get(gridKey(i1, j0, k)),
          pointByGridIndex.get(gridKey(i1, j1, k)),
          pointByGridIndex.get(gridKey(i0, j1, k)),
        ]);
      }
    }
  };

  const addYzQuads = (i: number) => {
    for (let jIndex = 0; jIndex < uniqueJ.length - 1; jIndex += 1) {
      for (let kIndex = 0; kIndex < uniqueK.length - 1; kIndex += 1) {
        const j0 = uniqueJ[jIndex];
        const j1 = uniqueJ[jIndex + 1];
        const k0 = uniqueK[kIndex];
        const k1 = uniqueK[kIndex + 1];
        addQuad([
          pointByGridIndex.get(gridKey(i, j0, k0)),
          pointByGridIndex.get(gridKey(i, j1, k0)),
          pointByGridIndex.get(gridKey(i, j1, k1)),
          pointByGridIndex.get(gridKey(i, j0, k1)),
        ]);
      }
    }
  };

  if (uniqueI.length > 1 && uniqueK.length > 1 && uniqueJ.length === 1) {
    addXzQuads(uniqueJ[0]);
  } else if (uniqueI.length > 1 && uniqueJ.length > 1 && uniqueK.length === 1) {
    addXyQuads(uniqueK[0]);
  } else if (uniqueJ.length > 1 && uniqueK.length > 1 && uniqueI.length === 1) {
    addYzQuads(uniqueI[0]);
  } else if (uniqueI.length > 1 && uniqueJ.length > 1 && uniqueK.length > 1) {
    addXzQuads(uniqueJ[0]);
    addXzQuads(uniqueJ[uniqueJ.length - 1]);
    addXyQuads(uniqueK[0]);
    addXyQuads(uniqueK[uniqueK.length - 1]);
    addYzQuads(uniqueI[0]);
    addYzQuads(uniqueI[uniqueI.length - 1]);
  }

  return Uint32Array.from(cells);
}

export function buildRectilinearPointCloud(
  response: ResultFieldTimestepContentResponse,
  maxPoints = DEFAULT_MAX_POINTS,
): VtkRectilinearPointCloud {
  const rootDocument = getRootDocument(response, (response.piece_files ?? []).length === 0);
  const pieceDocuments = getPieceDocuments(response, rootDocument);
  // Explicit API null includes conflicting or unverified time metadata; XML cannot override it.
  const physicalTime = response.physical_time === undefined
    ? findPhysicalTimeMetadata([rootDocument, ...pieceDocuments].filter((doc): doc is Document => doc !== null))
    : getBackendPhysicalTimeMetadata(response);
  const pieces = pieceDocuments.map(doc => parsePieceDocument(doc, response.field));

  if (pieces.length === 0) {
    throw new Error('렌더링 가능한 VTR piece가 없습니다.');
  }
  if (pieces.some(piece => piece.dataMode !== pieces[0].dataMode)) {
    throw new Error('선택한 필드의 PointData·CellData 위치가 모든 VTR 조각에서 같아야 합니다.');
  }

  const sourcePointCount = pieces.reduce((sum, piece) => sum + piece.sourcePointCount, 0);
  const sampleStep = Math.max(1, Math.ceil(sourcePointCount / maxPoints));
  const points: number[] = [];
  const gridIndices: number[] = [];
  const scalarSamples = new Map<string, number[]>();
  const scalarRanges = new Map<string, [number, number] | null>();
  const coordinateByGridIndex = [
    new Map<number, number>(),
    new Map<number, number>(),
    new Map<number, number>(),
  ] as const;
  let bounds: [number, number, number, number, number, number] | null = null;
  const dataMode: 'point' | 'cell' = pieces[0].dataMode;

  pieces.forEach(piece => {
    let scalarIndex = 0;

    [piece.x, piece.y, piece.z].forEach((coordinates, axis) => {
      coordinates.forEach((coordinate, localIndex) => {
        coordinateByGridIndex[axis].set(
          localIndex + piece.gridOffset[axis],
          coordinate,
        );
      });
    });

    if (piece.dataMode === 'cell') {
      const nx = Math.max(1, piece.x.length - 1);
      const ny = Math.max(1, piece.y.length - 1);
      const nz = Math.max(1, piece.z.length - 1);
      const [xStride, yStride, zStride] = getStructuredSamplingStrides(
        [nx, ny, nz],
        sampleStep,
      );
      for (let zIndex = 0; zIndex < nz; zIndex += 1) {
        for (let yIndex = 0; yIndex < ny; yIndex += 1) {
          for (let xIndex = 0; xIndex < nx; xIndex += 1) {
            if (
              shouldKeepStructuredIndex(xIndex, nx, xStride)
              && shouldKeepStructuredIndex(yIndex, ny, yStride)
              && shouldKeepStructuredIndex(zIndex, nz, zStride)
            ) {
              const x = getCellCenter(piece.x, xIndex);
              const y = getCellCenter(piece.y, yIndex);
              const z = getCellCenter(piece.z, zIndex);
              points.push(
                x,
                y,
                z,
              );
              gridIndices.push(
                xIndex + piece.gridOffset[0],
                yIndex + piece.gridOffset[1],
                zIndex + piece.gridOffset[2],
              );
              bounds = updateBounds(bounds, x, y, z);
              for (let arrayIndex = 0; arrayIndex < piece.scalarArrays.length; arrayIndex += 1) {
                const array = piece.scalarArrays[arrayIndex];
                const scalar = array.values[scalarIndex] ?? Number.NaN;
                let samples = scalarSamples.get(array.name);
                if (!samples) {
                  samples = [];
                  scalarSamples.set(array.name, samples);
                  scalarRanges.set(array.name, null);
                }
                samples.push(scalar);
                if (Number.isFinite(scalar)) {
                  scalarRanges.set(
                    array.name,
                    updateRange(scalarRanges.get(array.name) ?? null, scalar),
                  );
                }
              }
            }
            scalarIndex += 1;
          }
        }
      }
      return;
    }

    const [xStride, yStride, zStride] = getStructuredSamplingStrides(
      [piece.x.length, piece.y.length, piece.z.length],
      sampleStep,
    );
    for (let zIndex = 0; zIndex < piece.z.length; zIndex += 1) {
      for (let yIndex = 0; yIndex < piece.y.length; yIndex += 1) {
        for (let xIndex = 0; xIndex < piece.x.length; xIndex += 1) {
          if (
            shouldKeepStructuredIndex(xIndex, piece.x.length, xStride)
            && shouldKeepStructuredIndex(yIndex, piece.y.length, yStride)
            && shouldKeepStructuredIndex(zIndex, piece.z.length, zStride)
          ) {
            const x = piece.x[xIndex];
            const y = piece.y[yIndex];
            const z = piece.z[zIndex];
            points.push(x, y, z);
            gridIndices.push(
              xIndex + piece.gridOffset[0],
              yIndex + piece.gridOffset[1],
              zIndex + piece.gridOffset[2],
            );
            bounds = updateBounds(bounds, x, y, z);
            for (let arrayIndex = 0; arrayIndex < piece.scalarArrays.length; arrayIndex += 1) {
              const array = piece.scalarArrays[arrayIndex];
              const scalar = array.values[scalarIndex] ?? Number.NaN;
              let samples = scalarSamples.get(array.name);
              if (!samples) {
                samples = [];
                scalarSamples.set(array.name, samples);
                scalarRanges.set(array.name, null);
              }
              samples.push(scalar);
              if (Number.isFinite(scalar)) {
                scalarRanges.set(
                  array.name,
                  updateRange(scalarRanges.get(array.name) ?? null, scalar),
                );
              }
            }
          }
          scalarIndex += 1;
        }
      }
    }
  });

  const pointCount = points.length / 3;
  if (pointCount === 0) {
    throw new Error('렌더링할 VTK point가 없습니다.');
  }

  const scalarArrays: VtkScalarArrayView[] = Array.from(scalarSamples.entries())
    .filter(([, values]) => values.length === pointCount)
    .map(([name, values]) => ({
      name,
      values: Float32Array.from(values),
      range: scalarRanges.get(name) ?? null,
    }));
  const preferredScalar = scalarArrays.find(array => array.name === response.field);
  if (!preferredScalar) throw new Error('선택한 필드가 모든 표시 격자에 대응해야 합니다.');
  const surfaceCells = createSurfaceCellsFromGridIndices(gridIndices);
  const coordinateAxes = coordinateByGridIndex.map(axis => (
    Array.from(axis.entries())
      .map(([gridIndex, coordinate]) => ({ gridIndex, coordinate }))
      .sort((left, right) => left.coordinate - right.coordinate)
  )) as VtkRectilinearPointCloud['coordinateAxes'];

  return {
    points: Float32Array.from(points),
    scalars: preferredScalar?.values ?? null,
    scalarName: preferredScalar?.name ?? null,
    scalarRange: preferredScalar?.range ?? null,
    scalarArrays,
    gridIndices: Int32Array.from(gridIndices),
    coordinateAxes,
    surfaceCells,
    bounds: bounds ?? [0, 0, 0, 0, 0, 0],
    pointCount,
    surfaceCellCount: surfaceCells.length / 5,
    sourcePointCount,
    sampled: sampleStep > 1,
    dataMode,
    physicalTime,
  };
}
