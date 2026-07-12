import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, publicApiRequest } from '../apiClient';
import {
  collectAllCmsRecords,
  collectAllCmsAssets,
  createCmsRecord,
  deleteCmsAsset,
  deleteCmsRecord,
  getCmsPage,
  getCmsRecordData,
  importCmsAsset,
  importCmsAssetsBatch,
  listCmsAssets,
  listCmsPages,
  listCmsRecords,
  updateCmsAsset,
  updateCmsPageContent,
  updateCmsRecord,
  uploadCmsAsset,
} from './cms';

vi.mock('../apiClient', () => ({
  apiRequest: vi.fn(),
  publicApiRequest: vi.fn(),
}));

describe('cms API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists CMS resources and flattens resource data for legacy UI records', async () => {
    vi.mocked(publicApiRequest).mockResolvedValue({
      items: [
        {
          resource: 'notices',
          id: 7,
          data: { title: 'Notice', is_pinned: true },
          createdAt: '2026-06-29T09:00:00+09:00',
        },
      ],
      page: 1,
      size: 10,
      total: 1,
    });

    const result = await listCmsRecords('notices', { page: 1, size: 10, active: true });

    expect(publicApiRequest).toHaveBeenCalledWith('/api/v1/cms/notices?page=1&size=10&active=true');
    expect(result.items).toEqual([
      {
        id: 7,
        resource: 'notices',
        title: 'Notice',
        is_pinned: true,
        created_at: '2026-06-29T09:00:00+09:00',
        updated_at: undefined,
      },
    ]);
  });

  it('collects all resource pages', async () => {
    vi.mocked(publicApiRequest)
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 1, data: { name: 'A' }, createdAt: '1' }],
        page: 1,
        size: 1,
        total: 2,
      })
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 2, data: { name: 'B' }, createdAt: '2' }],
        page: 2,
        size: 1,
        total: 2,
      });

    const result = await collectAllCmsRecords('members');

    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/members?page=1&size=100');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/members?page=2&size=1');
    expect(result.map((item) => item.name)).toEqual(['A', 'B']);
  });

  it('uses the API-returned page size for follow-up collection requests', async () => {
    vi.mocked(publicApiRequest)
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 1, data: { name: 'A' }, createdAt: '1' }],
        page: 1,
        size: 50,
        total: 120,
      })
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 2, data: { name: 'B' }, createdAt: '2' }],
        page: 2,
        size: 50,
        total: 120,
      })
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 3, data: { name: 'C' }, createdAt: '3' }],
        page: 3,
        size: 50,
        total: 120,
      });

    const result = await collectAllCmsRecords('members');

    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/members?page=1&size=100');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/members?page=2&size=50');
    expect(publicApiRequest).toHaveBeenNthCalledWith(3, '/api/v1/cms/members?page=3&size=50');
    expect(result.map((item) => item.name)).toEqual(['A', 'B', 'C']);
  });

  it('uses the requested page size when the API responds with an invalid size', async () => {
    vi.mocked(publicApiRequest)
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 1, data: { name: 'A' }, createdAt: '1' }],
        page: 1,
        size: 0,
        total: 150,
      })
      .mockResolvedValueOnce({
        items: [{ resource: 'members', id: 2, data: { name: 'B' }, createdAt: '2' }],
        page: 2,
        size: 0,
        total: 150,
      });

    const result = await collectAllCmsRecords('members');

    expect(publicApiRequest).toHaveBeenCalledTimes(2);
    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/members?page=1&size=100');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/members?page=2&size=100');
    expect(result.map((item) => item.name)).toEqual(['A', 'B']);
  });

  it('preserves legacy media fallback fields from responses but omits them from mutations', async () => {
    const imageUrl = '/uploads/cms/image.png';
    const attachmentUrl = '/files/cms/notice.pdf';

    vi.mocked(publicApiRequest).mockResolvedValue({
      items: [
        {
          resource: 'notices',
          id: 7,
          data: {
            title: 'Notice',
            content: `<p>Body</p><img src="${imageUrl}" /><a href="${attachmentUrl}">file</a>`,
            image_url: imageUrl,
            attachments: [
              { name: 'old', url: attachmentUrl },
            ],
          },
          createdAt: '2026-06-29T09:00:00+09:00',
        },
      ],
      page: 1,
      size: 10,
      total: 1,
    });

    const result = await listCmsRecords('notices');

    expect(result.items[0].content).toBe(`<p>Body</p><img src="${imageUrl}" /><a href="${attachmentUrl}">file</a>`);
    expect(result.items[0].image_url).toBe(imageUrl);
    expect(result.items[0].attachments).toEqual([{ name: 'old', url: attachmentUrl }]);

    vi.mocked(apiRequest).mockResolvedValue({});
    await createCmsRecord('notices', {
      content: `<img src="${imageUrl}" />`,
      image_url: imageUrl,
      attachments: [{ name: 'old', url: attachmentUrl }],
      attachment_asset_ids: [3],
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/admin/cms/notices', {
      method: 'POST',
      body: JSON.stringify({
        data: {
          content: `<img src="${imageUrl}" />`,
          attachment_asset_ids: [3],
        },
      }),
    });
  });

  it('omits legacy thumbnail and image URL fields from resource update payloads', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await updateCmsRecord('gallery', 9, {
      title: 'Updated',
      thumbnail_url: null,
      thumbnail_asset_id: 7,
    });
    await updateCmsRecord('publications', 10, {
      title: 'Paper',
      image_url: null,
      image_asset_id: 8,
    });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/admin/cms/gallery/9', {
      method: 'PATCH',
      body: JSON.stringify({
        data: {
          title: 'Updated',
          thumbnail_asset_id: 7,
        },
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/admin/cms/publications/10', {
      method: 'PATCH',
      body: JSON.stringify({
        data: {
          title: 'Paper',
          image_asset_id: 8,
        },
      }),
    });
  });

  it('encodes page keys and accepts integer-string resource ids', async () => {
    vi.mocked(publicApiRequest).mockResolvedValueOnce({
      pageKey: 'research/a',
      content: {},
      updatedAt: null,
    });
    vi.mocked(publicApiRequest).mockResolvedValueOnce({
      resource: 'gallery',
      id: 34,
      data: { title: 'Gallery' },
      createdAt: null,
    });

    const page = await getCmsPage('research/a');
    const record = await getCmsRecordData('gallery', '34');

    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/pages/research%2Fa');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/gallery/34');
    expect(page.updatedAt).toBeNull();
    expect(record.created_at).toBe('');
    expect(record.updated_at).toBeUndefined();
  });

  it('rejects non-integer CMS ids before making a request', async () => {
    await expect(getCmsRecordData('gallery', '3/4')).rejects.toThrow(
      'contentId must be a positive integer.',
    );
    expect(() => deleteCmsAsset(0)).toThrow('assetId must be a positive integer.');
    expect(publicApiRequest).not.toHaveBeenCalled();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('normalizes wrapped CMS page list responses', async () => {
    vi.mocked(publicApiRequest).mockResolvedValue({
      items: [
        {
          pageKey: 'home',
          content: { title: 'Home' },
          updatedAt: '2026-06-29T00:00:00+09:00',
        },
      ],
    });

    const result = await listCmsPages();

    expect(publicApiRequest).toHaveBeenCalledWith('/api/v1/cms/pages');
    expect(result).toEqual([
      {
        pageKey: 'home',
        content: { title: 'Home' },
        updatedAt: '2026-06-29T00:00:00+09:00',
      },
    ]);
  });

  it('wraps admin page and resource mutations in CMS contract payloads', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await updateCmsPageContent('home', { title: 'Home' });
    await createCmsRecord('projects', { title: 'Project' });
    await updateCmsRecord('projects', 9, { title: 'Updated' });
    await deleteCmsRecord('projects', 9);

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/admin/cms/pages/home', {
      method: 'PATCH',
      body: JSON.stringify({ content: { title: 'Home' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/admin/cms/projects', {
      method: 'POST',
      body: JSON.stringify({ data: { title: 'Project' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/admin/cms/projects/9', {
      method: 'PATCH',
      body: JSON.stringify({ data: { title: 'Updated' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/admin/cms/projects/9', {
      method: 'DELETE',
    });
  });

  it('imports CMS assets through the admin asset endpoints', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await importCmsAsset({
      sourceRelativePath: 'member-photos/public/profile.jpg',
      contentType: 'image/jpeg',
    });
    await importCmsAssetsBatch([
      { sourceRelativePath: 'gallery/public/a.png' },
      { sourceRelativePath: 'gallery/public/b.png', contentType: 'image/png' },
    ]);

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/admin/cms/assets', {
      method: 'POST',
      body: JSON.stringify({
        sourceRelativePath: 'member-photos/public/profile.jpg',
        contentType: 'image/jpeg',
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/admin/cms/assets/batch', {
      method: 'POST',
      body: JSON.stringify({
        items: [
          { sourceRelativePath: 'gallery/public/a.png' },
          { sourceRelativePath: 'gallery/public/b.png', contentType: 'image/png' },
        ],
      }),
    });
  });

  it('lists, uploads, and deletes CMS assets through admin asset endpoints', async () => {
    const file = new File(['image'], 'profile.png', { type: 'image/png' });

    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        items: [
          {
            assetId: 1,
            assetUuid: 'asset-uuid',
            sourceRelativePath: 'members/profile.png',
            fileName: 'profile.png',
            contentType: 'image/png',
            sizeBytes: 5,
            checksumSha256: 'checksum',
            contentPath: '/api/v1/cms/assets/1/content',
            createdAt: '2026-07-06T00:00:00+09:00',
            updatedAt: '2026-07-06T00:00:00+09:00',
          },
        ],
        page: 1,
        size: 20,
        total: 1,
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    await listCmsAssets({
      page: 1,
      size: 20,
      search: 'profile',
      path: 'members',
      contentTypePrefix: 'image/',
    });
    await uploadCmsAsset(file, {
      sourceRelativePath: 'members/profile.png',
      contentType: 'image/png',
    });
    await updateCmsAsset(1, {
      fileName: 'profile-renamed.png',
      sourceRelativePath: 'members/2026/profile-renamed.png',
    });
    await deleteCmsAsset(1);

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/admin/cms/assets?page=1&size=20&search=profile&path=members&contentTypePrefix=image%2F',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/admin/cms/assets/uploads', {
      method: 'POST',
      body: expect.any(FormData),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/admin/cms/assets/1', {
      method: 'PATCH',
      body: JSON.stringify({
        fileName: 'profile-renamed.png',
        sourceRelativePath: 'members/2026/profile-renamed.png',
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/admin/cms/assets/1', {
      method: 'DELETE',
    });
  });

  it('collects all CMS asset pages', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        items: [{ assetId: 1, sourceRelativePath: 'a.txt' }],
        page: 1,
        size: 1,
        total: 2,
      })
      .mockResolvedValueOnce({
        items: [{ assetId: 2, sourceRelativePath: 'b.txt' }],
        page: 2,
        size: 1,
        total: 2,
      });

    const result = await collectAllCmsAssets({ contentTypePrefix: 'image/' });

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/admin/cms/assets?page=1&size=200&contentTypePrefix=image%2F',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/admin/cms/assets?page=2&size=1&contentTypePrefix=image%2F',
    );
    expect(result.map((asset) => asset.assetId)).toEqual([1, 2]);
  });
});
