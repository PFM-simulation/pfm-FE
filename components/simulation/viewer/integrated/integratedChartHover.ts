import { INTEGRATED_CHART_GEOMETRY as geometry, type IntegratedChartPoint, type IntegratedChartView } from './IntegratedChartTypes';
import { isIntegratedPointVisible } from './integratedChartViewport';

/** A value on the rendered line, kept separate from original CSV records. */
export interface IntegratedChartHover {
  column: number;
  label: string;
  xLabel: string;
  color: string;
  x: number;
  y: number;
  plotX: number;
  plotY: number;
  fromRow: number;
  toRow: number;
  interpolated: boolean;
}

export function integratedPointHover(chart: IntegratedChartView, point: IntegratedChartPoint): IntegratedChartHover {
  return { column: chart.column, label: chart.yLabel, xLabel: chart.xLabel, color: chart.color,
    x: point.x, y: point.y, plotX: point.plotX, plotY: point.plotY, fromRow: point.row, toRow: point.row, interpolated: false };
}

/** Clip the segment parameter, retaining its original endpoints for truthful interpolation after zoom/pan. */
function visibleSegment(start: IntegratedChartPoint, end: IntegratedChartPoint): [number, number] | null {
  let from = 0, to = 1;
  const axes = [
    [start.plotX, end.plotX - start.plotX, geometry.left, geometry.width - geometry.right],
    [start.plotY, end.plotY - start.plotY, geometry.top, geometry.height - geometry.bottom],
  ];
  for (const [origin, delta, min, max] of axes) {
    if (delta === 0) { if (origin < min || origin > max) return null; continue; }
    const first = (min - origin) / delta, last = (max - origin) / delta;
    from = Math.max(from, Math.min(first, last)); to = Math.min(to, Math.max(first, last));
    if (from > to) return null;
  }
  return [from, to];
}

/** Pick the closest visible series, never bridge missing data; values between display samples are explicitly interpolated. */
export function findIntegratedChartHover(charts: IntegratedChartView[], x: number, y: number, radius: number, snapRadius = radius / 2): IntegratedChartHover | null {
  if (![x, y, radius, snapRadius].every(Number.isFinite) || radius <= 0 || snapRadius < 0
    || x < geometry.left || x > geometry.width - geometry.right || y < geometry.top || y > geometry.height - geometry.bottom) return null;
  let selected: IntegratedChartHover | null = null, distance = radius + 1e-8;
  let endpoints: { chart: IntegratedChartView; points: IntegratedChartPoint[] } | null = null;
  for (const chart of charts) {
    for (let index = 0; index < chart.points.length; index++) {
      const start = chart.points[index];
      const pointDistance = Math.hypot(start.plotX - x, start.plotY - y);
      if (isIntegratedPointVisible(start) && pointDistance < distance - 1e-9) {
        selected = integratedPointHover(chart, start); distance = pointDistance; endpoints = null;
      }
      const end = chart.points[index + 1];
      if (!end || end.segment !== start.segment) continue;
      const range = visibleSegment(start, end);
      if (!range) continue;
      const dx = end.plotX - start.plotX, dy = end.plotY - start.plotY, lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      const fraction = Math.max(range[0], Math.min(range[1], ((x - start.plotX) * dx + (y - start.plotY) * dy) / lengthSquared));
      const plotX = start.plotX + fraction * dx, plotY = start.plotY + fraction * dy;
      const lineDistance = Math.hypot(plotX - x, plotY - y);
      if (lineDistance >= distance - 1e-9) continue;
      selected = { column: chart.column, label: chart.yLabel, xLabel: chart.xLabel, color: chart.color,
        x: start.x * (1 - fraction) + end.x * fraction, y: start.y * (1 - fraction) + end.y * fraction,
        plotX, plotY, fromRow: start.row, toRow: end.row, interpolated: true };
      distance = lineDistance; endpoints = { chart, points: [start, end] };
    }
  }
  if (selected && endpoints) {
    const nearest = endpoints.points.filter(isIntegratedPointVisible).sort((a, b) => Math.hypot(a.plotX - x, a.plotY - y) - Math.hypot(b.plotX - x, b.plotY - y))[0];
    if (nearest && Math.hypot(nearest.plotX - x, nearest.plotY - y) <= snapRadius) return integratedPointHover(endpoints.chart, nearest);
  }
  return selected;
}

export function formatIntegratedHoverValue(value: number): string {
  return Number(value.toPrecision(10)).toString();
}
