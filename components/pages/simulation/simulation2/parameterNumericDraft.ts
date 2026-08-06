export function parseCompleteNumericDraft(value: string, integer = false): number | null {
  const normalized = value.trim();
  const pattern = integer
    ? /^[+]?\d+$/
    : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[dDeE][+-]?\d+)?$/;
  if (!pattern.test(normalized)) return null;

  const parsed = integer
    ? Number.parseInt(normalized, 10)
    : Number(normalized.replace(/[dD]/, 'e'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseWeightFractionDraft(value: string): number | null {
  const normalized = value.trim();
  const isPercent = normalized.endsWith('%');
  const numericText = isPercent ? normalized.slice(0, -1).trim() : normalized;
  const parsed = parseCompleteNumericDraft(numericText);
  if (parsed === null) return null;

  const weightFraction = isPercent ? parsed / 100 : parsed;
  return weightFraction >= 0 && weightFraction < 1 ? weightFraction : null;
}

export function formatLabDoubleLiteral(value: number): string {
  if (!Number.isFinite(value)) throw new Error('Lab double literal must be finite.');
  if (Object.is(value, -0) || value === 0) return '0.0D+00';

  // Fourteen fractional digits keep practical Lab input precision while
  // removing binary floating-point tails such as 0.07 -> 7.000...001E-2.
  const [rawMantissa, rawExponent] = value.toExponential(14).split('e');
  const mantissa = rawMantissa
    .replace(/(\.\d*?[1-9])0+$/, '$1')
    .replace(/\.0+$/, '.0');
  const exponent = Number(rawExponent);
  const sign = exponent >= 0 ? '+' : '-';

  return `${mantissa.includes('.') ? mantissa : `${mantissa}.0`}D${sign}${String(Math.abs(exponent)).padStart(2, '0')}`;
}

export function normalizeWeightFractionLiteral(value: string): string | null {
  const parsed = parseWeightFractionDraft(value);
  return parsed === null ? null : formatLabDoubleLiteral(parsed);
}

export type WeightFractionValidationError = 'invalid' | 'sum';

export function expandLegacyWeightFractionValues(
  values: readonly (string | null)[],
): (string | null)[] {
  return values.flatMap((value) => {
    if (value === null) return [null];
    const items = value
      .split(/[,;]+/)
      .map(item => item.trim())
      .filter(Boolean);
    return items.length > 0 ? items : [null];
  });
}

export function validateWeightFractionLiterals(
  values: readonly (string | null)[],
): WeightFractionValidationError | null {
  const nonNullValues = values.filter((value): value is string => value !== null);
  const parsedValues = nonNullValues.map(parseWeightFractionDraft);
  if (parsedValues.some(value => value === null)) return 'invalid';
  if (
    values.length > 0
    && nonNullValues.length === values.length
    && parsedValues.reduce((sum, value) => sum + (value ?? 0), 0) >= 1
  ) {
    return 'sum';
  }
  return null;
}
