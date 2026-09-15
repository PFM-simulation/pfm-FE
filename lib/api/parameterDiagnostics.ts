/** Optional response-only metadata; never include it in manual parameter requests. */
export const PARAMETER_DIAGNOSTIC_STATUSES = [
  'SET', 'REQUIRED_MISSING', 'REVIEW_REQUIRED', 'INVALID',
  'INACTIVE', 'OPTIONAL_UNSET', 'UNKNOWN',
] as const;

export const PARAMETER_DIAGNOSTIC_SOURCES = [
  'USER', 'AI', 'REFERENCE', 'THERMODYNAMIC', 'UNKNOWN',
] as const;

export type ParameterDiagnosticStatus = (typeof PARAMETER_DIAGNOSTIC_STATUSES)[number];
export type ParameterDiagnosticSource = (typeof PARAMETER_DIAGNOSTIC_SOURCES)[number];

export interface SimulationParameterDiagnostic {
  status: ParameterDiagnosticStatus;
  source: ParameterDiagnosticSource;
  reasonCode: string;
  message: string;
}

/** Reject unusable metadata without rejecting the underlying canonical values. */
export function parseSimulationParameterDiagnostic(value: unknown): SimulationParameterDiagnostic | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 4
    || !PARAMETER_DIAGNOSTIC_STATUSES.includes(record.status as ParameterDiagnosticStatus)
    || !PARAMETER_DIAGNOSTIC_SOURCES.includes(record.source as ParameterDiagnosticSource)
    || typeof record.reasonCode !== 'string' || !record.reasonCode.trim() || record.reasonCode.length > 128
    || typeof record.message !== 'string' || !record.message.trim() || record.message.length > 1000) return null;
  return {
    status: record.status as ParameterDiagnosticStatus,
    source: record.source as ParameterDiagnosticSource,
    reasonCode: record.reasonCode,
    message: record.message,
  };
}
