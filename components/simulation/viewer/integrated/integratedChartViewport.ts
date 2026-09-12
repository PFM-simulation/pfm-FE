import { INTEGRATED_CHART_GEOMETRY as geometry, type IntegratedChartPoint, type IntegratedChartView } from './IntegratedChartTypes';
import { formatIntegratedValue } from './integratedChartModel';

export const INTEGRATED_ZOOM_MIN = 0.5;
export const INTEGRATED_ZOOM_MAX = 1000;
export type IntegratedViewportAxis = 'x' | 'y';
export interface IntegratedAxisViewport { scale: number; center: number }
export interface IntegratedViewport { x: IntegratedAxisViewport; y: IntegratedAxisViewport }
export type IntegratedViewportAction =
  | { type: 'scale'; axis: IntegratedViewportAxis; value: number }
  | { type: 'zoom'; factor: number }
  | { type: 'pan'; axis: IntegratedViewportAxis; fraction: number }
  | { type: 'drag'; xFraction: number; yFraction: number }
  | { type: 'reset' };

const plotWidth = geometry.width - geometry.left - geometry.right;
const plotHeight = geometry.height - geometry.top - geometry.bottom;
const clampScale = (scale: number): number => Math.max(INTEGRATED_ZOOM_MIN, Math.min(INTEGRATED_ZOOM_MAX, scale));
const panAxis = (axis: IntegratedAxisViewport, fraction: number): IntegratedAxisViewport => ({ ...axis, center: Math.max(0, Math.min(1, axis.center + fraction / axis.scale)) });

/** Centers use the original domain's 0..1 coordinates, independent of numeric magnitude or sign. */
export function createIntegratedViewport(): IntegratedViewport {
  return { x: { scale: 1, center: 0.5 }, y: { scale: 1, center: 0.5 } };
}

function viewportDomain([min, max]: [number, number], { center, scale }: IntegratedAxisViewport): [number, number] {
  const interpolate = (fraction: number): number => min * (1 - fraction) + max * fraction;
  return [interpolate(center - 0.5 / scale), interpolate(center + 0.5 / scale)];
}

/** Pan by a fraction of the visible span. Reject numeric overflow and keep the center within the data extent. */
export function updateIntegratedViewport(viewport: IntegratedViewport, action: IntegratedViewportAction, charts: IntegratedChartView[]): IntegratedViewport {
  if (action.type === 'reset') return createIntegratedViewport();
  let next = viewport;
  if (action.type === 'scale' && Number.isFinite(action.value) && action.value > 0) {
    next = { ...viewport, [action.axis]: { ...viewport[action.axis], scale: clampScale(action.value) } };
  } else if (action.type === 'zoom' && Number.isFinite(action.factor) && action.factor > 0) {
    next = { x: { ...viewport.x, scale: clampScale(viewport.x.scale * action.factor) }, y: { ...viewport.y, scale: clampScale(viewport.y.scale * action.factor) } };
  } else if (action.type === 'pan' && Number.isFinite(action.fraction)) {
    next = { ...viewport, [action.axis]: panAxis(viewport[action.axis], action.fraction) };
  } else if (action.type === 'drag' && Number.isFinite(action.xFraction) && Number.isFinite(action.yFraction)) {
    next = { x: panAxis(viewport.x, action.xFraction), y: panAxis(viewport.y, action.yFraction) };
  }
  const chart = charts[0];
  if (!chart) return viewport;
  const domains = [viewportDomain(chart.xDomain, next.x), viewportDomain(chart.yDomain, next.y)];
  return domains.every(([min, max]) => Number.isFinite(min) && Number.isFinite(max) && min < max) ? next : viewport;
}

function tickLabels([min, max]: [number, number]): string[] {
  const values = [min, min / 2 + max / 2, max];
  const labels = values.map(formatIntegratedValue);
  return new Set(labels).size === labels.length ? labels : values.map(value => Number(value.toPrecision(12)).toString());
}

/** Reproject the bounded display points without reparsing CSV; segment IDs preserve gaps while clipping. */
export function projectIntegratedViewport(charts: IntegratedChartView[], viewport: IntegratedViewport): IntegratedChartView[] {
  if (!charts.length) return [];
  const xDomain = viewportDomain(charts[0].xDomain, viewport.x);
  const yDomain = viewportDomain(charts[0].yDomain, viewport.y);
  const xLabels = tickLabels(xDomain), yLabels = tickLabels(yDomain);
  const xTicks = charts[0].xTicks.map((tick, index) => ({ ...tick, label: xLabels[index] }));
  const yTicks = charts[0].yTicks.map((tick, index) => ({ ...tick, label: yLabels[index] }));
  return charts.map(chart => {
    const points = chart.points.map(point => ({ ...point,
      plotX: geometry.left + (((point.plotX - geometry.left) / plotWidth - viewport.x.center) * viewport.x.scale + 0.5) * plotWidth,
      plotY: geometry.top + (((point.plotY - geometry.top) / plotHeight - (1 - viewport.y.center)) * viewport.y.scale + 0.5) * plotHeight,
    }));
    return { ...chart, xDomain, yDomain, xTicks, yTicks, points,
      path: points.map((point, index) => `${index === 0 || point.segment !== points[index - 1].segment ? 'M' : 'L'}${point.plotX.toFixed(2)},${point.plotY.toFixed(2)}`).join(' '),
    };
  });
}

export function isIntegratedPointVisible(point: IntegratedChartPoint): boolean {
  const epsilon = 1e-8;
  return point.plotX >= geometry.left - epsilon && point.plotX <= geometry.width - geometry.right + epsilon
    && point.plotY >= geometry.top - epsilon && point.plotY <= geometry.height - geometry.bottom + epsilon;
}

/** Normalize mouse/trackpad pixel, line and page deltas to a bounded fraction of the rendered plot. */
export function integratedWheelPan(delta: number, deltaMode: number, plotPixels: number): number {
  if (!Number.isFinite(delta) || !Number.isFinite(plotPixels) || plotPixels <= 0) return 0;
  const pixels = delta * (deltaMode === 1 ? 16 : deltaMode === 2 ? plotPixels : 1);
  return Math.max(-0.25, Math.min(0.25, pixels / plotPixels));
}

/** Move the data with the pointer, using actual plot pixels so both axes track the same drag at any zoom. */
export function integratedDragPan(deltaX: number, deltaY: number, width: number, height: number): { xFraction: number; yFraction: number } {
  if (![deltaX, deltaY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return { xFraction: 0, yFraction: 0 };
  return { xFraction: -deltaX / width, yFraction: deltaY / height };
}
