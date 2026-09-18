import { parseCmsAssetId } from './cmsUtils';

type CmsPageContentRecord = Record<string, unknown>;

/**
 * Converts a page-content media reference to the CMS asset-ID contract.
 * Page content is stored as JSON, so a selected asset must replace its old
 * URL field instead of retaining a stale Supabase or static-storage path.
 */
export function normalizeCmsPageAssetReference<TRecord extends CmsPageContentRecord>(
  record: TRecord,
  assetIdField: string,
  legacyUrlField: string,
): TRecord {
  const nextRecord: CmsPageContentRecord = { ...record };
  const assetId = parseCmsAssetId(nextRecord[assetIdField]);

  delete nextRecord[legacyUrlField];

  if (assetId === null) {
    delete nextRecord[assetIdField];
  } else {
    nextRecord[assetIdField] = assetId;
  }

  return nextRecord as TRecord;
}

/** Assigns a CMS asset while removing the legacy URL from a page-content item. */
export function selectCmsPageAssetReference<TRecord extends CmsPageContentRecord>(
  record: TRecord,
  assetIdField: string,
  legacyUrlField: string,
  assetId: number,
): TRecord {
  return {
    ...normalizeCmsPageAssetReference(record, assetIdField, legacyUrlField),
    [assetIdField]: assetId,
  } as TRecord;
}
