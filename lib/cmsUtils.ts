export type LocalizedCmsRecord = Record<string, unknown>;

export function getErrorMessage(error: unknown, fallback = '요청 처리 중 오류가 발생했습니다.'): string {
  return error instanceof Error ? error.message : fallback;
}

export function isCmsRecord(value: unknown): value is LocalizedCmsRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getLocalizedField(
  data: LocalizedCmsRecord | null | undefined,
  field: string,
  language: string,
): string {
  if (!data) return '';
  const localizedValue = data[`${field}_ko`];
  const defaultValue = data[field];

  if (language === 'ko' && typeof localizedValue === 'string' && localizedValue) {
    return localizedValue;
  }
  return typeof defaultValue === 'string' ? defaultValue : '';
}

export function getStoragePathFromPublicUrl(url: string, marker = 'public/'): string | null {
  try {
    const pathname = new URL(url).pathname;
    const markerIndex = pathname.indexOf(marker);
    if (markerIndex === -1) return null;
    return decodeURIComponent(pathname.slice(markerIndex));
  } catch {
    const markerIndex = url.indexOf(marker);
    return markerIndex === -1 ? null : decodeURIComponent(url.slice(markerIndex));
  }
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
