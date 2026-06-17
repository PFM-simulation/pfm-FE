import type {
  ResultFieldTimestepContentResponse,
  ResultFieldTimestepPieceFile,
} from '@/lib/api/results';

const DEFAULT_MAX_POINTS = 200_000;

type ExtentTuple = [number, number, number, number, number, number];

export interface VtkRectilinearPointCloud {
  points: Float32Array;
  scalars: Float32Array | null;
  scalarName: string | null;
  scalarRange: [number, number] | null;
  scalarArrays: VtkScalarArrayView[];
  gridIndices: Int32Array;
  bounds: [number, number, number, number, number, number];
  pointCount: number;
  sourcePointCount: number;
  sampled: boolean;
  dataMode: 'point' | 'cell';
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
  scalarArrays: ParsedScalarArray[];
  dataMode: 'point' | 'cell';
  sourcePointCount: number;
}

function decodeXmlText(content: string, encoding: string | null | undefined): string {
  if (!encoding || encoding.toLowerCase() === 'utf-8' || encoding.toLowerCase() === 'text') {
    return content;
  }

  if (encoding.toLowerCase() === 'base64') {
    const binary = atob(content);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  throw new Error(`지원하지 않는 VTK XML content encoding입니다: ${encoding}`);
}

function parseXml(content: string, encoding?: string | null): Document {
  const xml = decodeXmlText(content, encoding);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const parserError = doc.querySelector('parsererror');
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

function parseDataArrayNumbers(element: Element): ParsedScalarArray {
  const format = element.getAttribute('format')?.toLowerCase() || 'ascii';
  if (format !== 'ascii') {
    throw new Error(`지원하지 않는 VTK DataArray format입니다: ${format}`);
  }

  const values = (element.textContent || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);

  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('VTK DataArray에 숫자가 아닌 값이 포함되어 있습니다.');
  }

  const numberOfComponents = Number(element.getAttribute('NumberOfComponents') || 1);
  return {
    name: element.getAttribute('Name') || 'values',
    values,
    numberOfComponents: Number.isFinite(numberOfComponents) && numberOfComponents > 0
      ? numberOfComponents
      : 1,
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
  const section = piece.querySelector(sectionName);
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
  const coordinateArrays = Array.from(piece.querySelectorAll('Coordinates > DataArray'))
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

function parsePieceDocument(doc: Document): ParsedPiece | null {
  const piece = doc.querySelector('RectilinearGrid > Piece');
  if (!piece) return null;

  const extent = parseExtent(piece.getAttribute('Extent'));
  const sizes = extentSize(extent);
  const [x, y, z] = parseCoordinates(piece);
  const nx = sizes?.[0] ?? x.length;
  const ny = sizes?.[1] ?? y.length;
  const nz = sizes?.[2] ?? z.length;
  const pointTupleCount = nx * ny * nz;
  const cellTupleCount = Math.max(1, nx - 1) * Math.max(1, ny - 1) * Math.max(1, nz - 1);
  const pointScalarArrays = findScalarArrays(piece, 'PointData', pointTupleCount);

  if (pointScalarArrays.length > 0) {
    return {
      x,
      y,
      z,
      scalarArrays: pointScalarArrays,
      dataMode: 'point',
      sourcePointCount: pointTupleCount,
    };
  }

  const cellScalarArrays = findScalarArrays(piece, 'CellData', cellTupleCount);
  return {
    x,
    y,
    z,
    scalarArrays: cellScalarArrays,
    dataMode: 'cell',
    sourcePointCount: cellTupleCount,
  };
}

function getPieceDocuments(response: ResultFieldTimestepContentResponse): Document[] {
  const pieceFiles: ResultFieldTimestepPieceFile[] = response.piece_files ?? [];
  if (pieceFiles.length === 0) {
    return [parseXml(response.content, response.content_encoding)];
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

export function buildRectilinearPointCloud(
  response: ResultFieldTimestepContentResponse,
  maxPoints = DEFAULT_MAX_POINTS,
): VtkRectilinearPointCloud {
  const pieces = getPieceDocuments(response)
    .map(parsePieceDocument)
    .filter((piece): piece is ParsedPiece => piece !== null);

  if (pieces.length === 0) {
    throw new Error('렌더링 가능한 VTR piece가 없습니다.');
  }

  const sourcePointCount = pieces.reduce((sum, piece) => sum + piece.sourcePointCount, 0);
  const sampleStep = Math.max(1, Math.ceil(sourcePointCount / maxPoints));
  const points: number[] = [];
  const gridIndices: number[] = [];
  const scalarSamples = new Map<string, number[]>();
  const scalarRanges = new Map<string, [number, number] | null>();
  let firstScalarName: string | null = null;
  let bounds: [number, number, number, number, number, number] | null = null;
  let visited = 0;
  let dataMode: 'point' | 'cell' = pieces[0].dataMode;

  pieces.forEach(piece => {
    firstScalarName = firstScalarName ?? piece.scalarArrays[0]?.name ?? null;
    dataMode = piece.dataMode;
    let scalarIndex = 0;

    if (piece.dataMode === 'cell') {
      const nx = Math.max(1, piece.x.length - 1);
      const ny = Math.max(1, piece.y.length - 1);
      const nz = Math.max(1, piece.z.length - 1);
      for (let zIndex = 0; zIndex < nz; zIndex += 1) {
        for (let yIndex = 0; yIndex < ny; yIndex += 1) {
          for (let xIndex = 0; xIndex < nx; xIndex += 1) {
            if (visited % sampleStep === 0) {
              const x = getCellCenter(piece.x, xIndex);
              const y = getCellCenter(piece.y, yIndex);
              const z = getCellCenter(piece.z, zIndex);
              points.push(
                x,
                y,
                z,
              );
              gridIndices.push(xIndex, yIndex, zIndex);
              bounds = updateBounds(bounds, x, y, z);
              piece.scalarArrays.forEach(array => {
                const scalar = array.values[scalarIndex] ?? Number.NaN;
                if (!scalarSamples.has(array.name)) {
                  scalarSamples.set(array.name, []);
                  scalarRanges.set(array.name, null);
                }
                scalarSamples.get(array.name)?.push(scalar);
                if (Number.isFinite(scalar)) {
                  scalarRanges.set(
                    array.name,
                    updateRange(scalarRanges.get(array.name) ?? null, scalar),
                  );
                }
              });
            }
            scalarIndex += 1;
            visited += 1;
          }
        }
      }
      return;
    }

    for (let zIndex = 0; zIndex < piece.z.length; zIndex += 1) {
      for (let yIndex = 0; yIndex < piece.y.length; yIndex += 1) {
        for (let xIndex = 0; xIndex < piece.x.length; xIndex += 1) {
          if (visited % sampleStep === 0) {
            const x = piece.x[xIndex];
            const y = piece.y[yIndex];
            const z = piece.z[zIndex];
            points.push(x, y, z);
            gridIndices.push(xIndex, yIndex, zIndex);
            bounds = updateBounds(bounds, x, y, z);
            piece.scalarArrays.forEach(array => {
              const scalar = array.values[scalarIndex] ?? Number.NaN;
              if (!scalarSamples.has(array.name)) {
                scalarSamples.set(array.name, []);
                scalarRanges.set(array.name, null);
              }
              scalarSamples.get(array.name)?.push(scalar);
              if (Number.isFinite(scalar)) {
                scalarRanges.set(
                  array.name,
                  updateRange(scalarRanges.get(array.name) ?? null, scalar),
                );
              }
            });
          }
          scalarIndex += 1;
          visited += 1;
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
  const preferredScalar = scalarArrays.find(array => array.name === response.field)
    ?? scalarArrays.find(array => array.name === firstScalarName)
    ?? scalarArrays[0]
    ?? null;

  return {
    points: Float32Array.from(points),
    scalars: preferredScalar?.values ?? null,
    scalarName: preferredScalar?.name ?? null,
    scalarRange: preferredScalar?.range ?? null,
    scalarArrays,
    gridIndices: Int32Array.from(gridIndices),
    bounds: bounds ?? [0, 0, 0, 0, 0, 0],
    pointCount,
    sourcePointCount,
    sampled: sampleStep > 1,
    dataMode,
  };
}
