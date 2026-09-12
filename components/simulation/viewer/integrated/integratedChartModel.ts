import { INTEGRATED_CHART_GEOMETRY as geometry, INTEGRATED_CHART_MAX_POINTS, INTEGRATED_CHART_MAX_SERIES, type IntegratedChartView, type IntegratedTable, type IntegratedXAxis } from './IntegratedChartTypes';

const colors = ['#07539a', '#b45309', '#047857', '#7c3aed', '#be185d', '#0e7490', '#4338ca', '#c2410c', '#4d7c0f', '#a21caf', '#b91c1c', '#0f766e'];
interface NumericPoint { row: number; x: number; y: number; segment: number }

export function formatIntegratedValue(value: number): string {
  return value === 0 ? '0' : Math.abs(value) < 0.001 || Math.abs(value) >= 100000 ? value.toExponential(3) : Number(value.toPrecision(5)).toString();
}

function domain(min: number, max: number): [number, number] {
  if (!Number.isFinite(min)) return [0, 1];
  if (min !== max) return [min, max];
  const padding = Math.max(Math.abs(min) * 0.001, 0.000001);
  return [Number.isFinite(min - padding) ? min - padding : min, Number.isFinite(max + padding) ? max + padding : max];
}

function ratio(value: number, [min, max]: [number, number]): number {
  const span = max - min;
  return Number.isFinite(span) ? (value - min) / span : (value / 2 - min / 2) / (max / 2 - min / 2);
}

/** Bound SVG work while retaining each bucket's endpoints and Y extrema in original record order. */
function reducePoints(points: NumericPoint[]): NumericPoint[] {
  if (points.length <= INTEGRATED_CHART_MAX_POINTS) return points;
  const size = Math.ceil(points.length / (INTEGRATED_CHART_MAX_POINTS / 4));
  const selected: NumericPoint[] = [];
  for (let start = 0; start < points.length; start += size) {
    const end = Math.min(start + size, points.length) - 1;
    let min = start, max = start;
    for (let index = start; index <= end; index++) {
      if (points[index].y < points[min].y) min = index;
      if (points[index].y > points[max].y) max = index;
    }
    for (const index of [...new Set([start, min, max, end])].sort((a, b) => a - b)) selected.push(points[index]);
  }
  return selected;
}

/** Overlay series on one raw-value X/Y scale; preserve missing-value gaps per series. */
export function buildIntegratedCharts(table: IntegratedTable, xColumn: IntegratedXAxis, yColumns: number[]): IntegratedChartView[] {
  if ((xColumn !== 'timestep' && !table.columns[xColumn]?.numericCount) || yColumns.length > INTEGRATED_CHART_MAX_SERIES
    || new Set(yColumns).size !== yColumns.length || yColumns.some(index => !table.columns[index]?.numericCount)) {
    throw new Error('수치가 있는 X열과 최대 12개의 Y열을 선택해 주세요.');
  }
  let xMin = Infinity, xMax = -Infinity;
  const xValues = xColumn === 'timestep' ? table.timesteps : table.values[xColumn];
  const xLabel = xColumn === 'timestep' ? '타임스탭' : table.columns[xColumn].name;
  for (const value of xValues) if (Number.isFinite(value)) { xMin = Math.min(xMin, value); xMax = Math.max(xMax, value); }
  const xDomain = domain(xMin, xMax);
  let yMin = Infinity, yMax = -Infinity;
  for (const column of yColumns) {
    for (let row = 0; row < table.rowCount; row++) {
      const y = table.values[column][row];
      if (!Number.isFinite(xValues[row]) || !Number.isFinite(y)) continue;
      yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
    }
  }
  const yDomain = domain(yMin, yMax);
  const width = geometry.width - geometry.left - geometry.right;
  const height = geometry.height - geometry.top - geometry.bottom;
  const xTicks = [0, 0.5, 1].map(position => ({ position: geometry.left + position * width, label: formatIntegratedValue(xDomain[0] * (1 - position) + xDomain[1] * position) }));
  const yTicks = [0, 0.5, 1].map(position => ({ position: geometry.top + (1 - position) * height, label: formatIntegratedValue(yDomain[0] * (1 - position) + yDomain[1] * position) }));
  return yColumns.map(column => {
    const valid: NumericPoint[] = [];
    let segment = 0;
    for (let row = 0; row < table.rowCount; row++) {
      const x = xValues[row], y = table.values[column][row];
      if (!Number.isFinite(x) || !Number.isFinite(y)) { segment++; continue; }
      valid.push({ row, x, y, segment });
    }
    const reduced = reducePoints(valid);
    const points = reduced.map((point, position) => ({ row: point.row, x: point.x, y: point.y, segment: point.segment,
      isolated: reduced[position - 1]?.segment !== point.segment && reduced[position + 1]?.segment !== point.segment,
      plotX: geometry.left + ratio(point.x, xDomain) * width, plotY: geometry.top + (1 - ratio(point.y, yDomain)) * height }));
    // Key color by the original column so adding/removing another selection never recolors it.
    return { column, xLabel, yLabel: table.columns[column].name, color: colors[column] ?? `hsl(${(column * 137.508) % 360}, 70%, 38%)`, xDomain, yDomain, xTicks, yTicks,
      path: points.map((point, position) => `${position === 0 || reduced[position].segment !== reduced[position - 1].segment ? 'M' : 'L'}${point.plotX.toFixed(2)},${point.plotY.toFixed(2)}`).join(' '),
      points, validCount: valid.length, omittedCount: table.rowCount - valid.length, reduced: points.length < valid.length };
  });
}
