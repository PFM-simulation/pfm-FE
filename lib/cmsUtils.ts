import { getPfmApiBaseUrl } from './apiClient';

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

const BACKEND_ASSET_PATH_PREFIXES = [
  '/api/',
  '/api/v1/',
  '/uploads/',
  '/upload/',
  '/media/',
  '/files/',
  '/file/',
  '/storage/',
  '/cms/',
  '/static/',
];

function isAbsoluteOrSpecialUrl(value: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value);
}

function isBackendAssetPath(path: string): boolean {
  return BACKEND_ASSET_PATH_PREFIXES.some(prefix => path.startsWith(prefix));
}

export function parseCmsAssetId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return value;
  }

  if (typeof value !== 'string') return null;
  const trimmedValue = value.trim();
  if (!/^\d+$/.test(trimmedValue)) return null;

  const parsedValue = Number(trimmedValue);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

export function parseCmsAssetIdList(value: unknown): number[] | null {
  if (Array.isArray(value)) {
    const parsedValues = value.map(parseCmsAssetId);
    return parsedValues.every((item): item is number => item !== null) ? parsedValues : null;
  }

  if (typeof value !== 'string') return null;
  const tokens = value
    .split(/[,\n]/)
    .map(token => token.trim())
    .filter(Boolean);

  const parsedValues = tokens.map(parseCmsAssetId);
  return parsedValues.every((item): item is number => item !== null) ? parsedValues : null;
}

export function formatCmsAssetIdList(value: unknown): string {
  const parsedValues = parseCmsAssetIdList(value);
  return parsedValues ? parsedValues.join('\n') : '';
}

export function resolveCmsAssetContentUrl(assetId: unknown): string {
  const parsedAssetId = parseCmsAssetId(assetId);
  if (!parsedAssetId) return '';

  return resolveCmsAssetUrl(`/api/v1/cms/assets/${parsedAssetId}/content`);
}

export function resolveCmsAssetContentUrls(assetIds: unknown): string[] {
  const parsedAssetIds = parseCmsAssetIdList(assetIds);
  if (!parsedAssetIds) return [];

  return parsedAssetIds
    .map(resolveCmsAssetContentUrl)
    .filter(Boolean);
}

export function getCmsMediaUrl(
  data: object | null | undefined,
  urlField: string,
  assetIdField: string,
): string {
  if (!data) return '';
  const record = data as Record<string, unknown>;

  const assetUrl = resolveCmsAssetContentUrl(record[assetIdField]);
  if (assetUrl) return assetUrl;

  return resolveCmsAssetUrl(record[urlField]);
}

function getFirstImageSrcFromHtml(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    try {
      const document = new DOMParser().parseFromString(html, 'text/html');
      return document.querySelector('img[src]')?.getAttribute('src')?.trim() ?? '';
    } catch {
      return '';
    }
  }

  const imageTagMatch = html.match(/<img\b[^>]*>/i);
  if (!imageTagMatch) return '';

  const srcMatch = imageTagMatch[0].match(/(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i);
  return (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
}

function isUnsafeInlineImageSource(value: string): boolean {
  return /^(?:data|blob|file|filesystem):/i.test(value.trim());
}

function srcSetHasUnsafeInlineImageSource(srcSet: string): boolean {
  return srcSet
    .split(',')
    .some((candidate) => isUnsafeInlineImageSource(candidate.trim().split(/\s+/)[0] ?? ''));
}

function imageTagHasUnsafeInlineSource(imageTag: string): boolean {
  const srcMatch = imageTag.match(/(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i);
  const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
  if (src && isUnsafeInlineImageSource(src)) return true;

  const srcSetMatch = imageTag.match(/(?:^|\s)srcset\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i);
  const srcSet = (srcSetMatch?.[1] ?? srcSetMatch?.[2] ?? srcSetMatch?.[3] ?? '').trim();
  return Boolean(srcSet && srcSetHasUnsafeInlineImageSource(srcSet));
}

export function getFirstCmsHtmlImageUrl(html: unknown): string {
  if (typeof html !== 'string' || !html.trim()) return '';

  return resolveCmsAssetUrl(getFirstImageSrcFromHtml(html));
}

export function getCmsHtmlText(html: unknown): string {
  if (typeof html !== 'string' || !html) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const document = new DOMParser().parseFromString(html, 'text/html');
      return document.body.textContent ?? '';
    } catch {
      // Fall back to text-only parsing below.
    }
  }

  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'");
}

export function stripUnsafeCmsHtmlImages(html: string): string {
  if (!html) return html;

  if (typeof DOMParser !== 'undefined') {
    try {
      const document = new DOMParser().parseFromString(html, 'text/html');
      document.querySelectorAll('img').forEach((image) => {
        const src = image.getAttribute('src') ?? '';
        const srcSet = image.getAttribute('srcset') ?? '';
        if (isUnsafeInlineImageSource(src) || srcSetHasUnsafeInlineImageSource(srcSet)) {
          image.remove();
        }
      });

      return document.body.innerHTML;
    } catch {
      // Fall back to the regex-based path below.
    }
  }

  return html.replace(/<img\b[^>]*>/gi, (imageTag) => (
    imageTagHasUnsafeInlineSource(imageTag) ? '' : imageTag
  ));
}

export function resolveCmsAssetUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmedValue = value.trim();
  if (!trimmedValue) return '';

  const apiBaseUrl = getPfmApiBaseUrl();
  if (/^https?:\/\//i.test(trimmedValue)) {
    try {
      const parsedUrl = new URL(trimmedValue);
      const apiOrigin = apiBaseUrl ? new URL(apiBaseUrl).origin : '';
      if (apiBaseUrl && parsedUrl.origin !== apiOrigin && isBackendAssetPath(parsedUrl.pathname)) {
        return `${apiBaseUrl}${parsedUrl.pathname}${parsedUrl.search}`;
      }
    } catch {
      return trimmedValue;
    }
    return trimmedValue;
  }

  if (isAbsoluteOrSpecialUrl(trimmedValue)) return trimmedValue;
  if (!trimmedValue.startsWith('/') || !isBackendAssetPath(trimmedValue)) return trimmedValue;

  return apiBaseUrl ? `${apiBaseUrl}${trimmedValue}` : trimmedValue;
}

function resolveSrcSetValue(srcSet: string): string {
  return srcSet
    .split(',')
    .map((candidate) => {
      const trimmedCandidate = candidate.trim();
      if (!trimmedCandidate) return trimmedCandidate;
      const [url, ...descriptorParts] = trimmedCandidate.split(/\s+/);
      const resolvedUrl = resolveCmsAssetUrl(url);
      return [resolvedUrl, ...descriptorParts].filter(Boolean).join(' ');
    })
    .join(', ');
}

export function resolveCmsHtmlAssetUrls(html: string): string {
  if (!html) return html;

  return html.replace(
    /\b(src|href|poster|srcset)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match, attributeName: string, _rawValue: string, doubleQuoted?: string, singleQuoted?: string, unquoted?: string) => {
      const value = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
      const resolvedValue = attributeName.toLowerCase() === 'srcset'
        ? resolveSrcSetValue(value)
        : resolveCmsAssetUrl(value);

      if (resolvedValue === value) return match;
      if (doubleQuoted !== undefined) return `${attributeName}="${resolvedValue}"`;
      if (singleQuoted !== undefined) return `${attributeName}='${resolvedValue}'`;
      return `${attributeName}=${resolvedValue}`;
    },
  );
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
