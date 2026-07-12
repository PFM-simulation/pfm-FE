import { forwardRef } from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminPage } from './AdminPage';

const mocks = vi.hoisted(() => ({
  collectAllCmsRecords: vi.fn(),
  createCmsRecord: vi.fn(),
  deleteCmsRecord: vi.fn(),
  stripUnsafeCmsHtmlImages: vi.fn<(html: string) => string>(),
}));

vi.mock('next/dynamic', () => ({
  default: () => forwardRef<HTMLTextAreaElement, {
    value?: string;
    onChange?: (html: string) => void;
  }>(function MockReactQuill({ value, onChange }, ref) {
    return (
      <textarea
        ref={ref}
        aria-label="Mock rich text editor"
        value={value ?? ''}
        onChange={(event) => onChange?.(event.currentTarget.value)}
      />
    );
  }),
}));

vi.mock('@/lib/api/cms', () => ({
  collectAllCmsRecords: mocks.collectAllCmsRecords,
  createCmsRecord: mocks.createCmsRecord,
  deleteCmsRecord: mocks.deleteCmsRecord,
}));

vi.mock('@/lib/cmsUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cmsUtils')>();
  mocks.stripUnsafeCmsHtmlImages.mockImplementation(actual.stripUnsafeCmsHtmlImages);

  return {
    ...actual,
    stripUnsafeCmsHtmlImages: mocks.stripUnsafeCmsHtmlImages,
  };
});

vi.mock('@/components/pages/cms/CmsAssetPickerDialog', () => ({
  CmsAssetPickerDialog: () => null,
}));

vi.mock('@/components/pages/board/EditGalleryPage', () => ({
  EditGalleryPage: () => null,
}));

vi.mock('@/components/pages/board/EditNoticePage', () => ({
  EditNoticePage: () => null,
}));

vi.mock('@/components/pages/cms/EditPublicationPage', () => ({
  EditPublicationPage: () => null,
}));

describe('AdminPage CMS editor submission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.collectAllCmsRecords.mockResolvedValue([]);
    mocks.createCmsRecord.mockResolvedValue({ id: 1 });
  });

  it('keeps raw Quill HTML while editing and strips unsafe images immediately before submit', async () => {
    const rawHtml = '<p>Draft<img src="data:image/png;base64,unsafe" /></p>';

    render(<AdminPage embedded />);

    const editors = await screen.findAllByLabelText('Mock rich text editor');
    const primaryEditor = editors[0];
    fireEvent.change(primaryEditor, { target: { value: rawHtml } });

    expect(primaryEditor).toHaveValue(rawHtml);
    expect(mocks.stripUnsafeCmsHtmlImages).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Title (EN)'), { target: { value: 'Safe notice' } });
    fireEvent.click(screen.getByRole('button', { name: '게시물 등록' }));

    await waitFor(() => {
      expect(mocks.createCmsRecord).toHaveBeenCalledTimes(1);
    });

    expect(mocks.stripUnsafeCmsHtmlImages).toHaveBeenNthCalledWith(1, rawHtml);
    expect(mocks.stripUnsafeCmsHtmlImages).toHaveBeenNthCalledWith(2, '');
    expect(mocks.createCmsRecord).toHaveBeenCalledWith('notices', expect.objectContaining({
      title: 'Safe notice',
      content: '<p>Draft</p>',
      content_ko: '',
    }));
  });
});
