import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EditPageContentForm } from './EditPageContentForm';

const cmsMocks = vi.hoisted(() => ({
  collectAllCmsRecords: vi.fn(),
  getCmsPageContent: vi.fn(),
  updateCmsPageContent: vi.fn(),
}));

vi.mock('@/lib/api/cms', () => cmsMocks);

function freezeRecursively<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeRecursively);
    Object.freeze(value);
  }

  return value;
}

function createResearchContent() {
  return freezeRecursively({
    title: 'Research',
    research_sections: [
      {
        heading: 'Section one',
        images: [
          { url: '/media/a.png', type: 'image', alt: 'A' },
          { url: '/media/b.png', type: 'image', alt: 'B' },
        ],
      },
    ],
  });
}

async function renderResearchEditor(content: ReturnType<typeof createResearchContent>) {
  cmsMocks.getCmsPageContent.mockResolvedValue(content);

  render(<EditPageContentForm pageKey="research" onBack={vi.fn()} />);

  expect(await screen.findByText('Section #1')).toBeInTheDocument();
}

describe('EditPageContentForm research section media state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cmsMocks.collectAllCmsRecords.mockResolvedValue([]);
    cmsMocks.updateCmsPageContent.mockResolvedValue({});
  });

  it('adds media without mutating the CMS response section or image array', async () => {
    const sourceContent = createResearchContent();
    await renderResearchEditor(sourceContent);

    fireEvent.click(screen.getByRole('button', { name: '+ Add Media Item' }));

    expect(screen.getAllByPlaceholderText('https://...')).toHaveLength(3);
    expect(sourceContent.research_sections[0].images).toHaveLength(2);
    expect(sourceContent.research_sections[0].images[0]).toEqual({
      url: '/media/a.png',
      type: 'image',
      alt: 'A',
    });
  });

  it('keeps consecutive image changes when React batches the state updates', async () => {
    const sourceContent = createResearchContent();
    await renderResearchEditor(sourceContent);
    const urlInputs = screen.getAllByPlaceholderText('https://...');

    act(() => {
      fireEvent.change(urlInputs[0], { target: { value: '/media/a-updated.png' } });
      fireEvent.change(urlInputs[1], { target: { value: '/media/b-updated.png' } });
    });

    expect(urlInputs[0]).toHaveValue('/media/a-updated.png');
    expect(urlInputs[1]).toHaveValue('/media/b-updated.png');
    expect(sourceContent.research_sections[0].images).toEqual([
      { url: '/media/a.png', type: 'image', alt: 'A' },
      { url: '/media/b.png', type: 'image', alt: 'B' },
    ]);
  });

  it('keeps consecutive section field changes when React batches the state updates', async () => {
    const sourceContent = createResearchContent();
    await renderResearchEditor(sourceContent);
    const headingInput = screen.getByPlaceholderText('e.g. Microstructure Analysis');
    const contentInput = document.querySelector<HTMLTextAreaElement>('textarea');

    expect(contentInput).not.toBeNull();

    act(() => {
      fireEvent.change(headingInput, { target: { value: 'Updated heading' } });
      fireEvent.change(contentInput!, { target: { value: 'Updated paragraph' } });
    });

    expect(headingInput).toHaveValue('Updated heading');
    expect(contentInput).toHaveValue('Updated paragraph');
    expect(sourceContent.research_sections[0]).toEqual({
      heading: 'Section one',
      images: [
        { url: '/media/a.png', type: 'image', alt: 'A' },
        { url: '/media/b.png', type: 'image', alt: 'B' },
      ],
    });
  });

  it('ignores a stale image update after removal makes its index invalid', async () => {
    const sourceContent = createResearchContent();
    await renderResearchEditor(sourceContent);
    const staleSecondUrlInput = screen.getAllByPlaceholderText('https://...')[1];

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove media item 1' }));
      fireEvent.change(staleSecondUrlInput, { target: { value: '/media/stale.png' } });
    });

    await waitFor(() => {
      expect(screen.getAllByPlaceholderText('https://...')).toHaveLength(1);
    });
    expect(screen.getByPlaceholderText('https://...')).toHaveValue('/media/b.png');
    expect(sourceContent.research_sections[0].images).toHaveLength(2);
  });
});
