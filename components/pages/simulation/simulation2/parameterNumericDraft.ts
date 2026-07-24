export const CORE_NUMERIC_DRAFT_PREFIX = '__core__:';

export function getCoreNumericDraftKey(field: string): string {
  return `${CORE_NUMERIC_DRAFT_PREFIX}${field}`;
}

export function parseCompleteNumericDraft(value: string, integer = false): number | null {
  const normalized = value.trim();
  const pattern = integer
    ? /^[+]?\d+$/
    : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  if (!pattern.test(normalized)) return null;

  const parsed = integer ? Number.parseInt(normalized, 10) : Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isInvalidCoreNumericDraft(key: string, value: string): boolean {
  if (!key.startsWith(CORE_NUMERIC_DRAFT_PREFIX)) return false;
  const field = key.slice(CORE_NUMERIC_DRAFT_PREFIX.length);
  const isGridSize = field.startsWith('gridSize.');
  const isOptionalOverride = field === 'coolingRate' || isGridSize;
  if (isOptionalOverride && !value.trim()) return false;

  const parsed = parseCompleteNumericDraft(value, isGridSize);
  if (parsed === null) return true;
  if (field === 'coolingRate' || isGridSize) return parsed <= 0;
  if (field.startsWith('composition.solutes.')) return parsed < 0 || parsed >= 1;
  return false;
}
