import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkExportFrame, VtkExportRequest } from './vtkDownloadTypes';

const cell = (value: unknown): string => {
  let text = value == null || (typeof value === 'number' && !Number.isFinite(value)) ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};
export const VTK_RANGE_CSV_HEADER = 'timestep,physicalTime,physicalTimeUnit,sampled,pointCount,sourcePointCount,dataMode,series,path,value\r\n';
export const RP2_VALUES_CSV_HEADER = 'timestep,physicalTime,physicalTimeUnit,sampled,pointCount,sourcePointCount,dataMode,pointIndex,x,y,z,i,j,k,rP2\r\n';

export function isRp2ValuesCsv(request: VtkExportRequest, format: 'csv' | 'json'): boolean {
  return format === 'csv' && request.kind === 'scalar' && request.settings.customField === null
    && request.settings.field.toLowerCase() === 'rp2' && request.settings.primaryField.toLowerCase() === 'rp2';
}

/** One row per sampled point keeps the value, coordinates, indices and provenance together. */
export function* rp2ValuesCsvChunks(model: VtkRectilinearPointCloud, timestep: number): Generator<string> {
  const values = model.scalarArrays.find(array => array.name.toLowerCase() === 'rp2')?.values;
  if (!values || values.length !== model.pointCount || model.points.length !== values.length * 3
    || model.gridIndices.length !== values.length * 3) throw new Error('rP2 값과 포인트 좌표의 개수가 일치하지 않습니다.');
  const prefix = [timestep, model.physicalTime?.value, model.physicalTime?.unit, model.sampled,
    model.pointCount, model.sourcePointCount, model.dataMode];
  const prefixText = prefix.map(cell).join(',');
  let chunk = '';
  for (let index = 0; index < values.length; index++) {
    const offset = index * 3;
    chunk += `${prefixText},${[index, model.points[offset], model.points[offset + 1], model.points[offset + 2],
      model.gridIndices[offset], model.gridIndices[offset + 1], model.gridIndices[offset + 2], values[index]].map(cell).join(',')}\r\n`;
    if (chunk.length >= 64 * 1024) { yield chunk; chunk = ''; }
  }
  if (chunk) yield chunk;
}

/** Long-form CSV represents tables and geometry without dropping variable-length arrays. */
export function* vtkExportTextChunks(frame: VtkExportFrame, format: 'csv' | 'json'): Generator<string> {
  if (format === 'json') { yield JSON.stringify(frame); return; }
  const prefix = [frame.timestep, frame.physicalTime?.value, frame.physicalTime?.unit, frame.sampled, frame.pointCount, frame.sourcePointCount, frame.dataMode];
  function* visit(series: string, path: string, value: unknown): Generator<string> {
    if (value !== null && typeof value === 'object') {
      // Avoid allocating an entry tuple for every scalar/geometry element.
      if (Array.isArray(value)) {
        if (value.length) {
          for (let index = 0; index < value.length; index++) yield* visit(series, path ? `${path}.${index}` : String(index), value[index]);
          return;
        }
      }
      const entries = Object.entries(value);
      if (entries.length) { for (const [key, child] of entries) yield* visit(series, path ? `${path}.${key}` : key, child); return; }
    }
    yield [...prefix, series, path, value].map(cell).join(',') + '\r\n';
  }
  let chunk = '';
  for (const [series, value] of Object.entries(frame.results)) for (const row of visit(series, '', value)) {
    chunk += row;
    if (chunk.length >= 64 * 1024) { yield chunk; chunk = ''; }
  }
  if (chunk) yield chunk;
}

export function serializeVtkExportFrame(frame: VtkExportFrame, format: 'csv' | 'json'): string {
  return [...vtkExportTextChunks(frame, format)].join('');
}
