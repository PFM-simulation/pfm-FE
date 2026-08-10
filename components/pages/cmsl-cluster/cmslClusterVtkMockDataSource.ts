import type {
  GetResultFieldTimestepContentParams,
  ResultFieldTimestepContentResponse,
  ResultFieldTimestepPieceFile,
} from '@/lib/api/results';
import type { VtkResultDataSource } from '@/components/simulation/viewer/vtkResultDataSource';

export interface CmslClusterMockVtkFile {
  fileName: string;
  fieldName: string;
  resultId: string;
  sizeLabel: string;
  timestep: number;
  timestepLabel: string;
}

interface CmslClusterMockVtkFileDefinition {
  fileName: string;
  fieldName: string;
  scalarOffset: number;
  sizeLabel: string;
  timestep: number;
}

interface CmslClusterMockVtkEntry {
  descriptor: CmslClusterMockVtkFile;
  rootContent: string;
  pieceFile: ResultFieldTimestepPieceFile | null;
}

const CMSL_CLUSTER_MOCK_RESULT_PREFIX = 'cmsl-cluster-vtk-mock:';
const GRID_COORDINATES = '0 1 2 3 4';
const GRID_EXTENT = '0 4 0 0 0 4';

const MOCK_FILE_DEFINITIONS: CmslClusterMockVtkFileDefinition[] = [
  { fileName: 'phase_000000.pvtr', fieldName: 'phase', sizeLabel: '12.4 MB', timestep: 0, scalarOffset: 0 },
  { fileName: 'phase_000080.pvtr', fieldName: 'phase', sizeLabel: '12.6 MB', timestep: 80, scalarOffset: 4 },
  { fileName: 'phase_000160.pvtr', fieldName: 'phase', sizeLabel: '12.7 MB', timestep: 160, scalarOffset: 8 },
  { fileName: 'phase_000240.pvtr', fieldName: 'phase', sizeLabel: '12.8 MB', timestep: 240, scalarOffset: 12 },
  { fileName: 'temperature_000240.vtr', fieldName: 'temperature', sizeLabel: '8.1 MB', timestep: 240, scalarOffset: 16 },
];

function createMockResultId(fileName: string): string {
  return `${CMSL_CLUSTER_MOCK_RESULT_PREFIX}${fileName}`;
}

function buildScalarValues(fieldName: string, scalarOffset: number): string {
  return Array.from({ length: 25 }, (_, index) => {
    if (fieldName === 'temperature') {
      return String(940 + ((index * 37 + scalarOffset * 11) % 620));
    }

    return (((index * 7 + scalarOffset) % 25) / 24).toFixed(4);
  }).join(' ');
}

function buildVtrContent(
  fieldName: string,
  timestep: number,
  scalarOffset: number,
): string {
  const scalarValues = buildScalarValues(fieldName, scalarOffset);

  return [
    '<?xml version="1.0"?>',
    '<VTKFile type="RectilinearGrid" version="1.0" byte_order="LittleEndian">',
    `<FieldData><DataArray type="Float64" Name="physical_time" format="ascii">${timestep / 1000}</DataArray></FieldData>`,
    `<RectilinearGrid WholeExtent="${GRID_EXTENT}">`,
    `<Piece Extent="${GRID_EXTENT}">`,
    `<PointData Scalars="${fieldName}">`,
    `<DataArray type="Float32" Name="${fieldName}" format="ascii">${scalarValues}</DataArray>`,
    '</PointData>',
    '<CellData />',
    '<Coordinates>',
    `<DataArray type="Float32" Name="X_COORDINATES" format="ascii">${GRID_COORDINATES}</DataArray>`,
    '<DataArray type="Float32" Name="Y_COORDINATES" format="ascii">0</DataArray>',
    `<DataArray type="Float32" Name="Z_COORDINATES" format="ascii">${GRID_COORDINATES}</DataArray>`,
    '</Coordinates>',
    '</Piece>',
    '</RectilinearGrid>',
    '</VTKFile>',
  ].join('');
}

function buildPvtrRootContent(fieldName: string, pieceFileName: string): string {
  return [
    '<?xml version="1.0"?>',
    '<VTKFile type="PRectilinearGrid" version="1.0" byte_order="LittleEndian">',
    `<PRectilinearGrid WholeExtent="${GRID_EXTENT}" GhostLevel="0">`,
    `<PPointData Scalars="${fieldName}"><PDataArray type="Float32" Name="${fieldName}" /></PPointData>`,
    '<PCoordinates>',
    '<PDataArray type="Float32" />',
    '<PDataArray type="Float32" />',
    '<PDataArray type="Float32" />',
    '</PCoordinates>',
    `<Piece Extent="${GRID_EXTENT}" Source="${pieceFileName}" />`,
    '</PRectilinearGrid>',
    '</VTKFile>',
  ].join('');
}

