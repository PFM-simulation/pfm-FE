import { appendIntegratedTable, parseIntegratedCsv } from './parseIntegratedCsv';
import { buildIntegratedCharts } from './integratedChartModel';
import { INTEGRATED_CHART_MAX_BYTES, type IntegratedTable, type IntegratedXAxis } from './IntegratedChartTypes';

let table: IntegratedTable | null = null;
let byteSize = 0;
self.onmessage = async (event: MessageEvent<{ id: number; kind: 'append' | 'plot'; blob?: Blob; charset?: string; timestep?: number; xColumn?: IntegratedXAxis; yColumns?: number[] }>) => {
  const request = event.data;
  try {
    if (request.kind === 'append') {
      if (!request.blob || byteSize + request.blob.size > INTEGRATED_CHART_MAX_BYTES) throw new Error('그래프 데이터가 너무 큽니다. 더 작은 timestep 범위를 선택해 주세요.');
      const decoder = new TextDecoder(request.charset || 'utf-8', { fatal: true });
      const next = parseIntegratedCsv(decoder.decode(await request.blob.arrayBuffer()), request.timestep!);
      table = appendIntegratedTable(table, next); byteSize += request.blob.size;
      self.postMessage({ id: request.id, result: { columns: table.columns, rowCount: table.rowCount } });
    } else {
      if (!table) throw new Error('CSV 데이터를 먼저 불러와 주세요.');
      self.postMessage({ id: request.id, result: buildIntegratedCharts(table, request.xColumn!, request.yColumns!) });
    }
  } catch (error) {
    self.postMessage({ id: request.id, error: error instanceof Error ? error.message : 'CSV 그래프 처리에 실패했습니다.' });
  }
};
