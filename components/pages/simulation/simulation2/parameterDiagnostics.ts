import {
  parseSimulationParameterDiagnostic,
  type ParameterDiagnosticSource,
  type ParameterDiagnosticStatus,
} from '@/lib/api/parameterDiagnostics';
import type { SimulationParameterGenerationStatus } from '@/lib/api/simulations';
import type { EditableManualParameterValue } from './workflowTypes';

/** A saved assessment remains separate from the user's currently edited value. */
export interface ParameterDiagnosticViewModel {
  status: ParameterDiagnosticStatus;
  source: ParameterDiagnosticSource;
  reason: string;
  savedValue: string | null;
}

export interface AssessedParameterValue extends EditableManualParameterValue {
  generationStatus?: SimulationParameterGenerationStatus;
  diagnostic?: ParameterDiagnosticViewModel;
}

export type ActionableParameterDiagnosticStatus = 'REQUIRED_MISSING' | 'REVIEW_REQUIRED' | 'INVALID';

export interface ParameterDiagnosticRow {
  inputName: string;
  label: string;
  value: string | null;
  reason: string;
  source: ParameterDiagnosticSource;
}

export interface ParameterDiagnosticsSummaryViewModel {
  totalCount: number;
  setValueCount: number;
  inactiveCount: number;
  optionalUnsetCount: number;
  unknownCount: number;
  groups: Array<{ status: ActionableParameterDiagnosticStatus; rows: ParameterDiagnosticRow[] }>;
}

/** Adapt optional API metadata without guessing missingness from a nullable value. */
export function createParameterDiagnosticViewModel(
  diagnostic: unknown,
  savedValue: string | null,
): ParameterDiagnosticViewModel {
  const parsed = parseSimulationParameterDiagnostic(diagnostic);
  return {
    status: parsed?.status ?? 'UNKNOWN',
    source: parsed?.source ?? 'UNKNOWN',
    reason: parsed?.message ?? '',
    savedValue,
  };
}

/** Confirmation is meaningful only for a populated saved proposal, never a missing/invalid row. */
export function isParameterReviewConfirmable(parameter: {
  value: string | null;
  generationStatus?: SimulationParameterGenerationStatus;
  diagnostic?: unknown;
}): boolean {
  if (!parameter.value?.trim()) return false;
  if (Object.prototype.hasOwnProperty.call(parameter, 'diagnostic')) {
    return parseSimulationParameterDiagnostic(parameter.diagnostic)?.status === 'REVIEW_REQUIRED';
  }
  return ['AI_GENERATED', 'REVIEW_REQUIRED'].includes(parameter.generationStatus ?? '');
}

/** Group only server-authored actions; the full dictionary remains in the editor. */
export function buildParameterDiagnosticsSummary(
  parameters: readonly AssessedParameterValue[],
): ParameterDiagnosticsSummaryViewModel | null {
  const groups: ParameterDiagnosticsSummaryViewModel['groups'] = [
    { status: 'REQUIRED_MISSING', rows: [] },
    { status: 'REVIEW_REQUIRED', rows: [] },
    { status: 'INVALID', rows: [] },
  ];
  const summary: ParameterDiagnosticsSummaryViewModel = {
    totalCount: parameters.length, setValueCount: 0, inactiveCount: 0,
    optionalUnsetCount: 0, unknownCount: 0, groups,
  };
  let hasAssessment = false;
  for (const parameter of parameters) {
    const diagnostic = parameter.diagnostic;
    const value = diagnostic ? diagnostic.savedValue : parameter.value;
    if (value?.trim()) summary.setValueCount += 1;
    const legacyReview = !diagnostic && isParameterReviewConfirmable(parameter);
    if (diagnostic || legacyReview) hasAssessment = true;
    const status = diagnostic?.status ?? (legacyReview ? 'REVIEW_REQUIRED' : 'UNKNOWN');
    if (status === 'INACTIVE') summary.inactiveCount += 1;
    if (status === 'OPTIONAL_UNSET') summary.optionalUnsetCount += 1;
    if (status === 'UNKNOWN') summary.unknownCount += 1;
    const group = groups.find(item => item.status === status);
    if (group) group.rows.push({
      inputName: parameter.inputName,
      label: parameter.parameterName,
      value,
      reason: diagnostic?.reason ?? '',
      source: diagnostic?.source ?? 'UNKNOWN',
    });
  }
  return hasAssessment ? summary : null;
}
