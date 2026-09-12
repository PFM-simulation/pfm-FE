import { INTEGRATED_CHART_MAX_CELLS, type IntegratedTable } from './IntegratedChartTypes';

const numericPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** CSV records, including escaped quotes and embedded CR/LF. Reject malformed complete snapshots. */
function* csvRecords(text: string): Generator<string[]> {
  let fields: string[] = [], value = '', start = 0;
  let quoted = false, closedQuote = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character !== '"') continue;
      value += text.slice(start, index);
      if (text[index + 1] === '"') { value += '"'; index++; start = index + 1; }
      else { quoted = false; closedQuote = true; start = index + 1; }
      continue;
    }
    if (character === '"') {
      if (index !== start || value || closedQuote) throw new Error('CSV 인용부호 형식이 올바르지 않습니다.');
      quoted = true; start = index + 1; continue;
    }
    if (character === ',' || character === '\n' || character === '\r') {
      fields.push(value + text.slice(start, index)); value = ''; closedQuote = false;
      if (fields.length > 512) throw new Error('CSV 열이 너무 많습니다. 최대 512개 열을 지원합니다.');
      if (character !== ',') {
        if (fields.length !== 1 || fields[0] !== '') yield fields;
        fields = [];
        if (character === '\r' && text[index + 1] === '\n') index++;
      }
      start = index + 1;
    } else if (closedQuote) throw new Error('CSV 인용부호 뒤에 잘못된 문자가 있습니다.');
  }
  if (quoted) throw new Error('CSV record가 완성되지 않았습니다.');
  if (start < text.length || value || fields.length || closedQuote) {
    fields.push(value + text.slice(start)); yield fields;
  }
}

/** The single-step API request supplies the timestep; no CSV column or row ordinal is interpreted as one. */
export function parseIntegratedCsv(text: string, timestep: number): IntegratedTable {
  if (!Number.isInteger(timestep) || timestep < 0 || timestep > 2147483647) throw new Error('API timestep이 올바르지 않습니다.');
  const records = csvRecords(text.replace(/^\uFEFF/, ''));
  const header = records.next();
  if (header.done || header.value.some(name => !name.trim()) || new Set(header.value).size !== header.value.length) {
    throw new Error('CSV 열 이름이 없거나 중복되어 축을 구별할 수 없습니다.');
  }
  if (header.value.length > 512) throw new Error('CSV 열이 너무 많습니다. 최대 512개 열을 지원합니다.');
  const columns = header.value.map((name, index) => ({ index, name, numericCount: 0, missingCount: 0 }));
  const values: number[][] = columns.map(() => []);
  let rowCount = 0;
  for (const row of records) {
    if (row.length !== columns.length) throw new Error(`CSV ${rowCount + 1}번째 데이터 record의 열 개수가 헤더와 다릅니다.`);
    if ((rowCount + 1) * columns.length > INTEGRATED_CHART_MAX_CELLS || rowCount >= 200_000) {
      throw new Error('그래프 데이터 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.');
    }
    for (const column of columns) {
      const value = row[column.index].trim();
      const number = numericPattern.test(value) ? Number(value) : NaN;
      values[column.index].push(Number.isFinite(number) ? number : NaN);
      if (Number.isFinite(number)) column.numericCount++;
      else column.missingCount++;
    }
    rowCount++;
  }
  if (!rowCount) throw new Error(`timestep ${timestep}의 CSV record가 없습니다.`);
  return { columns, values, rowCount, timesteps: Array<number>(rowCount).fill(timestep) };
}

/** Keep records grouped by requested timestep, preserving every record and its order within that response. */
export function appendIntegratedTable(current: IntegratedTable | null, next: IntegratedTable): IntegratedTable {
  if (!current) return next;
  if (current.columns.length !== next.columns.length || current.columns.some((column, index) => column.name !== next.columns[index].name)) {
    throw new Error('같은 snapshot의 timestep별 CSV 헤더가 일치하지 않습니다.');
  }
  const rowCount = current.rowCount + next.rowCount;
  if (rowCount > 200_000 || rowCount * current.columns.length > INTEGRATED_CHART_MAX_CELLS) {
    throw new Error('그래프 데이터 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.');
  }
  for (const column of current.columns) {
    for (const value of next.values[column.index]) current.values[column.index].push(value);
    column.numericCount += next.columns[column.index].numericCount;
    column.missingCount += next.columns[column.index].missingCount;
  }
  for (const timestep of next.timesteps) current.timesteps.push(timestep);
  current.rowCount = rowCount;
  return current;
}
