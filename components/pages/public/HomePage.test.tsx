import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HomePage } from './HomePage';

const cmsMocks = vi.hoisted(() => ({
  getCmsPageContent: vi.fn(),
  listCmsRecords: vi.fn(),
}));

vi.mock('@/lib/api/cms', () => cmsMocks);

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    language: 'ko',
    t: (key: string) => key,
  }),
}));

describe('HomePage CMS read boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cmsMocks.getCmsPageContent.mockRejectedValue(new Error('CMS unavailable'));
    cmsMocks.listCmsRecords.mockResolvedValue({
      items: [],
      page: 1,
      size: 4,
      total: 0,
    });
  });

  it('turns a rejected Home read into an error state and retries on user intent', async () => {
    render(<HomePage />);

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('홈 콘텐츠를 불러오지 못했습니다.');
    expect(cmsMocks.getCmsPageContent).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    await waitFor(() => {
      expect(cmsMocks.getCmsPageContent).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
