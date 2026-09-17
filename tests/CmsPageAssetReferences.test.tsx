import { describe, expect, it } from 'vitest';
import {
  normalizeCmsPageAssetReference,
  selectCmsPageAssetReference,
} from '@/lib/cmsPageAssetReferences';

describe('CMS page asset references', () => {
  it('stores a selected CMS asset ID and removes the legacy storage URL', () => {
    expect(selectCmsPageAssetReference(
      { title: 'Research image', imageUrl: 'https://project.supabase.co/storage/v1/object/public/a.png' },
      'image_asset_id',
      'imageUrl',
      42,
    )).toEqual({ title: 'Research image', image_asset_id: 42 });
  });

  it('cleans saved page-content media references even when no valid asset was selected', () => {
    expect(normalizeCmsPageAssetReference(
      { videoUrl: '/videos/legacy.mp4', video_asset_id: 'not-an-id', title: 'Demo' },
      'video_asset_id',
      'videoUrl',
    )).toEqual({ title: 'Demo' });
  });

  it('normalizes an existing numeric string asset ID without changing other page fields', () => {
    expect(normalizeCmsPageAssetReference(
      { bgImage: 'https://project.supabase.co/storage/v1/object/public/background.png', bgImage_asset_id: '17', path: '/research/pfm' },
      'bgImage_asset_id',
      'bgImage',
    )).toEqual({ bgImage_asset_id: 17, path: '/research/pfm' });
  });
});
