import { apiRequest } from '@/lib/apiClient';
import { encodePathSegment } from './http';

export interface QualityThresholds {
  point_deviation_fraction: number;
  abnormal_frame_fraction: number;
  spatial_fraction: number;
  spatial_consecutive_frames: number;
  abnormal_time_fraction: number;
}
export interface SolidificationSettings {
  expected_phases: string[];
  detection_fraction: number;
  target_temperature_k: number | null;
  temperature_direction: 'cooling' | 'heating';
  liquid_phase: string | null;
  complete_solidification: boolean;
  allowed_liquid_fraction: number;
}
export interface RunQualitySettings { a1: QualityThresholds; solidification: SolidificationSettings }
export interface A1QualityReport {
  label: 'normal' | 'transient_abnormality' | 'quality_suspect' | 'unevaluable';
  spatial_triggered: boolean;
  time_triggered: boolean;
  abnormal_time: number | null;
  evaluated_time: number | null;
  abnormal_time_fraction: number | null;
  time_unavailable_reason: string | null;
  maximum_abnormal_fraction: number | null;
  maximum_abnormal_frame: number | null;
  maximum_spatial_consecutive_frames: number;
  first_abnormal_frame: number | null;
  first_abnormal_time: number | null;
  ending_status: 'normal' | 'abnormal' | 'unknown';
  criteria: QualityThresholds;
  time_estimate: 'saved_frames';
  abnormal_intervals: {start_frame: number; end_frame: number; start_time: number; end_time: number}[];
  reasons: string[];
  evaluated_frames: number;
  abnormal_frames: number;
}
export interface PhaseObservation {
  phase: string;
  expected: boolean;
  status: 'detected_by_target' | 'phase_generation_review' | 'target_temperature_not_reached' | 'unavailable' | 'observed' | 'not_detected';
  first_detection_time_seconds: number | null;
  first_detection_temperature_k: number | null;
  final_fraction: number | null;
  present_at_end: boolean | null;
}
export interface RunQualityReport {
  a1: A1QualityReport;
  solidification: {
    criteria: SolidificationSettings;
    phases: PhaseObservation[];
    reason: string | null;
    liquid: {
      status: 'not_applicable' | 'target_temperature_not_reached' | 'unavailable' | 'residual_liquid_review' | 'within_limit';
      final_fraction: number | null;
      final_temperature_k: number | null;
      history: {physical_time_seconds: number | null; fraction: number | null}[];
      history_sampled?: boolean;
    };
  };
}
const path = (id: string) => `/api/v1/results/${encodePathSegment(id)}/derived-outputs/interface-thickness/criteria`;
export function getRunQualitySettings(id: string, signal?: AbortSignal): Promise<RunQualitySettings> {
  return apiRequest(path(id), {signal, cache: 'no-store'});
}
export function saveRunQualitySettings(id: string, value: RunQualitySettings, signal?: AbortSignal): Promise<RunQualitySettings> {
  return apiRequest(path(id), {method: 'PUT', body: JSON.stringify(value), signal});
}
