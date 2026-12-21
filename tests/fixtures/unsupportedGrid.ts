import { normalizeInterfaceThicknessState, type InterfaceThicknessState } from '@/lib/api/interfaceThickness';
import fixture from './experiment-quality-report.json';

// Synthetic report with the real LAB grid-restriction error contract; no run or account identifiers.
const saved = normalizeInterfaceThicknessState(fixture);
export const unsupportedGridState: InterfaceThicknessState = {
  ...saved, status: 'failed', done: 0, total: 309, frame: null, frameStatus: null,
  errorCode: 'UNSUPPORTED_INPUT', errorMessage: 'Only 2D x-z grids with one y layer are supported', summary: null,
  report: {...saved.report!, a1: {...saved.report!.a1, label: 'unevaluable', evaluated_frames: 0, abnormal_frames: 0,
    abnormal_time: 0, evaluated_time: 0, abnormal_time_fraction: null, maximum_abnormal_fraction: null,
    maximum_abnormal_frame: null, maximum_spatial_consecutive_frames: 0, first_abnormal_frame: null,
    first_abnormal_time: null, ending_status: 'unknown', reasons: ['no_valid_measurements']}},
};
