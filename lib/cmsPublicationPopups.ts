import type { CmsRecord } from '@/lib/api/cms';
import { getCmsMediaUrl } from '@/lib/cmsUtils';

/** Upstream `popups` data contract used for publication PDF popups. */
export interface CmsPublicationPopupData {
  title?: string | null;
  image_asset_id?: number | string | null;
  image_url?: string | null;
  link_url?: string | null;
  is_active?: boolean | null;
}

/** Public-home view model separated from the generic CMS persistence payload. */
export interface PublicationPopupViewModel {
  id: number;
  title: string;
  imageUrl: string;
  linkUrl: string;
  createdAt: string;
}

/** Allows only explicit HTTP(S) destinations for a public popup click. */
export function normalizeCmsPopupLinkUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmedValue = value.trim();
  if (!trimmedValue) return null;

  try {
    const parsedUrl = new URL(trimmedValue);
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'
      ? parsedUrl.toString()
      : null;
  } catch {
    return null;
  }
}

function toPublicationPopupViewModel(
  record: CmsRecord<CmsPublicationPopupData>,
): PublicationPopupViewModel | null {
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const imageUrl = getCmsMediaUrl(record, 'image_url', 'image_asset_id');
  const linkUrl = normalizeCmsPopupLinkUrl(record.link_url);

  if (record.is_active !== true || !title || !imageUrl || !linkUrl) return null;

  return {
    id: record.id,
    title,
    imageUrl,
    linkUrl,
    createdAt: record.created_at,
  };
}

/** Selects one deterministic home popup when multiple records are active. */
export function selectLatestPublicationPopup(
  records: Array<CmsRecord<CmsPublicationPopupData>>,
): PublicationPopupViewModel | null {
  return records
    .map(toPublicationPopupViewModel)
    .filter((popup): popup is PublicationPopupViewModel => popup !== null)
    .sort((left, right) => {
      const createdAtDifference = Date.parse(right.createdAt) - Date.parse(left.createdAt);
      return Number.isFinite(createdAtDifference) && createdAtDifference !== 0
        ? createdAtDifference
        : right.id - left.id;
    })[0] ?? null;
}
