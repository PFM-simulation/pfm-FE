export const INTEGRATED_CHART_MAX_BYTES = 64 * 1024 * 1024;
export const INTEGRATED_CHART_MAX_CELLS = 2_000_000;
export const INTEGRATED_CHART_MAX_POINTS = 2000;
export const INTEGRATED_CHART_MAX_SERIES = 12;
/** Virtual axis is distinct from every CSV column index, even a column named "timestep". */
export type IntegratedXAxis = 'timestep' | number;

export interface IntegratedColumn {
  index: number;
  name: string;
  numericCount: number;
  missingCount: number;
}
/** Numeric graph data only. Original download bytes are never rewritten from this model. */
export interface IntegratedTable {
  columns: IntegratedColumn[];
  values: number[][];
  timesteps: number[];
  rowCount: number;
}
export interface IntegratedTableInfo {
  columns: IntegratedColumn[];
  rowCount: number;
}
export interface IntegratedChartPoint { row: number; x: number; y: number; plotX: number; plotY: number; isolated: boolean; segment: number }
/** One overlaid series; all views from one plot share the same X/Y domains and ticks. */
export interface IntegratedChartView {
  column: number;
  xLabel: string;
  yLabel: string;
  color: string;
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: { position: number; label: string }[];
  yTicks: { position: number; label: string }[];
  path: string;
  points: IntegratedChartPoint[];
  validCount: number;
  omittedCount: number;
  reduced: boolean;
}
export const INTEGRATED_CHART_GEOMETRY = { width: 440, height: 220, left: 72, right: 16, top: 16, bottom: 32 };
