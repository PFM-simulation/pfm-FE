export const VTK_CACHE_DEFAULT_MULTIPLIER = 24;
export const VTK_CACHE_MAX_MULTIPLIER = 100;
export const VTK_CACHE_STRATEGIES = [
  'alternating',
  'previous-first',
  'next-first',
] as const;
export const VTK_CACHE_RETENTION_POLICIES = [
  'retain-across-results',
  'clear-on-result-change',
] as const;
export const VTK_CACHE_COMPRESSION_MODES = [
  'off',
  'conservative',
  'balanced',
  'maximum',
] as const;

export type VtkCacheStrategy = (typeof VTK_CACHE_STRATEGIES)[number];
export type VtkCacheRetentionPolicy = (typeof VTK_CACHE_RETENTION_POLICIES)[number];
export type VtkCacheCompressionMode = (typeof VTK_CACHE_COMPRESSION_MODES)[number];

export const DEFAULT_VTK_CACHE_STRATEGY: VtkCacheStrategy = 'next-first';
export const DEFAULT_VTK_CACHE_RETENTION_POLICY: VtkCacheRetentionPolicy = 'retain-across-results';
export const DEFAULT_VTK_CACHE_COMPRESSION_MODE: VtkCacheCompressionMode = 'balanced';

export const VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB = [1, 2, 4, 8] as const;
export type VtkIndexedDbCacheSizeGiB = (typeof VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB)[number];
export const DEFAULT_VTK_INDEXED_DB_CACHE_SIZE_GIB: VtkIndexedDbCacheSizeGiB = 4;

// Root와 piece XML payload는 browser memory LRU에 저장한다. 응답의 byte metadata를
// 합산해 cache를 제한하며 entry 개수는 용량 판단에 사용하지 않는다.
const MEBIBYTE = 1024 * 1024;

export const VTK_CACHE_BROWSER_BYTE_BUDGET = 250 * MEBIBYTE;
export const VTK_CACHE_BROWSER_CLEANUP_TARGET_BYTES = 200 * MEBIBYTE;
const GIBIBYTE = 1024 * MEBIBYTE;

const VTK_CACHE_COMPRESSION_MINIMUM_BYTES: Record<VtkCacheCompressionMode, number> = {
  off: Number.POSITIVE_INFINITY,
  conservative: 16 * MEBIBYTE,
  balanced: 4 * MEBIBYTE,
  maximum: 0,
};

/** Returns the lossless gzip threshold represented by a user compression mode. */
export function getVtkCacheCompressionMinimumBytes(mode: VtkCacheCompressionMode): number {
  return VTK_CACHE_COMPRESSION_MINIMUM_BYTES[mode];
}

/** Converts the validated persistent-cache setting to an IndexedDB byte ceiling. */
export function getVtkIndexedDbCacheByteBudget(sizeGiB: VtkIndexedDbCacheSizeGiB): number {
  return sizeGiB * GIBIBYTE;
}

export function normalizeVtkCacheStrategy(value: unknown): VtkCacheStrategy {
  return typeof value === 'string'
    && VTK_CACHE_STRATEGIES.some(strategy => strategy === value)
    ? value as VtkCacheStrategy
    : DEFAULT_VTK_CACHE_STRATEGY;
}

export function normalizeVtkCacheRetentionPolicy(value: unknown): VtkCacheRetentionPolicy {
  return typeof value === 'string'
    && VTK_CACHE_RETENTION_POLICIES.some(policy => policy === value)
    ? value as VtkCacheRetentionPolicy
    : DEFAULT_VTK_CACHE_RETENTION_POLICY;
}

export function normalizeVtkCacheCompressionMode(value: unknown): VtkCacheCompressionMode {
  return typeof value === 'string'
    && VTK_CACHE_COMPRESSION_MODES.some(mode => mode === value)
    ? value as VtkCacheCompressionMode
    : DEFAULT_VTK_CACHE_COMPRESSION_MODE;
}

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
