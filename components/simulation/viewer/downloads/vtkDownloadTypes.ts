import type { AnalysisInstance } from '../analysis/analysisTypes';
import type { VtkCustomFieldSpec } from '../vtkCustomField';
import type { VtkProfileSamplingPattern } from '../vtkProfileResolution';
import type { VtkRoiRange } from '../vtkAnalysis';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkPngCaptureSettings } from './vtkPngCapture';

export type VtkDataExportKind = 'scalar' | 'analysis' | 'profile' | 'roi' | 'histogram' | 'phase' | 'mass' | 'display';
export interface VtkDownloadSettings {
  resultId: string;
  jobId: string | null;
  field: string;
  primaryField: string;
  /** Loaded input arrays when the dialog opens; never infer these from a field label. */
  availableFields: string[];
  customField: VtkCustomFieldSpec | null;
  supplementalFields: string[];
  maxPoints: number;
  instances: AnalysisInstance[];
  probeCoordinate: [number, number, number] | null;
  profile: { start: [number, number, number] | null; end: [number, number, number] | null; resolution: number; pattern: VtkProfileSamplingPattern };
  roi: VtkRoiRange | null;
  histogram: { bins: number; range: [number, number] | null };
  massThreshold: number;
  display: Record<string, unknown>;
  capture?: VtkPngCaptureSettings;
}
export interface VtkExportRequest {
  kind: VtkDataExportKind;
  instanceId?: string;
  settings: VtkDownloadSettings;
}
export interface VtkExportFrame {
  timestep: number;
  physicalTime: VtkRectilinearPointCloud['physicalTime'];
  sampled: boolean;
  pointCount: number;
  sourcePointCount: number;
  dataMode: VtkRectilinearPointCloud['dataMode'];
  results: Record<string, unknown>;
}
