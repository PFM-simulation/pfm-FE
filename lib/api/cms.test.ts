import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, publicApiRequest } from '../apiClient';
import {
  collectAllCmsRecords,
  createCmsRecord,
  deleteCmsRecord,
  getCmsPage,
  getCmsRecordData,
  importCmsAsset,
  importCmsAssetsBatch,
  listCmsPages,
  listCmsRecords,
  updateCmsPageContent,
  updateCmsRecord,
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
          createdAt: '2026-06-29T00:00:00Z',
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
        created_at: '2026-06-29T00:00:00Z',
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

  it('preserves CMS asset URL strings from responses and mutation payloads', async () => {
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
          createdAt: '2026-06-29T00:00:00Z',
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
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/admin/cms/notices', {
      method: 'POST',
      body: JSON.stringify({
        data: {
          content: `<img src="${imageUrl}" />`,
          image_url: imageUrl,
          attachments: [{ name: 'old', url: attachmentUrl }],
        },
      }),
    });
  });

  it('encodes page keys and resource ids', async () => {
    vi.mocked(publicApiRequest).mockResolvedValueOnce({
      pageKey: 'research/a',
      content: {},
      updatedAt: null,
    });
    vi.mocked(publicApiRequest).mockResolvedValueOnce({
      resource: 'gallery',
      id: 3,
      data: { title: 'Gallery' },
      createdAt: null,
    });

    await getCmsPage('research/a');
    await getCmsRecordData('gallery', '3/4');

    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/pages/research%2Fa');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/gallery/3%2F4');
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
      page: 1,
      size: 20,
      total: 1,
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
});
