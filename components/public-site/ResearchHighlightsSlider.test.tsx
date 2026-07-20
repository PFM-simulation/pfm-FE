import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResearchHighlightsSlider } from './ResearchHighlightsSlider';

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en' }),
}));

const highlights = [
  {
    title: 'First highlight',
    authors: 'A. Researcher',
    journal: 'Journal A',
    year: '2026',
    description: 'First description',
    category: 'PFM',
    image: 'https://example.com/first.png',
    doi: 'https://doi.org/first',
  },
  {
    title: 'Second highlight',
    authors: 'B. Researcher',
    journal: 'Journal B',
    year: '2025',
    description: 'Second description',
    category: 'CALPHAD',
    image: 'https://example.com/second.png',
    doi: 'https://doi.org/second',
  },
];

describe('ResearchHighlightsSlider', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not register autoplay when the highlight list is empty', () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');

    render(<ResearchHighlightsSlider highlights={[]} />);

    expect(screen.getByText('No highlights available.')).toBeInTheDocument();
    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  it('keeps navigation working when highlights are present', async () => {
    const user = userEvent.setup();

    render(<ResearchHighlightsSlider highlights={highlights} />);

    expect(screen.getByText('First highlight')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause automatic slide rotation' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Go to slide 1 of 2/ })).toHaveAttribute('aria-current', 'true');
    await user.click(screen.getByLabelText('Next slide'));

    expect(screen.getByText('Second highlight')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start automatic slide rotation' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /Go to slide 2 of 2/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText(/Slide 2 of 2: Second highlight/)).toHaveTextContent('paused');
  });
});
