import type { CmsAssetDto } from '@/lib/api/cms';
import { resolveCmsAssetContentUrl, resolveCmsAssetUrl } from '@/lib/cmsUtils';

export function getUploadedCmsAssetUrl(asset: CmsAssetDto): string {
  return resolveCmsAssetContentUrl(asset.assetId) || resolveCmsAssetUrl(asset.contentPath);
}
