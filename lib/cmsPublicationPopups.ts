import type { CmsRecord } from '@/lib/api/cms';
import { getCmsHtmlText, getCmsMediaUrl } from '@/lib/cmsUtils';

/** Upstream `popups` data contract used for publication PDF popups. */
export interface CmsPublicationPopupData {
  title?: string | null;
  image_asset_id?: number | string | null;
  image_url?: string | null;
  link_url?: string | null;
  is_active?: boolean | 0 | 1 | null;
}

/** Public-home view model separated from the generic CMS persistence payload. */
export interface PublicationPopupViewModel {
  id: number;
  title: string;
  imageUrl: string;
  linkUrl: string;
  createdAt: string;
  revision: string;
  journal: string | null;
  year: number | null;
  summary: string | null;
}

/** Existing publications fields; optional enrichment never controls popup eligibility or links. */
export interface PopupPublicationMetadata {
  title?: string | null;
  doi_link?: string | null;
  journal?: string | null;
  year?: number | null;
  abstract?: string | null;
}

/** Match only an unambiguous existing publication, preferring its exact normalized destination. */
export function enrichPublicationPopups(
  popups: PublicationPopupViewModel[],
  publications: PopupPublicationMetadata[],
): PublicationPopupViewModel[] {
  return popups.map(popup => {
    const linked = publications.filter(publication => normalizeCmsPopupLinkUrl(publication.doi_link) === popup.linkUrl);
    const matches = linked.length ? linked : publications.filter(publication => publication.title?.trim() === popup.title);
    const publication = matches.length === 1 ? matches[0] : undefined;
    return {
      ...popup,
      journal: typeof publication?.journal === 'string' ? publication.journal.trim() || null : null,
      year: typeof publication?.year === 'number' && Number.isInteger(publication.year) && publication.year > 0 ? publication.year : null,
      summary: typeof publication?.abstract === 'string' ? getCmsHtmlText(publication.abstract).trim() || null : null,
    };
  });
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

/** Normalizes the boolean and integer flags emitted by the CMS popup API. */
export function isCmsPublicationPopupActive(value: unknown): boolean {
  return value === true || value === 1;
}

function toPublicationPopupViewModel(
  record: CmsRecord<CmsPublicationPopupData>,
): PublicationPopupViewModel | null {
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const imageUrl = getCmsMediaUrl(record, 'image_url', 'image_asset_id');
  const linkUrl = normalizeCmsPopupLinkUrl(record.link_url);

  if (!isCmsPublicationPopupActive(record.is_active) || !title || !imageUrl || !linkUrl) {
    return null;
  }

  return {
    id: record.id,
    title,
    imageUrl,
    linkUrl,
    createdAt: record.created_at,
    revision: record.updated_at || record.created_at,
    journal: null,
    year: null,
    summary: null,
  };
}

/** Returns all valid active home popups in deterministic newest-first order. */
export function selectPublicationPopups(
  records: Array<CmsRecord<CmsPublicationPopupData>>,
): PublicationPopupViewModel[] {
  return records
    .map(toPublicationPopupViewModel)
    .filter((popup): popup is PublicationPopupViewModel => popup !== null)
    .sort((left, right) => {
      const createdAtDifference = Date.parse(right.createdAt) - Date.parse(left.createdAt);
      return Number.isFinite(createdAtDifference) && createdAtDifference !== 0
        ? createdAtDifference
        : right.id - left.id;
    });
}
