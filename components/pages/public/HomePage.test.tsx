import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HomePage } from './HomePage';

const cmsMocks = vi.hoisted(() => ({
  getCmsPageContent: vi.fn(),
  listCmsRecords: vi.fn(),
}));
const reducedMotionMocks = vi.hoisted(() => ({
  usePrefersReducedMotion: vi.fn(() => false),
}));

vi.mock('@/lib/api/cms', () => cmsMocks);
vi.mock('@/hooks/use-prefers-reduced-motion', () => reducedMotionMocks);

vi.mock('@/components/public-site/ScrollAnimation', () => ({
  ScrollAnimation: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/public-site/ResearchHighlightsSlider', () => ({
  ResearchHighlightsSlider: () => null,
}));

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    language: 'ko',
    t: (key: string) => key,
  }),
}));

describe('HomePage CMS read boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reducedMotionMocks.usePrefersReducedMotion.mockReturnValue(false);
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

  it('uses native links for navigation cards and keyboard-expandable capability buttons', async () => {
    cmsMocks.getCmsPageContent.mockResolvedValue({
      hero: {
        title: 'Computational Materials Science Lab',
        subtitle: 'Simulation research',
        recruitment_text: 'Contact us',
      },
      capabilities: [{
        id: 7,
        title: 'Phase-field simulation',
        description: 'Detailed simulation capability',
        bgImage: '/capability.jpg',
      }],
      research_topics: [{
        title: 'Materials simulation',
        description: 'Research topic details',
        path: '/research/materials-simulation',
        bgImage: '/topic.jpg',
      }],
      research_highlights: [],
      video_src: 'https://example.com/video',
    });

    render(<HomePage />);

    expect(await screen.findByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
    expect(screen.getByRole('link', { name: /Materials simulation/ })).toHaveAttribute(
      'href',
      '/research/materials-simulation',
    );

    const capability = screen.getByRole('button', { name: 'Phase-field simulation' });
    expect(capability).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(capability);
    await waitFor(() => expect(capability).toHaveAttribute('aria-expanded', 'true'));
    expect(screen.getByRole('region', { name: 'Phase-field simulation capability details' })).toHaveTextContent(
      'Detailed simulation capability',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close Phase-field simulation capability details' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Phase-field simulation capability details' })).not.toBeInTheDocument();
      expect(capability).toHaveFocus();
    });
  });

  it('keeps the hero video static when reduced motion is requested', async () => {
    reducedMotionMocks.usePrefersReducedMotion.mockReturnValue(true);
    cmsMocks.getCmsPageContent.mockResolvedValue({
      hero: {
        title: 'Computational Materials Science Lab',
        subtitle: 'Simulation research',
        recruitment_text: 'Contact us',
        background_gif_url: '/hero.mp4',
      },
      capabilities: [],
      research_topics: [],
      research_highlights: [],
    });

    const { container } = render(<HomePage />);
    await screen.findByRole('link', { name: 'Contact us' });

    const video = container.querySelector('video');
    expect(video).not.toHaveAttribute('autoplay');
    expect(video).not.toHaveAttribute('loop');
  });
});
