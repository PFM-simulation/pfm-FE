import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { ProbePhaseFraction } from './probePhaseFractions';

export type LegacyAnalysisType = 'colorMap' | 'range' | 'profile' | 'stats' | 'time' | 'export';
export type AnalysisType = LegacyAnalysisType | 'probe' | 'slice' | 'threshold' | 'contour' | 'histogram' | 'statistics' | 'integrate' | 'calculator' | 'gradient' | 'connectivity' | 'timePlot';
export type AnalysisCategory = 'display' | 'spatial' | 'quantitative' | 'field' | 'structure' | 'temporal' | 'output';
export type AnalysisSource = { kind: 'original' } | { kind: 'analysis'; instanceId: string };
export interface AnalysisConfig {
  min: number;
  max: number;
  bins: number;
  axis: 0 | 1 | 2;
  position: number;
  isoValues: string;
  expression: string;
  outputName: string;
  coordinate: [number, number, number] | null;
  component: 'magnitude' | 'x' | 'y' | 'z';
  metric: 'mean' | 'min' | 'max';
  regionId: number;
}
export interface AnalysisInstance {
  id: string;
  type: AnalysisType;
  field: string;
  enabled: boolean;
  visible: boolean;
  collapsed: boolean;
  source: AnalysisSource;
  config: AnalysisConfig;
}
export interface AnalysisGeometry {
  points: Float32Array;
  vertices?: Uint32Array;
  lines?: Uint32Array;
  polygons?: Uint32Array;
  scalars?: Float32Array;
}
export interface AnalysisResult {
  /** Local phase fractions at the confirmed Probe tuple; absent on other analyses. */
  phaseFractions?: ProbePhaseFraction[];
  timestep?: number | null;
  rows: Array<Record<string, number | string | null>>;
  columns: string[];
  summary?: Record<string, number | string | null>;
  geometry?: AnalysisGeometry;
  derived?: { name: string; values: Float32Array; range: [number, number] };
  note?: string;
}
export interface AnalysisOutcome {
  result?: AnalysisResult;
  error?: string;
  pending?: boolean;
}
export interface AnalysisJob {
  instance: AnalysisInstance;
  model: VtkRectilinearPointCloud;
}
export type AnalysisOutcomes = Record<string, AnalysisOutcome>;
