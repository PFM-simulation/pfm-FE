import type { Element } from 'hast';

export interface HistogramBin {
  lower: number;
  upper: number;
  count: number;
  label: string;
}

export interface ChatHistogramData {
  bins: HistogramBin[];
  total: number;
}

const NUMBER = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const RANGE = new RegExp(`^(${NUMBER})–(${NUMBER})$`);
const COUNT = /^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/;

/** Recognize only the existing Worker histogram table, never arbitrary numeric tables. */
export function histogramFromTable(table: Element | undefined): ChatHistogramData | null {
  if (!table || table.tagName !== 'table') return null;
  const sections = table.children.filter((child): child is Element => child.type === 'element');
  const rows = sections.flatMap(section => section.tagName === 'tr' ? [section]
    : section.children.filter((child): child is Element => child.type === 'element' && child.tagName === 'tr'));
  if (rows.length < 2 || rows.length > 65) return null;
  const cells = rows.map(row => row.children
    .filter((child): child is Element => child.type === 'element' && ['td', 'th'].includes(child.tagName))
    .map(cell => cell.children.every(child => child.type === 'text')
      ? cell.children.map(child => child.type === 'text' ? child.value : '').join('').trim() : null));
  if (cells.some(row => row.length !== 2 || row.includes(null))) return null;
  if (cells[0][0] !== '원본 값 구간' || cells[0][1] !== '표본 수') return null;

  const bins: HistogramBin[] = [];
  let total = 0;
  for (const row of cells.slice(1)) {
    const label = row[0]!;
    const range = RANGE.exec(label);
    if (!range || !COUNT.test(row[1]!)) return null;
    const lower = Number(range[1]);
    const upper = Number(range[2]);
    const count = Number(row[1]!.replaceAll(',', ''));
    if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower > upper
      || !Number.isSafeInteger(count) || count < 0) return null;
    if (bins.length && bins[bins.length - 1].upper !== lower) return null;
    if (lower === upper && cells.length !== 2) return null;
    bins.push({ lower, upper, count, label });
    total += count;
  }
  if (!Number.isSafeInteger(total) || total <= 0
    || !Number.isFinite(bins[bins.length - 1].upper - bins[0].lower)) return null;
  return { bins, total };
}