function createMockEntry(
  definition: CmslClusterMockVtkFileDefinition,
): CmslClusterMockVtkEntry {
  const descriptor: CmslClusterMockVtkFile = {
    fileName: definition.fileName,
    fieldName: definition.fieldName,
    resultId: createMockResultId(definition.fileName),
    sizeLabel: definition.sizeLabel,
    timestep: definition.timestep,
    timestepLabel: `t = ${definition.timestep}`,
  };
  const vtrContent = buildVtrContent(
    definition.fieldName,
    definition.timestep,
    definition.scalarOffset,
  );

  if (!definition.fileName.endsWith('.pvtr')) {
    return {
      descriptor,
      rootContent: vtrContent,
      pieceFile: null,
    };
  }

  const pieceFileName = definition.fileName.replace(/\.pvtr$/i, '_0000.vtr');
  return {
    descriptor,
    rootContent: buildPvtrRootContent(definition.fieldName, pieceFileName),
    pieceFile: {
      file_role: 'vtr_piece',
      filename: pieceFileName,
      content: vtrContent,
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: vtrContent.length,
    },
  };
}

const MOCK_ENTRIES = MOCK_FILE_DEFINITIONS.map(createMockEntry);
const MOCK_ENTRY_BY_RESULT_ID = new Map(
  MOCK_ENTRIES.map(entry => [entry.descriptor.resultId, entry]),
);
const MOCK_FILE_BY_NAME = new Map(
  MOCK_ENTRIES.map(entry => [entry.descriptor.fileName, entry.descriptor]),
);

export const CMSL_CLUSTER_MOCK_VTK_FILES: readonly CmslClusterMockVtkFile[] = (
  MOCK_ENTRIES.map(entry => entry.descriptor)
);

export function getCmslClusterMockVtkFile(
  fileName: string,
): CmslClusterMockVtkFile | null {
  return MOCK_FILE_BY_NAME.get(fileName) ?? null;
}

function requireMockEntry(
  resultId: string,
  fieldName: string,
): CmslClusterMockVtkEntry {
  const entry = MOCK_ENTRY_BY_RESULT_ID.get(resultId);
  if (!entry || entry.descriptor.fieldName !== fieldName) {
    throw new Error('Unknown CMSL Cluster mock VTK source.');
  }

  return entry;
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The request was aborted.', 'AbortError');
  }

  const error = new Error('The request was aborted.');
  error.name = 'AbortError';
  return error;
}

function buildContentResponse(
  entry: CmslClusterMockVtkEntry,
  params: GetResultFieldTimestepContentParams = {},
): ResultFieldTimestepContentResponse {
  const pieceFiles = params.includePieces === true && entry.pieceFile
    ? [{ ...entry.pieceFile }]
    : [];

  return {
    field: entry.descriptor.fieldName,
    timestep: entry.descriptor.timestep,
    physical_time: entry.descriptor.timestep / 1000,
    filename: entry.descriptor.fileName,
    content: entry.rootContent,
    content_encoding: 'utf-8',
    media_type: 'application/xml',
    size_bytes: entry.rootContent.length,
    piece_files: pieceFiles,
    total_piece_files: pieceFiles.length,
  };
}

/**
 * Network-free VTK data source for the CMSL Cluster handoff mock.
 *
 * Every file descriptor is exposed as an independent one-timestep result. The source intentionally
 * ignores SSH credentials and remote paths; a future server contract must replace this adapter
 * before any real remote file is read.
 */
export const cmslClusterVtkMockDataSource: VtkResultDataSource = {
  async listTimesteps(resultId, fieldName) {
    requireMockEntry(resultId, fieldName);
    return { total_timesteps: 1 };
  },

  async listTimestepLabels(resultId, fieldName, expectedTotal) {
    const entry = requireMockEntry(resultId, fieldName);
    return expectedTotal === 0 ? [] : [entry.descriptor.timestep];
  },

  async getContent(resultId, fieldName, timestep, params = {}) {
    if (params.signal?.aborted) throw createAbortError();
    const entry = requireMockEntry(resultId, fieldName);
    if (entry.descriptor.timestep !== timestep) {
      throw new Error('Unknown CMSL Cluster mock VTK timestep.');
    }

    return buildContentResponse(entry, params);
  },
};
