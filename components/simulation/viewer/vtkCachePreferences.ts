export const VTK_CACHE_DEFAULT_MULTIPLIER = 5;
export const VTK_CACHE_MAX_MULTIPLIER = 100;

// Root와 piece XML payload는 browser memory LRU에 저장한다. 응답의 byte metadata를
// 합산해 cache를 제한하며 entry 개수는 용량 판단에 사용하지 않는다.
const MEBIBYTE = 1024 * 1024;

export const VTK_CACHE_BROWSER_BYTE_BUDGET = 250 * MEBIBYTE;
export const VTK_CACHE_BROWSER_CLEANUP_TARGET_BYTES = 200 * MEBIBYTE;

export function normalizeVtkCacheMultiplier(
  value: unknown,
  fallback = VTK_CACHE_DEFAULT_MULTIPLIER,
  maxMultiplier = VTK_CACHE_MAX_MULTIPLIER,
): number {
  const normalizedMaximum = Number.isFinite(maxMultiplier)
    ? Math.min(
      VTK_CACHE_MAX_MULTIPLIER,
      Math.max(0, Math.trunc(maxMultiplier)),
    )
    : VTK_CACHE_MAX_MULTIPLIER;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return Math.min(normalizedMaximum, Math.max(0, Math.trunc(fallback)));
  }

  return Math.min(normalizedMaximum, Math.max(0, Math.trunc(value)));
}
