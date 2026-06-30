import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCmsRecordData } from '@/lib/api/cms';
import { NoticeDetailPage } from './NoticeDetailPage';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/hooks/useCmsAdminUser', () => ({
  useCmsAdminUser: () => ({ adminUser: null }),
}));

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en' }),
}));

vi.mock('@/lib/api/cms', () => ({
  deleteCmsRecord: vi.fn(),
  getCmsRecordData: vi.fn(),
}));

describe('NoticeDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('filters malformed attachments before rendering links', async () => {
    vi.mocked(getCmsRecordData).mockResolvedValueOnce({
      id: 1,
      created_at: '2026-06-30T00:00:00+09:00',
      title: 'Notice',
      content: '<p>Body</p>',
      author: 'Admin',
      attachments: [
        null,
        {},
        { name: 'Guide', url: 'docs/guide.pdf' },
        { url: 'docs/no-name.pdf' },
      ],
    } as never);

    render(<NoticeDetailPage id="1" />);

    expect(await screen.findByText('Notice')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Guide' })).toHaveAttribute('href', 'docs/guide.pdf');
    expect(screen.getByRole('link', { name: 'docs/no-name.pdf' })).toHaveAttribute(
      'href',
      'docs/no-name.pdf',
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('renders uploaded CMS asset attachments from asset ids', async () => {
    vi.mocked(getCmsRecordData).mockResolvedValueOnce({
      id: 2,
      created_at: '2026-06-30T00:00:00+09:00',
      title: 'Uploaded Notice',
      content: '<p>Body</p>',
      author: 'Admin',
      attachments: [],
      attachment_asset_ids: [12],
    } as never);

    render(<NoticeDetailPage id="2" />);

    expect(await screen.findByText('Uploaded Notice')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Asset #12' })).toHaveAttribute(
      'href',
      '/api/v1/cms/assets/12/content',
    );
  });
});
