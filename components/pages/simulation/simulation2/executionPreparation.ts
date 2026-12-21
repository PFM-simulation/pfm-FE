import type { SimulationDetail, SimulationExecutionPreparation } from '@/lib/api/simulations';

export interface ExecutionOptions { tdbFile: string | null; mpiNodes: string[] }
export interface ExecutionReviewValue { inputName: string; label: string; value: string }

/** Undefined means no choice yet; explicit null selects the current template default. */
export function resolveExecutionTdbFile(selected: string | null | undefined,
  preparation: SimulationExecutionPreparation | null | undefined,
  savedTdbFile: unknown, templateDefault: string | null): string | null | undefined {
  // An explicitly requested template default cannot silently become a saved/receipt TDB.
  if (selected === null) return templateDefault ?? undefined;
  if (selected !== undefined) return selected;
  if (preparation?.state === 'prepared' && preparation.tdbFile) return preparation.tdbFile;
  return typeof savedTdbFile === 'string' && savedTdbFile.trim() ? savedTdbFile : templateDefault;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Stable equality of saved input identity/values, excluding changing review diagnostics. */
export function executionInputSnapshot(parameters: Record<string, unknown>): string {
  const fields = ['contract', 'alloyType', 'inputTemplate', 'inputTemplateVersion', 'parameterDictionaryVersion', 'tdbFile', 'thermalProfile'];
  return JSON.stringify({
    ...Object.fromEntries(fields.map(key => [key, parameters[key] ?? null])),
    parameters: Array.isArray(parameters.parameters) ? parameters.parameters.map(value => ({
      inputName: record(value)?.inputName ?? null,
      actualInputName: record(value)?.actualInputName ?? null, value: record(value)?.value ?? null,
    })) : null,
  });
}

/** Every approval must name one displayed, nonempty saved input; unknown names block preparation. */
export function executionReviewValues(detail: SimulationDetail): ExecutionReviewValue[] | null {
  const names = detail.executionPreparation?.requiredReviewInputNames ?? [];
  const parameters = detail.parameters.parameters;
  if (!Array.isArray(parameters)) return null;
  const values: ExecutionReviewValue[] = [];
  for (const inputName of names) {
    const rows = parameters.map(record).filter(row => row?.inputName === inputName);
    if (rows.length !== 1 || !rows[0] || typeof rows[0].value !== 'string' || !rows[0].value.trim()) return null;
    values.push({ inputName, label: typeof rows[0].parameterLabel === 'string' ? rows[0].parameterLabel : inputName, value: rows[0].value });
  }
  return values;
}

export function requiresExecutionPreparation(preparation: SimulationExecutionPreparation | null | undefined): boolean {
  return preparation != null && preparation.state !== 'not_required';
}

/** Null TDB means the server/template default; a valid receipt records the resolved filename. */
export function preparationMatchesOptions(preparation: SimulationExecutionPreparation | null | undefined, options: ExecutionOptions): boolean {
  return !!preparation && preparation.state === 'prepared' && !!preparation.preparationId
    && !!preparation.snapshotFingerprint && !!preparation.tdbFile
    && (options.tdbFile === null || preparation.tdbFile === options.tdbFile)
    && JSON.stringify(preparation.mpiNodes) === JSON.stringify(options.mpiNodes);
}

/** Legacy inputs return undefined; runtime inputs must have an exact current preparation. */
export function executionPreparationIdForRun(detail: SimulationDetail, options: ExecutionOptions): string | undefined {
  const preparation = detail.executionPreparation;
  if (!requiresExecutionPreparation(preparation)) return undefined;
  // Existing manually validated READY inputs have no preparation receipt.
  if (preparation?.state === 'unprepared' && detail.isExecutable) return undefined;
  if (!preparationMatchesOptions(preparation, options)) {
    throw new Error('선택한 TDB·MPI 조건으로 실행 준비를 다시 확인해 주세요.');
  }
  return preparation!.preparationId!;
}
