import type { VtkExportFrame } from './vtkDownloadTypes';

const cell = (value: unknown): string => {
  let text = value == null || (typeof value === 'number' && !Number.isFinite(value)) ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};
export const VTK_RANGE_CSV_HEADER = 'timestep,physicalTime,physicalTimeUnit,sampled,pointCount,sourcePointCount,dataMode,series,path,value\r\n';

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
