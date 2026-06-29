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
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  publicApiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('cms API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists CMS records through public API and flattens DTO wrapper', async () => {
    vi.mocked(publicApiRequest).mockResolvedValue({
      items: [
        {
          resource: 'notices',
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
        },
      ],
      page: 1,
      size: 20,
      total: 1,
    });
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
      method: 'DELETE',
    });
  });
});
