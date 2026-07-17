import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ImageCarousel, resolveImageCarouselItems } from './ImageCarousel';

vi.mock('embla-carousel-react', () => ({
  default: () => [vi.fn(), undefined],
}));

describe('ImageCarousel', () => {
  it('filters incomplete media items before rendering', () => {
    expect(resolveImageCarouselItems([
      null,
      undefined,
      { url: '' },
      { url: '/images/valid.png', alt: 'Valid image' },
    ])).toEqual([
      expect.objectContaining({ url: '/images/valid.png', alt: 'Valid image' }),
    ]);
  });

  it('announces the current position and exposes named navigation controls', () => {
    const { container } = render(
      <ImageCarousel
        items={[
          { url: '/images/first.png', alt: 'First material result' },
          { url: '/media/result.mp4', type: 'video', alt: 'Result animation' },
        ]}
      />,
    );

    expect(screen.getByRole('region', { name: 'Research media' })).toHaveAttribute('aria-roledescription', 'carousel');
    expect(screen.getByText('Slide 1 of 2: First material result')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('group', { name: '1 of 2' })).toHaveAttribute('aria-roledescription', 'slide');
    expect(screen.getByRole('button', { name: 'Previous research media' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next research media' })).toBeInTheDocument();

    const video = container.querySelector('video');
    expect(video).toHaveAttribute('controls');
    expect(video).not.toHaveAttribute('autoplay');
  });
});
