import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, publicApiRequest } from '../apiClient';
import {
  collectAllCmsRecords,
  createCmsRecord,
  deleteCmsRecord,
  getCmsPage,
  getCmsRecordData,
  listCmsPages,
  listCmsRecords,
  updateCmsPageContent,
  updateCmsRecord,
} from './cms';

vi.mock('../apiClient', () => ({
<<<<<<< HEAD
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  publicApiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
=======
  apiRequest: vi.fn(),
  publicApiRequest: vi.fn(),
>>>>>>> origin/dev
}));

describe('cms API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

<<<<<<< HEAD
  it('lists CMS records through public API and flattens DTO wrapper', async () => {
=======
  it('lists CMS resources and flattens resource data for legacy UI records', async () => {
>>>>>>> origin/dev
    vi.mocked(publicApiRequest).mockResolvedValue({
      items: [
        {
          resource: 'notices',
<<<<<<< HEAD
          id: 10,
          data: { title: 'Notice', is_pinned: false },
          createdAt: '2026-06-29T00:00:00',
        },
      ],
      page: 1,
      size: 20,
      total: 1,
    });

    await expect(listCmsRecords('notices', { page: 1, size: 20 })).resolves.toEqual({
      items: [
        {
          resource: 'notices',
          id: 10,
          title: 'Notice',
          is_pinned: false,
          created_at: '2026-06-29T00:00:00',
          updated_at: undefined,
=======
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
>>>>>>> origin/dev
        },
      ],
      page: 1,
      size: 20,
      total: 1,
    });
<<<<<<< HEAD
    expect(publicApiRequest).toHaveBeenCalledWith('/api/v1/cms/notices?page=1&size=20');
  });

  it('collects all pages for client-side filters that the CMS API does not expose', async () => {
    vi.mocked(publicApiRequest)
      .mockResolvedValueOnce({
        items: [{
          resource: 'gallery',
          id: 1,
          data: { title: 'A' },
          createdAt: '2026-06-29T00:00:00',
        }],
        page: 1,
        size: 100,
        total: 101,
      })
      .mockResolvedValueOnce({
        items: [{
          resource: 'gallery',
          id: 2,
          data: { title: 'B' },
          createdAt: '2026-06-30T00:00:00',
        }],
        page: 2,
        size: 100,
        total: 101,
      });

    const records = await collectAllCmsRecords('gallery');

    expect(records.map(record => record.id)).toEqual([1, 2]);
    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/gallery?page=1&size=100');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/gallery?page=2&size=100');
  });

  it('gets pages and records with encoded path segments', async () => {
    vi.mocked(publicApiRequest).mockResolvedValue({ pageKey: 'research/pfm', content: {}, updatedAt: null });

    await getCmsPage('research/pfm');
    await getCmsRecordData('gallery', 'id/1');
    await listCmsPages();

    expect(publicApiRequest).toHaveBeenNthCalledWith(1, '/api/v1/cms/pages/research%2Fpfm');
    expect(publicApiRequest).toHaveBeenNthCalledWith(2, '/api/v1/cms/gallery/id%2F1');
    expect(publicApiRequest).toHaveBeenNthCalledWith(3, '/api/v1/cms/pages');
  });

  it('wraps admin page and resource mutations in backend DTO contracts', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await updateCmsPageContent('home', { title: 'New' });
    await createCmsRecord('notices', { title: 'Notice' });
    await updateCmsRecord('notices', 10, { is_pinned: true });
    await deleteCmsRecord('notices', 10);

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/admin/cms/pages/home', {
      method: 'PATCH',
      body: JSON.stringify({ content: { title: 'New' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/admin/cms/notices', {
      method: 'POST',
      body: JSON.stringify({ data: { title: 'Notice' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/admin/cms/notices/10', {
      method: 'PATCH',
      body: JSON.stringify({ data: { is_pinned: true } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/admin/cms/notices/10', {
=======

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
>>>>>>> origin/dev
      method: 'DELETE',
    });
  });
});
