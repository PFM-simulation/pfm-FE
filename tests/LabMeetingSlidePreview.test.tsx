import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LabMeetingSlidePreview } from '@/components/pages/lab-meeting/LabMeetingSlidePreview';

const pdf = vi.hoisted(() => ({
  getDocument: vi.fn(),
  getPage: vi.fn(),
  renderPage: vi.fn(),
  destroy: vi.fn(),
}));
const language = vi.hoisted(() => ({ t: (key: string) => key }));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: pdf.getDocument,
}));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => language,
}));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: ResizeObserverCallback) {}
    observe() {
      this.callback([{ contentRect: { width: 1200, height: 675 } } as ResizeObserverEntry], this as ResizeObserver);
    }
    disconnect() {}
    unobserve() {}
  });
  pdf.getPage.mockImplementation(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 1600 * scale, height: 900 * scale }),
    render: pdf.renderPage.mockImplementation(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
  }));
  pdf.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 3, getPage: pdf.getPage }),
    destroy: pdf.destroy,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('fills the presentation stage with one PDF page and advances pages without scrolling', async () => {
  const { container } = render(<LabMeetingSlidePreview pdfUrl="blob:meeting-preview" />);

  await waitFor(() => expect(container.querySelector('canvas')).not.toBeNull());
  expect(container.querySelectorAll('canvas')).toHaveLength(1);
  expect(container.querySelector('canvas')?.style.width).toBe('1200px');
  expect(container.querySelector('canvas')?.style.height).toBe('675px');
  expect(screen.getByText('1 / 3')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'labMeeting.nextPage' }));
  await waitFor(() => expect(screen.getByText('2 / 3')).toBeTruthy());
  await waitFor(() => expect(pdf.getPage).toHaveBeenCalledWith(2));
  expect(container.querySelectorAll('canvas')).toHaveLength(1);

  fireEvent.keyDown(window, { key: 'ArrowRight' });
  await waitFor(() => expect(screen.getByText('3 / 3')).toBeTruthy());
  expect(screen.getByRole('button', { name: 'labMeeting.nextPage' }).hasAttribute('disabled')).toBe(true);
});
