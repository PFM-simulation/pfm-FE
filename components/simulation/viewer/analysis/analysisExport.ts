import type { AnalysisInstance, AnalysisResult } from './analysisTypes';

/** CSV strings are quoted and spreadsheet formula prefixes neutralized. Typed arrays are not exported as objects. */
export function serializeAnalysis(instance: AnalysisInstance, result: AnalysisResult, format: 'csv' | 'json'): string {
  if (format === 'json') return JSON.stringify({ type: instance.type, field: instance.field, timestep: result.timestep ?? null, config: instance.config, source: instance.source, note: result.note, summary: result.summary, rows: result.rows }, null, 2);
  const cell = (value: unknown) => {
    let text = value == null ? '' : String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const columns = [...(result.columns.includes('field') ? [] : ['field']), ...(result.columns.includes('timestep') ? [] : ['timestep']), ...result.columns];
  return [columns, ...result.rows.map(row => columns.map(column => ({ field: instance.field, timestep: result.timestep ?? null, ...row })[column]))].map(row => row.map(cell).join(',')).join('\r\n');
}
export function downloadAnalysis(instance: AnalysisInstance, result: AnalysisResult, format: 'csv' | 'json'): void {
  const blob = new Blob([serializeAnalysis(instance, result, format)], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' });
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href = url; anchor.download = `${instance.type}_${instance.field.replace(/[^a-zA-Z0-9_-]/g, '_')}.${format}`;
  anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
