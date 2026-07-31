export function parseCompleteNumericDraft(value: string, integer = false): number | null {
  const normalized = value.trim();
  const pattern = integer
    ? /^[+]?\d+$/
    : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  if (!pattern.test(normalized)) return null;

  const parsed = integer ? Number.parseInt(normalized, 10) : Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}
